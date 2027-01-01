import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../../games/xwing/core/battle.js';
import * as N from '../../games/xwing/core/net.js';
import { Game, emptyInput } from '../../games/xwing/js/sim.js';
import { xwing } from '../../services/realtime/xwing.mjs';

globalThis.addEventListener ??= () => {};
const { Link, pose, readPose, enqueue } = await import('../../games/xwing/js/live.js');
const { OP, R, ST } = B;

// An in-memory stand-in for the hub and the SDK.
function hub() {
  const h = { now: 1000, w: N.initial(5), seats: [], n: 0 };
  const presence = () => { N.presence(h.w, h.seats.map(s => ({ seatId: s.seatId, online: true })), h.now); h.push(); };
  h.view = () => JSON.parse(JSON.stringify({ roomId: 'r', serverMs: h.now, shared: h.w, members: h.seats.map(({ seatId, playerId, name, seq, state }) => ({ seatId, playerId, name, seq, state, online: true })) }));
  h.push = () => { for (const s of h.seats) s.onView(h.view()); };
  h.client = id => ({
    playerId: id, now: () => h.now, onStatus() {},
    async joinLive(mode, o) {
      assert.equal(mode, N.MODE);
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, seq: 0, state: null }; h.seats.push(s); presence();
      return { view: h.view(),
        send(st) { st = JSON.parse(JSON.stringify(st)); assert.ok(JSON.stringify(st).length <= 256); assert.ok(N.validState(st, s.state), JSON.stringify(st)); N.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; s.seq++; return true; },
        emit(e) { assert.ok(N.validEvent(e, s.ev)); s.ev = e; for (const o of h.seats) if (o !== s) o.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    },
  });
  h.pilot = async (id, stage = 0) => { const g = new Game({ seed: 4, stage }); g.god = true; const l = new Link(); l.setClient(h.client(id)); l.attach(g); await null; await null; return { g, l }; };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 20; i++) { h.now += 50; for (const p of ps) { for (let k = 0; k < 3; k++) p.g.update(1 / 60, emptyInput()); p.l.update(0.05); } N.tick(h.w, h.now); if (i % 2) h.push(); } };
  return h;
}

test('poses round-trip and stay inside the wire limits', () => {
  const g = new Game({ seed: 1 });
  Object.assign(g.p.pos, { x: 1234.4, y: -99999, z: 50 });
  const q = Array.from({ length: R.maxCmds }, () => [OP.HIT, 4095, 600]);
  const s = pose(g, 999999, q, 999999999);
  assert.ok(N.validState(s, { n: 999999 - R.maxCmds })); assert.ok(JSON.stringify(s).length <= 256, String(JSON.stringify(s).length));
  const r = readPose(pose(g, 0, [], 0)); assert.ok(Math.abs(r.dx - g.p.f.x) < 0.02 && Math.abs(r.dz - g.p.f.z) < 0.02);
});

test('malformed states and commands are rejected', () => {
  const s = pose(new Game(), 0, [], 0);
  assert.ok(N.validState(s, null));
  for (const bad of [null, [], {}, { ...s, x: 1 }, { ...s, p: [0, 0, 0] }, { ...s, p: [1e9, 0, 0, 0, 0, 0, 0] }, { ...s, f: 64 }, { ...s, c: [99, 0, 0] }, { ...s, c: [0, 3, 0] },
    { ...s, n: 1, q: [[OP.HIT, 1, 9999]] }, { ...s, n: 1, q: [[7, 0, 0]] }, { ...s, n: 5, q: [] }, { ...s, n: 0, q: [[OP.DOWN, 0, 0]] }, { ...s, t: 1.5 }]) assert.equal(N.validState(bad, null), false, JSON.stringify(bad));
  assert.ok(!N.validEvent({ n: 1, m: 1 }, { n: 1 })); assert.ok(!N.validEvent({ n: 2, m: 1, z: 0 }, null));
});

test('queued hits merge', () => {
  const q = []; enqueue(q, [OP.HIT, 3, 12], 0); enqueue(q, [OP.HIT, 3, 12], 0); enqueue(q, [OP.HIT, 3, 12], 1);
  assert.deepEqual(q, [[0, 3, 24], [0, 3, 12]]);
});

test('alone the hub sleeps; a second pilot joins the first pilot\'s battle', async () => {
  const h = hub(), a = await h.pilot('a', 1);
  B.startStage(a.g.b, 1, 0, 5); h.run([a], 1);
  assert.equal(h.w.on, 0); assert.equal(a.g.net, null); assert.equal(a.l.status, 'live');
  const b = await h.pilot('b', 0); h.run([a, b], 6);
  assert.ok(a.g.net && b.g.net); assert.equal(b.g.n, 1); assert.equal(b.g.view.pr, 5); assert.equal(a.g.view.g, b.g.view.g);
  assert.equal(a.g.mates.size, 1); assert.ok(![...a.g.mates.values()][0].bot);
  // shared damage and credit
  const id = h.w.b.e[0][0];
  a.g.send([OP.HIT, id, 10]); h.run([a, b], 0.5);
  assert.ok(b.g.targets.get(id).hp < 1);
  b.g.send([OP.HIT, id, 300]); h.run([a, b], 0.5);
  assert.ok(!a.g.targets.has(id)); assert.equal(b.g.me[4], 1); assert.equal(a.g.me[5], 1); assert.equal(a.g.view.pr, 6);
  assert.ok(b.g.events.some(e => e.type === 'kill' && e.mine));
  b.l.torpedo(h.w.b.e[0][0]); assert.ok(a.g.missiles.length === 1);
  // the survivor carries on locally with the same progress
  b.l.leave(); h.run([a], 0.5);
  assert.equal(a.g.net, null); assert.equal(a.g.view.pr, 6); assert.equal(a.g.n, 1); assert.ok(a.g.b);
  assert.ok([...a.g.mates.values()].every(m => m.bot));
  a.l.leave();
});

test('commands from an earlier battle are ignored and damage is rate limited', () => {
  const w = N.initial(1); N.presence(w, [{ seatId: 1, online: true }], 0);
  const st = { p: [0, 0, 0, 0, 0, 0, 100], f: 0, t: 0, c: [2, 1, 0], g: 0, n: 0, q: [] };
  N.reduce(w, st, null, { seatId: 1, now: 0 });
  N.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: true }], 0);
  let now = 0; for (; now < 6000; now += 100) N.tick(w, now);
  assert.equal(w.b.st, ST.FIGHT);
  const hit = [OP.HIT, R.subBase, 600];
  N.reduce(w, { ...st, g: w.b.g + 1, n: 1, q: [hit] }, st, { seatId: 1, now }); N.tick(w, now += 200); assert.equal(w.b.s[0], 100);
  N.reduce(w, { ...st, g: w.b.g, n: 6, q: Array(6).fill(hit) }, st, { seatId: 1, now }); N.tick(w, now += 200);
  assert.ok(w.b.s[0] < 100 && w.b.s[0] > 0, 'burst is capped');
});

test('a snapshot unpacks into a running battle', () => {
  const b = B.createBattle(3, 0); const p = B.addPilot(b, 7); p.alive = true;
  for (let i = 0; i < 400; i++) B.step(b, 0.05);
  const c = B.unpack(JSON.parse(JSON.stringify(B.pack(b))));
  assert.equal(c.en.length, b.en.length); assert.equal(c.st, b.st);
  for (let i = 0; i < 100; i++) B.step(c, 0.05);
  assert.ok(c.en.every(e => Number.isFinite(e.x + e.y + e.z)));
});

test('registry validates scores and saves', () => {
  const exact = (o, ...k) => !!o && typeof o === 'object' && Object.keys(o).length === k.length && k.every(x => Object.hasOwn(o, x));
  const r = xwing(exact, (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi);
  assert.ok(r.boards[N.MODE]({ score: 100, stats: {} })); assert.ok(!r.boards[N.MODE]({ score: -1, stats: {} }));
  const save = { best: 1, cleared: 7, kills: 2, battles: 3, wins: 1 };
  assert.ok(r.slots.auto[1](save)); assert.ok(!r.slots.auto[1]({ ...save, cleared: 8 }));
  assert.equal(r.liveModes[N.MODE].shared.tick(null, 0), false);
});
