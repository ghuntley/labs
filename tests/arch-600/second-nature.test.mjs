import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEP, race, tick, input, clearInput, opposed, pose, GAP } from '../../games/arch-600/js/race.js';
import { tuning } from '../../games/arch-600/js/tuning.js';
import { recoveryHint } from '../../games/arch-600/js/main.js';
import { director } from '../../games/arch-600/js/trailer.js';
import { View } from '../../games/arch-600/js/view.js';
import { PerspectiveCamera } from '../../games/arch-600/vendor/three.module.min.js';

const press = (r, keys, down = true) => { for (const key of keys) input(r, key, down); };
function advance(r, seconds) {
  for (let t = STEP; t <= seconds + 1e-10; t += STEP) tick(r);
}
function until(r, done, limitSec = 2) {
  for (let t = 0; t < limitSec && !done(); t += STEP) tick(r);
  assert.ok(done(), `unexpected state at bar ${r.bar}: ${r.fall?.reason ?? r.time}`);
}
// Stop one simulation instant inside/outside the handoff window at real contact.
function approach(inside) {
  const r = race(), windowSec = tuning.handoff.graceSec;
  press(r, 'qp');
  const reference = structuredClone(r);
  until(reference, () => reference.bar > 0);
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
    const { r, remaining } = approach(inside);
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
  const { r, remaining } = approach(true);
  press(r, 'wo'); advance(r, remaining);
  assert.equal(r.bar, 1); assert.equal(opposed(r), false); assert.equal(r.move, null);
  tick(r); assert.ok(opposed(r));
  until(r, () => r.fall);
  assert.ok(r.pitch < tuning.balance.tumblePitchRad);
  assert.equal(r.fall.reason, 'Tangled up'); assert.equal(r.handoff, null);
});

test('only a live throw can overbalance; letting go or losing focus keeps the pivot', () => {
  const { maxSwingRad, tumblePitchRad } = tuning.balance;
  for (const bar of [0, 30, 31, 599]) {
    const r = { ...race(), bar, angle: maxSwingRad - .01, omega: 2 };
    press(r, 'qop');
    const returning = { ...structuredClone(r), omega: -2 };
    const idle = { ...structuredClone(r), pitch: tumblePitchRad + .01, spin: -5 };
    clearInput(idle);
    tick(r); tick(returning); tick(idle);
    assert.equal(r.fall.reason, 'Overbalanced'); assert.equal(returning.fall, null);
    assert.equal(idle.fall, null); assert.equal(pose(idle).right, 0);
    advance(idle, 60);
    assert.equal(idle.fall, null); assert.equal(idle.bar, bar);
    assert.ok(!idle.events.includes('fall') && !idle.events.includes('ropeCatch'));
  }
});

test('a Bar 1 counter-swing cannot throw the player off after the last touch ends', () => {
  const r = race(); press(r, 'qp'); advance(r, .35); press(r, 'qp', false);
  assert.equal(r.bar, 1);
  advance(r, .35); press(r, 'qop'); advance(r, 1.2); press(r, 'qop', false);
  assert.ok(r.omega < -2 && !r.move && !r.fall);
  advance(r, 16);
  assert.equal(r.bar, 1); assert.equal(r.next, 1); assert.equal(pose(r).left, 0);
  assert.ok(!r.events.includes('fall') && !r.events.includes('ropeCatch'));
  press(r, 'wo'); until(r, () => r.bar === 2);
});

test('the rope reaches full tension for a slow frame and hands control back on time', () => {
  const r = race(), { arrestSec, recoverySec } = tuning.rope;
  press(r, 'qwop'); until(r, () => r.fall?.caught);
  const { depth } = r.fall;
  advance(r, arrestSec); assert.equal(r.fall.drop, depth);
  tick(r); assert.ok(r.fall.drop < depth);
  advance(r, recoverySec - r.fall.after);
  assert.ok(r.fall && r.fall.drop > 0);
  tick(r); assert.equal(r.fall, null); assert.equal(pose(r).right, 0);
  advance(r, 61); assert.deepEqual(r.events.slice(-2), ['fall', 'ropeCatch']);
  press(r, 'qp'); until(r, () => r.bar === 1);
});

test('releasing the incoming arm or pausing cancels the transfer, even between ticks', () => {
  for (const pause of [true, false]) {
    const { r, remaining } = approach(true);
    press(r, 'qp', false); press(r, 'wo');
    if (pause) clearInput(r); else press(r, 'wo', false);
    assert.equal(r.handoff, null);
    advance(r, remaining + .1);
    assert.equal(r.bar, 0); assert.ok(!Object.values(r.keys).some(Boolean));
  }
});

test('the only hand state is pose and input: no consumables or extra actions on the bar or in flight', () => {
  const r = race();
  const fields = new Set(['bar', 'elapsed', 'time', 'cueSinceSec', 'started', 'finished', 'angle', 'omega', 'pitch',
    'spin', 'arms', 'legs', 'keys', 'handoff', 'sway', 'wind', 'move', 'contact', 'next', 'fall', 'combo', 'chain',
    'best', 'dynos', 'events']);
  const check = () => {
    assert.deepEqual(new Set(Object.keys(r)), fields);
    for (const arm of r.arms) assert.deepEqual(Object.keys(arm), ['angle', 'velocity']);
    const before = structuredClone(r);
    for (const key of ['c', 'shift', 'look', 'unknown']) { input(r, key); input(r, key, false); }
    assert.deepEqual(r, before);
  };
  check(); press(r, 'qop'); until(r, () => r.move); check();
  assert.deepEqual(new Set(Object.keys(r.move)), new Set(['hand', 'count', 'speed', 'length', 'x', 'y', 'vy', 'duration', 'age', 'perfect']));
  until(r, () => !r.move); check();
  assert.equal(r.bar, 3); assert.equal(r.next, 1);
  press(r, 'qop', false); press(r, 'wo'); until(r, () => r.bar === 4);
});

test('a mid-flight pause clears all pads; rescue, wipeout and finish ignore further presses', () => {
  for (const bar of [0, 31, 597]) {
    const r = { ...race(), bar };
    press(r, 'qop'); until(r, () => r.move);
    clearInput(r); assert.ok(!Object.values(r.keys).some(Boolean));
    if (bar === 597) press(r, 'qop');
    until(r, () => !r.move);
    if (bar === 597) assert.ok(r.finished);
    else assert.equal(r.fall.reason, 'Missed dyno');
    press(r, 'qwop'); assert.ok(!Object.values(r.keys).some(Boolean));
    assert.equal(r.handoff, null);
    if (!bar) {
      until(r, () => !r.fall);
      assert.equal(r.contact, null); assert.equal(recoveryHint(r), '');
    }
  }
});

test('recovery coaching waits for a stalled stroke, reacts to release and clears on a new kick or pause', () => {
  const r = race(), { stallSec } = tuning.recoveryCue;
  press(r, 'p'); advance(r, .25); press(r, 'q');
  advance(r, stallSec - STEP); assert.equal(recoveryHint(r), '');
  advance(r, 2 * STEP); assert.equal(recoveryHint(r), 'Hold Q · Release P');
  input(r, 'p', false);
  assert.match(recoveryHint(r), /^Hold Q · Kick P/);
  input(r, 'p'); assert.equal(recoveryHint(r), '');
  clearInput(r); assert.equal(recoveryHint(r), '');
  advance(r, stallSec + STEP); assert.match(recoveryHint(r), /^Hold (Q \+ P|W \+ O) together$/);
  input(r, r.next ? 'w' : 'q'); assert.equal(recoveryHint(r), '');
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

test('30, 60 and 144 Hz presentation give identical strokes, dynos and resting poses', t => {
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
    d.reset(); press(rig, 'qop'); show(.75);
    assert.equal(rig.bar, 3); assert.equal(rig.next, 1);
    const dyno = d.state();
    press(rig, 'qop', false); show(6);
    assert.equal(rig.bar, 3); assert.equal(rig.fall, null);
    return [hands, dyno, d.state()];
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
  const { r, remaining } = approach(true);
  press(r, 'qp', false); press(r, 'wo'); advance(r, remaining);
  assert.equal(r.handoff, null); assert.equal(r.bar, 0);
  const flight = race(); press(flight, 'qop'); until(flight, () => flight.bar === 3);
  disable(tuning.catchCamera);
  assert.deepEqual(camera(flight, 'drone', 0), camera(flight, 'drone', Infinity));
  disable(tuning.reversal);
  press(flight, 'qop', false); input(flight, 'w');
  assert.ok(flight.arms[1].velocity < 0);
  disable(tuning.recoveryCue);
  advance(flight, tuning.recoveryCue.stallSec + STEP);
  assert.equal(recoveryHint(flight), '');
});
