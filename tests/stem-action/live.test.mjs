import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registry } from '../../services/realtime/registry.mjs';
import * as W from '../../games/stem-action/js/world.js';
import * as wire from '../../games/stem-action/js/wire.js';
import { Game } from '../../games/stem-action/js/game.js';
import { Pilot } from '../../games/stem-action/js/pilot.js';
import { T } from '../../games/stem-action/js/tuning.js';

globalThis.addEventListener ??= () => {};
const { Link, SquadHost } = await import('../../games/stem-action/js/net.js');
const rules = registry.get('stem-action'), room = rules.liveModes[wire.MODE];
const clone = o => JSON.parse(JSON.stringify(o));
const pose = (o = {}) => wire.encodePose({ x: 0, z: 0, face: 0, hp: 100, ...o }, o.downs || 0, 0, 0, 0);

test('packets are closed, bounded and only move forward', () => {
  const ok = { p: pose(), n: 1, q: [[W.OP.FIRE, 3, 1, 12]] };
  assert.ok(room.validate(ok, null)); assert.equal(room.max, 4);
  for (const bad of [null, [], {}, { ...ok, x: 1 }, { ...ok, n: 5 }, { ...ok, p: [0] }, { ...ok, p: [9999, 0, 0, 0, 0, 0, 0, 0] }, { ...ok, q: [[W.OP.FIRE, 3, 7, 1]] },
    { ...ok, q: [[W.OP.HIT, 3, 9999]] }, { ...ok, q: [[W.OP.CLAIM, 99, 0]] }, { ...ok, q: [['zap()']] }, { ...ok, q: [[42, 1]] }, { ...ok, q: [[0, 1.5, 2]] },
    { p: pose(), n: 7, q: Array(7).fill([0, 1, 1]) }]) assert.equal(room.validate(bad, null), false, JSON.stringify(bad));
  assert.equal(room.validate({ ...ok, n: 0, q: [] }, ok), false);
  assert.equal(room.validate({ p: pose({ downs: 0 }), n: 1, q: [] }, { p: pose({ downs: 1 }), n: 1, q: [] }), false);
});
test('boards and saves are bounded', () => {
  const save = { best: 10, squad: 0, solves: 3, runs: 1, bosses: 0, stars: '7'.repeat(12) }, v = rules.slots.auto[1];
  assert.ok(v(save));
  for (const bad of [{ ...save, stars: '8'.repeat(12) }, { ...save, code: 'zap()' }, { ...save, best: -1 }, { ...save, stars: '1' }, null]) assert.ok(!v(bad));
  for (const b of Object.values(rules.boards)) { assert.ok(b({ score: 100, stats: {} })); assert.ok(!b({ score: -1, stats: {} })); assert.ok(!b({ score: 1, stats: { a: 1 } })); }
});
test('the hub bundle ships every shared module and never the interpreter', () => {
  const nix = readFileSync(new URL('../../packages/realtime.nix', import.meta.url), 'utf8');
  const seen = new Set(), visit = f => { if (seen.has(f)) return; seen.add(f); for (const m of readFileSync(new URL(`../../games/stem-action/js/${f}`, import.meta.url), 'utf8').matchAll(/from '\.\/(.+?)'/g)) visit(m[1]); };
  for (const m of readFileSync(new URL('../../services/realtime/stem-action.mjs', import.meta.url), 'utf8').matchAll(/stem-action\/js\/(.+?)'/g)) visit(m[1]);
  for (const f of seen) assert.ok(nix.includes(`games/stem-action/js/${f}`), f);
  assert.ok(!seen.has('lang.js') && !nix.includes('stem-action/js/lang.js'));
});
test('snapshots round-trip and stay small in a full four-player fight', () => {
  for (const stage of [1, 4, 8, 10, 11]) {
    const w = W.createWorld({ seed: 3, stage, squad: true });
    for (let i = 1; i <= 4; i++) W.addPlayer(w, i);
    if (stage === 11) W.skipToWave(w, 1);
    let max = 0;
    for (let i = 0; i < 600; i++) {
      W.stepWorld(w, 0.05);
      if (i % 20) continue;
      const s = clone(wire.encodeWorld(w)); max = Math.max(max, JSON.stringify(s).length);
      const m = wire.decodeWorld(s, wire.blankMirror());
      assert.equal(m.foes.length, w.foes.length); assert.equal(m.stage, stage);
      w.foes.forEach((f, j) => { const o = m.foes[j]; assert.ok(Math.abs(o.x - f.x) < 0.03); assert.equal(o.shell, f.shell); assert.equal(W.isOpen(o), W.isOpen(f)); if (f.core) { assert.deepEqual(o.core.o, f.core.o); assert.equal(o.core.v, f.core.v); assert.deepEqual(o.core.e, f.core.e); } });
    }
    assert.ok(max < 12000, `snapshot ${max} bytes`);
  }
});

// An in-process stand-in for the hub and SDK.
function fakeHub() {
  const hub = { now: 1e12, out: room.shared.initial(9), seats: new Map(), next: 1 };
  const view = () => ({ roomId: 'r', serverMs: hub.now, shared: clone(hub.out), members: [...hub.seats.values()].map(s => ({ playerId: s.pid, seatId: s.id, name: 'Guest-' + s.pid, online: true, seq: s.seq, state: s.state })) });
  const presence = () => { room.shared.presence(hub.out, [...hub.seats.values()].map(s => ({ seatId: s.id, online: true })), hub.now); push(); };
  const push = () => { for (const s of hub.seats.values()) s.onView(view()); };
  hub.step = (ms = 100) => {
    for (const s of hub.seats.values()) if (s.latest) { const st = clone(s.latest); s.latest = null; assert.ok(JSON.stringify(st).length <= 256); assert.ok(room.validate(st, s.state), JSON.stringify(st)); room.shared.reduce(hub.out, st, s.state, { seatId: s.id, now: hub.now }); s.state = st; s.seq++; }
    hub.now += ms; room.shared.tick(hub.out, hub.now); push();
  };
  hub.client = pid => ({ playerId: pid, onStatus(f) { this.st = f; }, now: () => hub.now, async joinLive(mode, { onView, onClose }) {
    const s = { id: hub.next++, pid, seq: 0, state: null, onView, onClose }; hub.seats.set(s.id, s); presence();
    return { view: view(), send(st) { s.latest = st; return true; }, leave() { hub.seats.delete(s.id); presence(); } };
  } });
  return hub;
}
async function join(hub, pid, stage = 0) {
  const host = new SquadHost({ seed: 1, stage }), g = new Game(host, { god: true, noPerks: true, code: 'zap()' }); host.game = g;
  const link = new Link(), client = hub.client(pid); link.setClient(client); link.attach(host);
  await new Promise(r => setImmediate(r));
  return { host, g, link, client, pilot: new Pilot(g, { think: 0.4 }) };
}
const play = (hub, ps, sec) => { for (let i = 0; i < sec * 10; i++) { for (const p of ps) for (let k = 0; k < 3; k++) { p.pilot?.update(1 / 30); p.g.update(1 / 30); p.g.fx.length = 0; } hub.step(100); } };

test('two clients share one arena, fight together, revive and fall back to local play', async () => {
  const hub = fakeHub();
  const a = await join(hub, 'AAAA', 3); play(hub, [a], 1);
  assert.equal(a.link.status, 'live'); assert.ok(!a.host.local); assert.equal(a.g.w.stage, 3, 'founder picks the stage');
  assert.ok(a.g.w.players.has(W.ALLY_ID));
  const b = await join(hub, 'BBBB', 0); play(hub, [a, b], 25);
  assert.equal(b.g.w.stage, 3); assert.equal(a.link.count, 2); assert.ok(!a.g.w.players.has(W.ALLY_ID));
  assert.ok(a.g.stats.solves > 0 && b.g.stats.solves > 0, 'both solve cores through the hub');
  assert.equal(a.g.w.players.get(b.host.me).name, 'Cadet BBBB');
  // knock a down; b revives
  a.pilot = b.pilot = null; a.g.input.mx = a.g.input.mz = b.g.input.mx = b.g.input.mz = 0;
  a.g.opts.god = false; a.g.p.iframes = 0; a.g.p.hp = 5; a.g.p.sinceDash = 9; a.g.hurt(50, 't', 0, 0);
  b.g.p.x = a.g.p.x + 8; play(hub, [a, b], 0.5);
  if (a.g.w.phase === W.PH.FIGHT) { assert.ok(b.g.w.players.get(a.host.me).down); b.g.p.x = a.g.p.x + 0.5; b.g.p.z = a.g.p.z; }
  a.g.opts.god = true; play(hub, [a, b], T.reviveSec + 1.5);
  assert.ok(!a.g.p.down); assert.ok(a.g.p.hp > 0);
  const score = a.host.score; assert.ok(score > 0);
  a.client.st('retrying'); assert.ok(a.host.local); assert.ok(a.g.w.squad && a.g.w.players.has(W.ALLY_ID)); assert.equal(a.g.w.stage, 3); assert.ok(a.host.score >= score);
  b.link.leave(); a.link.leave(); assert.equal(hub.seats.size, 0);
});
test('a late handshake after leaving is released', async () => {
  const hub = fakeHub(), host = new SquadHost({ seed: 1, stage: 0 }); host.game = new Game(host, {});
  const link = new Link(); link.setClient(hub.client('CCCC')); link.attach(host); link.leave();
  await new Promise(r => setImmediate(r)); assert.equal(hub.seats.size, 0); assert.ok(host.local);
});
