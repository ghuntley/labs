import test from 'node:test';
import assert from 'node:assert/strict';
import { driver } from '../../games/hydroplane/js/driver.js';
import { launch, tick, step } from '../../games/hydroplane/js/physics.js';
import { tune } from '../../games/hydroplane/js/garage.js';
import { tuning } from '../../games/hydroplane/js/tuning.js';

const car = () => launch(tune(0), 175);
const idle = { gas: false, boost: false, steer: 0, trim: 0 };
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
function disable(t, pattern) {
  pattern.enabled = false;
  t.after(() => { pattern.enabled = true; });
}

test('a tap entirely between samples spends one short pulse, not the whole catch-up interval', t => {
  function drive() {
    const input = driver(), s = car();
    input.change('Space', 'boost', .010);
    input.change('Space', undefined, .012);
    assert.deepEqual(input.state, idle);
    input.advance(s, 1 / 30, 1 / 30);
    const expected = car();
    for (let end = step; end <= 1 / 30; end += step)
      tick(expected, { boost: tuning.timedInput.enabled && end >= .010 && end - step < .010 });
    assert.deepEqual(s, expected);
    input.advance(s, .10, .10 - 1 / 30);
    return s.car.boostTime - s.boost;
  }
  close(drive(), step);
  disable(t, tuning.timedInput);
  close(drive(), 0);
});

test('a press is not backdated across a slow paint and dropped time cannot replay a stale tap', () => {
  const input = driver(), s = car();
  input.change(1, 'boost', .02);
  input.change(1, undefined, .03);
  input.change(2, 'gas', 1 - .001);
  input.advance(s, 1, .1);
  const expected = car();
  for (let end = step; end <= .1; end += step) tick(expected, { gas: end > .099 });
  assert.deepEqual(s, expected);
});

test('opposites use newest physical source; releases fall back across fingers, keys and aliases', t => {
  const input = driver();
  input.change('KeyA', 'left', 0);
  input.change(4, 'right', .01);
  input.change('KeyQ', 'up', .02);
  input.change(5, 'down', .03);
  assert.deepEqual(input.state, { ...idle, steer: 1, trim: -1 });
  assert.equal(input.change('KeyA', 'left', .04), false, 'repeat must not steal priority');
  input.change('ArrowLeft', 'left', .05);
  assert.equal(input.state.steer, -1);
  input.change('ArrowLeft', undefined, .06);
  input.change(5, undefined, .07);
  assert.deepEqual(input.state, { ...idle, steer: 1, trim: 1 });
  input.cancel(4);
  assert.equal(input.state.steer, -1);
  disable(t, tuning.newestDirection);
  input.change(4, 'right', .08);
  input.change(5, 'down', .09);
  assert.deepEqual(input.state, idle);
});

// Arrange a crossing exactly at 1 s. The press is stamped in real time,
// not rounded to the beginning of the display interval that delivered it.
function crossing(events) {
  const input = driver(), s = car();
  for (const event of events) input.change(...event);
  input.advance(s, 1 - step, .15 - step);
  s.speed = 60;
  s.d = -.01;
  input.advance(s, 1, step);
  assert.equal(s.phase, 'skim');
  return { input, s };
}

test('pier trim: just inside, exactly on and just outside the buffer; a released tap nudges only once', t => {
  const { bufferSec, tapDegPerSec } = tuning.launchTrim;
  const tap = age => crossing([[1, 'up', 1 - age], [1, undefined, 1 - age + .01]]);
  const neutral = crossing([]).s;
  const { input, s } = tap(bufferSec - .001);
  assert.deepEqual(input.state, idle);
  assert.ok(s.torque > neutral.torque && s.torque <= neutral.torque + tapDegPerSec);
  assert.deepEqual(tap(bufferSec).s, s);
  assert.deepEqual(tap(bufferSec + .001).s, neutral);
  const coast = structuredClone(s);
  tick(coast, {});
  input.advance(s, 1 + step, step);
  assert.deepEqual(s, coast, 'no synthetic hold');
  disable(t, tuning.launchTrim);
  assert.deepEqual(tap(bufferSec - .001).s, neutral);
});

test('newest trim tap replaces the old one, holds get normal torque and never a second impulse', () => {
  const older = [[1, 'up', .91], [1, undefined, .92]];
  const newer = [[2, 'down', .97], [2, undefined, .99]];
  const down = crossing([...older, ...newer]).s;
  assert.deepEqual(down, crossing(newer).s);
  assert.ok(down.torque < crossing([]).s.torque);
  const { s, input } = crossing([[1, 'up', .95]]);
  assert.deepEqual(s, crossing([[1, 'up', .86]]).s);
  assert.equal(input.state.trim, 1);
  const held = structuredClone(s);
  tick(held, { trim: 1 });
  input.advance(s, 1 + step, step);
  assert.deepEqual(s, held);
});

test('pause clears a sampled trim, pending boost, held controls and fractional time before resume', () => {
  const s = car(), input = driver();
  input.change(1, 'up', .001);
  input.change(1, undefined, .002);
  input.change(2, 'gas', .003);
  input.advance(s, .014, .014);
  input.change(3, 'boost', .015);
  input.clear(); // display('paused') and blur
  assert.deepEqual(input.state, idle);
  s.speed = 60;
  s.d = -.01;
  const expected = structuredClone(s);
  input.advance(s, .020, .005);
  assert.deepEqual(s, expected, 'no old accumulator debt');
  input.advance(s, .025, .005);
  assert.equal(s.phase, 'skim');
  tick(expected, {});
  assert.deepEqual(s, expected);
});

test('sinking off the pier cannot send an old trim or a held chord into a retry', () => {
  const input = driver(), s = car();
  input.change(1, 'gas', .001);
  input.slide(1, true, .002);
  input.change(2, 'up', .003);
  input.change(2, undefined, .004);
  s.x = 7.4;
  input.advance(s, step, step);
  assert.equal(s.phase, 'sink');
  input.clear(); // same boundary as the HUD and retry
  const next = car();
  next.speed = 60;
  next.d = -.01;
  const expected = structuredClone(next);
  input.advance(next, .02, step);
  tick(expected, {});
  assert.deepEqual(next, expected);
  assert.equal(input.slide(1, true, .03), false);
});

test('Gas slide adds and releases Nitro independently of other fingers and cancels cleanly', t => {
  const input = driver(), s = car();
  input.change(1, 'gas', .001);
  input.change(2, 'left', .002);
  assert.equal(input.slide(2, true, .003), false);
  input.slide(1, true, .01);
  assert.deepEqual(input.state, { ...idle, gas: true, boost: true, steer: -1 });
  input.advance(s, .025, .025);
  assert.ok(s.boosting && s.vx < 0);
  input.change('ShiftLeft', 'boost', .026);
  input.slide(1, false, .027);
  assert.equal(input.state.boost, true);
  input.change('ShiftLeft', undefined, .03);
  input.advance(s, .05, .025);
  assert.equal(s.boosting, false);
  assert.equal(input.state.gas, true);
  const fuel = s.boost;
  input.slide(1, true, .052);
  input.cancel(1);
  input.advance(s, .075, .025);
  assert.equal(s.boost, fuel);
  assert.deepEqual(input.state, { ...idle, steer: -1 });
  disable(t, tuning.gasSlide);
  input.change(1, 'gas', .076);
  assert.equal(input.slide(1, true, .077), false);
  assert.equal(input.state.boost, false);
});

for (const surface of ['pier', 'water']) test(`${surface}: separate start, release and faster reversal preserve the current`, () => {
  const { startSec, stopSec, reverseSec, accelMps2, dragPerSec } = tuning.steering[surface];
  const max = accelMps2 / dragPerSec;
  const s = car();
  if (surface === 'water') Object.assign(s, { phase: 'skim', d: 0, speed: 65, pitch: 6 });
  const lateral = run => run.vx - run.currentMps;
  const hold = (run, steer, seconds) => {
    while (seconds > 1e-10) {
      const dt = Math.min(step, seconds);
      tick(run, { steer }, dt);
      seconds -= dt;
    }
  };
  hold(s, 1, startSec - .001);
  assert.ok(lateral(s) > 0 && lateral(s) < max);
  hold(s, 1, .002);
  close(lateral(s), max);
  const turn = structuredClone(s);
  hold(s, 0, stopSec - .001);
  assert.ok(lateral(s) > 0);
  hold(s, 0, .002);
  close(lateral(s), 0);
  if (surface === 'water') assert.notEqual(s.vx, 0);
  assert.ok(reverseSec < stopSec);
  hold(turn, -1, reverseSec - .001);
  assert.ok(lateral(turn) > 0);
  hold(turn, -1, .002);
  assert.ok(lateral(turn) < 0);
});

test('steering comparison leaves passive drift and distance unchanged', t => {
  const passive = () => {
    const s = car();
    while (!s.finished) tick(s, { gas: true });
    return s;
  };
  const enhanced = passive();
  disable(t, tuning.steering);
  const original = passive();
  close(enhanced.x, original.x);
  assert.equal(enhanced.distance, original.distance);
  const s = car();
  tick(s, { steer: 1 });
  close(s.vx, step * tuning.steering.pier.accelMps2);
});

test('identical timestamped controls at 30, 60 and 144 Hz produce the same trajectory through takeoff', () => {
  function drive(hz) {
    const s = car(), input = driver();
    const events = [[1, 'gas', .003], [2, 'boost', .010], [2, undefined, .012],
      [3, 'left', .1], [4, 'right', .3], [4, undefined, .41], [3, undefined, .49],
      [5, 'up', 3.45], [5, undefined, 3.485], [2, 'boost', 3.53], [2, undefined, 3.93]];
    for (let i = 1; i <= hz * 4; i++) {
      const now = i / hz;
      while (events.length && events[0][2] <= now) input.change(...events.shift());
      input.advance(s, now, 1 / hz);
    }
    assert.equal(s.phase, 'skim');
    close(s.time, 4);
    return s;
  }
  const reference = drive(60);
  assert.deepEqual(drive(30), reference);
  assert.deepEqual(drive(144), reference);
});
