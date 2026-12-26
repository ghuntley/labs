import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEP, race, tick, input, clearInput, chalkQueued, pose, GAP } from '../../games/arch-600/js/race.js';
import { tuning } from '../../games/arch-600/js/tuning.js';
import { recoveryHint } from '../../games/arch-600/js/main.js';
import { director } from '../../games/arch-600/js/trailer.js';
import { View } from '../../games/arch-600/js/view.js';
import { PerspectiveCamera } from '../../games/arch-600/vendor/three.module.min.js';

const press = (r, keys, down = true) => { for (const key of keys) input(r, key, down); };
const tapChalk = r => { input(r, 'chalk'); input(r, 'chalk', false); };
function advance(r, seconds) {
  for (let t = STEP; t <= seconds + 1e-10; t += STEP) tick(r);
}
function until(r, done, limitSec = 2) {
  for (let t = 0; t < limitSec && !done(); t += STEP) tick(r);
  assert.ok(done(), `unexpected state at bar ${r.bar}: ${r.fall?.reason ?? r.time}`);
}
// Measure real contact rather than assuming a fixed wrist or flight duration.
// Stop on the simulation instant immediately inside/outside the requested window.
function approach(keys, windowSec, inside, bar = 0) {
  const r = { ...race(), bar };
  press(r, keys);
  const reference = structuredClone(r);
  until(reference, () => reference.bar > bar);
  advance(r, reference.time - windowSec + (inside ? STEP : 0));
  const remaining = reference.time - r.time;
  assert.equal(remaining <= windowSec, inside);
  assert.ok(Math.abs(remaining - windowSec) <= STEP);
  return { r, remaining };
}

test('a returning arm and re-kicked leg reverse immediately without snapping or repeating', () => {
  const r = race(); press(r, 'qp'); until(r, () => r.bar === 1);
  press(r, 'qp', false); advance(r, .1);
  const arm = r.arms[1], leg = r.legs[1];
  assert.ok(arm.velocity < -tuning.reversal.armImpulseRadPerSec && leg.velocity < -tuning.reversal.legImpulseRadPerSec);
  const before = [arm.angle, leg.angle];
  press(r, 'wp');
  assert.deepEqual([arm.angle, leg.angle], before);
  assert.ok(arm.velocity > 0 && leg.velocity > 0);
  const edges = r.events.length;
  press(r, 'wp'); assert.equal(r.events.length, edges);
  tick(r);
  assert.ok(arm.angle > before[0] && leg.angle > before[1]);
  press(r, 'wp', false); advance(r, .5);
  assert.ok(arm.angle < 0 && leg.angle < 0 && r.bar === 1);
});

test('an early cross-body switch still needs a swept catch inside the handoff window', () => {
  for (const inside of [true, false]) {
    const { r, remaining } = approach('qp', tuning.handoff.graceSec, inside);
    press(r, 'qp', false); press(r, 'wo');
    assert.equal(r.handoff.to, 1);
    assert.deepEqual(r.keys, { q: false, w: true, o: true, p: false });
    assert.equal(pose(r).bar, 0);
    advance(r, remaining);
    assert.equal(r.bar, inside ? 1 : 0);
    assert.equal(r.handoff, null);
    if (inside) {
      assert.ok(r.arms[1].velocity > 0);
      until(r, () => r.bar === 2);
      assert.equal(r.dynos, 0);
    }
  }
});

test('brief finger overlap bridges contact, but holding all four still tangles', () => {
  const { r, remaining } = approach('qp', tuning.handoff.graceSec, true);
  press(r, 'wo'); advance(r, remaining);
  assert.equal(r.bar, 1); assert.equal(r.strain, 0); assert.equal(r.move, null);
  tick(r); assert.ok(r.strain > 0);
  until(r, () => r.fall);
  assert.equal(r.fall.reason, 'Tangled up'); assert.equal(r.handoff, null);
});

test('releasing the incoming arm or pausing cancels the transfer, even between ticks', () => {
  for (const pause of [true, false]) {
    const { r, remaining } = approach('qp', tuning.handoff.graceSec, true);
    press(r, 'qp', false); press(r, 'wo');
    if (pause) clearInput(r); else press(r, 'wo', false);
    assert.equal(r.handoff, null);
    advance(r, remaining + .1);
    assert.equal(r.bar, 0); assert.ok(!Object.values(r.keys).some(Boolean));
  }
});

test('an already released chalk tap fires once on the newly free hand, not on an expired order', () => {
  for (const inside of [true, false]) {
    const { r, remaining } = approach('qop', tuning.chalkBuffer.windowSec, inside);
    tapChalk(r);
    assert.ok(chalkQueued(r) && !r.chalk);
    advance(r, remaining);
    assert.equal(r.bar, 3); assert.equal(chalkQueued(r), false);
    assert.deepEqual(r.chalk, inside ? { hand: 1, t: 0 } : null);
    advance(r, .8);
    assert.equal(r.events.filter(e => e === 'chalk').length, +inside);
  }
});

test('a newer chalk press replaces the old one; pause, slip, rescue, reset and finish discard it', () => {
  const { r } = approach('qop', tuning.chalkBuffer.windowSec, false);
  tapChalk(r); advance(r, .05); tapChalk(r);
  const paused = structuredClone(r);
  clearInput(paused); assert.ok(!chalkQueued(paused));
  press(paused, 'qop'); until(paused, () => !paused.move);
  assert.equal(paused.bar, 3); assert.ok(!paused.chalk);
  until(r, () => !r.move); assert.equal(r.chalk.hand, 1);
  for (const bar of [0, 31, 597]) {
    const { r } = approach('qop', tuning.chalkBuffer.windowSec, true, bar);
    tapChalk(r); assert.ok(chalkQueued(r));
    if (bar !== 597) r.grip[r.next] = 0;
    until(r, () => !r.move);
    if (bar === 597) assert.ok(r.finished);
    else {
      assert.equal(r.fall.reason, 'Grip lost');
      if (!bar) until(r, () => !r.fall);
    }
    assert.ok(!r.chalk && !chalkQueued(r) && !r.events.includes('chalk'));
  }
  const fresh = race(); assert.ok(!fresh.handoff && !chalkQueued(fresh) && !fresh.contact);
});

test('recovery coaching waits for a stalled stroke, reacts to release and clears on a new kick or pause', () => {
  const r = race(), { stallSec } = tuning.recoveryCue;
  advance(r, .55); press(r, 'qp');
  advance(r, stallSec - STEP); assert.equal(recoveryHint(r), '');
  advance(r, 2 * STEP); assert.equal(recoveryHint(r), 'Hold Q · Release P');
  input(r, 'p', false);
  assert.match(recoveryHint(r), /^Hold Q · Kick P/);
  input(r, 'p'); assert.equal(recoveryHint(r), '');
  clearInput(r); assert.equal(recoveryHint(r), '');
  advance(r, stallSec + STEP); assert.match(recoveryHint(r), /^Hold (Q \+ P|W \+ O) together$/);
  input(r, 'chalk'); assert.equal(recoveryHint(r), '');
  const late = race(); press(late, 'qp'); until(late, () => late.bar === 1);
  advance(late, stallSec + STEP); assert.equal(recoveryHint(late), 'Switch to W + O');
});

function camera(r, mode, catchAge, reduced = true, t = 0) {
  const camera = new PerspectiveCamera(65, 390 / 844, .027, 2700);
  const cast = { reset() {}, add() {}, link() {}, flush() {} };
  const view = { camera, cast, sky() {}, arch() {}, renderer: { render() {} } };
  View.prototype.render.call(view, r, [], mode, t, { reduced, catchAge });
  return { position: camera.position, rotation: camera.rotation.toArray(), fov: camera.fov };
}

test('both cameras ease only the remaining distance, settling on time without moving the secure pose', () => {
  const { settleSec } = tuning.catchCamera;
  for (const keys of ['qp', 'qop']) {
    const r = race(); press(r, keys); until(r, () => r.bar > 0);
    const secure = pose(r), distance = (r.bar - r.contact.fromBar) * GAP;
    assert.ok(distance > 0 && distance < 2 * GAP);
    for (const mode of ['drone', 'pov']) {
      const from = camera(r, mode, 0), near = camera(r, mode, settleSec - .001);
      const end = camera(r, mode, settleSec + .001);
      if (mode === 'drone') assert.ok(Math.abs(from.position.z - end.position.z - distance) < 1e-8);
      assert.ok(from.position.z > near.position.z && near.position.z > end.position.z);
      assert.deepEqual(end, camera(r, mode, Infinity));
    }
    assert.deepEqual(pose(r), secure);
  }
});

test('reduced motion removes camera kick, helmet bob, fall shake and impact zoom', () => {
  const r = { ...race(), bar: 31 };
  for (const mode of ['drone', 'pov']) {
    assert.deepEqual(camera(r, mode, 0), camera(r, mode, 1, true, .25));
    assert.notDeepEqual(camera(r, mode, 0, false), camera(r, mode, 1, false, .25));
  }
  press(r, 'qwop'); until(r, () => r.fall?.impact, 5);
  for (const mode of ['drone', 'pov']) {
    r.fall.after = 0;
    const impact = camera(r, mode, Infinity);
    r.fall.after = .2;
    assert.deepEqual(camera(r, mode, Infinity, true, .2), impact);
  }
});

test('30, 60 and 144 Hz presentation give identical strokes, dynos and chalk timing', t => {
  globalThis.window = {};
  t.after(() => { delete globalThis.window; });
  let rig;
  director({ renderer: { domElement: {} }, render(r) { rig = r; } });
  const d = window.__TRAILER__;
  function run(hz) {
    const show = seconds => {
      for (let elapsed = 0; elapsed < seconds - 1e-10; elapsed += 1 / hz) d.step(Math.min(1 / hz, seconds - elapsed));
    };
    d.reset(); press(rig, 'qp'); show(.25);
    press(rig, 'qp', false); press(rig, 'wo'); show(.5);
    const hands = d.state(); assert.equal(hands.bar, 2);
    d.reset(); press(rig, 'qop'); show(.5); tapChalk(rig); show(.25);
    assert.equal(rig.bar, 3); assert.equal(rig.chalk.hand, 1);
    return [hands, d.state(), rig.chalk.t];
  }
  const reference = run(60);
  for (const hz of [30, 144]) assert.deepEqual(run(hz), reference);
});

test('resolution decisions use elapsed seconds at 30, 60 and 144 Hz', () => {
  const { intervalSec, cutRatio, restoreRatio } = tuning.resolution;
  for (const hz of [30, 60, 144]) {
    const view = { scale: .8, resize() {} }, dt = 1 / hz;
    for (let time = dt; time < intervalSec - 1e-10; time += dt) View.prototype.adapt.call(view, dt);
    assert.equal(view.scale, .8);
    View.prototype.adapt.call(view, dt);
    View.prototype.adapt.call(view, dt);
    assert.equal(view.scale, .8 + (hz === 30 ? -cutRatio : restoreRatio));
  }
});

test('each feel switch can be disabled for comparison without disabling the core controls', t => {
  const disable = pattern => {
    const previous = pattern.enabled;
    pattern.enabled = false;
    t.after(() => { pattern.enabled = previous; });
  };
  disable(tuning.handoff);
  const { r, remaining } = approach('qp', tuning.handoff.graceSec, true);
  press(r, 'qp', false); press(r, 'wo'); advance(r, remaining);
  assert.equal(r.handoff, null); assert.equal(r.bar, 0);
  disable(tuning.chalkBuffer);
  const flight = approach('qop', tuning.chalkBuffer.windowSec, true).r;
  tapChalk(flight); assert.ok(!chalkQueued(flight));
  until(flight, () => !flight.move); assert.ok(!flight.chalk && flight.bar === 3);
  disable(tuning.catchCamera);
  assert.deepEqual(camera(flight, 'drone', 0), camera(flight, 'drone', Infinity));
  disable(tuning.reversal);
  press(flight, 'qop', false); input(flight, 'w');
  assert.ok(flight.arms[1].velocity < 0);
  disable(tuning.recoveryCue);
  advance(flight, tuning.recoveryCue.stallSec + STEP);
  assert.equal(recoveryHint(flight), '');
});
