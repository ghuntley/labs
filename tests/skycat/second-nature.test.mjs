import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from '../../games/skyspine/vendor/three.module.min.js';
import { tuning } from '../../games/skycat/js/tuning.js';
import { FlightControls, sampleStick, trickIndex } from '../../games/skycat/js/controls.js';
import { FlightClock, carve, steer, fly, thermalStep } from '../../games/skycat/js/flight.js';
import { encumbranceStats } from '../../games/skycat/js/systems.js';
import { ChaseCamera } from '../../games/skycat/js/camera.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);
const rates = [30, 60, 144];
const { buffer, input, timing, handling, effects } = tuning;
const neutral = { x: 0, y: 0 };
const trickSec = buffer.tricks[0].durationSec;

function controller() {
  const tricks = [], swats = [];
  const controls = new FlightControls(
    intent => { tricks.push(intent); return { durationSec: trickSec }; },
    intent => { swats.push(intent); return { durationSec: buffer.swatCooldownSec }; },
  );
  return { controls, tricks, swats };
}

test('stick has a round, rescaled dead zone and full diagonal reach', () => {
  const polar = r => sampleStick(0.6 * r * input.stickRadiusPx, -0.8 * r * input.stickRadiusPx);
  const size = r => Math.hypot(polar(r).x, polar(r).y);
  assert.equal(size(input.deadZoneRatio - 0.001), 0);
  assert.ok(size(input.deadZoneRatio + 0.001) > 0);
  near(size((1 + input.deadZoneRatio) / 2), 0.5 ** input.curvePower);
  near(polar(2).x, 0.6);
  near(polar(2).y, -0.8);
  near(polar(2).dxPx, input.stickRadiusPx * 0.6);
  near(sampleStick(0, 0).x, 0);
  near(sampleStick(3, 0, { ...input, shapedStickEnabled: false }).x, 3 / input.stickRadiusPx);
});

test('newest key wins independently per axis; tricks read it before the pose moves', () => {
  const { controls: c } = controller();
  c.keys.add('KeyA').add('KeyS').add('ArrowRight').add('KeyW');
  assert.deepEqual(c.direction, { x: 1, y: -1 });
  assert.equal(trickIndex(c.direction, 4), 0);
  c.release('ArrowRight');
  assert.equal(trickIndex(c.direction, 4), 5);
  c.release('KeyA');
  assert.equal(trickIndex(c.direction, 4), 1);
  c.release('KeyW');
  assert.equal(trickIndex(c.direction, 4), 2);
  c.release('KeyS');
  assert.equal(trickIndex(c.direction, 4), 4);
});

for (const [action, durationSec, windowSec] of [
  ['trick', trickSec, buffer.trickWindowSec], ['swat', buffer.swatCooldownSec, buffer.swatWindowSec],
]) {
  test(`${action}: inside and at the buffer boundary chain once; 1 ms early does not`, () => {
    for (const marginSec of [-0.001, 0, 0.001]) {
      const { controls: c } = controller();
      const move = c[action];
      move.press(neutral);
      move.advance(durationSec - windowSec + marginSec);
      move.press(c.direction);
      assert.equal(move.advance(windowSec - marginSec - 0.001), false);
      assert.equal(move.advance(0.001), marginSec >= 0);
      assert.equal(move.pending, null);
      assert.equal(move.advance(durationSec), false);
      assert.equal(move.current, null);
    }
  });
}

function queueBoth(c) {
  for (const move of [c.trick, c.swat]) {
    move.press(neutral);
    move.advance(move.remainingSec - 0.05);
    move.press(neutral);
  }
}

test('trick and swat can overlap; newest intent survives release, not another whole cooldown', () => {
  const { controls: c, tricks, swats } = controller();
  queueBoth(c);
  c.keys.add('KeyA').add('Space');
  c.trick.press(c.direction);
  c.release('Space');
  c.release('KeyA');
  c.keys.add('KeyD').add('KeyJ');
  c.swat.press(c.direction);
  c.release('KeyJ');
  c.release('KeyD');
  for (const move of [c.trick, c.swat]) {
    assert.equal(move.advance(0.054), true);
    near(move.remainingSec, move.current.durationSec - 0.004);
    assert.equal(move.advance(move.current.durationSec), false);
  }
  assert.deepEqual(tricks, [neutral, { x: -1, y: 0 }]);
  assert.deepEqual(swats, [neutral, { x: 1, y: 0 }]);
});

for (const transition of ['pause', 'reset']) {
  test(`${transition}: no stale presses, held bonuses, or steering after ${transition === 'reset' ? 'wipeout/re-drop' : 'resume'}`, () => {
    const { controls: c, tricks, swats } = controller();
    queueBoth(c);
    c.keys.add('KeyW');
    c.stick = sampleStick(40, 10);
    c.grabs.add(3);
    c.flares.add('KeyC');
    c.grabDue(timing.grabRepeatSec - 0.001);
    c[transition]();
    assert.deepEqual(c.direction, neutral);
    assert.equal(c.grabbing || c.flaring, false);
    c.grabs.add(4);
    assert.equal(c.grabDue(0.002), false);
    for (const move of [c.trick, c.swat]) {
      near(move.remainingSec, transition === 'pause' ? 0.05 : 0);
      assert.equal(move.advance(0.051), false);
      move.press(c.direction);
    }
    assert.equal(tricks.length, 2);
    assert.equal(swats.length, 2);
  });
}

test('deployment cancels queued freefall moves without granting a free swat or flare', () => {
  const { controls: c } = controller();
  queueBoth(c);
  c.grabs.add('KeyE');
  c.deploy();
  assert.equal(c.trick.current, null);
  assert.equal(c.trick.pending, null);
  near(c.swat.remainingSec, 0.05);
  assert.equal(c.swat.advance(0.051), false);
  assert.equal(c.grabbing || c.flaring, false);
});

test('release just before a grab tick discards it, but another held finger still counts', () => {
  const { controls: c } = controller();
  c.grabs.add('KeyE');
  assert.equal(c.grabDue(timing.grabRepeatSec - 0.001), false);
  c.release('KeyE');
  assert.equal(c.grabDue(0.002), false);
  c.grabs.add('KeyF').add(1);
  assert.equal(c.grabDue(timing.grabRepeatSec - 0.001), false);
  c.release(1);
  assert.equal(c.grabDue(0.002), true);
  near(c.grabSec, 0.001);
  c.flares.add(2).add('KeyC');
  c.release(2);
  assert.equal(c.flaring, true);
  c.release('KeyC');
  assert.equal(c.flaring, false);
});

test('carve hits the start, stop and reversal thresholds without overshoot', () => {
  const { startSec, stopSec, turnSec } = handling;
  assert.ok(carve(0, 1, 1, startSec - 0.001) < 1);
  assert.equal(carve(0, 1, 1, startSec + 0.001), 1);
  assert.ok(carve(1, 0, 1, stopSec - 0.001) > 0);
  assert.equal(carve(1, 0, 1, stopSec + 0.001), 0);
  assert.ok(carve(1, -1, 1, turnSec - 0.001) > 0);
  near(carve(1, -1, 1, turnSec), 0);
  near(carve(1, -1, 1, turnSec + 0.001), -0.001 / startSec);
});

const flight = () => ({ phase: 'freefall', vel: new Vector3(), pos: new Vector3(0, 1400, 0),
  steerX: 0, steerY: 0, bankAngle: 0, momentum: 0, inThermal: false, coyoteThermal: 0 });

test('thermal grace is a continuous ride: one entry, clipped lift, fresh entry after expiry', () => {
  const g = flight();
  assert.equal(thermalStep(g, true, 0.01).entered, true);
  assert.equal(thermalStep(g, false, timing.thermalGraceSec - 0.001).entered, false);
  assert.equal(thermalStep(g, true, 0.01).entered, false);
  thermalStep(g, false, timing.thermalGraceSec - 0.001);
  near(thermalStep(g, false, 0.002).liftSec, 0.001);
  assert.equal(thermalStep(g, false, 0.01).liftSec, 0);
  near(g.vel.y, (0.02 + 2 * timing.thermalGraceSec - 0.001) * timing.thermalLiftMps2);
  assert.equal(thermalStep(g, true, 0.01).entered, true);
});

test('30/60/144 Hz: same dive, reversal, canopy, grab cadence and partial hitstop', () => {
  const runs = rates.map(hz => {
    const g = flight(), clock = new FlightClock();
    const { controls: c } = controller();
    const enc = encumbranceStats(3), gear = { harness: 2, canopy: 1 };
    let elapsedSec = 0, grabs = 0;
    c.grabs.add(1);
    function hold(intent) {
      for (let i = 0; i < hz; i++) elapsedSec += clock.advance(1 / hz, dt => {
        steer(g, intent, dt);
        fly(g, intent, c.flaring, enc, gear, dt);
        g.pos.addScaledVector(g.vel, dt);
        if (c.grabDue(dt)) grabs++;
      });
    }
    hold({ x: 1, y: 1 });
    assert.ok(g.vel.x < 0 && g.vel.z < 0 && g.momentum > 0);
    clock.hitstopSec = effects.hitstopSec;
    hold({ x: -1, y: -1 });
    assert.ok(g.vel.x > 0 && g.vel.z > 0);
    assert.equal(grabs, 4);
    c.deploy();
    g.phase = 'canopy';
    c.flares.add(2);
    hold(neutral);
    assert.equal(g.vel.x, 0);
    assert.equal(g.vel.z, 0);
    assert.ok(g.vel.y > -handling.canopyFallMps);
    near(elapsedSec, 3 - effects.hitstopSec * (1 - effects.hitstopSpeedRatio));
    near(clock.alpha, 0);
    return g;
  });
  assert.deepEqual(runs[0], runs[1]);
  assert.deepEqual(runs[1], runs[2]);
});

test('30/60/144 Hz: hitstop preserves both early taps and the exact thermal exit tail', () => {
  for (const hz of rates) {
    const clock = new FlightClock(), g = flight();
    const { controls: c, tricks, swats } = controller();
    queueBoth(c);
    clock.hitstopSec = effects.hitstopSec;
    thermalStep(g, true, 0.01);
    let elapsedSec = 0, graceSec = 0;
    for (let i = 0; i < hz; i++) clock.advance(1 / hz, dt => {
      elapsedSec += dt;
      for (const action of [c.trick, c.swat]) {
        if (action.advance(dt)) near(elapsedSec - (action.current.durationSec - action.remainingSec), 0.05);
      }
      const { liftSec, entered } = thermalStep(g, false, dt);
      assert.equal(entered, false);
      graceSec += liftSec;
    });
    near(graceSec, timing.thermalGraceSec);
    assert.equal(tricks.length, 2);
    assert.equal(swats.length, 2);
  }
});

test('A/B switches remove early inputs and thermal grace, not the actions themselves', t => {
  const oldBuffer = buffer.enabled;
  t.after(() => { buffer.enabled = oldBuffer; });
  buffer.enabled = false;
  const { controls: c, tricks, swats } = controller();
  queueBoth(c);
  for (const action of [c.trick, c.swat]) assert.equal(action.advance(0.05), false);
  assert.equal(tricks.length, 1);
  assert.equal(swats.length, 1);
  const g = flight(), cfg = { ...timing, thermalGraceEnabled: false };
  assert.equal(thermalStep(g, true, 0.01, cfg).entered, true);
  assert.equal(thermalStep(g, false, 0.01, cfg).liftSec, 0);
});

test('long frames are capped, touchdown stops catch-up and hitstop cannot leak into retry', () => {
  const clock = new FlightClock();
  near(clock.advance(5, () => {}), timing.maxCatchUpSec);
  let finishes = 0;
  clock.advance(0.1, () => { finishes++; clock.hitstopSec = effects.hitstopSec; return false; });
  assert.equal(finishes, 1);
  near(clock.advance(0.05, () => {}), 0.05);
});

test('camera follows relative to the cat at 30/60/144 Hz; shake never feeds back', () => {
  function chase(hz, shakeTimer, reduced) {
    const g = { ...flight(), shakeTimer, bankAngle: 0.3, steerX: 1 };
    const camera = new PerspectiveCamera(), rig = new ChaseCamera(camera);
    rig.ramp(g.pos);
    for (let i = 0; i < hz; i++) {
      g.pos.x -= 50 / hz;
      rig.update(1 / hz, g, g.pos, 1, reduced);
    }
    return { offset: camera.position.sub(g.pos), fov: camera.fov };
  }
  const reference = chase(60, 0, false);
  for (const rate of rates) {
    const run = chase(rate, effects.shakeSec, false);
    near(run.offset.distanceTo(reference.offset), 0);
    near(run.fov, reference.fov);
    const still = chase(rate, effects.shakeSec, true);
    near(still.fov, tuning.camera.baseFovDeg);
    near(still.offset.x, 0);
  }
});
