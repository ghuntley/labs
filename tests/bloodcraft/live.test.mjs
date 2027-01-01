import test from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../../services/realtime/registry.mjs';
import * as R from '../../games/bloodcraft/src/realm.js';
import * as H from '../../games/bloodcraft/src/hero.js';
import { Game } from '../../games/bloodcraft/src/game.js';
import { Net, MODE, packPose, unpackPose, packCmd } from '../../games/bloodcraft/src/live.js';
import { Pilot } from '../../games/bloodcraft/src/pilot.js';

const rules = registry.get('bloodcraft'), mode = rules.liveModes[MODE];

// An in-process stand-in for the hub with the same contract as rooms.mjs.
function hub() {
  const h = { now: 1000, shared: mode.shared.initial(77), seats: new Map(), next: 1, bytes: 0 };
  const view = () => JSON.parse(JSON.stringify({ roomId: 'r', members: [...h.seats.values()].map((s) => ({ seatId: s.seatId, playerId: s.playerId, online: s.online, state: s.state })), shared: h.shared }));
  const presence = () => mode.shared.presence(h.shared, [...h.seats.values()].map((s) => ({ seatId: s.seatId, online: s.online })), h.now);
  h.push = () => { for (const s of h.seats.values()) if (s.online) s.o.onView(view()); };
  h.tick = (ms = 100) => {
    h.now += ms;
    for (const s of h.seats.values()) if (s.pending && s.online) {
      const st = JSON.parse(s.pending); s.pending = null;
      h.bytes = Math.max(h.bytes, JSON.stringify(st).length);
      assert.ok(JSON.stringify(st).length <= 256); assert.ok(mode.validate(st, s.state), JSON.stringify(st));
      h.shared = mode.shared.reduce(h.shared, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st;
    }
    mode.shared.tick(h.shared, h.now); h.push();
  };
  h.client = () => {
    const c = { pid: 'p' + (h.pids = (h.pids || 0) + 1), status: null, onStatus(f) { c.status = f; }, async joinLive(m, o) {
      assert.equal(m, MODE);
      const s = { seatId: h.next++, playerId: c.pid, online: true, state: null, o, pending: null }; h.seats.set(s.seatId, s); presence(); c.seat = s;
      const room = { seatId: s.seatId, view: view(), send(st) { if (!s.online) return false; s.pending = JSON.stringify(st); return true; },
        emit(e) { assert.ok(mode.validateEvent(e, s.ev)); s.ev = e; for (const p of h.seats.values()) if (p !== s) p.o.onEvent(e, s.seatId); return true; },
        leave() { h.seats.delete(s.seatId); presence(); o.onClose('left'); h.push(); } };
      o.onView(room.view); return room;
    } };
    return c;
  };
  return h;
}
async function player(h, cls, lvl = 6) {
  const hero = H.newHero(cls, cls * 9); hero.lvl = lvl;
  const ev = [], g = new Game(hero, (t, d) => ev.push([t, d]), { seed: cls + 1 }), net = new Net(), c = h.client();
  net.setClient(c); net.start(g); await new Promise((r) => setImmediate(r));
  assert.ok(g.link.live);
  return { g, net, c, ev, saw: (t) => ev.filter((e) => e[0] === t).map((e) => e[1]) };
}
function play(h, ps, sec, each) { for (let t = 0; t < sec; t += 0.1) { for (const p of ps) { each?.(p); for (let i = 0; i < 3; i++) p.g.update(1 / 30); } h.tick(); } }

test('poses and commands are closed, bounded and fit 256 bytes', () => {
  const p = packPose({ x: -119.9, z: -159.9, yaw: -2, cls: 3, lvl: 10, hp: 1000, target: 40, flags: 15, look: 31, act: 63, anim: 7 }, 63);
  const q = Array(6).fill(packCmd(R.OP.HIT, (44 << 4) | 15, 99999, 5));
  const s = { p, n: 99999999, q };
  assert.ok(mode.validate(s, { n: 99999993 })); assert.ok(Buffer.byteLength(JSON.stringify(s)) <= 256);
  const back = unpackPose(1, p); assert.equal(back.cls, 3); assert.equal(back.lvl, 10); assert.equal(back.act, 7);
  for (const bad of [null, {}, { ...s, x: 1 }, { ...s, n: 7 }, { ...s, q: [[1, 99999, 5, 0]], n: 1 }, { ...s, q: [[1, 16, 60001, 0]], n: 1 }, { ...s, q: [[99, 0, 0, 0]], n: 1 }, { ...s, q: [[2, 1, 601, 0]], n: 1 }, { p: p.with(4, 1001), n: 0, q: [] }, { p: p.with(3, 0), n: 0, q: [] }, { p: p.with(0, 0.5), n: 0, q: [] }])
    assert.equal(mode.validate(bad, null), false, JSON.stringify(bad));
  assert.ok(mode.validateEvent({ n: 1, e: 2 })); assert.ok(!mode.validateEvent({ n: 1, e: 2 }, { n: 1 })); assert.ok(!mode.validateEvent({ n: 1, e: 'hi' }));
});

test('replayed command batches apply once', () => {
  const w = mode.shared.initial(1), s = R.SPAWNS[8];
  mode.shared.presence(w, [{ seatId: 1, online: true }], 0);
  const st = { p: packPose({ x: s.x, z: s.z, yaw: 0, cls: 0, lvl: 5, hp: 1000, target: 8, flags: 0, look: 0, act: 0, anim: 0 }, 0), n: 1, q: [[R.OP.HIT, 8 << 4, 40, 0]] };
  mode.shared.reduce(w, st, null, { seatId: 1 }); const hp = w.m[8][2];
  mode.shared.reduce(w, st, st, { seatId: 1 }); assert.equal(w.m[8][2], hp);
  assert.equal(hp, R.mobMaxHp(s.kind, s.lvl) - 40);
});

test('server and client agree on saves; the board is bounded', () => {
  const v2 = rules.slots.auto[2], good = { last: 0, h: [H.encodeHero(H.newHero(0))] };
  const muts = [good, { ...good, last: 4 }, { last: 0, h: [] }, null, [], { ...good, extra: 1 }];
  for (const k of Object.keys(good.h[0])) for (const val of [-1, 0, 5, 64, 1e7, 'x', null, [1], [99999999]]) muts.push({ last: 0, h: [{ ...good.h[0], [k]: val }] });
  for (let i = 0; i < 300; i++) muts.push({ last: 0, h: [{ ...good.h[0], p: [(i * 2654435761) % 2 ** 20 >>> 0] }] });
  for (const m of muts) assert.equal(!!v2(m), !!H.validSave(m), JSON.stringify(m));
  const b = rules.boards['valdris-v1']; assert.ok(b({ score: 3500, stats: {} })); assert.ok(!b({ score: 3600, stats: {} })); assert.ok(!b({ score: 0, stats: {} }));
});

test('two heroes meet, group, share a kill, pact and part ways', async () => {
  const h = hub(), a = await player(h, 0), b = await player(h, 2), ps = [a, b];
  const m = R.SPAWNS[9];
  a.g.place(m.x + 14, m.z); b.g.place(m.x + 14, m.z + 2);
  play(h, ps, 0.5);
  assert.equal(a.g.others.get(b.g.link.id).cls, 2);
  a.g.invite(b.g.link.id); play(h, ps, 0.4);
  assert.equal(b.g.invites.length, 1);
  b.g.joinParty(a.g.link.id); play(h, ps, 0.4);
  assert.equal(a.g.allies().length, 1); assert.equal(b.saw('partyJoin').length, 1);
  b.g.link.emote(1); assert.equal(a.saw('bark').at(-1).text, 'Group up!');
  a.g.sealPact(); play(h, ps, 0.4); assert.ok(b.g.pactOn);
  const pa = new Pilot(a.g, { quests: false, hunt: () => a.g.mobs[9] }), pb = new Pilot(b.g, { quests: false, hunt: () => b.g.mobs[9] });
  for (let i = 0; i < 300 && !b.g.counts.kills; i++) play(h, ps, 0.1, (p) => (p === a ? pa : pb).update(0.1));
  assert.ok(a.g.counts.kills >= 1 && b.g.counts.kills >= 1);
  // a late joiner sees the corpse and earns nothing for it
  const c = await player(h, 1); play(h, [...ps, c], 0.3);
  assert.equal(c.g.mobs[9].state, 'dead'); assert.equal(c.g.counts.kills, 0);
  b.net.stop(); play(h, [a, c], 0.3);
  assert.ok(!b.g.link.live); assert.equal(a.g.allies().length, 0); assert.ok(!a.g.others.has(2));
  a.net.stop(); c.net.stop(); assert.equal(h.seats.size, 0);
});

test('a mixed party fells the boss over the wire', async () => {
  const h = hub(), a = await player(h, 0, 10), b = await player(h, 1, 10), ps = [a, b];
  for (const p of ps) { p.g.hero.gear = [0, 1, 2, 3, 4].map((s) => H.makeItem(s, 3, 10, s)); p.g.refresh(); p.g.assist = true; p.g.place(R.ARENA.x + p.g.hero.cls * 3, R.ARENA.z + 26); }
  play(h, ps, 0.4); b.g.joinParty(a.g.link.id); play(h, ps, 0.4); a.g.muster(); play(h, ps, 0.4);
  assert.equal(a.g.allies().length, 3);
  const pilots = new Map(ps.map((p) => [p, new Pilot(p.g, { quests: false, hunt: () => p.g.mobs[R.BOSS] })]));
  for (let i = 0; i < 2400 && !(a.g.hero.bosses && b.g.hero.bosses); i++) play(h, ps, 0.1, (p) => pilots.get(p).update(0.1));
  assert.equal(a.g.hero.bosses, 1); assert.equal(b.g.hero.bosses, 1);
  assert.equal(a.saw('victory')[0].secs, b.saw('victory')[0].secs);
  assert.ok(a.saw('bossPhase').length === 2);
});

test('losing the connection falls back to solo with companions, then resumes', async () => {
  const h = hub(), a = await player(h, 3);
  a.g.muster(); play(h, [a], 0.5); assert.equal(a.g.allies().length, 3);
  a.c.seat.online = false; a.c.status('retrying');
  assert.ok(!a.g.link.live); assert.equal(a.g.allies().length, 3); assert.equal(a.net.status, 'connecting');
  a.c.seat.online = true; play(h, [a], 0.5);
  assert.ok(a.g.link.live); assert.equal(a.g.allies().length, 3);
  a.c.seat.o.onClose('replaced'); assert.equal(a.net.status, 'offline'); assert.ok(!a.g.link.live); assert.equal(a.net.want, false);
});

test('friends regroup after one of them pauses', async () => {
  const h = hub(), a = await player(h, 0), b = await player(h, 1), ps = [a, b];
  play(h, ps, 0.3); b.g.joinParty(a.g.link.id); play(h, ps, 0.3);
  b.net.stop(); play(h, [a], 0.3); assert.equal(a.g.allies().length, 0);
  b.net.start(b.g); await new Promise((r) => setImmediate(r)); play(h, ps, 0.5);
  assert.equal(a.g.allies().length, 1); assert.equal(b.g.allies()[0].bot, false);
  a.net.stop(); b.net.stop();
});

test('a handshake that lands after leaving is released', async () => {
  const h = hub(), g = new Game(H.newHero(0)), net = new Net();
  net.setClient(h.client()); net.start(g); net.stop();
  await new Promise((r) => setImmediate(r));
  assert.equal(h.seats.size, 0); assert.ok(!g.link.live);
});

test('packaged hub carries two sockets through one realm', async (t) => {
  const { fixture } = await import('../realtime/helpers.mjs');
  const app = await fixture(t);
  const join = async () => { const guest = await app.guest('/realtime/v1/games/bloodcraft'), s = await guest.socket(); const { view } = await s.control('live.join', { mode: MODE }); return { ...s, view, guest, id: view.members.find((m) => m.playerId === guest.playerId).seatId }; };
  const a = await join(), b = await join(), roomId = a.view.roomId, sp = R.SPAWNS[8];
  assert.equal(b.view.roomId, roomId);
  const p = packPose({ x: sp.x + 3, z: sp.z, yaw: 0, cls: 0, lvl: 5, hp: 1000, target: 8, flags: 0, look: 0, act: 0, anim: 0 }, 1);
  a.send({ t: 'room.state', roomId, seq: 1, state: { p, n: 1, q: [[R.OP.HIT, 8 << 4, 30, 0]] } });
  b.send({ t: 'room.state', roomId, seq: 1, state: { p, n: 1, q: [[R.OP.JOIN, a.id, 0, 0]] } });
  await a.control('ping'); await b.control('ping'); app.advance(150); app.advance(150);
  const snap = await b.next('room.snapshot', (m) => m.view.shared.h.length === 2 && m.view.shared.h.every((x) => x[1] > 0));
  assert.equal(snap.view.shared.m[8][2], R.mobMaxHp(sp.kind, sp.lvl) - 30);
  const saved = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 2, data: { last: 0, h: [H.encodeHero(H.newHero(0))] } } });
  assert.equal(saved.status, 200);
  for (const s of [a, b]) await s.control('room.leave', { roomId });
  assert.equal(app.hub.counts().rooms, 0);
});
