import test from 'node:test';
import assert from 'node:assert/strict';
import { autoplay, makeHost } from '../../../games/the-hangover/js/core/autoplay.js';
import { Game, tick } from '../../../games/the-hangover/js/core/game.js';
import { lines } from '../../../games/the-hangover/js/core/lines.js';
import { GAMES } from '../../../games/the-hangover/js/play/index.js';
import { P } from '../../../games/the-hangover/js/play/tuning.js';
import { MODES } from '../../../games/the-hangover/js/play/modes.js';
import { card, total, advise, countOf, Shoe } from '../../../games/the-hangover/js/play/tables.js';
import { random } from '../../../games/the-hangover/js/core/math.js';
import { inFrame, following } from '../../../games/the-hangover/js/core/subject.js';
import { cabinShot } from '../../../games/the-hangover/js/play/carcam.js';
import { inspect } from '../tools/overlay.mjs';

const L = lines(`
# a
stu (anxious): One.
phil (smug): Two.
# b
phil (calm): Three.
`);
const chapter = (place, kind, spec, setup) => ({ id: 't', lines: L, clues: [{ id: 'c1', title: 'Clue' }], scenes: [{ id: 's', title: 's', place, async run(g) {
  const road = !!g.placeDef.road;
  g.pack(['phil', 'stu'], 'start');
  if (road) g.car('car', 'classic', [3.6, 0, -40, Math.PI]); else { g.add('foe', 'thug1', g.me.at(0, 0, 3)); g.add('foe2', 'thug2', g.me.at(2, 0, 4)); }
  setup?.(g);
  g.result = await g.play(kind, typeof spec === 'function' ? spec(g) : spec);
} }] });

const CASES = [
  ['timing', 'yard', { label: 'Go' }], ['balance', 'yard', {}], ['effort', 'yard', {}],
  ['search', 'yard', { items: { a: { at: 'a', clue: 'c1' }, b: { at: 'b', hidden: true, need: 'stu' } } }],
  ['inspect', 'yard', { title: 'Receipt', spots: [{ id: 'x', label: 'Time', x: 0.2, y: 0.3, line: 'a.1' }, { id: 'y', label: 'Sum', x: 0.8, y: 0.7, clue: 'c1' }] }],
  ['deduce', 'yard', { events: [{ id: 1, text: 'Roof', time: '8pm' }, { id: 2, text: 'Dinner', time: '9pm' }, { id: 3, text: 'Craps', time: '10pm' }] }],
  ['deduce', 'yard', { rounds: [{ q: 'Who?', options: ['A', 'B'], answer: 1, right: 'a.1' }] }],
  ['bluff', 'yard', { with: 'foe', limit: 8, rounds: [{ ask: 'a.1', options: [{ line: 'a.2', heat: 0.5 }, { line: 'b.1', heat: -0.3, need: 'phil', reply: 'a' }] }] }],
  ['drive', 'highway', { car: 'car', distance: 500, traffic: 0.8, lines: 'a' }],
  ['drive', 'strip', { car: 'car', distance: 400, siren: 'on', careful: true, limit: 60 }],
  ['drive', 'outskirts', { car: 'car', distance: 400, chase: 'q' }, g => g.car('q', 'suv', [1.9, 0, -70, Math.PI])],
  ['drive', 'highway', { car: 'car', distance: 400, flee: 'q' }, g => g.car('q', 'suv', [3.6, 0, -10, Math.PI])],
  ['drive', 'lakebed', { car: 'car', to: [40, 0, -80] }, g => g.car('car', 'classic', 'car')],
  ['ride', 'highway', { car: 'car', lines: 'a', sec: 1 }],
  ['push', 'outskirts', { car: 'car', distance: 15 }],
  ['dodge', 'yard', { from: 'foe', scripted: true }], ['dodge', 'yard', { from: ['foe', 'foe2'], kind: 'zap', lives: 3 }],
  ['scuffle', 'yard', { foes: ['foe', 'foe2'] }], ['scuffle', 'yard', { foes: ['foe'], goal: 'survive', sec: 6 }], ['scuffle', 'yard', { foes: ['foe'], goal: 'escape', to: 'c' }],
  ['sneak', 'yard', { to: 'c', watchers: [{ actor: 'foe', path: ['a', 'b'] }] }],
  ['toss', 'yard', { item: 'steak', at: 'c', count: 2 }], ['catch', 'yard', { from: 'foe' }],
  ['haul', 'yard', { thing: 'cart', path: ['c', 'a'] }, g => g.thing('cart', { model: 'covered_cart', at: [0, 0, 3], solid: true })],
  ['rhythm', 'yard', { song: 'ballad', lanes: 3, lines: 'a' }],
  ['craps', 'casino', { target: 5000 }], ['blackjack', 'casino', {}], ['blackjack', 'casino', { stake: 1000, target: 3000, hands: 4 }],
  ...['pack', 'pour', 'count', 'untangle', 'pick', 'dial', 'rps'].map(kind => ['fiddle', 'yard', { kind }]),
];

test('every kind has a case', () => { for (const k of Object.keys(GAMES)) assert.ok(CASES.some(c => c[0] === k), k); });

for (const [kind, place, spec, setup] of CASES) {
  test(`${kind} ${spec.kind || spec.goal || place} is won by the autopilot with clean overlays`, async () => {
    const bad = new Set(); let n = 0;
    const r = await autoplay(chapter(place, kind, spec, setup), { limit: 300, each(g) { const s = g.ui.game; if (s?.draw && n++ % 25 === 3) for (const b of inspect(g, s)) bad.add(b); } });
    assert.equal(r.state, 'done', r.error?.stack || r.why || JSON.stringify(r.stuck));
    assert.deepEqual(r.warnings, []); assert.deepEqual([...bad], []);
    assert.ok(r.game.result.won); assert.ok(r.game.result.grade >= 0 && r.game.result.grade <= 1);
    const q = await autoplay(chapter(place, kind, spec, setup), { quick: true, limit: 60 });
    assert.equal(q.state, 'done', q.error?.stack || q.why || JSON.stringify(q.stuck));
    assert.ok(q.time < 15, `quick run took ${q.time}s`);
  });
}

test('empty specs do not crash', async () => {
  for (const k of Object.keys(GAMES)) {
    const r = await autoplay(chapter('yard', k, {}), { quick: true, limit: 60 });
    assert.equal(r.state, 'done', `${k}: ${r.error?.stack || r.why || JSON.stringify(r.stuck)}`);
  }
});

test('assist settings are honoured', async () => {
  for (const [kind, place, spec, setup] of CASES) {
    const r = await autoplay(chapter(place, kind, spec, setup), { easy: true, holdToMash: true, assist: 1, limit: 300, dt: 1 / 20 });
    assert.equal(r.state, 'done', `${kind}: ${r.error?.stack || r.why || JSON.stringify(r.stuck)}`);
  }
});

for (const id of Object.keys(MODES)) test(`mode ${id} completes`, async () => {
  const r = await autoplay(id, { limit: 400 });
  assert.equal(r.state, 'done', r.error?.stack || r.why || JSON.stringify(r.stuck));
  assert.deepEqual(r.warnings, []); assert.ok(r.stats.score > 0);
});

// ---- manual play
async function manual(kind, spec, place = 'yard', o = {}) {
  const g = new Game(makeHost(), { headless: true, quiet: true, ...o });
  await g.start(chapter(place, kind, spec)); await g.run(2); return g;
}
test('timing: inside the window scores, outside misses', async () => {
  const g = await manual('timing', { rounds: 2 }); const s = g.ui.game; await g.run(25);
  s.pos = s.at > 0.5 ? 0.02 : 0.98; s.late = 0; g.input.tap('use'); await g.run(1); assert.equal(s.miss, 1);
  await g.run(30); s.pos = s.at; g.input.tap('use'); await g.run(1); assert.equal(s.i, 1); assert.equal(s.sum, 1);
});
test('dodge: no input costs a life after the spared first swing, and strict games fail', async () => {
  const g = await manual('dodge', { from: 'foe', lives: 2, count: 6 });
  for (let i = 0; i < 60 * 20 && g.state === 'play'; i++) await g.run(1);
  assert.equal(g.state, 'failed'); assert.match(g.why, /hit/);
});
test('drive: events and lines all run, and the limit fails', async () => {
  let ran = 0;
  const r = await autoplay(chapter('highway', 'drive', { car: 'car', distance: 200, lines: 'a', events: [{ at: 0.5, run: () => { ran++; } }, { at: 1, run: () => { ran++; } }] }));
  assert.equal(ran, 2); assert.deepEqual(r.said.sort(), ['a.1', 'a.2']);
  const g = await manual('drive', { car: 'car', distance: 900, limit: 2 }, 'highway'); await g.run(150);
  assert.equal(g.state, 'failed');
});
test('drive: handling is stable at 30 and 144 steps a second', async () => {
  const out = [];
  for (const hz of [30, 144]) { const g = await manual('drive', { car: 'car', distance: 900, traffic: 0 }, 'highway'); g.input.y = 1; await g.run(hz * 3, 1 / hz); out.push(g.thing('car').pos[2]); }
  assert.ok(Math.abs(out[0] - out[1]) < 2, out.join());
});
test('drive: the chase camera keeps the car in frame and leftover talk is covered', async () => {
  for (const aspect of [1.78, 0.5]) {
    const g = await manual('drive', { car: 'car', distance: 900, traffic: 0.6 }, 'highway'); g.aspect = aspect; const car = g.thing('car');
    g.input.y = 1;
    for (let i = 0; i < 12; i++) {
      g.input.x = i % 4 < 2 ? 0.6 : -0.6; await g.run(30);
      const f = inFrame(g, car.at(0, 0.8, 0)); assert.ok(f && Math.abs(f.x) < 0.8 && Math.abs(f.y) < 0.8, JSON.stringify(f));
      assert.ok(following(g));
    }
    for (const a of g.party) for (let n = 0; n < 4; n++) { cabinShot(g, car, a, n); const f = inFrame(g, a.eye); assert.ok(f && Math.abs(f.x) < 0.9 && Math.abs(f.y) < 0.9, JSON.stringify(f)); }
  }
  let covered = false;
  const r = await autoplay(chapter('highway', 'drive', { car: 'car', distance: 600, lines: 'a', onStep: (g, s) => { s.finish = true; } }), { each: g => { if (g.line && g.cam.shotNow?.mount) covered = true; } });
  assert.equal(r.state, 'done'); assert.ok(covered);
});
test('blackjack rules', () => {
  assert.equal(total([card(0), card(12)]).t, 21); assert.equal(total([card(0), card(0), card(8)]).t, 21); assert.equal(total([card(9), card(5), card(0)]).t, 17);
  assert.equal(advise([card(9), card(6)], card(5)), 'stand'); assert.equal(advise([card(4), card(5)], card(5)), 'double'); assert.equal(advise([card(7), card(7)], card(9)), 'split');
  assert.equal(countOf(card(3)), 1); assert.equal(countOf(card(11)), -1); assert.equal(countOf(card(7)), 0);
  const s = new Shoe(random(3)); for (let i = 0; i < 500; i++) s.draw();
});
test('story blackjack always reaches the target', async () => {
  for (let seed = 1; seed < 6; seed++) { const r = await autoplay(chapter('casino', 'blackjack', {}), { seed }); assert.equal(r.game.result.cash, 82400); }
});
test('rock paper scissors can be lost on purpose', async () => {
  const r = await autoplay(chapter('yard', 'fiddle', { kind: 'rps', lose: true })); assert.equal(r.game.result.won, false);
});
test('knack reveals hidden things', async () => {
  const g = await manual('search', { items: { a: { at: 'a', hidden: true } } });
  assert.equal(g.ui.pins.length, 0); g.input.tap('clue'); await g.run(2); assert.equal(g.ui.pins.length, 1);
  await g.run(Math.ceil(P.searchPulseSec * 60) + 5); assert.equal(g.ui.pins.length, 0);
});

test('a quick tap starts a throw and the next lets go; holding and releasing works too', async () => {
  const g = await manual('toss', { at: 'c', count: 2 }); const s = g.ui.game; await g.run(5);
  g.input.tap('use'); await g.run(10); assert.ok(s.on && !s.fly && s.p > 0);
  s.p = s.at; g.input.tap('use'); await g.run(1); assert.ok(s.fly?.hit);
  await g.run(60); g.input.press('use'); await g.run(20); assert.ok(s.on && !s.fly);
  s.p = s.at; g.input.release('use'); await g.run(1); assert.ok(s.fly?.hit);
});
test('free blackjack rewards following the count', async () => {
  let won = 0;
  for (let seed = 1; seed <= 12; seed++) { const r = await autoplay(chapter('casino', 'blackjack', { stake: 10000, target: 80000, hands: 20, scripted: false, noFail: true }), { seed, dt: 0.1 }); if (r.game.result.cash >= 80000) won++; }
  assert.ok(won >= 4 && won <= 11, `won ${won} of 12`);
});
test('sitting still lets a pursuer catch you', async () => {
  const h = await autoplay(chapter('highway', 'drive', { car: 'car', distance: 900, traffic: 0, flee: 'q' }, g => g.car('q', 'suv', [3.6, 0, -10, Math.PI])), { auto: false, limit: 60 });
  assert.equal(h.state, 'failed'); assert.match(h.why, /caught up/);
});

test('the autopilot never stalls in traffic', async () => {
  for (const seed of [3, 11, 42, 99]) for (const [place, spec] of [['strip', { car: 'car', distance: 900, traffic: 0.7, siren: 'on', sidewalk: true, hazards: 4, maxSpeed: 30 }], ['outskirts', { car: 'car', distance: 700, traffic: 0.8, hazards: 5 }]]) {
    const r = await autoplay(chapter(place, 'drive', spec), { seed, limit: 120 });
    assert.equal(r.state, 'done', `${place} seed ${seed}`);
  }
});
