import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, make, mission } from '../../games/project-hail-mary/core/missions.js';
import { autoplay, ai, turn } from '../../games/project-hail-mary/core/play/index.js';
import { LIVE, SKIP, SHIFT, CALLS, Run, award, initial, presence, tick, reduce, validState, validEvent } from '../../games/project-hail-mary/core/net.js';
import { BARKS } from '../../games/project-hail-mary/core/barks.js';

const solve = R => { for (let n = 0; n < 600 && !R.over; n++) { let moved = false; for (const r of [1 - R.s.lead, R.s.lead]) { const a = R.ai(r); if (a && R.act(r, a, n * 500)) { moved = true; break; } } if (!moved) break; } return R.over; };

test('every generated problem can be solved by a pair', () => {
  for (const k of KINDS) for (let seed = 1; seed < 12; seed++) for (const lv of [0, 1, 2]) {
    const d = make(k, seed, lv, seed % 2), { s, log } = autoplay(d, { seed, duo: 1 });
    assert.equal(s.over, 1, `${k} ${seed} ${lv}`); assert.equal(s.miss, 0, k);
    assert.equal(new Set(log.map(l => l[0])).size, 2, `${k} uses both seats`);
    for (const [, ...q] of log) assert.ok(validState({ g: 1, n: 1, r: 0, q }, null), `${k} ${q}`);
    assert.ok(JSON.stringify(s).length < 8000, k);
  }
  assert.deepEqual(JSON.stringify(mission(5, 20)), JSON.stringify(mission(5, 20)));
  assert.equal(new Set(KINDS.map((_, i) => mission(3, i).kind)).size, KINDS.length);
});

test('a lone player in either seat can finish a run with the computer', () => {
  for (const solo of [0, 1]) {
    const R = new Run(77, 0, solo);
    for (let i = 0; i < 28; i++) { assert.equal(solve(R), 1, `${R.d.kind} as ${solo}`); assert.ok(R.last >= 100); R.next(); }
    assert.equal(R.solved, 28); assert.ok(R.score > 28 * 500);
  }
  assert.ok(SHIFT > 1); assert.ok(award({ pts: 500, miss: 0 }, 1000) > award({ pts: 500, miss: 3 }, 90000));
});

test('the computer partner waits for a human guide', () => {
  for (const kind of ['listen', 'dark', 'mix']) {
    const probe = new Run(1, 0, 0); while (probe.d.kind !== kind) probe.next();
    const human = kind === 'mix' ? 0 : 1 - probe.s.lead, R = new Run(1, probe.n, human);
    for (let i = 0; i < 60; i++) { const a = R.ai(1 - human); if (!a || !R.act(1 - human, a)) break; }
    assert.equal(R.over, 0, kind);
    assert.equal(solve(R), 1, kind);
  }
});

test('commands and call-outs are validated', () => {
  const ok = { g: 1, n: 1, r: 0, q: [1, 0, 0] };
  assert.ok(validState(ok)); assert.ok(validState({ ...ok, n: 2 }, ok));
  for (const bad of [null, [], { ...ok, n: 5 }, { ...ok, r: 2 }, { ...ok, q: [1, 2] }, { ...ok, q: [100, 0, 0] }, { ...ok, q: [1, -1, 0] }, { ...ok, x: 1 }]) assert.ok(!validState(bad));
  assert.ok(validEvent({ n: 1, s: 0 })); assert.ok(!validEvent({ n: 1, s: CALLS })); assert.ok(!validEvent({ n: 1, s: 0 }, { n: 1 }));
  for (let i = 0; i < CALLS; i++) assert.ok(BARKS['say' + i] && BARKS['rsay' + i], `call ${i}`);
  for (const k of ['hello', 'good', 'bad', 'hint', 'win', 'fail', 'start']) assert.ok(BARKS[k]?.length, k);
});

function crew(seed = 9) {
  const w = initial(seed), prev = {}, n = { 1: 0, 2: 0 }, seats = [{ seatId: 1, online: true }, { seatId: 2, online: true }];
  const C = { w, now: 1000, seats, send(id, q, o = {}) { const st = { g: w.g, n: q ? ++n[id] : n[id], r: id === 1 ? 1 : 0, q: q || [0, 0, 0], ...o }; assert.ok(validState(st, prev[id])); reduce(w, st, prev[id], { seatId: id, now: C.now }); prev[id] = st; return w.ack.find(a => a[0] === id); },
    wait(ms) { for (let t = 0; t < ms; t += 200) { C.now += 200; tick(w, C.now); } }, d: () => mission(w.seed, w.i) };
  presence(w, seats.slice(0, 1), C.now); C.send(1); assert.equal(w.on, 0);
  presence(w, seats, C.now); assert.equal(w.on, 2); C.send(2); C.wait(200);
  return C;
}

test('the hub seats a crew, referees, rests and swaps seats', () => {
  const C = crew(), w = C.w;
  assert.equal(w.on, 1); assert.deepEqual(w.seats, [2, 1]);
  const r = turn(w.s, C.d())[0];
  assert.equal(C.send(w.seats[1 - r], [1, 0, 0])[2], 0);
  assert.equal(C.send(w.seats[r], ai(w.s, C.d(), r), { g: w.g + 5 })[2], 0, 'stale problem');
  for (let i = 0; i < 100 && !w.over; i++) { const t = turn(w.s, C.d())[0]; assert.equal(C.send(w.seats[t], ai(w.s, C.d(), t))[2], 1); C.now += 300; }
  assert.equal(w.over, 1); assert.equal(w.solved, 1); assert.ok(w.score > 0 && w.rest > 0);
  assert.ok(w.ev.length <= 16 && w.ev.some(e => e.e === 'win'));
  C.wait(LIVE.restMs + 400); assert.equal(w.i, 1); assert.equal(w.over, 0);
  for (let i = 1; i < LIVE.swapEvery; i++) { C.send(1, [SKIP, 0, 0]); assert.equal(w.over, 2); C.wait(LIVE.restMs + 400); }
  assert.deepEqual(w.seats, [1, 2]);
  presence(w, C.seats.slice(0, 1), C.now); assert.equal(w.on, 0); assert.equal(w.s, null);
});

test('idle partners are covered and long problems time out', () => {
  const C = crew(4), w = C.w;
  C.wait(LIVE.idleMs - 2000); assert.equal(w.s.n, 0);
  C.wait(5000); assert.ok(w.s.n > 0);
  const D = crew(4); D.now += LIVE.limitMs + 10; tick(D.w, D.now); assert.equal(D.w.over, 2);
});
