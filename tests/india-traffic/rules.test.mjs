import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../games/india-traffic/js/rules.js';
import { registry } from '../../services/realtime/registry.mjs';
import { onRoad, pushCircle } from '../../games/india-traffic/js/city.js';
import { VEHICLES } from '../../games/india-traffic/js/vehicles.js';

const { KIND, PHASE, OP, EV } = R;
const T0 = 1_800_000_000_000;
const seats = (n) => Array.from({ length: n }, (_, i) => ({ seatId: i + 1, online: true }));
const pose = (x, z, o = {}) => ({ p: [Math.round(x * 100), Math.round(z * 100), 0, 0, 0], v: 1, c: 0, h: 0, f: 0, r: 0, n: 0, o: [], ...o });

function live(kind, n = 2) {
  const w = R.initial(42, 2);
  R.presence(w, seats(n), T0);
  R.reschedule(w, T0, 1000, kind);
  assert.ok(R.tick(w, T0 + 1000));
  assert.equal(w.phase, PHASE.LIVE);
  return w;
}

test('the hub registers the shared city and nothing else', () => {
  const g = registry.get('india-traffic');
  assert.deepEqual(Object.keys(g), ['liveModes']);
  const m = g.liveModes[R.MODE];
  assert.equal(m.max, 8);
  assert.ok(m.shared.initial().idle, 'events wait for company');
});

test('poses and events are closed, bounded and fit the wire', () => {
  const { validate, validateEvent } = registry.get('india-traffic').liveModes[R.MODE];
  const ok = pose(10, -20);
  assert.ok(validate(ok, null));
  const worst = { p: [-45000, -45000, 5000, -3142, -2000], v: 15, c: 63, h: 5, f: 255, r: 1e9, n: 1e9, o: Array(4).fill([3, 999, 63]) };
  assert.ok(validate(worst, { n: 1e9 - 4 }));
  assert.ok(Buffer.byteLength(JSON.stringify(worst)) <= 256);
  assert.equal(VEHICLES.length, 16, 'every vehicle id is accepted');
  for (const bad of [null, [], 'x', {}, { ...ok, extra: 1 }, { ...ok, v: 16 }, { ...ok, h: 6 }, { ...ok, p: [0, 0, 0, 0] }, { ...ok, p: [1e6, 0, 0, 0, 0] },
    { ...ok, p: [0.5, 0, 0, 0, 0] }, { ...ok, n: 1 }, { ...ok, n: 5, o: Array(5).fill([1, 1, 1]) }, { ...ok, n: 1, o: [[9, 0, 0]] }, { ...ok, n: 1, o: [[1, 0]] }]) {
    assert.equal(validate(bad, null), false, JSON.stringify(bad));
  }
  assert.equal(validate({ ...ok, n: 2 }, { n: 3 }), false, 'op counter never runs backwards');
  const e = { k: 1, n: 1, a: 0, to: 0 };
  assert.ok(validateEvent(e));
  assert.equal(validateEvent(e, e), false);
  for (const bad of [null, { ...e, k: 6 }, { ...e, a: 64 }, { ...e, text: 'hi' }, { ...e, to: -1 }]) assert.equal(validateEvent(bad), false);
});

test('every event loop follows real roads', () => {
  R.LOOPS.forEach((L, i) => {
    for (let d = 0; d < L.len; d += 3) {
      const q = R.along(i, d);
      assert.ok(onRoad(q.x, q.z), `${L.name} leaves the road at ${q.x},${q.z}`);
      assert.equal(pushCircle(q.x, q.z, 0.5), null, `${L.name} hits something at ${q.x},${q.z}`);
    }
    for (let ev = 1; ev < 30; ev++) for (let k = 0; k < EV.mangoes; k++) {
      const m = R.mangoAt({ loop: i, seed: ev * 977, ev }, k);
      assert.ok(onRoad(m.x, m.z) && !pushCircle(m.x, m.z, 0.3));
    }
  });
});

test('the calendar sleeps for a lone driver and wakes for company', () => {
  const w = R.initial(5, 2);
  R.presence(w, seats(1), T0);
  R.reduce(w, pose(-115, 84), null, { seatId: 1, now: T0 });
  assert.equal(R.tick(w, T0 + 600000), false);
  R.presence(w, seats(2), T0 + 600000);
  assert.equal(w.idle, false);
  assert.equal(w.start, T0 + 600000 + EV.meetWaitMs);
  R.reduce(w, pose(-110, 84), null, { seatId: 2, now: T0 + 600100 });
  assert.ok(R.LOOPS[w.loop].pts.some(([x, z]) => Math.hypot(x + 112, z - 84) < 60), 'the event is held nearby');
  assert.ok(R.tick(w, w.start));
  R.presence(w, seats(1), w.start + 10);
  assert.ok(R.tick(w, w.end), 'a running event still finishes');
  assert.ok(R.tick(w, w.end));
  assert.ok(w.idle);
});

test('mangoes go to the first driver in reach, once', () => {
  const w = live(KIND.MANGO), now = T0 + 2000, m = R.mangoAt(w, 3);
  const op = [OP.GRAB, w.ev, 3];
  R.reduce(w, pose(m.x + 60, m.z, { n: 1, o: [op] }), null, { seatId: 1, now });
  assert.equal(w.prog, 0, 'too far away');
  const s = pose(m.x, m.z, { n: 2, o: [op, op] });
  R.reduce(w, s, { n: 1 }, { seatId: 1, now });
  R.reduce(w, s, s, { seatId: 1, now });
  R.reduce(w, pose(m.x, m.z, { n: 1, o: [op] }), null, { seatId: 2, now });
  assert.equal(w.prog, 1);
  assert.equal(w.taken[3], 1);
  assert.equal(R.act(w, 2, [OP.GRAB, w.ev + 1, 4], 0, 0, now), false, 'stale event');
  for (let i = 0; i < EV.mangoes; i++) { const q = R.mangoAt(w, i); R.act(w, 2, [OP.GRAB, w.ev, i], q.x, q.z, now); }
  assert.equal(w.phase, PHASE.DONE);
  assert.ok(w.won);
  assert.ok(R.payout(w, 1) > 0 && R.payout(w, 2) > R.payout(w, 1));
  assert.equal(R.payout(w, 7), 0);
});

test('the tow truck is shared, rate limited and slows as it takes hits', () => {
  const w = live(KIND.CHASE);
  let now = T0 + 3000;
  const hit = (id, n = 4) => { const q = R.chaseAt(w, now); return R.act(w, id, [OP.HIT, w.ev, n], q.x, q.z, now); };
  assert.equal(hit(1, 40), false);
  assert.ok(hit(1));
  assert.equal(hit(1), false, 'cooldown');
  assert.ok(hit(2));
  assert.ok(w.mps < EV.chaseMps);
  while (w.phase === PHASE.LIVE) { now += 500; hit(1); hit(2); }
  assert.ok(w.won);
  assert.equal(w.prog, w.goal);
  assert.equal(w.mps, 0);
});

test('sprint gates count in order and finishers place', () => {
  const w = live(KIND.RACE);
  let now = T0 + 2000;
  const gate = (id, i) => { const q = R.gateAt(w, i); return R.act(w, id, [OP.GATE, w.ev, i], q.x, q.z, now); };
  assert.equal(gate(1, 1), false);
  assert.ok(gate(1, 0)); assert.ok(gate(2, 0));
  assert.equal(gate(1, 1), false, 'impossibly fast');
  for (let i = 1; i <= EV.gates; i++) { now += 4000; assert.ok(gate(2, i)); if (i < EV.gates) assert.ok(gate(1, i)); }
  assert.equal(w.phase, PHASE.LIVE, 'stragglers get a grace period');
  assert.ok(gate(1, EV.gates));
  assert.equal(w.phase, PHASE.DONE);
  assert.deepEqual(w.board.map((b) => b.fin), [2, 1]);
  const empty = live(KIND.RACE);
  assert.ok(R.tick(empty, empty.start + EV.raceJoinMs + 1));
  assert.equal(empty.won, false);
});

test('shared state stays small through heavy churn', () => {
  const w = live(KIND.CHASE, 8);
  let now = T0 + 2000;
  for (let id = 9; id < 200; id++) {
    R.presence(w, [{ seatId: id, online: true }, { seatId: id + 1000, online: true }], now);
    const q = R.chaseAt(w, (now += 400));
    R.reduce(w, pose(q.x, q.z, { n: 1, o: [[OP.HIT, w.ev % 1000, 1]] }), null, { seatId: id, now });
    R.tick(w, now);
  }
  assert.ok(w.board.length <= 16 && w.seats.length <= 8);
  assert.ok(JSON.stringify(w).length < 3000);
});
