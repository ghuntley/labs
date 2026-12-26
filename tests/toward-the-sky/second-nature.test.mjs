import test from 'node:test';
import assert from 'node:assert/strict';
import { Controls, takeControl } from '../../games/toward-the-sky/js/controls.js';
import {
  STEP, NOMINAL_PSI, RAIL_PITCH, activate, advancePhysics, createFlight, predictTrajectory, stepFlight,
} from '../../games/toward-the-sky/js/flight.js';
import { computeRocketStats, defaultState } from '../../games/toward-the-sky/js/state.js';
import { tuning } from '../../games/toward-the-sky/js/tuning.js';

const stats = computeRocketStats(defaultState());
const epsSec = 0.001;
const rates = [30, 60, 144];
function runFor(seconds, hz, tick) {
  for (let elapsed = 0; elapsed < seconds - 1e-9; elapsed += 1 / hz) {
    tick(Math.min(1 / hz, seconds - elapsed));
  }
}
function freeFlight() {
  const f = createFlight(stats);
  while (f.onRail && !f.landed) stepFlight(f);
  assert.ok(!f.landed);
  return f;
}
function disable(t, pattern) {
  const original = pattern.enabled;
  pattern.enabled = false;
  t.after(() => { pattern.enabled = original; });
}

test('one stroke on contact; delay and repeat interval have independent edges', () => {
  const c = new Controls();
  const { firstRepeatSec, repeatIntervalSec, strokePsi } = tuning.pump;
  assert.ok(c.pressPump('Space'));
  assert.ok(!c.pressPump('Space'), 'OS repeat is not a new stroke');
  assert.ok(!c.repeatPump(firstRepeatSec - epsSec, strokePsi));
  assert.ok(c.repeatPump(2 * epsSec, strokePsi));
  assert.ok(!c.repeatPump(repeatIntervalSec - 2 * epsSec, 2 * strokePsi));
  assert.ok(c.repeatPump(2 * epsSec, 2 * strokePsi));
  c.releasePump('Space');
  assert.ok(!c.repeatPump(firstRepeatSec, 3 * strokePsi));
});

test('holding stops at the workshop estimate; more pressure takes a fresh press', () => {
  for (const hz of rates) {
    const c = new Controls();
    const { strokePsi, firstRepeatSec, repeatIntervalSec } = tuning.pump;
    assert.ok(c.pressPump(4));
    let psi = strokePsi;
    const tick = dt => { if (c.repeatPump(dt, psi)) psi += strokePsi; };
    const targetSec = firstRepeatSec + (NOMINAL_PSI / strokePsi - 2) * repeatIntervalSec;
    runFor(targetSec - epsSec, hz, tick);
    assert.equal(psi, NOMINAL_PSI - strokePsi);
    tick(2 * epsSec);
    runFor(3, hz, tick);
    assert.equal(psi, NOMINAL_PSI);
    assert.ok(c.pressPump('Space'));
    c.releasePump(4);
    assert.ok(!c.repeatPump(firstRepeatSec, psi + strokePsi));
  }
});

test('opposite pitches follow press order, not key repeats, with per-finger release', () => {
  const c = new Controls(), f = freeFlight();
  c.pressPitch(f, 'KeyA', -1);
  c.pressPitch(f, 5, 1);
  c.pressPitch(f, 'KeyA', -1);
  assert.equal(c.steer, 1);
  c.pressPitch(f, 6, -1);
  assert.equal(c.steer, -1);
  c.releasePitch(f, 6, true);
  assert.equal(c.steer, 1);
  c.releasePitch(f, 5);
  assert.equal(c.steer, -1);
  c.releasePitch(f, 'KeyA');
  assert.equal(c.steer, 0);
  assert.equal(f.pitchTap, null, 'do not replay the overridden direction');
});

test('a released tap 1 ms inside rail grace survives; 1 ms outside does not, even between ticks', () => {
  const railExitSec = freeFlight().time;
  for (const hz of rates) for (const inside of [true, false]) {
    const c = new Controls(), f = createFlight(stats);
    const leadSec = tuning.pitchTap.railBufferSec + (inside ? -epsSec : epsSec);
    const tick = dt => advancePhysics(f, c.steer, dt);
    runFor(railExitSec - leadSec, hz, tick);
    c.pressPitch(f, 1, -1);
    c.releasePitch(f, 1);
    c.releasePitch(f, 1, true); // lostpointercapture follows a normal pointerup
    assert.equal(c.steer, 0);
    runFor(leadSec, hz, tick);
    assert.equal(f.pitch, RAIL_PITCH);
    assert.equal(f.onRail, false);
    const neutral = { ...f, pitchTap: null };
    stepFlight(neutral);
    tick(STEP);
    if (inside) assert.ok(f.pitch < neutral.pitch);
    else assert.equal(f.pitch, neutral.pitch);
  }
});

test('a between-render tap gets exactly one minimum nudge, never a stuck turn', () => {
  const c = new Controls(), f = freeFlight(), reference = { ...f };
  c.pressPitch(f, 'KeyD', 1);
  c.releasePitch(f, 'KeyD');
  const start = f.time;
  while (f.time < start + tuning.pitchTap.minTapSec - 1e-9) {
    stepFlight(f, c.steer);
    stepFlight(reference, 1);
    assert.equal(f.pitch, reference.pitch);
  }
  stepFlight(f, c.steer);
  stepFlight(reference, 0);
  assert.equal(f.pitch, reference.pitch);
  assert.equal(f.pitchTap, null);
});

test('newer rail taps replace older ones; cancellation is not a short press', () => {
  const c = new Controls(), f = createFlight(stats);
  advancePhysics(f, 0, freeFlight().time - STEP);
  c.pressPitch(f, 1, -1);
  c.pressPitch(f, 2, 1);
  c.releasePitch(f, 1);
  c.releasePitch(f, 2);
  assert.equal(f.pitchTap.direction, 1);
  c.pressPitch(f, 3, -1);
  c.releasePitch(f, 3, true);
  assert.equal(f.pitchTap, null);
});

test('pitch braking stops at its deadline and never damps the return swing or unstable builds', () => {
  const f = freeFlight();
  stepFlight(f, 1);
  assert.ok(Math.abs(f.brakeUntilSec - f.time - tuning.pitchBrake.releaseWindowSec) < 1e-9);
  function compare(atSec, omega = f.omega, build = stats) {
    const a = { ...f, time: atSec, omega, stats: build }, b = { ...a, lastPitchDir: 0 };
    stepFlight(a);
    stepFlight(b);
    return b.omega - a.omega;
  }
  assert.ok(compare(f.brakeUntilSec - epsSec) > 0);
  assert.equal(compare(f.brakeUntilSec + epsSec), 0);
  assert.equal(compare(f.time, -f.omega), 0);
  assert.equal(compare(f.time, f.omega, { ...stats, margin: -0.05 }), 0);
});

test('a reversal sheds outgoing rotation faster than the original controls', t => {
  const f = freeFlight();
  advancePhysics(f, 1, 0.075);
  const old = { ...f };
  stepFlight(f, -1);
  disable(t, tuning.pitchBrake);
  stepFlight(old, -1);
  assert.ok(f.omega < old.omega && old.omega > 0);
});

test('pitch and deployment leave warp before further physics; idle flight keeps the chosen speed', () => {
  for (const warp of [5, 25]) {
    const c = new Controls(), f = freeFlight();
    f.warp = warp;
    advancePhysics(f, 0, STEP);
    assert.equal(f.warp, warp);
    const start = f.time;
    f.nextPrediction = 100;
    c.pressPitch(f, 1, 1);
    assert.equal(f.nextPrediction, 0);
    assert.equal(f.warp, 1);
    advancePhysics(f, c.steer, STEP);
    assert.ok(Math.abs(f.time - start - STEP) < 1e-9);
    f.warp = warp;
    takeControl(f);
    assert.equal(f.warp, 1);
  }
});

test('pause clears hold, queued tap, steering and braking; releasing afterwards is harmless', () => {
  const c = new Controls(), f = freeFlight();
  c.pressPump('Space');
  c.repeatPump(tuning.pump.firstRepeatSec - epsSec, 11);
  c.pressPitch(f, 3, -1);
  stepFlight(f, c.steer);
  assert.ok(f.pitchTap && f.brakeUntilSec > f.time);
  c.reset(f);
  c.releasePitch(f, 3);
  assert.ok(!c.repeatPump(2 * epsSec, 11));
  assert.equal(c.steer, 0);
  assert.equal(f.pitchTap, null);
  assert.equal(f.brakeUntilSec, 0);
  assert.equal(f.nextPrediction, 0);
});

test('chute, crash and retry discard input without changing the next launch', () => {
  const c = new Controls();
  for (const deploy of [true, false]) {
    const f = freeFlight();
    c.pressPitch(f, 4, 1);
    if (deploy) {
      f.stats = { ...stats, hasChute: true };
      activate(f);
      assert.ok(f.chuteOpen);
    } else {
      Object.assign(f, { y: 0.01, vy: -20, fuelLeft: 0 });
      stepFlight(f, c.steer);
      assert.ok(f.landed && f.crashed);
    }
    assert.equal(f.pitchTap, null);
    c.reset(f);
    c.pressPitch(f, 4, -1);
    assert.equal(c.steer, 0);
    const retry = createFlight(stats);
    c.reset(retry);
    advancePhysics(retry, c.steer, 0.5);
    const fresh = createFlight(stats);
    advancePhysics(fresh, 0, 0.5);
    assert.equal(retry.pitch, fresh.pitch);
  }
});

test('forecast consumes a released rail nudge only on its copy; 30/60/144 Hz fly the same arc', () => {
  const results = rates.map(hz => {
    const c = new Controls(), f = createFlight(stats);
    const tick = dt => advancePhysics(f, c.steer, dt);
    runFor(0.2, hz, tick);
    c.pressPitch(f, 1, -1);
    c.releasePitch(f, 1);
    const before = structuredClone(f), forecast = predictTrajectory(f);
    assert.deepEqual(f, before);
    runFor(15, hz, tick);
    assert.ok(f.landed);
    assert.equal(forecast.impactX, f.x);
    assert.equal(forecast.maxAlt, f.maxAlt);
    assert.notEqual(f.maxAlt, stats.estAlt);
    return [f.x, f.maxAlt, f.time];
  });
  for (const result of results) assert.deepEqual(result, results[0]);
});

test('switches restore individual strokes, opposing-key cancellation, raw turns and chosen warp', t => {
  for (const pattern of [tuning.pump, tuning.newestPitch, tuning.pitchTap, tuning.manualWarpExit]) disable(t, pattern);
  const c = new Controls(), f = freeFlight();
  assert.ok(c.pressPump(1));
  assert.ok(!c.repeatPump(1, 11));
  f.warp = 5;
  c.pressPitch(f, 1, 1);
  assert.equal(f.warp, 5);
  assert.equal(f.pitchTap, null);
  c.pressPitch(f, 2, -1);
  assert.equal(c.steer, 0);
});
