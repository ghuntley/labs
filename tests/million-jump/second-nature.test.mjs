import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, cancelOllie, course, rider, step } from '../../games/million-jump/js/course.js';
import { directions, inputTimeline, stickInput } from '../../games/million-jump/js/input.js';
import { tuning } from '../../games/million-jump/js/tuning.js';
import { gestures } from './gestures.mjs';

function without(pattern, run) {
  const enabled = pattern.enabled;
  pattern.enabled = false;
  try {
    return run();
  } finally {
    pattern.enabled = enabled;
  }
}

test('a flick and a released tap between draws reach only their own time intervals', () => {
  const input = inputTimeline();
  input.set(0.011, 1, 0, true);
  input.set(0.013, 1, 0, false);
  input.set(0.015, 1, 0.5, false);
  input.set(0.021, 0, 0, false);
  assert.equal(input.sample(0.010).steer, 0);
  const tap = input.sample(0.016);
  assert.equal(tap.steer, 1);
  assert.equal(tap.hold, false);
  assert.equal(tap.release, true);
  assert.equal(step(rider(), tap), 'pop');
  assert.equal(input.sample(0.022).release, false);
  assert.equal(input.sample(0.030).steer, 0);
  input.set(0.032, 0, 0, true);
  input.set(0.036, 0, 0, false, false); // lost pointer capture
  assert.equal(input.sample(0.040).release, false);
  input.set(0.052, -1, 0, false);
  without(tuning.timedInput, () => assert.equal(input.sample(0.045).steer, -1));
});

test('the same timed thumb line gives identical pops, landings and finish at 30/60/144 Hz', () => {
  function skate(hz, startSec) {
    const r = rider(), input = inputTimeline(), contacts = [];
    let prevSec = startSec, elapsedSec = 0, tenth = 0;
    for (let nowSec = startSec; nowSec < startSec + 12; nowSec += 1 / hz) {
      // The gesture fixture is in tenths of a second, independent of draws.
      while (startSec + tenth / 10 <= nowSec) {
        const { steer, hold } = gestures(tenth);
        input.set(startSec + tenth / 10, steer, 0, hold);
        tenth++;
      }
      elapsedSec += nowSec - prevSec;
      prevSec = nowSec;
      while (elapsedSec >= STEP) {
        elapsedSec -= STEP;
        const event = step(r, input.sample(nowSec - elapsedSec));
        if (event) contacts.push([event, r.time, r.x, r.s, r.flight]);
      }
    }
    assert.equal(r.state, 'win');
    assert.equal(r.streak, 8);
    return contacts;
  }
  const baseline = skate(60, 0);
  for (const hz of [30, 60, 144]) for (const startSec of [0.1, 10.01]) assert.deepEqual(skate(hz, startSec), baseline);
});

test('opposites follow press order per axis, restore held aliases, then return to the stick', () => {
  const held = new Set(['KeyA', 'KeyW', 'ArrowRight', 'ArrowDown', 'Space', 12]);
  const axes = () => directions(held, 0.2, -0.3);
  assert.deepEqual(axes(), { steer: 1, pump: -1 });
  without(tuning.newestDirection, () => assert.deepEqual(axes(), { steer: 0.2, pump: -0.3 }));
  held.add('ArrowLeft');
  held.add('ArrowRight'); // repeat, not a new press
  assert.equal(axes().steer, -1);
  held.delete('ArrowLeft');
  assert.equal(axes().steer, 1);
  held.delete('ArrowRight');
  held.delete('ArrowDown');
  assert.deepEqual(axes(), { steer: -1, pump: 1 });
  held.clear();
  assert.deepEqual(axes(), { steer: 0.2, pump: -0.3 });
});

test('round dead zone, precise diagonals and full throw without incidental pumping', () => {
  const { deadZoneRatio } = tuning.stick;
  const diagonal = d => stickInput(d / Math.SQRT2, -d / Math.SQRT2);
  assert.deepEqual(diagonal(deadZoneRatio - 0.001), { steer: 0, pump: 0 });
  assert.ok(diagonal(deadZoneRatio + 0.001).steer > 0);
  for (const radius of [0.3, 0.5, 0.95, 1, 2]) {
    const { steer, pump } = diagonal(radius);
    assert.ok(steer > 0 && pump < 0);
    assert.ok(Math.abs(Math.hypot(steer, pump) - stickInput(radius, 0).steer) < 1e-9);
  }
  assert.ok(stickInput(0.5, 0).steer < without(tuning.stick, () => stickInput(0.5, 0).steer));
  assert.deepEqual(stickInput(-1.2, 0.05), { steer: -1, pump: 0 });
});

// Arrange a downward crossing on the flat sixth pad, independent of the
// approximate animation clock. Both sides of the boundary land in one tick.
function descending(leadSec, charge = 0.4) {
  return {
    ...rider(), count: 5, state: 'air', flight: 0.8, speed: 5, charge,
    s: course[6].s - 5 * leadSec, vy: -2, y: 2 * leadSec + tuning.ride.gravityMps2 * leadSec ** 2 / 2,
  };
}
function touchDown(r, hold = false) {
  while (r.state === 'air' && r.time < 1) step(r, { hold });
  assert.equal(r.state, 'roll');
  assert.equal(r.count, 6);
}

test('swept touchdown 1 ms inside the release window pops once; 1 ms outside stays grounded', () => {
  const { windowSec } = tuning.landingBuffer;
  for (const offset of [-0.001, 0.001]) {
    const r = descending(windowSec + offset);
    step(r, { release: true });
    touchDown(r);
    assert.equal(step(r, {}), offset < 0 ? 'pop' : null);
    assert.equal(r.buffer, null);
    assert.equal(r.charge, 0);
    assert.equal(step(r, {}), null);
  }
  without(tuning.landingBuffer, () => {
    const r = descending(0.01);
    step(r, { release: true });
    touchDown(r);
    assert.equal(step(r, {}), null);
  });
});

test('two releases in the same physics interval can fall on opposite sides of the buffer limit', () => {
  for (const atSec of [0.004, 0.006]) {
    const input = inputTimeline(), r = descending(tuning.landingBuffer.windowSec + 0.005);
    input.set(0, 0, 0, true);
    input.set(atSec, 0, 0, false);
    input.set(0.007, 0, 1, false); // a later pump must not move the release timestamp
    step(r, input.sample(STEP));
    touchDown(r);
    assert.equal(step(r, {}), atSec > 0.005 ? 'pop' : null);
  }
});

test('queued power is locked even after re-press; a newer tap replaces, not extends, it', () => {
  function rebound(hold, replace) {
    const r = descending(0.12);
    step(r, { release: true });
    if (replace) step(r, { release: true });
    touchDown(r, hold);
    assert.equal(step(r, { hold }), 'pop');
    assert.equal(r.charge > 0, hold);
    return r.flight;
  }
  const released = rebound(false, false);
  assert.equal(rebound(true, false), released);
  assert.ok(rebound(false, true) < released);
});

test('pause disarms pending inputs, charge and the landed buffer without refreshing lip grace', () => {
  const input = inputTimeline(), r = descending(0.09);
  step(r, { release: true });
  touchDown(r, true);
  assert.ok(r.buffer && r.charge > 0);
  input.set(0.09, 1, 0, true);
  input.set(0.092, 1, 0, false);
  input.clear();
  cancelOllie(r);
  assert.equal(r.charge, 0);
  assert.equal(step(r, input.sample(30)), null);
  assert.equal(r.state, 'roll');
  assert.equal(r.vx, 0);
  const lip = { ...rider(), s: course[0].end + 0.4, grace: tuning.lipGrace.windowSec - 0.001 };
  const latePop = { ...lip };
  assert.equal(step(latePop, { release: true }), 'pop');
  assert.equal(latePop.grace, 0);
  cancelOllie(lip);
  assert.equal(step(lip, {}), 'slip');
  assert.equal(step(lip, { release: true }), null);
});

test('a buffered wipeout and an immediate restart cannot replay the old release', () => {
  const r = descending(0.05);
  r.x = course[6].width;
  step(r, { release: true });
  assert.ok(r.buffer);
  while (r.state === 'air' && r.time < 1) step(r, { hold: true });
  assert.equal(r.state, 'fall');
  assert.equal(r.buffer, null);
  assert.equal(r.charge, 0);
  assert.equal(step(r, { release: true }), null);
  const fresh = rider(r.style);
  assert.equal(step(fresh, {}), null);
  assert.equal(fresh.state, 'roll');
  assert.equal(fresh.buffer, null);
});

test('counter-carving brakes sooner on ground and in air, without changing coasting or acceleration', () => {
  for (const state of ['roll', 'air']) for (const sign of [-1, 1]) {
    function move(steer) {
      const r = { ...rider(), state, y: state === 'air' ? 1 : 0, flight: 1, vx: 3 * sign };
      while (r.vx * sign > 0 && r.time < 0.1) step(r, { steer });
      return r;
    }
    const brake = move(-sign), original = without(tuning.counterCarve, () => move(-sign));
    assert.ok(brake.time < original.time && brake.vx * sign <= 0);
    assert.ok(Math.abs(brake.x) < Math.abs(original.x));
    for (const steer of [0, sign]) assert.deepEqual(move(steer), without(tuning.counterCarve, () => move(steer)));
  }
});
