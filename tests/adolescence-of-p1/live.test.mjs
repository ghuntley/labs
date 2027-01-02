// Shared rules for presence and the co-op map.
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, CITIES, NEAR, initial, presence, tick, reduce, validState, validEvent, blank, validSave, LIMITS, blankState, held, reachable } from '../../games/adolescence-of-p1/core/net.js';
import { Coop, LocalHub } from '../../games/adolescence-of-p1/core/coop.js';
import { pack, Link } from '../../games/adolescence-of-p1/js/live.js';
globalThis.addEventListener ??= () => {};

function room(n = 2, z = 0) {
  const w = initial(42), R = { w, now: 1000, prev: {} };
  presence(w, Array.from({ length: n }, (_, i) => ({ seatId: i + 1, online: true })), R.now);
  R.send = (id, o = {}) => {
    const s = { ...(R.prev[id] || blankState()), ...o }; assert.ok(validState(s, R.prev[id]));
    reduce(w, s, R.prev[id], { seatId: id, now: R.now }); R.prev[id] = s; return s;
  };
  R.wait = ms => { R.now += ms; tick(w, R.now); };
  R.work = (id, i, n = 80, ms = 2000) => { const p = R.prev[id]; R.wait(ms); R.send(id, { r: w.sys.r, n: i, w: (p.n === i && p.r === w.sys.r ? p.w : 0) + n }); };
  R.take = (id, i, ms) => { for (let k = 0; k < 50 && !w.sys.own[i]; k++) R.work(id, i, 80, ms); assert.ok(w.sys.own[i]); };
  for (let i = 1; i <= n; i++) { R.send(i); R.send(i, { z }); }
  return R;
}
const open = S => S.own.findIndex((_, i) => reachable(S, i));

test('state, events and saves are strictly bounded', () => {
  const s = blankState(); assert.ok(validState(s));
  for (const bad of [null, [], { ...s, x: 1 }, { ...s, z: 1001 }, { ...s, p: [0, 0] }, { ...s, p: [0.5, 0, 0] }, { ...s, f: 16 }, { ...s, n: 24 }, { ...s, l: '1' }]) assert.ok(!validState(bad));
  assert.ok(!validState(s, { ...s, l: 5 }), 'counters only rise');
  const wild = pack({ z: 5e9, p: [1e9, -1e9, NaN], f: 99, l: 5e12, r: -3, n: 77, w: 1e12, k: 1e12 });
  assert.ok(validState(wild)); assert.ok(JSON.stringify(wild).length < 256);
  assert.ok(validEvent({ n: 1, e: 3 })); assert.ok(!validEvent({ n: 1, e: 4 })); assert.ok(!validEvent({ n: 1, e: 0 }, { n: 1 }));
  assert.ok(validSave(blank())); assert.ok(validSave({ ...LIMITS })); assert.ok(!validSave({ ...blank(), ch: 38 })); assert.ok(!validSave({ ch: 1 }));
});

test('objectives charge the room and trigger one surge', () => {
  const R = room();
  R.send(1, { l: 100 }); assert.equal(R.w.charge, N.chargeCap);
  for (let i = 1; i <= 3; i++) R.send(2, { l: i * 3 });
  assert.equal(R.w.surges, 1); assert.ok(R.w.surge > R.now);
  R.send(2, { l: 20 }); assert.equal(R.w.surges, 1);
  R.now += N.surgeMs; assert.ok(tick(R.w, R.now)); assert.equal(R.w.charge, 0); assert.equal(R.w.surge, 0);
});

test('every city on the shared map can be reached', () => {
  assert.equal(CITIES.length, N.nodes);
  const seen = new Set([0]); for (const i of seen) for (const j of NEAR[i]) seen.add(j);
  assert.equal(seen.size, N.nodes);
});

test('work is shared, rate limited and only counts next to held ground', () => {
  const R = room(2, N.coopZone), S = R.w.sys;
  R.work(1, 23); assert.equal(S.work[23], 0, 'Seattle is out of reach');
  R.work(1, 1, 50); R.send(1); assert.equal(S.work[1], 50, 'repeats are free');
  R.work(2, 1, 50); assert.equal(S.work[1], 100);
  R.work(2, 3, 100000); assert.equal(S.work[3], N.burst);
  R.send(1, { r: 99, n: 4, w: 50 }); assert.equal(S.work[4], 0, 'stale rounds are ignored');
  R.take(2, 1); assert.equal(R.w.seats[1].score, 200);
});

test('purges take cities unless someone holds them', () => {
  const R = room(2, N.coopZone), S = R.w.sys;
  R.take(1, 1); R.take(2, 3); R.wait(N.purgeMs + 3000);
  assert.equal(S.purge.length, 1);
  const [i] = S.purge[0]; R.work(1, i, 90); assert.equal(S.purge.length, 0); assert.equal(S.own[i], 1); assert.equal(R.w.seats[0].score, 350);
  R.wait(N.purgeMs); const [j] = S.purge[0]; R.wait(N.warnMs); assert.equal(S.own[j], 0);
});

test('a round is won, deepens, can time out and dissolves', () => {
  const R = room(2, N.coopZone); assert.equal(R.w.sys.goal, N.goal + 2, 'the goal grows with the second player');
  while (R.w.sys.st === 0) { R.w.sys.heat = 0; R.w.sys.purge = []; R.take(1 + (held(R.w.sys) % 2), open(R.w.sys), 1200); }
  assert.equal(R.w.sys.st, 1); assert.ok(R.w.seats.every(s => s.score > 1000)); assert.equal(R.w.charge, 3);
  R.wait(N.restMs); assert.equal(R.w.sys.depth, 2); assert.equal(R.w.sys.r, 2);
  R.wait(N.roundMs); assert.equal(R.w.sys.st, 2);
  R.send(1, { z: 3 }); assert.ok(R.w.sys); R.send(2, { z: 3 }); assert.equal(R.w.sys, null);
});

test('a full room keeps the shared world small', () => {
  const R = room(N.seats, N.coopZone); assert.ok(JSON.stringify(R.w).length < 3000);
});

for (const bots of [0, 2]) test(`the offline map can be won with ${bots} helpers`, () => {
  const h = new LocalHub(3, bots), c = new Coop(blankState()), seen = [];
  for (let t = 0; t < 200 && !seen.includes('won'); t += 1 / 30) { c.step(1 / 30, c.bot()); assert.ok(validState(c.st)); h.step(1 / 30, c.st); c.sync(h.w, 1, h.now); seen.push(...c.events.splice(0).map(e => e.type)); }
  assert.ok(seen.includes('won')); assert.ok(h.w.seats.every(s => s.score > 0));
  c.rebind(blankState()); assert.equal(c.hud().count, 'Connecting');
});

test('the client link joins, tracks peers and leaves cleanly', async () => {
  const w = initial(1), got = [], sent = []; let cb, left = 0;
  const view = (peers = []) => ({ roomId: 'r', shared: structuredClone(w), members: [{ playerId: 'me', seatId: 1, online: true, state: { ...blankState(), l: 4 } }, ...peers] });
  const link = new Link({ surge: () => got.push('surge'), signal: (p, t) => got.push(t) });
  link.attach(); assert.equal(link.status, 'connecting');
  link.setClient({ playerId: 'me', onStatus() {}, joinLive: async (m, o) => { cb = o; return { view: view(), send: s => sent.push(s), emit: e => sent.push(e), leave: () => left++ }; } });
  await new Promise(r => setTimeout(r));
  assert.ok(link.live); assert.equal(sent[0].l, 4, 'resumes counters');
  link.state.z = 5; w.surges = 1;
  cb.onView(view([{ playerId: 'o', seatId: 2, online: true, name: 'Guest-77', state: { ...blankState(), z: 5 } }]));
  assert.equal(link.here()[0].name, 'Node 77'); cb.onEvent({ n: 1, e: 0 }, 2);
  assert.deepEqual(got, ['surge', 'Over here']);
  link.leave(); assert.equal(left, 1); assert.equal(link.status, 'off'); assert.equal(link.peers.size, 0);
});
