import test from 'node:test';
import assert from 'node:assert/strict';
import { R, ECHO, SHIFT, echo, shift, validEcho, validShift, validEvent, enc, block, shiftScore } from '../../games/dark-city/js/core/rules.js';
import { Game, botInput } from '../../games/dark-city/js/core/game.js';
import { shiftChapter, district } from '../../games/dark-city/js/core/shift.js';
import { lines } from '../../games/dark-city/js/story/index.js';
import { darkCity } from '../../services/realtime/dark-city.mjs';

const seats = n => Array.from({ length: n }, (_, i) => ({ seatId: i + 1, online: true }));
const E = o => ({ s: 3, i: 1, m: 0, ...enc([1, 0, 2], 1, 0), d: 0, c: 0, k: 0, o: 0, ...o });
const S = o => ({ n: 1, t: 0, ...enc([0, 0, 0], 0, 0), f: 0, g: 0, ...o });

test('wire states are strict and small', () => {
  assert.ok(validEcho(E(), null) && validShift(S(), null));
  assert.ok(!validEcho({ ...E(), z2: 1 }, null) && !validEcho(E({ a: 9 }), null) && !validEcho(E({ d: 1 }), E({ d: 2 })) && !validEcho(null, null));
  assert.ok(!validShift(S({ t: 13 }), null) && !validShift(S({ x: 1.5 }), null));
  assert.ok(validEvent({ n: 2, k: 1, x: 0, z: 0 }, { n: 1 }) && !validEvent({ n: 1, k: 1, x: 0, z: 0 }, { n: 1 }));
  const big = E({ s: 511, i: 255, m: 65535, x: -20000, y: -20000, z: -20000, r: 628, a: 7, d: 1e6, c: 1e6, k: 1e6, o: 1e6 });
  assert.ok(validEcho(big, null) && JSON.stringify(big).length < 256);
});

test('deeds fill the shared will and help is rate limited', () => {
  const w = echo.initial(); echo.presence(w, seats(2), 1000);
  echo.reduce(w, E({ d: 50 }), null, { seatId: 1, now: 1000 }); assert.equal(w.will, 0, 'first sample is a baseline');
  echo.reduce(w, E({ d: 9, k: 1 }), E(), { seatId: 1, now: 2000 }); assert.equal(w.will, 5); assert.equal(w.aids, 1);
  echo.reduce(w, E({ d: 12, k: 2 }), E({ d: 9, k: 1 }), { seatId: 1, now: 2100 }); assert.equal(w.will, 5); assert.equal(w.aids, 1);
  for (let i = 0; i < 10; i++) echo.reduce(w, E({ d: 3 }), E(), { seatId: 2, now: 3000 + i * 1000 });
  assert.equal(w.surges, 1); echo.tick(w, 40000); assert.equal(w.will, 0);
});

test('tremors need company and are answered together', () => {
  const solo = echo.initial(); echo.presence(solo, seats(1), 1000); echo.tick(solo, 1000 + R.tremorEvery); assert.ok(!solo.tremor.live);
  const w = echo.initial(); echo.presence(w, seats(3), 1000); echo.tick(w, 1000 + R.tremorEvery);
  assert.ok(w.tremor.live); assert.equal(w.tremor.need, 2);
  echo.reduce(w, E({ o: 1 }), E(), { seatId: 1, now: 200000 }); echo.reduce(w, E({ o: 1 }), E(), { seatId: 1, now: 200001 }); assert.ok(w.tremor.live);
  echo.reduce(w, E({ o: 1 }), E(), { seatId: 2, now: 200002 }); assert.ok(!w.tremor.live && w.tremor.held);
});

function hold(n) {
  const w = shift.initial(5); shift.presence(w, seats(3), 1000); let t = 1000;
  while (!w.st.includes(1)) shift.tick(w, t += 250);
  const i = w.st.indexOf(1), [x, z] = block(i), t0 = t;
  while (w.st[i] === 1 && t - t0 < 30000) { for (let s = 1; s <= n; s++) shift.reduce(w, S({ t: i + 1, ...enc([x * 0.6, 0, z * 0.6], 0, 3) }), S(), { seatId: s, now: t }); shift.tick(w, t += 250); }
  return { w, took: t - t0 };
}
test('holding together is faster than holding alone', () => {
  const one = hold(1), two = hold(2);
  assert.equal(one.w.saved, 1); assert.equal(two.w.saved, 1); assert.ok(two.took < one.took * 0.7);
  assert.ok(shiftScore(two.w, 2) > shiftScore(two.w, 3));
});

test('a neglected district falls and another night begins', () => {
  const w = shift.initial(9); shift.presence(w, seats(2), 1000); let t = 1000;
  while (w.live && t < 200000) { shift.reduce(w, S({ t: 1, ...enc([1500, 0, 1500], 0, 3) }), S(), { seatId: 1, now: t }); shift.tick(w, t += 250); }
  assert.ok(!w.won); assert.equal(w.lost, R.allow); assert.equal(w.saved, 0, 'cannot hold from afar');
  assert.ok(JSON.stringify(w).length < 2000);
  shift.tick(w, t + R.restMs); assert.ok(w.live && w.n === 2 && w.lost === 0);
});

test('Midnight Shift can be won alone', () => {
  const g = new Game({ sets: { district }, lines, voice: { dur: () => 0.5, say() {}, stop() {} }, seed: 3 });
  g.start(shiftChapter); let end;
  for (let i = 0; i < 30 * 170 && !end; i++) { g.update(1 / 30, botInput(g)); end = g.events.find(e => e.type === 'roundEnd'); g.events.length = 0; assert.ok(validShift(g.task.state(), null)); }
  assert.ok(end?.won, JSON.stringify(end)); assert.ok(end.held > 3 && end.score <= R.maxScore);
});

test('the hub registers both worlds, boards and the save slot', () => {
  const h = darkCity(o => o && Object.keys(o).length === 0);
  assert.equal(h.liveModes[ECHO].max, R.seats); assert.ok(h.liveModes[SHIFT]);
  assert.ok(h.boards[ECHO]({ score: 100, stats: {} }) && !h.boards[SHIFT]({ score: 1e9, stats: {} }));
  assert.equal(h.liveModes[ECHO].shared.tick(null, 0), false, 'faults are contained');
});
