import test from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../../games/foundation/core/net.js';
import { OP, createConv, addSeat, command } from '../../games/foundation/core/convocation.js';
import { blank } from '../../games/foundation/core/save.js';
import { Session } from '../../games/foundation/js/session.js';
import { foundation } from '../../services/realtime/foundation.mjs';

globalThis.addEventListener ??= () => {};
const { Link } = await import('../../games/foundation/js/live.js');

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
  h.join = async (id, host = new Session({ seed: 2 })) => { const l = new Link(); host.link = l; l.setClient(h.client(id)); l.attach(host); await null; await null; return { s: host, l }; };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; for (const p of ps) { p.s.update?.(0.1); p.l.update(0.1); } N.tick(h.w, h.now); if (i % 2) h.push(); } h.push(); };
  return h;
}
const st = (o = {}) => ({ m: 0, c: 0, s: 0, r: 1, n: 0, q: [], ...o });

test('malformed states and commands are rejected', () => {
  assert.ok(N.validState(st(), null));
  for (const bad of [null, [], {}, st({ x: 1 }), st({ m: 2 }), st({ s: 999 }), st({ n: 1 }), st({ n: 1, q: [[OP.ACT, 9, 0]] }), st({ n: 1, q: [[OP.ACT, 0, 500]] }), st({ n: 7, q: Array(7).fill([1, 0, 0]) }), st({ c: 1.5 })]) assert.equal(N.validState(bad, null), false, JSON.stringify(bad));
  assert.ok(JSON.stringify(st({ c: 63, s: 180, r: 1e6, n: 1e9, q: Array(6).fill([1, 4, 179]) })).length <= 256);
  assert.ok(!N.validEvent({ n: 1, i: 1 }, { n: 1 })); assert.ok(!N.validEvent({ n: 2, i: 1, z: 0 }, null));
});

test('two Speakers share one Galaxy, earn concord and vote together', async () => {
  const h = hub(), a = await h.join('a'); h.run([a], 2);
  assert.ok(a.s.live && a.s.free); assert.equal(a.s.seats.length, 3); assert.ok(a.s.sim.year > 5);
  const b = await h.join('b'); h.run([a, b], 1);
  assert.ok(!a.s.free); assert.ok(b.s.sim.hist.length >= 1); assert.equal(a.l.peers.size, 1);
  assert.ok(a.s.send([OP.SPEED, 4, 0]));
  assert.equal(a.s.send([OP.ACT, 0, 2]), ''); h.run([a, b], 1);
  assert.ok(b.s.sim.infl[2] > 0.2); assert.ok(b.s.out.some(e => e.k === OP.ACT && !e.mine));
  assert.equal(b.s.send([OP.ACT, 1, 2]), ''); h.run([a, b], 1);
  assert.equal(a.s.concord, 1);
  a.l.ping(5); assert.ok(b.s.out.some(e => e.kind === 'ping' && e.i === 5));
  for (let i = 0; i < 30 && a.s.sim.pending < 0; i++) h.run([a, b], 1);
  assert.equal(a.s.sim.pending, 0);
  a.s.send([OP.VOTE, 0, 0]); h.run([a, b], 1); assert.equal(b.s.votes[0] >= 1, true); assert.equal(a.s.sim.pending, 0);
  b.s.send([OP.VOTE, 0, 0]); h.run([a, b], 1); assert.equal(a.s.sim.crisis, 1);
  assert.ok(a.s.out.some(e => e.k === 20));
  // losing the link carries the same history on locally
  let told = 0; a.l.onStatus = () => told++;
  const y = b.s.sim.year; b.l.leave(); assert.equal(a.l.peers.size, 0, 'a departed Speaker is forgotten'); assert.ok(told > 0); assert.ok(!b.s.live); assert.equal(b.s.sim.year, y); h.run([a, b], 2); assert.ok(b.s.sim.year > y);
  a.l.leave();
});

test('Chronicle readers send echoes without holding up the clock', async () => {
  const h = hub(), a = await h.join('a');
  const r = await h.join('r', { where: () => ({ m: 1, c: 3, s: 0 }), adopt() {}, detach() {} });
  h.run([a, r], 1); assert.ok(a.s.free);
  const before = a.s.mine.ins; r.l.push([OP.ECHO, 3, 2]); h.run([a, r], 0.5);
  assert.ok(a.s.mine.ins >= before + 5); assert.ok(a.s.out.some(e => e.k === OP.ECHO));
  // an echo made while reconnecting is delivered, and outlasts a run of routine acts
  r.l.leave(); r.l.attach(r.s); r.l.echo([OP.ECHO, 4, 1]); await null; await null; h.run([a, r], 0.5);
  assert.ok(a.s.out.some(e => e.k === OP.ECHO && e.a === 4));
  const c = createConv(1); addSeat(c, 1); addSeat(c, 2); command(c, 2, [OP.ECHO, 0, 2]);
  for (let i = 0; i < 180; i++) { c.seats[0].ins = 150; command(c, 1, [OP.ACT, i % 4, i]); }
  assert.equal(c.log.length, 10); assert.ok(c.log.some(l => l[2] === OP.ECHO));
  a.l.leave(); r.l.leave();
});

test('stale rounds are ignored, bursts are capped and ages roll over', () => {
  const w = N.initial(1); N.presence(w, [{ seatId: 1, online: true }], 0);
  let prev = null, now = 0; const put = (q, o) => { const s = st({ n: (prev?.n || 0) + q.length, q, ...o }); N.reduce(w, s, prev, { seatId: 1, now }); prev = s; };
  put([[OP.ACT, 0, 2]], { r: 9 }); assert.equal(w.g.l.length, 0);
  put([[OP.SPEED, 4, 0]]);
  for (let i = 0; i < 4000 && !w.g.over; i++) N.tick(w, now += 1000);
  assert.equal(w.g.over, 1); assert.ok(JSON.stringify(w).length < 6000);
  put([[OP.NEXT, 0, 0]]); assert.equal(w.g.rd, 2);
  N.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: true }], now);
  assert.ok(Array.isArray(w.g.s.h));
});

test('a solo session saves, resumes and undoes', () => {
  const s = new Session({ seed: 3 }); for (let i = 0; i < 50; i++) s.update(0.1);
  const ins = s.mine.ins; assert.equal(s.send([OP.ACT, 0, 2]), ''); assert.ok(s.undoable);
  assert.ok(s.undo()); assert.equal(s.mine.ins, ins);
  s.send([OP.ACT, 0, 2]); for (let i = 0; i < 70; i++) s.update(0.1); assert.ok(!s.undo(), 'undo expires');
  assert.equal(s.send([OP.FORECAST, 1, 0]), ''); s.send([OP.SPEED, 3, 0]);
  const t = new Session({ saved: JSON.parse(JSON.stringify(s.save())) }); assert.equal(t.sim.year, s.sim.year); assert.equal(t.mine.ins, s.mine.ins);
  assert.deepEqual(t.mine.fc, s.mine.fc); assert.equal(t.speed, 3); assert.equal(t.c.seats[0].acts, 1); assert.equal(t.seats[1].ins, s.seats[1].ins);
});

test('registry validates scores and saves', () => {
  const exact = (o, ...k) => !!o && typeof o === 'object' && Object.keys(o).length === k.length && k.every(x => Object.hasOwn(o, x));
  const r = foundation(exact, (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi);
  assert.ok(r.boards[N.MODE]({ score: 100, stats: {} })); assert.ok(!r.boards[N.MODE]({ score: -1, stats: {} }));
  assert.ok(r.slots.auto[1](blank())); assert.ok(!r.slots.auto[1]({ ...blank(), at: 99 }));
  assert.equal(r.liveModes[N.MODE].shared.tick(null, 0), false);
});
