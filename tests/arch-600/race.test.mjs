import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { race, tick, pose, STEP, ROPE_BARS, ROPE_DROP, isRoped, laneX, timing, exposure, height, zAt, slope, input, result, clock } from '../../games/arch-600/js/race.js';
import { PerspectiveCamera } from '../../games/arch-600/vendor/three.module.min.js';
import { View } from '../../games/arch-600/js/view.js';
import { ropeAnchor } from '../../games/arch-600/js/bridge.js';
import { packet } from '../../games/arch-600/js/live.js';
import { registry } from '../../services/realtime/registry.mjs';
import { director } from '../../games/arch-600/js/trailer.js';
const rules = registry.get('arch-600');
const { validate } = rules.liveModes['crossing-v2'];
const advance = (r, s) => { for (let n = 0; n < Math.round(s / STEP); n++) tick(r); };
function waitFor(r, test) {
  for (let i = 0; i < 3 / STEP && !test(r); i++) tick(r);
  assert.ok(test(r), `bar ${r.bar}: ${r.fall?.reason ?? 'missed timing window'}`);
}
const ready = r => timing(r).ready;
const center = r => {
  const { pos, low, high, ready } = timing(r);
  return ready && pos >= (low + high) / 2;
};
function swing(r) {
  waitFor(r, center); input(r, r.next);
  assert.ok(r.move && !ready(r));
  waitFor(r, s => !s.move);
  assert.equal(r.fall, null);
}

test('the climb guide matches the rope boundary and scripts bypass Rocket Loader', () => {
  const html = readFileSync(new URL('../../games/arch-600/index.html', import.meta.url), 'utf8');
  assert.ok(html.includes(`Bars 0–${ROPE_BARS}`) && html.includes(`Bars ${ROPE_BARS + 1}–600`));
  assert.doesNotMatch(html, /<script\b(?![^>]*data-cfasync="false")/i);
});

test('one continuous arch rises from Bar 0 to the exposed 300th rung and descends to 600', () => {
  assert.equal(race().bar, 0);
  assert.equal(height(300), 216);
  assert.equal(exposure(300), 1);
  assert.equal(slope(300), 0);
  for (let b = 1; b <= 600; b++) {
    assert.ok(zAt(b) < zAt(b - 1));
    assert.equal(height(b) > height(b - 1), b <= 300);
    assert.equal(Math.sign(slope(b)), Math.sign(300 - b));
  }
});

test('hot joins share a gust; wind acts on angular momentum and tempo varies by span', () => {
  const a = race(), b = race(), foot = race(), calm = race();
  a.bar = b.bar = calm.bar = 300; b.time = 170;
  tick(a, 5); tick(b, 5); tick(foot, 5); tick(calm, 0);
  assert.equal(a.wind, b.wind); assert.equal(a.omega, b.omega);
  assert.notEqual(a.omega, calm.omega);
  assert.ok(Math.abs(a.wind) > 8 * Math.abs(foot.wind));
  const beats = [0, 540, 546].map(bar => {
    const r = { ...race(), bar }; waitFor(r, ready); return r.time;
  });
  assert.ok(beats[0] > beats[1] && beats[0] > beats[2]);
  assert.notEqual(beats[1], beats[2]);
});

test('no burn before departure; one timed tap auto-grabs each bar and switches hands', () => {
  const r = race(); advance(r, 46);
  assert.deepEqual(r.grip, [100, 100]); assert.equal(r.elapsed, 0);
  swing(r); assert.equal(r.bar, 1); assert.equal(r.next, 1);
  swing(r); assert.equal(r.bar, 2); assert.equal(r.next, 0);
  assert.deepEqual(r.events, ['launch', 'perfect', 'grab', 'launch', 'perfect', 'grab']);
  assert.equal(r.combo, 2); assert.ok(r.omega > 0 && r.tape.every(n => n < 100));
  advance(r, 3); assert.equal(r.combo, 0);
});

test('the first 60 bars support a steady, unchalked rhythm even at the edge of gold', () => {
  const r = race(), milestones = [];
  let last = 0;
  for (let bar = 1; bar <= 60; bar++) {
    waitFor(r, ready);
    assert.ok(!timing(r).perfect && r.time - last < .7 && Math.abs(r.wind) < .1);
    last = r.time;
    input(r, r.next);
    waitFor(r, s => !s.move);
    assert.equal(r.bar, bar); assert.equal(r.combo, bar);
    if (r.events.includes('streak')) milestones.push(bar);
    r.events.length = 0;
  }
  assert.deepEqual(milestones, [5, 10, 25, 50]);
  assert.ok(Math.min(...r.grip) > 25);
});

test('both bands tighten smoothly, with a readable opening and a tight finish', () => {
  let width = .231;
  for (let bar = 0; bar < 600; bar++) {
    const { low, high, sweetLow, sweetHigh } = timing({ ...race(), bar });
    assert.ok(low < sweetLow && sweetLow < sweetHigh && sweetHigh < high);
    assert.ok(Math.abs(sweetLow + sweetHigh - low - high) < 1e-10);
    assert.ok(high - low < width && width - (high - low) < .002);
    width = high - low;
    if (bar <= 100) assert.ok(width > .20);
  }
  assert.ok(width <= .105);
});

test('the gold release window narrows in real time and late taps plunge', () => {
  function windowAt(bar) {
    const r = { ...race(), bar };
    waitFor(r, ready);
    const start = r.time;
    waitFor(r, s => !ready(s));
    input(r, 0); assert.equal(r.fall.reason, 'Late release');
    return r.time - start;
  }
  const early = windowAt(0), late = windowAt(590);
  assert.ok(early >= .19 && early < .26);
  assert.ok(late < .11 && late > .05);
});

test('pressing early, at the peak, on the return, or without momentum always drops', () => {
  for (const [angle, omega] of [[-.2, 2], [.065, 2.1], [.535, 2], [.79, 0], [.3, -2], [.3, .4]]) {
    for (const pump of [false, true]) {
      const r = { ...race(), angle, omega };
      if (pump) input(r, 'pump');
      assert.equal(r.omega, omega); assert.ok(!timing(r).ready && !timing(r).perfect);
      input(r, pump ? 'release' : 0);
      assert.ok(r.fall && !r.move && !r.pump);
      advance(r, .4); assert.ok(pose(r).drop > 0);
      if (omega < 0) assert.ok(pose(r).drift < 0);
    }
  }
});

test('the mint center gives a faster arc, carry, grip and chain time without requiring a perfect', () => {
  function catchAt(angle, perfect) {
    const r = { ...race(), angle, omega: 2 };
    assert.ok(ready(r)); assert.equal(timing(r).perfect, perfect);
    input(r, 0);
    assert.equal(r.move.perfect, perfect); assert.equal(timing(r).perfect, false);
    waitFor(r, s => !s.move);
    assert.equal(r.bar, 1); assert.equal(r.fall, null);
    assert.deepEqual(r.events, perfect ? ['launch', 'perfect', 'grab'] : ['launch', 'grab']);
    return r;
  }
  const good = catchAt(.22, false), perfect = catchAt(.30, true);
  catchAt(.13, false); catchAt(.47, false);
  assert.ok(perfect.time < good.time && perfect.omega > good.omega);
  assert.ok(perfect.grip[0] > good.grip[0] && perfect.grip[0] < 100);
  advance(good, 2); advance(perfect, 2);
  assert.equal(good.combo, 0); assert.equal(perfect.combo, 1);
});

test('a launch over 13 cm short of centre can still catch, but not one beyond reach', () => {
  const close = { ...race(), angle: .22, omega: 1.05 };
  input(close, 0);
  const m = close.move;
  assert.ok(m.target - (m.start + m.speed * m.duration) > .13);
  advance(close, .7);
  assert.equal(close.bar, 1); assert.equal(close.fall, null);
  const short = { ...race(), angle: .15, omega: 1.01 };
  input(short, 0); assert.ok(short.move);
  advance(short, .7);
  assert.equal(short.fall.reason, 'Fell short'); assert.ok(short.fall.drop > 0);
  assert.equal(short.bar, 0); assert.deepEqual(short.events, ['launch', 'slip']);
});

test('airborne taps on either hand and other inputs neither interrupt nor queue a move', () => {
  const r = race(); waitFor(r, center); input(r, 0);
  const clean = structuredClone(r);
  for (let i = 0; i < 1 / STEP && r.move; i++) {
    assert.equal(ready(r), false);
    for (const action of [0, 1, 'pump', 'release', 'chalk']) input(r, action);
    tick(r); tick(clean);
  }
  assert.deepEqual(r, clean); assert.equal(r.bar, 1);
  input(r, 0); assert.equal(r.fall.reason, 'Wrong hand');
});

test('a step spanning the entire catch envelope latches once, even on a triple', () => {
  for (const [count, angle] of [[1, .3], [2, .25], [3, .35]]) {
    const r = { ...race(), angle, omega: 2.5 };
    if (count > 1) input(r, 'pump');
    input(r, count > 1 ? 'release' : 0);
    const m = r.move;
    assert.equal(m.count, count); assert.ok(m.x < m.target - m.radius);
    m.speed = (m.target + m.radius + .1 - m.x) / STEP;
    tick(r);
    assert.ok(m.x > m.target + m.radius);
    assert.equal(r.bar, count); assert.equal(r.next, 1);
    assert.ok(!r.move && !r.fall && validate(packet(pose(r))));
    assert.equal(r.events.filter(e => e === 'grab').length, 1);
    waitFor(r, ready); // The next swing still passes through gold.
  }
});

test('forward velocity determines arrival and dynos auto-grab the farthest reachable target', () => {
  const flight = omega => {
    const r = { ...race(), angle: .3, omega };
    input(r, 0); waitFor(r, s => s.bar === 1); return r.time;
  };
  assert.ok(flight(2.6) < flight(1.8));
  for (const count of [2, 3]) {
    const r = race(); input(r, 'pump'); waitFor(r, s => ready(s) && timing(s).count === count);
    input(r, 'release'); assert.equal(r.move.count, count);
    assert.equal(r.bar, 0); waitFor(r, s => !s.move);
    assert.equal(r.bar, count); assert.equal(r.dynos, 1); assert.equal(r.next, 1);
  }
  const weak = { ...race(), angle: .3, omega: 1.1 };
  input(weak, 'pump'); assert.equal(timing(weak).count, 3);
  input(weak, 'release'); waitFor(weak, s => !s.move);
  assert.equal(weak.bar, 2); assert.equal(weak.combo, 2);
  assert.deepEqual(weak.events, ['launch', 'perfect', 'grab', 'dyno2']);
});

test('a triple crossing a streak threshold celebrates once and credits only secured bars', () => {
  for (const n of [5, 10, 25, 50, 75, 100]) {
    const r = { ...race(), bar: n - 1, combo: n - 1, chain: 1.65, omega: 2.5 };
    const { low, high } = timing(r);
    r.angle = low + high - 1 + .01;
    input(r, 'pump'); input(r, 'release');
    assert.equal(r.combo, n - 1); assert.deepEqual(r.events, ['launch', 'perfect']);
    waitFor(r, s => !s.move);
    assert.equal(r.combo, n + 2); assert.ok(r.events.includes('dyno3'));
    swing(r);
    assert.equal(r.events.filter(e => e === 'streak').length, 1);
  }
});

test('hesitation drains grip faster late in the crossing; chalk still loads the supporting hand', () => {
  const r = race(); swing(r); r.grip = [19, 47]; r.tape = [31, 80];
  input(r, 'chalk'); advance(r, .34);
  assert.equal(r.chalk.hand, 0); assert.ok(pose(r).left > .9);
  advance(r, .36); assert.ok(!r.chalk && r.grip[0] > 95 && r.grip[1] < 45 && r.tape[0] > 90 && r.tape[1] < 80);
  const early = { ...race(), started: true }, late = { ...race(), started: true, bar: 580 };
  advance(early, 3); advance(late, 3);
  assert.ok(late.grip[0] < early.grip[0]);
  advance(early, 3); advance(late, 3);
  assert.equal(early.fall.reason, 'Grip lost'); assert.equal(late.fall.reason, 'Grip lost');
  const weak = { ...race(), grip: [1, 2] }; input(weak, 'chalk'); advance(weak, .5);
  assert.equal(weak.fall.reason, 'Grip lost');
  const spent = { ...race(), angle: .3, omega: 2.1, grip: [.8, 100] };
  input(spent, 0); advance(spent, .6);
  assert.equal(spent.fall.reason, 'Grip lost'); assert.equal(spent.bar, 0);
  assert.deepEqual(spent.events, ['launch', 'perfect', 'slip']);
});

test('the rope arrests a slip on every bar from 0 through 30 and returns to the same hand and bar', () => {
  assert.equal(ROPE_BARS, 30);
  for (let bar = 0; bar <= ROPE_BARS; bar++) {
    const next = bar % 2, r = { ...race(), bar, next, combo: bar, chain: 2, best: bar, held: 4 };
    input(r, 1 - next);
    assert.ok(r.fall.roped && !ready(r));
    assert.equal(r.combo, 0); assert.equal(r.chain, 0);
    waitFor(r, s => s.fall?.caught);
    assert.ok(r.time > .2 && r.time < 1 && !r.fall.impact);
    assert.equal(pose(r).drop, ROPE_DROP); assert.equal(r.fall.speed, 0);
    input(r, next); input(r, 'chalk'); input(r, 'pump');
    advance(r, .3);
    assert.ok(pose(r).drop > 0 && pose(r).drop < ROPE_DROP);
    waitFor(r, s => !s.fall);
    assert.deepEqual(r.events, ['slip', 'ropeCatch']);
    assert.equal(r.elapsed, r.time); assert.equal(r.best, bar);
    assert.ok(!r.chalk && !r.pump && !r.move && !r.finished);
    assert.equal(r.held, 0); assert.equal(r.next, next); assert.equal(r.bar, bar);
    const p = pose(r);
    assert.deepEqual([p.p, p.l, p.r, p.drop, p.drift], [bar, bar, bar, 0, 0]);
    swing(r); assert.equal(r.bar, bar + 1); assert.equal(r.combo, 1);
  }
});

test('a bad release, missed reach, exhausted grip or failed triple from the last roped bar is safe', () => {
  const late = { ...race(), bar: ROPE_BARS, angle: .74, omega: 2 };
  input(late, 'pump'); input(late, 'release');
  const short = { ...race(), bar: ROPE_BARS, angle: .15, omega: 1.01 };
  input(short, 0); waitFor(short, s => s.fall);
  const tired = { ...race(), bar: ROPE_BARS, started: true, grip: [.001, 2] };
  tick(tired);
  const spent = { ...race(), bar: ROPE_BARS, angle: .35, omega: 2.5, grip: [1, 100] };
  input(spent, 'pump'); input(spent, 'release'); waitFor(spent, s => s.fall);
  assert.equal(pose(spent).p, ROPE_BARS + 3);
  for (const [r, reason] of [[late, 'Late release'], [short, 'Fell short'], [tired, 'Grip lost'], [spent, 'Grip lost']]) {
    assert.equal(r.fall.reason, reason);
    waitFor(r, s => !s.fall);
    assert.equal(r.bar, ROPE_BARS); assert.equal(r.next, 0);
    assert.ok(r.grip.every(g => g >= 50 && g <= 100));
    assert.ok(r.events.includes('ropeCatch') && !r.events.includes('ropeOff'));
    swing(r); assert.equal(r.bar, ROPE_BARS + 1);
  }
});

test('only a secure catch beyond 30 unclips once, including a dyno skipping the boundary', () => {
  for (const dyno of [false, true]) {
    const r = { ...race(), bar: ROPE_BARS - 1 };
    if (dyno) {
      input(r, 'pump'); waitFor(r, center); input(r, 'release');
      assert.equal(r.move.count, 3);
    } else {
      swing(r); assert.equal(r.bar, ROPE_BARS);
      waitFor(r, center); input(r, r.next);
    }
    waitFor(r, s => pose(s).p > ROPE_BARS);
    assert.ok(r.move && isRoped(r.bar) && !r.events.includes('ropeOff'));
    waitFor(r, s => !s.move);
    assert.ok(!isRoped(r.bar)); assert.equal(r.events.at(-1), 'ropeOff');
    swing(r);
    assert.equal(r.events.filter(e => e === 'ropeOff').length, 1);
  }
});

test('POV and drone draw the local and remote lanyards independently at the last post', () => {
  // Record the world-space lines and project them with the real camera, without WebGL.
  const camera = new PerspectiveCamera(65, 390 / 844, .027, 2700), links = [];
  const cast = { reset() { links.length = 0; }, add() {}, link(color, a, b) { links.push([a, b]); }, flush() {} };
  const view = { camera, cast, sky() {}, arch() {}, renderer: { render() { camera.updateMatrixWorld(); } } };
  const tether = x => links.find(([a, b]) => a.equals(ropeAnchor(ROPE_BARS, x)) && a.distanceTo(b) > .2);
  for (const mode of ['pov', 'drone']) {
    for (const local of [true, false]) {
      const r = { ...race(), bar: local ? ROPE_BARS : ROPE_BARS + 1 };
      const peer = { ...pose({ ...race(), bar: local ? ROPE_BARS + 1 : ROPE_BARS }), seatId: 1, x: laneX(1) };
      View.prototype.render.call(view, r, [peer], mode, 0);
      assert.equal(!!tether(0), local);
      assert.equal(!!tether(peer.x), !local);
      if (local) {
        const [a, b] = tether(0), point = a.clone().lerp(b, .5).project(camera);
        assert.ok(point.toArray().every(n => Math.abs(n) < 1), `${mode}: tether outside the phone viewport`);
      }
    }
  }
});

test('a slip at 31 plunges to the floor, keeps the last score and retries at zero', () => {
  const r = { ...race(), bar: ROPE_BARS + 1, elapsed: 15 };
  input(r, 1); advance(r, 4);
  assert.ok(!r.fall.roped && r.fall.impact && !r.fall.caught);
  assert.equal(pose(r).drop, height(r.bar)); assert.equal(r.elapsed, 15);
  assert.deepEqual(r.events, ['slip', 'impact']);
  assert.equal(result(r)[0].score, ROPE_BARS + 1);
  const retry = race(); assert.equal(retry.bar, 0); assert.ok(isRoped(retry.bar) && !retry.fall);
});

test('freefall accelerates all 216 metres, hits once and cannot resume or score a finish', () => {
  const r = { ...race(), bar: 300, combo: 9, best: 9 };
  input(r, 0);
  assert.equal(r.combo, 0); assert.equal(r.best, 9);
  let prev, speed = 0, drop = 0;
  for (let i = 0; i < 4 / STEP && !r.fall.impact; i++) {
    input(r, r.next); input(r, 'chalk'); input(r, 'pump'); input(r, 'release'); tick(r);
    const p = pose(r), s = packet(p);
    assert.ok(r.fall.speed > speed && p.drop > drop && p.drop <= 216);
    assert.ok(validate(s, prev)); assert.equal(p.left, 1); assert.equal(p.right, 1);
    speed = r.fall.speed; drop = p.drop; prev = s;
  }
  assert.equal(drop, 216); assert.ok(speed > 64 && speed < 66);
  advance(r, 15); input(r, 0);
  assert.ok(r.fall.impact && !r.finished && !r.move); assert.equal(pose(r).drop, 216);
  assert.deepEqual(r.events, ['slip', 'impact']);
  assert.deepEqual(result(r), [{ board: 'bars-v2', score: 300, stats: {} }]);
  const fresh = race(); assert.equal(fresh.bar, 0); assert.equal(fresh.fall, null);
  assert.deepEqual(result(fresh), []);
});

test('overshooting the final bar is visible to peers but never counts as a finish', () => {
  for (const bar of [597, 598, 599]) {
    const r = { ...race(), bar };
    input(r, 'pump'); waitFor(r, center); input(r, 'release');
    assert.equal(r.move.count, 600 - bar);
    const clean = structuredClone(r); advance(clean, 1);
    assert.ok(clean.finished && clean.bar === 600);
    // Start the entire sweep past the last bar: no backwards rescue.
    r.move.x = r.move.target + r.move.radius + .01;
    let prev;
    for (let i = 0; i < 4 / STEP; i++) {
      tick(r); const s = packet(pose(r));
      assert.ok(validate(s, prev)); prev = s;
    }
    assert.equal(r.fall.reason, 'Overshot');
    assert.ok(r.fall.impact && prev.p === 60000 && prev.drift > 0 && !r.finished);
    assert.deepEqual(result(r), [{ board: 'bars-v2', score: bar, stats: {} }]);
  }
});

test('a complete crossing accepts every online pose and freezes both scores', () => {
  const r = race(); let last;
  for (let n = 0; n < 90000 && !r.finished; n++) {
    if (!r.chalk && !r.move && !r.pump && r.held <= STEP && Math.min(...r.grip) < 34) input(r, 'chalk');
    if (!r.chalk && !r.move && !r.pump && r.bar % 7 === 0) input(r, 'pump');
    if (!r.chalk && center(r)) input(r, r.pump ? 'release' : r.next);
    tick(r);
    const s = packet(pose(r));
    assert.ok(validate(s, last)); last = s;
    assert.ok(!r.fall && r.grip.every(g => g >= 0 && g <= 100));
  }
  assert.ok(r.finished && r.bar === 600 && r.dynos > 50 && r.best > 10);
  assert.deepEqual(r.events.filter(Number.isInteger), [100, 300, 500, 600]);
  assert.equal(r.events.filter(e => e === 'ropeOff').length, 1);
  const scores = result(r); assert.equal(scores.length, 2);
  input(r, 0); advance(r, 2); assert.deepEqual(result(r), scores);
  for (const s of scores) assert.ok(rules.boards[s.board](s));
  assert.equal(clock(123450), '2:03.45');
});

test('capture is fixed-step, auto-grabs, shows a full plunge and resets to zero', () => {
  const view = { renderer: { domElement: {} }, render() {} };
  globalThis.window = {};
  try {
    director(view); const d = window.__TRAILER__;
    const run = fps => {
      d.reset({ climber: { bar: 298, angle: .38, omega: 2.6 }, mode: 'vertigo', rivals: [{ bar: 300, rate: 2 }] });
      d.action('pump'); d.action('release'); d.step(.5);
      for (let i = 0; i < fps; i++) d.step(1 / fps);
      return d.state();
    };
    assert.deepEqual(run(24), run(60)); assert.equal(d.state().bar, 301);
    d.action('left'); assert.ok(d.step(4).impact); assert.ok(d.state().pose.drop > 215);
    d.reset(); assert.equal(d.state().bar, 0); assert.equal(d.state().pose.drop, 0);
    d.climber({ bar: 595, rate: 6 }); d.camera('finish'); assert.ok(d.step(1).finished);
    assert.throws(() => d.step(-1));
  } finally { delete globalThis.window; }
});
