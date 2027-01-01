import test from 'node:test';
import assert from 'node:assert/strict';
import { T, gravity, launch } from '../../games/farty-bird/js/tuning.js';
import { World, makeBird } from '../../games/farty-bird/js/sim.js';
import { Course, xAt, speedAt } from '../../games/farty-bird/js/course.js';
import { Bot } from '../../games/farty-bird/js/bot.js';

const solo = (seed = 1) => { const w = new World({ seed }); return [w, w.add(makeBird())]; };
const run = (w, sec, fn) => { for (let i = 0; i < Math.round(sec / T.stepSec); i++) { fn?.(); w.step(); } };
const types = w => w.events.map(e => e.type);
// An empty sky for measuring pure movement.
const empty = () => { const [w, b] = solo(); w.course.gates.length = 0; w.course.items.length = 0; w.course.pests.length = 0; w.course.length = 0; return [w, b]; };

test('a toot lifts exactly hopHeightU in hopApexSec, on the same step as the press', () => {
  const [w, b] = empty();
  const y0 = b.y;
  w.press(b); w.release(b);
  assert.equal(b.vy, -launch());
  assert.deepEqual(types(w), ['toot']);
  let top = y0, at = 0;
  run(w, 0.5, () => { if (b.y < top) { top = b.y; at = w.t; } });
  assert.ok(Math.abs(y0 - top - T.hopHeightU) < 4, `rose ${y0 - top}`);
  assert.ok(Math.abs(at - T.hopApexSec) < 0.03);
  assert.ok(gravity() > 0);
});

test('same inputs give the same flight at any frame grouping', () => {
  const fly = fps => {
    const [w, b] = solo(42); let acc = 0, n = 0;
    for (let f = 0; f < fps * 6; f++) {
      acc += 1 / fps;
      while (acc >= T.stepSec - 1e-9) { if (n % 62 === 0) { w.press(b); w.release(b); } w.step(); acc -= T.stepSec; n++; }
    }
    return [n, b.x, b.y, b.score];
  };
  assert.deepEqual(fly(30), fly(60));
  assert.deepEqual(fly(60), fly(144));
});

test('courses are deterministic and distance only grows', () => {
  const a = new Course(99), b = new Course(99), c = new Course(100);
  for (const k of [a, b, c]) k.ensure(20000);
  assert.deepEqual(a.gates, b.gates);
  assert.notDeepEqual(a.gates.map(g => g.cy), c.gates.map(g => g.cy));
  for (let t = 0; t < 200; t += 7) assert.ok(Math.abs((xAt(t + 0.001) - xAt(t)) / 0.001 - speedAt(t)) < 0.5);
});

test('every opening is inside the sky and passable without gas', () => {
  for (let s = 1; s <= 60; s++) for (const battle of [false, true]) {
    const c = new Course(s, { battle }); c.ensure(40000);
    c.gates.forEach((g, i) => {
      assert.ok(g.top - g.amp >= 40 && g.bottom + g.amp <= T.skyU - 40, `gate ${i} out of range`);
      assert.ok(g.freeBottom - g.freeTop >= 2 * T.hurtRadiusU + T.hopHeightU + 25, `${g.kind} too tight`);
      if (i) assert.ok(g.x > c.gates[i - 1].x + c.gates[i - 1].w + 150);
    });
  }
});

test('an autopilot that never rips survives two minutes on many seeds', () => {
  for (let s = 1; s <= 12; s++) {
    const [w, b] = solo(s), bot = new Bot(w, b, { greed: 0, seed: s });
    while (b.alive && w.t < 120) { bot.update(); w.step(); w.events.length = 0; }
    assert.ok(b.alive, `seed ${s} died at gate ${b.gates} (${b.cause})`);
  }
});

test('holding past ripDelaySec lights a rip; a shorter hold does not', () => {
  let [w, b] = empty();
  w.press(b); run(w, T.ripDelaySec - 0.03); w.release(b); run(w, 0.1);
  assert.equal(b.stats.rips, 0);
  [w, b] = empty();
  w.press(b); run(w, T.ripDelaySec + 0.03);
  assert.ok(b.ripping);
  w.release(b);
  assert.ok(b.ripping, 'a lit rip commits for ripMinSec');
  run(w, T.ripMinSec);
  assert.ok(!b.ripping);
  assert.ok(b.gas < 5);
});

test('ripping without a full pip is refused once, audibly', () => {
  const [w, b] = empty(); b.gas = T.ripMinGas - 1;
  w.press(b); run(w, 0.5);
  assert.equal(types(w).filter(t => t === 'empty').length, 1);
  assert.ok(!b.ripping);
});

test('alternate rip controls: double tap and second key', () => {
  let [w, b] = empty(); b.ripMode = 'double';
  w.press(b); w.release(b); run(w, T.doubleTapSec + 0.05); w.press(b); w.release(b);
  assert.ok(!b.ripping);
  run(w, 0.1); w.press(b); w.release(b);
  assert.ok(b.ripping);
  run(w, T.autoRipSec + 0.05);
  assert.ok(!b.ripping);
  [w, b] = empty(); b.ripMode = 'key';
  w.press(b); run(w, 0.4);
  assert.ok(!b.ripping);
  assert.ok(w.burst(b));
});

test('input buffer: honoured just inside the window, dropped outside, cleared on pause', () => {
  const duel = () => { const w = new World({ seed: 3, battle: true }); const b = w.add(makeBird()); w.crash(b, 'top'); return [w, b]; };
  let [w, b] = duel();
  run(w, T.respawnSec - T.tootBufferSec / 2); w.press(b); w.release(b); run(w, 0.2);
  assert.equal(b.toots, 1);
  [w, b] = duel();
  run(w, T.respawnSec - T.tootBufferSec * 2); w.press(b); w.release(b); run(w, 0.4);
  assert.equal(b.toots, 0);
  [w, b] = duel();
  run(w, T.respawnSec - 0.05); w.press(b); w.clearInput(b); run(w, 0.4);
  assert.equal(b.toots, 0); assert.ok(!b.ripping);
});

function atGate(kind, seed = 1) {
  const [w, b] = solo(seed);
  w.course.ensure(30000);
  const g = w.course.gates.find(g => g.kind === kind);
  return [w, b, g];
}
function placeBefore(w, b, g, y, lead = 60) {
  w.t = g.t; while (xAt(w.t) > g.x - lead) w.t -= T.stepSec;
  w.place(b); b.y = y; b.vy = 0; w.course.pests.length = 0;
}

test('a rip smashes a barricade; flying into one without ripping ends the flight', () => {
  let [w, b, g] = atGate('plug');
  const mid = (g.plug.y0 + g.plug.y1) / 2;
  placeBefore(w, b, g, mid, 150); b.gas = 99; w.burst(b); run(w, 0.7);
  assert.ok(b.alive && b.smashed.has(g.i));
  [w, b, g] = atGate('plug');
  placeBefore(w, b, g, mid, 30); run(w, 0.2);
  assert.equal(b.cause, 'plug');
});

test('gas near a candle sets it off', () => {
  const [w, b, g] = atGate('fuse');
  placeBefore(w, b, g, g.fuse.y - 50, -20);
  w.press(b); w.release(b);
  assert.ok(types(w).includes('boom'));
});

test('clipping a lip by a few units nudges; a square hit is fatal; fizz forgives one', () => {
  let [w, b, g] = atGate('plain');
  placeBefore(w, b, g, g.bottom - T.hurtRadiusU + T.cornerNudgeU - 4, -30); w.step();
  assert.ok(b.alive); assert.ok(types(w).includes('nudge'));
  [w, b, g] = atGate('plain');
  placeBefore(w, b, g, g.bottom + 30, 30); run(w, 0.2);
  assert.equal(b.cause, 'bottom');
  [w, b, g] = atGate('plain');
  b.shield = true; placeBefore(w, b, g, g.bottom + 30, 30); run(w, 0.2);
  assert.ok(b.alive && !b.shield && b.mercy > 0);
});

test('chilli wrecks pillars and hands back control with mercy', () => {
  const [w, b, g] = atGate('plain');
  w.take(b, { kind: 'chili', x: 0, y: 0 });
  placeBefore(w, b, g, g.bottom + 40, 30); run(w, 0.2);
  assert.ok(b.alive && b.wrecked.has(g.i));
  const [w2, b2] = empty();
  w2.take(b2, { kind: 'chili', x: 0, y: 0 });
  run(w2, T.infernoSec + 0.02);
  assert.ok(types(w2).includes('infernoWarn') && types(w2).includes('infernoEnd'));
  assert.ok(b2.alive && b2.mercy > 0);
});

test('style builds a multiplier up to the cap and idling loses it', () => {
  const [w, b] = solo();
  for (let i = 0; i < 100; i++) w.award(b, 1, true);
  assert.equal(b.mult, T.maxMult);
  w.course.ensure(5000);
  for (let i = 0; i <= T.streakGraceGates; i++) w.pass(b, w.course.gates[i]);
  assert.equal(b.mult, 1);
});

test('air fresheners cost gas and streak but never the flight', () => {
  const [w, b] = empty();
  w.course.pests.push({ id: 0, x: 60, y: b.y, phase: 0, amp: 0 });
  b.gas = 80; for (let i = 0; i < 8; i++) w.award(b, 1, true);
  run(w, 0.25, () => { b.y = 300; b.vy = 0; });
  assert.ok(b.alive); assert.equal(b.mult, 1); assert.equal(b.gas, 80 - T.freshenGasLoss);
});
