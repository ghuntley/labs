import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../../games/big-lebowski/js/core/tuning.js';
import { Director } from '../../games/big-lebowski/js/core/director.js';
import { prepare } from '../../games/big-lebowski/js/core/load.js';
import { playOut, pilot } from '../../games/big-lebowski/js/core/pilot.js';
import { script, allLines } from '../../games/big-lebowski/js/core/lines.js';
import { grade, Buffer, shapeStick } from '../../games/big-lebowski/js/core/sim.js';
import * as save from '../../games/big-lebowski/js/core/save.js';
import { encode } from '../../games/big-lebowski/js/core/net.js';
import { total, turn } from '../../games/big-lebowski/js/bowl/score.js';
import { bigLebowski } from '../../services/realtime/big-lebowski.mjs';

const L = { in: 1, h: 3, b: [-10, -10, 10, 10], c: [], f: [], a: { start: [0, 0, 0, 0], far: [0, 0, 6, 0], side: [2, 0, 0, 0] }, p: { road: [[0, -8], [0, 8]] } };
const LINES = `
#a
walter [calm | plain and even]: This is the set-up for the joke.
*dude [deadpan | [sighs] bone dry]: And this is the punchline.
#b
walter [angry | going on and on]: I am going to keep talking for quite a long while about this.
>dude [irritated | barging in]: Stop.
#c
+donny [innocent | overlapping]: What?
`;
const make = (run, o = {}, sc = {}) => new Director(prepare({ id: 't', n: 1, i: 0, title: 'T' }, { lines: LINES, scenes: [{ set: 't', cast: { walter: 'side' }, run, ...sc }] }), 0, L, o.hooks || {}, o);
const run = (g, sec, inp = {}, dt = 1 / 60) => { for (let i = 0; i < Math.round(sec / dt); i++) g.update(dt, typeof inp === 'function' ? inp(g) : inp); };

test('script parsing', () => {
  const b = script('#x\n~ 2\n@go\n!two me walter\n*dude/phone [wry | [laughs] dry]: Hi: there.');
  assert.deepEqual(b.x.map(e => e.k), ['beat', 'do', 'cam', 'say']);
  assert.equal(b.x[3].note, '[laughs] dry'); assert.equal(b.x[3].fx, 'phone'); assert.equal(b.x[3].how, 'cue'); assert.equal(b.x[3].text, 'Hi: there.');
  assert.throws(() => script('#x\nnobody [calm | x]: hi')); assert.throws(() => script('#x\ndude [odd | x]: hi'));
  assert.equal(allLines(script(LINES)).length, 5);
});

test('timing windows', () => {
  assert.equal(grade((T.cuePerfectMs - 5) / 1000), 2); assert.equal(grade(-(T.cuePerfectMs + 5) / 1000), 1);
  assert.equal(grade((T.cueGoodMs - 5) / 1000), 1); assert.equal(grade((T.cueGoodMs + 5) / 1000), 0);
  const b = new Buffer(200); b.press(0); assert.ok(b.take(150)); assert.ok(!b.take(160)); b.press(0); assert.ok(!b.take(250));
  assert.deepEqual(shapeStick(0.05, 0.05), [0, 0]);
});

for (const hz of [30, 60, 144]) test(`a cued line lands on the beat at ${hz} Hz`, () => {
  let out; const g = make(function* (g) { out = yield g.talk('a'); yield 5; }).start(), dt = 1 / hz;
  while (!g.cueS) g.update(dt, {});
  while (g.cueS.t < g.cueS.at - dt) g.update(dt, {});
  g.update(dt, { press: true }); run(g, 6, {}, dt);
  assert.deepEqual(out, [2]); assert.ok(g.mellow > T.mellowStart);
});

test('an early or absent press misses but the story goes on', () => {
  for (const early of [true, false]) {
    let out; const g = make(function* (g) { out = yield g.talk('a'); yield 5; }).start();
    while (!g.cueS) g.update(1 / 60, {});
    if (early) { run(g, 0.2); g.update(1 / 60, { press: true }); }
    run(g, 8); assert.deepEqual(out, [0]);
  }
});

test('cutting in', () => {
  let out; const g = make(function* (g) { out = yield g.talk('b'); yield 5; }).start();
  while (g.cueS.t < g.cueS.at) g.update(1 / 60, {});
  g.update(1 / 60, { press: true }); assert.equal(g.dlg.line.who, 'dude'); run(g, 4); assert.deepEqual(out, [2]);
});

test('choices are remembered across a resume', () => {
  const seen = [];
  const body = function* (g) { seen.push(yield g.choose([{ text: 'one' }, { text: 'two' }])); g.mark('m'); yield 1; };
  const g = make(body).start(); run(g, 0.5); g.update(1 / 60, { pick: 1 });
  assert.equal(g.markAt, 0);
  make(body, g.resume()).start(); assert.deepEqual(seen, [1, 1]);
});

test('resuming restores where people and things ended up', () => {
  const body = function* (g) { const w = g.a('walter'); w.walk('far'); const p = g.prop('p', 'ball', 'start'); p.move('side', { sec: 2 }); yield g.talk('a'); yield g.go('far'); g.tag('x'); g.mark(); yield 10; };
  const g = make(body, { until: 0 }).start();
  assert.ok(Math.abs(g.a('walter').z - 6) < 0.2); assert.ok(Math.abs(g.p('p').x - 2) < 0.01); assert.ok(g.tags.has('x')); assert.ok(g.me.z > 5); assert.equal(g.score, 0);
});

test('every built-in game can be finished', () => {
  const games = { timing: g => g.timing({ n: 3 }), rhythm: g => g.rhythm({ n: 6, lanes: 3 }), charge: g => g.charge({ n: 2 }), balance: g => g.balance({ sec: 3 }), mash: g => g.mash({}),
    dodge: g => g.dodge({ n: 4 }), abide: g => g.abide({ say: 'b' }), mix: g => g.mix({}), scrub: g => g.scrub({}), press: g => g.press('Go'),
    drive: g => { g.prop('car', 'torino', [0, -8]); return g.drive({ car: 'car', max: 8 }); }, bowl: g => g.bowl({ frames: 3 }),
    explore: g => g.explore([{ at: 'far', label: 'a' }, { at: '$walter', label: 'b' }]), read: g => g.read('T', 'x'), card: g => g.card('T') };
  for (const k in games) { const g = playOut(make(function* (g) { yield games[k](g); }), { limit: 200 }); assert.equal(g.mode, 'end', k); }
});

test('strict games fail and can be retried', () => {
  const g = make(function* (g) { g.mark(); yield g.timing({ fails: 1 }); }).start();
  run(g, 0.35); g.update(1 / 60, { press: true }); assert.equal(g.mode, 'fail'); assert.equal(g.resume().until, 0);
});

test('saves and wire state satisfy the server', () => {
  const integer = (n, a, b = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= a && n <= b;
  const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
  const R = bigLebowski(exact, integer), ok = R.slots.auto[1];
  for (const d of [save.blank(), save.mark(save.blank(), 5, 2, 3), save.record(save.blank(), 22, 99999, 4), save.recordLeague(save.blank(), 250)]) { assert.ok(save.validSave(d)); assert.ok(ok(d)); }
  assert.ok(!ok({ ...save.blank(), x: 1 }));
  const M = R.liveModes['abiding-v1'], g = make(function* () { yield 9; }).start(); g.me.b.ry = -2;
  const s0 = encode(g, { d: 0, c: 0, k: 0, o: 0 }), s1 = encode(g, { d: 1, c: 0, k: 1, o: 0 });
  assert.ok(M.validate(s0, null) && M.validate(s1, s0) && !M.validate(s0, s1)); assert.ok(JSON.stringify(s1).length < 256);
  const w = M.shared.initial(1); M.shared.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: true }], 1000);
  M.shared.reduce(w, s1, s0, { seatId: 1, now: 2000 }); assert.equal(w.rounds, 1);
  assert.ok(M.shared.tick(w, 100000)); assert.ok(w.toast.live);
});

test('ten-pin scoring', () => {
  assert.equal(total(Array(12).fill(10)), 300); assert.equal(total(Array(21).fill(5)), 150); assert.equal(total(Array(20).fill(0)), 0);
  assert.ok(turn(Array(12).fill(10)).done); assert.equal(turn([7]).standing, 3);
});
