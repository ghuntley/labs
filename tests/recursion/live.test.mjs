// Shared rules for resonance and the co-op case.
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, initial, presence, tick, reduce, validState, validEvent, blank, blankState, validSave, merge, known, compared, LIMITS } from '../../games/recursion/core/net.js';
import { Case, LocalHub, ROOMS, NAMES, TRAITS, SITES, describe } from '../../games/recursion/core/case.js';
import { layout } from '../../games/recursion/core/layouts.js';
import { free } from '../../games/recursion/core/nav.js';
import { T } from '../../games/recursion/core/tuning.js';
import { pack } from '../../games/recursion/js/live.js';
globalThis.addEventListener ??= () => {};

function room(n = 2, seed = 42) {
  const w = initial(seed), R = { w, now: 1000, prev: {}, s: {} };
  presence(w, Array.from({ length: n }, (_, i) => ({ seatId: i + 1, online: true })), R.now);
  R.send = (id, o = {}) => { const s = { ...(R.s[id] || blankState()), ...o }; assert.ok(validState(s, R.prev[id])); reduce(w, s, R.prev[id], { seatId: id, now: R.now }); R.s[id] = R.prev[id] = s; return s; };
  R.wait = ms => { R.now += ms; return tick(w, R.now); };
  for (let i = 1; i <= n; i++) R.send(i);
  return R;
}
const join = R => { for (const s of R.w.seats) R.send(s.id, { z: N.caseZone }); for (const s of R.w.seats) R.send(s.id, { r: R.w.kase.r }); return R.w.kase; };

test('state and events are strictly checked', () => {
  const s = blankState(); assert.ok(validState(s));
  for (const bad of [null, [], { ...s, x: 1 }, { ...s, z: 1001 }, { ...s, p: [0, 0] }, { ...s, p: [0.5, 0, 0] }, { ...s, f: 2 }, { ...s, o: 65536 }, { ...s, a: 5 }, { ...s, l: -1 }]) assert.ok(!validState(bad));
  assert.ok(!validState({ ...s, l: 1 }, { ...s, l: 2 }));
  assert.ok(validEvent({ n: 1, e: 3 })); assert.ok(!validEvent({ n: 1, e: 4 })); assert.ok(!validEvent({ n: 1, e: 0 }, { n: 1, e: 0 }));
  assert.ok(validState(pack({ z: 5000, p: [1e9, NaN, -3.7], f: 3, l: 2.2, r: -1, o: 1e9, a: 9 })));
});

test('objectives anywhere build resonance, capped per update', () => {
  const R = room(); R.send(1, { l: 1000 }); assert.equal(R.w.link, N.linkCap);
  for (let i = 1; i <= 4; i++) R.send(2, { l: i * 3 });
  assert.equal(R.w.surges, 1); assert.ok(R.w.surge > R.now);
  assert.ok(R.wait(N.surgeMs)); assert.equal(R.w.link, 0);
});

test('every case has one culprit that only all three differences identify', () => {
  for (let seed = 1; seed < 200; seed++) {
    const K = join(room(1, seed * 7919)), truth = K.sus[K.who];
    K.sus.forEach((s, i) => assert.equal(s.filter((v, k) => v === truth[k]).length, i === K.who ? 3 : 2));
    assert.deepEqual(K.ev.map(e => e[2]).filter(k => k >= 0).sort(), [0, 1, 2]);
    K.ev.forEach((e, i) => assert.equal(describe(K, i, 0) !== describe(K, i, 1), e[2] >= 0));
    assert.equal(new Set(K.names).size, N.suspects);
  }
  assert.equal(ROOMS.length, N.rooms); assert.equal(NAMES.length, N.names); assert.equal(SITES.length, N.sites); assert.equal(TRAITS.length, N.diffs);
  for (const r of ROOMS) for (const [x, z] of [r.start, ...r.sites]) assert.ok(free(layout(r.set), x, z, 0.2), `${r.set} ${x},${z}`);
});

test('investigators split across timelines and share what they find', () => {
  const R = room(), K = join(R);
  assert.deepEqual(R.w.seats.map(s => s.side).sort(), [0, 1]);
  const i = K.ev.findIndex(e => e[2] >= 0);
  R.send(1, { o: (1 << (i * 2)) | (1 << (((i + 1) % 8) * 2)) }); assert.equal(R.w.seats[0].found, 1, 'one find at a time');
  R.send(2, { o: 1 << (i * 2 + 1) }); assert.ok(compared(K, i)); assert.equal(known(K)[K.ev[i][2]], K.sus[K.who][K.ev[i][2]]);
  assert.equal(R.w.seats[1].score, 200);
  const end = K.end, wrong = (K.who + 1) % 4;
  R.send(1, { a: wrong + 1 }); assert.equal(K.end, end - N.penaltyMs);
  R.send(2, { a: wrong + 1 }); assert.equal(K.end, end - N.penaltyMs, 'penalised once');
  R.send(2, { a: K.who + 1 }); assert.equal(K.st, 1); assert.ok(R.w.seats.every(s => s.score >= 250));
  R.wait(N.restMs); assert.equal(R.w.kase.level, 2); assert.notEqual(R.w.kase.room, K.room);
  R.send(1, { a: R.w.kase.who + 1 }); assert.equal(R.w.kase.st, 0, 'stale round ignored');
  R.wait(N.caseMs); assert.equal(R.w.kase.st, 2);
  R.send(1, { z: 0 }); R.send(2, { z: 0 }); assert.equal(R.w.kase, null);
});

test('a lone investigator solves cases with Gwen in every room', () => {
  const rooms = new Set();
  for (let seed = 1; seed < 40 && rooms.size < 4; seed++) {
    let now = 0; const h = new LocalHub(seed * 104729, now), c = new Case({ auto: true }); h.send(blankState(), now);
    let over = null;
    for (let i = 0; i < 60 * 160 && !over; i++) { now += 1000 / 60; c.sync(h.send(pack(c.state), Math.floor(now)), 1, now); c.update(T.stepSec, {}); over = c.drain().find(e => e.type === 'over'); }
    assert.ok(over?.won, `seed ${seed} in ${c.room.set}`); rooms.add(c.room.set);
  }
  assert.equal(rooms.size, 4);
});

test('crossing timelines has a cooldown', () => {
  const h = new LocalHub(5, 0), c = new Case(); h.send(blankState(), 0); c.sync(h.send(c.state, 0), 1, 0);
  c.update(0.01, { echo: true }); assert.equal(c.side, 1); c.update(0.01, { echo: true }); assert.equal(c.side, 1);
  c.update(N.crossMs / 1000, {}); c.update(0.01, { echo: true }); assert.equal(c.side, 0);
});

test('saves are bounded and merge sensibly', () => {
  const a = { ...blank(), ch: 3, done: 3, best: 900, at: 10 }, b = { ...blank(), ch: 7, sc: 1, done: 64, best: 500, at: 20 };
  assert.ok(validSave(a)); assert.ok(!validSave({ ...a, ch: LIMITS.ch + 1 })); assert.ok(!validSave({ ...a, extra: 1 })); assert.ok(!validSave({ ch: 1 }));
  assert.deepEqual(merge(a, b), { ...b, done: 67, best: 900 }); assert.deepEqual(merge(b, a), merge(a, b));
});
