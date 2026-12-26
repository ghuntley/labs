import test from 'node:test';
import assert from 'node:assert/strict';
import { Controls } from '../../games/grind-the-rail/js/controls.js';
import { Rail } from '../../games/grind-the-rail/js/rail.js';
import { Ride, sweet } from '../../games/grind-the-rail/js/ride.js';
import { lean, timing } from '../../games/grind-the-rail/js/tuning.js';

const rates = [30, 60, 144];
const tick = timing.physicsStepSec;
const edge = 0.001;

function setup() {
  const heard = [];
  const sound = Object.fromEntries(['plank', 'pop', 'clank', 'joint', 'chime', 'crash'].map(
    (name) => [name, () => heard.push(name)]
  ));
  const ride = new Ride(new Rail([]), {}, sound, 1);
  const controls = new Controls();
  controls.reset(ride);
  return { ride, controls, heard };
}
function advance(ride, seconds, hz = 60) {
  for (let t = 0; t < seconds; ) {
    const dt = Math.min(seconds - t, 1 / hz);
    ride.update(dt);
    t += dt;
  }
}
function grinding() {
  const game = setup();
  game.ride.speed = 20;
  game.ride.z = 0;
  game.ride.lock();
  return game;
}
function airborne(leadSec, hz, early = false) {
  const game = setup();
  const { controls, ride } = game;
  controls.press('Space', 'push');
  advance(ride, early ? 1.5 : 1.7, hz);
  controls.release('Space');
  assert.equal(ride.phase, 'ollie');
  assert.equal(ride.clean, !early);
  const flightSec = (ride.landing - ride.z) / ride.speed;
  advance(ride, flightSec - leadSec, hz);
  return game;
}
function tap(controls, id = 'KeyA', value = -1) {
  controls.press(id, 'balance', value);
  controls.release(id);
}
function disable(t, settings, key) {
  const old = settings[key];
  settings[key] = false;
  t.after(() => { settings[key] = old; });
}

test('the same timed push, release, landing, taps and reversal give identical rides at 30/60/144 Hz', () => {
  const runs = rates.map((hz) => {
    const { controls, ride, heard } = airborne(0.05, hz);
    tap(controls);
    advance(ride, 0.22, hz);
    controls.press(1, 'balance', 1);
    advance(ride, 0.08, hz);
    controls.press('KeyA', 'balance', -1);
    advance(ride, 0.12, hz);
    controls.release(1);
    controls.release('KeyA');
    advance(ride, 0.85, hz);
    const { phase, tilt, ft, speed } = ride;
    assert.equal(phase, 'grind');
    assert.ok(ft > 16 && heard.includes('joint'));
    advance(ride, 9, hz);
    assert.equal(ride.phase, 'bail'); // no auto-balance
    assert.equal(heard.filter((s) => s === 'crash').length, 1);
    return { tilt, ft, speed, heard, finalFt: ride.ft };
  });
  assert.deepEqual(runs[0], runs[1]);
  assert.deepEqual(runs[0], runs[2]);
});

test('fixed steps retain fractions, interpolate motion and cap catch-up after a stall', () => {
  const { ride } = setup();
  ride.push();
  const start = ride.z;
  ride.update(tick / 2);
  assert.equal(ride.z, start);
  assert.equal(ride.kick, 1); // pose responds before a full tick
  ride.update(tick);
  assert.equal(ride.age, tick);
  assert.ok(ride.pose.z > start && ride.pose.z < ride.z);
  ride.update(60);
  assert.ok(ride.age <= tick * 1.5 + timing.maxCatchUpSec);
  assert.ok(ride.remainderSec < tick);
});

test('variable-step comparison still integrates fractional time', (t) => {
  disable(t, timing, 'fixedStepEnabled');
  const { ride } = setup();
  ride.push();
  ride.update(tick / 2);
  assert.equal(ride.age, tick / 2);
  assert.equal(ride.pose.z, ride.z);
});

test('green boundaries still decide the boost; a canceled push never pops', () => {
  for (const [progress, perfect] of [
    [sweet[0] - edge, false], [sweet[0] + edge, true], [sweet[1] - edge, true], [sweet[1] + edge, false],
  ]) {
    const { controls, ride, heard } = setup();
    controls.press(1, 'push');
    const speed = ride.speed;
    ride.z *= 1 - progress;
    controls.release(1);
    controls.release(1); // trailing lostpointercapture
    assert.equal(ride.clean, perfect);
    assert.equal(ride.speed > speed, perfect);
    assert.deepEqual(heard, ['pop']);
  }
  const { ride, controls, heard } = setup();
  controls.press(1, 'push');
  advance(ride, 1.7);
  controls.release(1, true);
  assert.equal(ride.pushing, false);
  assert.deepEqual(heard.filter((s) => s === 'pop'), []);
  assert.equal(ride.phase, 'runway');
});

test('newest thumb or key wins immediately, with fallback and no repeat or stale release', () => {
  const { ride, controls } = grinding();
  controls.press('KeyA', 'balance', -1);
  controls.press(1, 'balance', 1, 300);
  controls.press('KeyA', 'balance', -1);
  assert.equal(ride.input, 1);
  controls.press(2, 'balance', -1, 50);
  assert.equal(ride.input, -1);
  controls.release(2);
  assert.equal(ride.input, 1);
  controls.press('ArrowLeft', 'balance', -1);
  controls.release('KeyA');
  assert.equal(ride.input, -1);
  controls.release('ArrowLeft');
  assert.equal(ride.input, 1);
  controls.release(1);
  assert.equal(ride.input, 0);
});

test('opposition can be switched back to neutral', (t) => {
  disable(t, lean, 'newestDirectionEnabled');
  const { ride, controls } = grinding();
  controls.press('KeyD', 'balance', 1);
  controls.press('ArrowLeft', 'balance', -1);
  assert.equal(ride.input, 0);
  controls.release('ArrowLeft');
  assert.equal(ride.input, 1);
});

test('drag threshold ignores jitter; drag and cancellation never synthesize a nudge', () => {
  const { ride, controls } = grinding();
  controls.press(7, 'balance', 1, 200);
  controls.move(7, 200 - lean.dragThresholdPx + edge, 390);
  assert.equal(ride.input, 1);
  controls.move(7, 200 - lean.dragThresholdPx - edge, 390);
  assert.ok(ride.input < 0 && ride.input > -1);
  controls.release(7);
  assert.equal(ride.input, 0);
  controls.press(8, 'balance', -1);
  controls.release(8, true);
  controls.release(8);
  advance(ride, 0.1);
  assert.equal(ride.steerVelocity, 0);
});

test('a complete tap between updates has one bounded pulse, identical for keys and fingers', () => {
  const results = [];
  for (const hz of rates) for (const id of ['KeyA', 1]) {
    const { controls, ride } = grinding();
    tap(controls, id);
    assert.equal(controls.held.size, 0);
    assert.equal(ride.input, -1);
    advance(ride, lean.minTapSec - edge, hz);
    assert.equal(ride.input, -1);
    assert.ok(ride.steerVelocity < 0);
    advance(ride, 2 * edge, hz);
    assert.equal(ride.input, 0);
    advance(ride, lean.stopSec + tick, hz);
    assert.equal(ride.steerVelocity, 0);
    results.push(ride.tilt);
  }
  assert.equal(new Set(results).size, 1);
});

test('a new tap replaces the last; a long hold ends immediately on lift', () => {
  const { controls, ride } = grinding();
  tap(controls);
  tap(controls, 'KeyD', 1);
  ride.update(tick);
  assert.ok(ride.steerVelocity > 0);
  controls.press(1, 'balance', -1);
  advance(ride, lean.minTapSec + edge);
  controls.release(1);
  assert.equal(ride.input, 0);
});

test('disabling the minimum tap does not disable normal holds', (t) => {
  disable(t, lean, 'minTapEnabled');
  const { controls, ride } = grinding();
  tap(controls);
  assert.equal(ride.input, 0);
  controls.press('KeyD', 'balance', 1);
  assert.equal(ride.input, 1);
});

test('a released pre-lean fires once at contact only inside the buffer, even on a long ollie', () => {
  for (const hz of rates) for (const early of [false, true]) for (const offset of [-edge, 0, edge]) {
    const lead = lean.landingBufferSec + offset;
    const { controls, ride, heard } = airborne(lead, hz, early);
    const accepted = offset <= 0;
    assert.equal(ride.acceptingLean, accepted);
    tap(controls, 1, 1);
    tap(controls, 'ArrowLeft', -1);
    assert.equal(ride.input, accepted ? -1 : 0);
    assert.equal(ride.tilt, 0); // preview only; no air steering
    advance(ride, lead + 2 * tick, hz);
    assert.equal(ride.phase, 'grind');
    assert.equal(ride.queuedLean, 0);
    assert.equal(ride.steerVelocity < 0, accepted);
    assert.equal(heard.filter((s) => s === 'clank').length, 1);
    advance(ride, lean.minTapSec + lean.stopSec, hz);
    assert.equal(ride.input, 0);
    assert.equal(ride.steerVelocity, 0);
  }
});

test('no double force on held landings, and the landing buffer can be disabled independently', (t) => {
  const { controls, ride } = airborne(0.06);
  controls.press(2, 'balance', -1);
  advance(ride, 0.2);
  assert.equal(ride.steerVelocity, -lean.maxTiltPerSec);
  controls.release(2);
  assert.equal(ride.input, 0);
  disable(t, lean, 'landingBufferEnabled');
  const other = airborne(0.06);
  tap(other.controls);
  advance(other.ride, 0.1);
  assert.equal(other.ride.steerVelocity, 0);
  tap(other.controls);
  assert.equal(other.ride.input, -1);
});

test('pause drops buffered and held controls, late lifts cannot revive them on resume', () => {
  for (const game of [airborne(0.04), grinding(), setup()]) {
    const { controls, ride } = game;
    const push = ride.phase === 'runway';
    controls.press(1, push ? 'push' : 'balance', -1);
    if (push) advance(ride, 1.7);
    else controls.release(1);
    controls.reset();
    controls.reset(ride);
    controls.release(1);
    assert.equal(ride.input, 0);
    assert.equal(ride.pushing, false);
    advance(ride, 0.06);
    assert.equal(ride.steerVelocity, 0);
    assert.equal(ride.phase, push ? 'runway' : 'grind');
  }
});

test('bail, clear and retry discard pending commands and ignore stale pointer/key releases', () => {
  for (const clear of [false, true]) {
    const { controls, ride } = grinding();
    controls.press(1, 'balance', 1);
    if (clear) ride.z = ride.rail.length;
    else ride.tilt = 0.999;
    ride.update(tick);
    assert.equal(ride.phase, clear ? 'clear' : 'bail');
    assert.equal(ride.input, 0);
    assert.equal(ride.heldLean, 0);
    assert.equal(ride.tapUntilSec, 0);
    const next = grinding().ride;
    controls.reset(next);
    controls.release(1);
    advance(next, 0.04);
    assert.equal(next.steerVelocity, 0);
  }
});

test('start, stop and reversal take distinct, bounded times without canceling the rail', () => {
  for (const hz of rates) for (const reverse of [false, true]) {
    const { controls, ride } = grinding();
    controls.press('KeyD', 'balance', 1);
    advance(ride, lean.startSec - edge, hz);
    assert.ok(ride.steerVelocity > 0 && ride.steerVelocity < lean.maxTiltPerSec);
    advance(ride, edge + tick, hz);
    assert.equal(ride.steerVelocity, lean.maxTiltPerSec);
    const brakeSec = reverse ? lean.reverseSec : lean.stopSec;
    if (reverse) controls.press('KeyA', 'balance', -1);
    else controls.release('KeyD');
    advance(ride, brakeSec - tick, hz);
    assert.ok(ride.steerVelocity > 0);
    advance(ride, 2 * tick, hz);
    assert.ok(reverse ? ride.steerVelocity < 0 : ride.steerVelocity === 0);
    assert.ok(ride.velocity > 0); // the downhill wobble is still in play
  }
});

test('the legacy steering comparison has the original slower response', (t) => {
  disable(t, lean, 'quickSteeringEnabled');
  const { controls, ride } = grinding();
  controls.press('KeyD', 'balance', 1);
  advance(ride, lean.startSec + tick);
  assert.ok(ride.steerVelocity > 0 && ride.steerVelocity < lean.maxTiltPerSec);
  controls.release('KeyD');
  advance(ride, lean.stopSec + tick);
  assert.ok(ride.steerVelocity > 0);
});
