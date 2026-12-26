import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, arena, carve, clearActions, down, place, rider, STEP, tick } from '../../games/maker-drift/js/arena.js';
import { Hud } from '../../games/maker-drift/js/hud.js';
import { hookPull, readHeld } from '../../games/maker-drift/js/input.js';
import { pose, Stream } from '../../games/maker-drift/js/live.js';
import { tuning } from '../../games/maker-drift/js/tuning.js';

const idle = { steer: 0 };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);
function solo() {
  const events = [], world = arena(type => events.push(type));
  world.riders = [world.me]; world.spice = [];
  return { world, w: world.me, events };
}
// Both pointer events occurred before the simulation had a chance to run.
function tap(action) {
  const keys = {}, held = new Map([[1, action]]);
  readHeld(keys, held, 0);
  held.clear(); readHeld(keys, held, 0);
  assert.equal(keys[action], false);
  return keys;
}
function playFor(world, keys, seconds, hz) {
  while (seconds > tuning.timeEpsilonSec) {
    const dt = Math.min(seconds, 1 / hz);
    advance(world, keys, dt);
    seconds -= dt;
  }
}

test('rolling across opposite hooks restores the previous key, then the live thumb axis', () => {
  const held = new Map(), keys = {};
  const check = steer => { readHeld(keys, held, .32); assert.equal(keys.steer, steer); };
  held.set('KeyA', 'left'); check(-1);
  held.set('KeyD', 'right'); check(1);
  held.set('ArrowLeft', 'left'); check(-1);
  held.set(1, 'surge'); held.set(2, 'dive'); check(-1);
  assert.ok(keys.dive && keys.surge);
  held.delete('ArrowLeft'); check(1);
  held.delete('KeyD'); check(-1);
  held.delete('KeyA'); check(.32);
});

test('a centred thumb ignores jitter, has fine control just outside the dead zone and keeps full lock', () => {
  const dead = tuning.touchDeadZoneRatio;
  for (const sign of [-1, 1]) {
    assert.equal(hookPull(sign * (dead - .001)), 0);
    assert.ok(sign * hookPull(sign * (dead + .001)) > 0);
    near(hookPull(sign * (dead + (1 - dead) / 2)), sign * .5 ** tuning.touchCurvePower);
    assert.equal(hookPull(sign), sign);
    assert.equal(hookPull(sign * 2), sign);
  }
});

test('hook pickup, unwind and countersteer cross their thresholds in seconds, without overshoot', () => {
  const { bankStartSec: start, bankReleaseSec: stop, bankReverseToCenterSec: reverse } = tuning;
  assert.ok(carve(0, 1, STEP) > 0);
  assert.ok(carve(0, 1, start - .001) < 1);
  assert.equal(carve(0, 1, start + .001), 1);
  assert.ok(carve(1, 0, stop - .001) > 0);
  assert.equal(carve(1, 0, stop + .001), 0);
  assert.ok(carve(1, -1, reverse - .001) > 0);
  assert.ok(carve(1, -1, reverse + .001) < 0);
  near(carve(-1, .25, reverse + start), .25);
  near(carve(0, 1, STEP, true), .115); // bots keep their old handling
  for (const hz of [30, 60, 144]) {
    let bank = 1, left = reverse + start / 2;
    while (left > tuning.timeEpsilonSec) {
      const dt = Math.min(left, 1 / hz);
      bank = carve(bank, -1, dt); left -= dt;
    }
    near(bank, -.5);
  }
});

test('a released Dive just inside or on the recharge window fires exactly once on the first legal step', () => {
  for (const offset of [-.001, 0, .001]) {
    const { world, w, events } = solo();
    w.cooldown = tuning.diveBufferSec + offset;
    const keys = tap('dive');
    advance(world, keys, STEP);
    assert.equal(w.diveQueued, offset <= 0);
    while (w.cooldown > STEP + tuning.timeEpsilonSec && world.time < 1) advance(world, keys, STEP);
    assert.equal(w.dive, 0);
    advance(world, keys, STEP);
    assert.equal(w.cooldown, 0);
    assert.equal(w.dive, offset <= 0 ? STEP : 0);
    assert.equal(w.diveQueued, false);
    if (w.dive) {
      playFor(world, keys, tuning.diveMinSec - STEP - .001, 60);
      assert.ok(w.dive > 0 && w.dive < tuning.diveMinSec);
      advance(world, keys, STEP);
      assert.equal(w.rises, 1, 'a released tap takes the shortest dive');
    }
    playFor(world, keys, tuning.diveRechargeSec + .2, 60);
    assert.deepEqual(events.filter(e => e === 'dive' || e === 'breach'), offset <= 0 ? ['dive', 'breach'] : []);
  }
});

test('a new press replaces a missed tap; a held dive reaches its limit without repeating', () => {
  const { world, w } = solo();
  w.cooldown = tuning.diveBufferSec + .001;
  advance(world, tap('dive'), STEP);
  assert.equal(w.diveQueued, false);
  const keys = { ...idle, dive: true };
  advance(world, keys, STEP);
  assert.equal(w.diveQueued, true);
  while (!w.dive && world.time < 1) advance(world, keys, STEP);
  assert.equal(w.dive, STEP);
  playFor(world, keys, tuning.diveMaxSec - STEP - .001, 60);
  assert.equal(w.rises, 0);
  advance(world, keys, STEP);
  assert.equal(w.rises, 1);
  playFor(world, keys, tuning.diveRechargeSec + .2, 30);
  assert.equal(w.dive, 0);
  tick(world, idle); tick(world, keys);
  assert.ok(w.dive);
});

test('a released Surge survives a sub-step draw and pays only for its minimum pulse', () => {
  const { world, w, events } = solo(), keys = tap('surge');
  advance(world, keys, STEP / 2);
  assert.ok(keys.surgePressed && !w.boost);
  advance(world, keys, STEP / 2);
  assert.ok(!keys.surgePressed && w.boost && w.speed > tuning.rideSpeedMPerSec);
  advance(world, keys, tuning.surgeMinSec - STEP - .001);
  assert.ok(w.boost && w.surgeLeftSec > 0);
  advance(world, keys, .001);
  assert.equal(w.surgeLeftSec, 0);
  near(w.energy, 1 - tuning.surgeMinSec * tuning.surgeBurnRatioPerSec);
  advance(world, keys, STEP);
  assert.ok(!w.boost);
  assert.deepEqual(events, ['surge']);
});

test('a blocked Surge never plays later; a dive interrupts a pulse, but a held Surge can chain out', () => {
  const { world, w, events } = solo();
  w.energy = tuning.surgeStartChargeRatio;
  advance(world, tap('surge'), .1);
  assert.ok(w.energy > tuning.surgeStartChargeRatio && !w.boost);
  advance(world, tap('surge'), STEP);
  assert.ok(w.boost);
  advance(world, tap('dive'), STEP);
  assert.ok(w.dive && !w.boost && !w.surgeLeftSec);
  playFor(world, tap('surge'), tuning.diveMinSec + .1, 144);
  assert.ok(!w.dive && !w.boost);
  assert.equal(events.filter(e => e === 'surge').length, 1);
  place(w, 0, 98, 0);
  tick(world, { ...idle, dive: true });
  playFor(world, { ...idle, surge: true }, tuning.diveMinSec + .1, 30);
  assert.ok(!w.dive && w.boost);
});

for (const reason of ['pause', 'death', 'reset']) {
  test(`${reason} discards queued Dive and active Surge before control returns`, () => {
    const { world, w } = solo();
    w.cooldown = tuning.diveBufferSec;
    advance(world, { ...idle, divePressed: true, surgePressed: true }, STEP);
    assert.ok(w.diveQueued && w.surgeLeftSec > 0);
    if (reason === 'pause') clearActions(w);
    if (reason === 'reset') place(w, 0, 98, 0);
    if (reason === 'death') { w.shield = 0; down(world, w); }
    assert.ok(!w.diveQueued && !w.surgeLeftSec && !w.boost);
    if (w.dead) playFor(world, { ...idle }, w.dead + STEP, 30);
    playFor(world, { ...idle }, tuning.diveBufferSec + .1, 60);
    assert.ok(!w.dead && !w.dive && !w.boost && !w.rises);
  });
}

test('cancelling one pointer leaves the other action intact', () => {
  for (const action of ['dive', 'surge']) {
    const { world, w } = solo();
    w.cooldown = tuning.diveBufferSec;
    tick(world, { ...idle, dive: true, surge: true });
    clearActions(w, action);
    assert.equal(w.diveQueued, action !== 'dive');
    assert.equal(w.surgeLeftSec > 0, action !== 'surge');
  }
});

test('the same hook, tap, breach and surge sequence produces the same ride at 30/60/144 Hz', () => {
  const runs = [30, 60, 144].map(hz => {
    const { world, w, events } = solo();
    w.cooldown = tuning.diveBufferSec;
    playFor(world, { ...tap('dive'), steer: 1 }, .5, hz);
    playFor(world, { steer: -1 }, .5, hz);
    playFor(world, { ...tap('surge'), steer: hookPull(.55) }, .5, hz);
    playFor(world, { ...idle }, .5, hz);
    near(world.time, 2);
    assert.deepEqual(events.filter(e => e !== 'land'), ['dive', 'breach', 'surge']);
    return [w.x, w.y, w.z, w.bank, w.yaw, w.speed, w.energy, w.cooldown, w.rises];
  });
  assert.deepEqual(runs[0], runs[1]); assert.deepEqual(runs[1], runs[2]);
});

test('remote bank and dive depth depend on angular speed and elapsed time, not display rate', () => {
  const runs = [30, 60, 144].map(hz => {
    const { world, w } = solo(), peer = rider('peer'), stream = new Stream(peer);
    stream.push(pose(w), 0); stream.sample(world, 115);
    w.yaw = .4; stream.push(pose(w), 500);
    for (let t = 1 / hz; t < .5 - tuning.timeEpsilonSec; t += 1 / hz) stream.sample(world, 115 + t * 1000);
    stream.sample(world, 615);
    const bank = peer.bank;
    w.dive = .1; stream.push(pose(w), 600); stream.sample(world, 715);
    for (let t = 1 / hz; t < .5 - tuning.timeEpsilonSec; t += 1 / hz) stream.sample(world, 715 + t * 1000);
    stream.sample(world, 1215);
    return { bank, depth: peer.depth };
  });
  assert.ok(runs[0].bank > 0 && runs[0].depth > 0);
  for (const run of runs.slice(1)) { near(run.bank, runs[0].bank); near(run.depth, runs[0].depth); }
});

test('successive Surge events cannot restart a flash inside the safety gap', () => {
  const { world, w } = solo(), hud = Object.create(Hud.prototype);
  hud.nextFlash = 0;
  hud.event(world, 'surge', w);
  assert.equal(hud.flash, tuning.flashPeakRatio);
  hud.flash = 0;
  world.time = tuning.flashGapSec - .001;
  hud.event(world, 'surge', w);
  assert.equal(hud.flash, 0);
  world.time += .002;
  hud.event(world, 'surge', w);
  assert.equal(hud.flash, tuning.flashPeakRatio);
});

test('each feel switch has a baseline to compare against', t => {
  const before = { ...tuning };
  t.after(() => Object.assign(tuning, before));
  tuning.newestDirectionEnabled = false;
  const keys = {}; readHeld(keys, new Map([[1, 'left'], [2, 'right']]), 0);
  assert.equal(keys.steer, 0);
  tuning.touchCurveEnabled = false;
  near(hookPull(.5), (.5 - tuning.linearDeadZoneRatio) / (1 - tuning.linearDeadZoneRatio));
  tuning.quickCarveEnabled = false;
  near(carve(0, 1, STEP), .115);
  tuning.diveBufferEnabled = false;
  const { world, w } = solo(); w.cooldown = .1;
  advance(world, tap('dive'), .2);
  assert.equal(w.dive, 0);
  tuning.surgeTapEnabled = false;
  advance(world, tap('surge'), STEP);
  assert.equal(w.boost, false);
  tick(world, { ...idle, surge: true }); assert.ok(w.boost);
  tick(world, idle); assert.ok(!w.boost);
});
