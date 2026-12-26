import assert from 'node:assert/strict';
import test from 'node:test';
import { Controls, shapeThumb } from '../../games/ute/js/controls.js';
import { advance, honk, resetDriver, steer, turnWheel, updateHorn } from '../../games/ute/js/drive.js';
import { tuning } from '../../games/ute/js/tuning.js';

const ms = 0.001;
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
const animal = (kind, aheadM) => ({ kind, state: 'lurk', vx: 0, pos: { x: -5, z: -aheadM } });
function drive(...animals) {
  const controls = new Controls();
  const s = { x: 0, z: 0, speed: 40, vx: 0, vz: -40, heading: 0, offroad: 0, animals };
  resetDriver(s, controls);
  return { s, controls };
}

test('overlapping directions follow the last physical press, not autorepeat or a released alias', () => {
  const c = new Controls();
  c.press('KeyA', 'left');
  c.press('KeyD', 'right');
  assert.equal(c.press('KeyA', 'left'), false);
  assert.equal(c.steer, -1);
  c.press('ArrowLeft', 'left');
  assert.equal(c.steer, 1);
  c.release('ArrowLeft');
  assert.equal(c.steer, -1);
  c.release('KeyD');
  assert.equal(c.steer, 1);
  c.drag(1);
  assert.equal(c.steer, -1);
  c.drag(0);
  assert.equal(c.steer, 1);
  c.release('KeyA');
  assert.equal(c.steer, 0);
});

test('releasing one source leaves the other finger and keyboard pedals alone', () => {
  const c = new Controls();
  c.press(1, 'gas');
  c.press('KeyW', 'gas');
  c.press(3, 'brake');
  c.drag(-0.5);
  c.release(1);
  c.release(1); // lost capture after pointerup
  assert.ok(c.has('gas') && c.has('brake') && c.steer > 0);
  c.release('KeyW');
  assert.ok(!c.has('gas') && c.has('brake'));
});

test('the thumb is quiet inside the slack, precise outside it and symmetric up to full lock', () => {
  const { deadZoneRatio } = tuning.thumb;
  for (const sign of [-1, 1]) {
    assert.equal(shapeThumb(sign * (deadZoneRatio - 0.001)), 0);
    assert.ok(sign * shapeThumb(sign * (deadZoneRatio + 0.001)) > 0);
    assert.ok(sign * shapeThumb(sign * 0.5) < 0.5);
    assert.equal(shapeThumb(sign), sign);
    assert.equal(shapeThumb(sign * 2), sign);
  }
  assert.equal(shapeThumb(0.5), -shapeThumb(-0.5));
});

test('one released honk catches the front of the mob just inside its window, not the tail just outside', () => {
  const { rangeM, bufferSec, boltMps } = tuning.horn;
  const early = animal('roo', rangeM + 1), late = animal('roo', rangeM + 2);
  const { s, controls } = drive(early, late);
  controls.press('KeyH', 'horn');
  honk(s);
  controls.release('KeyH');
  assert.equal(early.vx, 0);
  s.z = -1;
  updateHorn(s, bufferSec - ms);
  assert.equal(early.vx, -boltMps);
  assert.equal(early.state, 'cross');
  s.z = -2;
  updateHorn(s, 2 * ms);
  assert.equal(late.vx, 0);
  assert.equal(s.horn, null);
});

test('an in-range emu turns immediately and only once per tap; spent or unaffected hazards ignore it', () => {
  const emu = { ...animal('emu', 10), state: 'cross', vx: 8 };
  const ignored = [animal('wombat', 5), animal('camel', 5), animal('roo', -1),
    { ...animal('roo', 5), passed: true }, { ...animal('emu', 5), state: 'gone' }];
  const { s } = drive(emu, ...ignored);
  honk(s);
  assert.equal(emu.vx, -8);
  updateHorn(s, 0.1);
  assert.equal(emu.vx, -8);
  honk(s);
  assert.equal(emu.vx, 8);
  assert.ok(ignored.every(a => a.vx === 0));
});

test('pause clears held and pending inputs and partial time; resume never plays the pre-pause tick', () => {
  const roo = animal('roo', tuning.horn.rangeM + 1);
  const { s, controls } = drive(roo);
  controls.drag(1);
  controls.press(2, 'gas');
  s.steer = -1;
  honk(s);
  advance(s, tuning.fixedStep.stepSec - ms, assert.fail);
  resetDriver(s, controls);
  assert.equal(controls.steer, 0);
  assert.equal(s.steer, 0);
  assert.ok(!controls.has('gas'));
  assert.equal(advance(s, 2 * ms, assert.fail), 1);
  s.z = -2;
  advance(s, 0.05, dt => updateHorn(s, dt));
  assert.equal(roo.vx, 0);
});

test('death stops catch-up immediately and neither the old horn nor the old driver can affect a retry', () => {
  const { s, controls } = drive();
  controls.press('KeyD', 'right');
  honk(s);
  let elapsed = 0;
  advance(s, 0.1, dt => {
    elapsed += dt;
    s.ended = true;
    resetDriver(s, controls);
  });
  close(elapsed, tuning.fixedStep.stepSec);
  advance(s, 0.1, assert.fail);
  honk(s);
  assert.equal(s.horn, null);
  const retry = { animals: [animal('roo', 20)], z: 0 };
  resetDriver(retry, controls);
  updateHorn(retry, ms);
  assert.equal(retry.animals[0].vx, 0);
  assert.equal(controls.steer, 0);
});

test('lock, release and countersteer each cross their own boundary; release cannot start a turn', () => {
  const { lockSec, releaseSec, countersteerSec } = tuning.steering;
  assert.equal(turnWheel(0, 0, lockSec), 0);
  assert.ok(turnWheel(0, 1, ms) > 0);
  assert.ok(turnWheel(0, 1, lockSec - ms) < 1);
  assert.equal(turnWheel(0, 1, lockSec + ms), 1);
  assert.ok(turnWheel(1, 0, releaseSec - ms) > 0);
  assert.equal(turnWheel(1, 0, releaseSec + ms), 0);
  assert.ok(turnWheel(1, -1, countersteerSec - ms) > 0);
  close(turnWheel(1, -1, countersteerSec + ms), -ms / lockSec);
  assert.equal(turnWheel(1, -1, countersteerSec + lockSec + ms), -1);
});

test('idle steering does not rotate a parked ute; the handbrake keeps its slide', () => {
  const { s } = drive();
  const parked = { ...s, speed: 0, vz: 0 };
  steer(parked, 1, false, 0.1);
  assert.equal(parked.heading, 0);
  s.heading = 0.2;
  const hand = { ...s };
  const gripSlip = steer(s, 0, false, 0.1);
  const handSlip = steer(hand, 0, true, 0.1);
  assert.ok(s.heading < hand.heading && hand.heading === 0.2);
  assert.ok(handSlip > gripSlip);
});

test('the stepper retains fractions, caps a stall and keeps interpolation bounded', () => {
  const { s } = drive();
  const { stepSec, maxCatchUpSec } = tuning.fixedStep;
  let elapsed = 0;
  const step = dt => { close(dt, stepSec); elapsed += dt; };
  advance(s, stepSec - ms, step);
  close(elapsed, 0);
  close(advance(s, 2 * ms, step), ms / stepSec);
  close(elapsed, stepSec);
  advance(s, 10, step);
  close(elapsed + s.remainderSec, stepSec + ms + maxCatchUpSec);
});

test('30, 60 and 144 Hz give the same highway dodge, horn reaction and recovery', () => {
  function replay(hz) {
    const { s, controls } = drive();
    const step = dt => {
      steer(s, controls.steer, false, dt);
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      updateHorn(s, dt);
    };
    const run = sec => {
      for (let time = 0; time < sec - 1e-9; time += 1 / hz) {
        const alpha = advance(s, 1 / hz, step);
        assert.ok(alpha >= 0 && alpha <= 1);
      }
    };
    // At 40 m/s the animals cross the range limit 1 ms either side of expiry.
    const { rangeM, bufferSec } = tuning.horn;
    const inside = animal('roo', rangeM + s.speed * (bufferSec - ms));
    const outside = animal('roo', rangeM + s.speed * (bufferSec + ms));
    s.animals.push(inside, outside);
    honk(s);
    run(1 / 3);
    assert.ok(inside.vx < 0);
    assert.equal(outside.vx, 0);
    controls.press('KeyD', 'right');
    run(1 / 3);
    assert.ok(s.x > 0);
    controls.release('KeyD');
    run(1);
    assert.ok(Math.abs(s.heading) < 0.01 && s.x > 1.5 && s.x < 4);
    return [s.x, s.z, s.heading, s.vx, s.vz];
  }
  assert.deepEqual(replay(30), replay(60));
  assert.deepEqual(replay(144), replay(60));
});

test('every pattern can be switched off for comparison', t => {
  for (const name of ['newestDirection', 'thumb', 'fixedStep', 'steering', 'horn']) {
    const pattern = tuning[name];
    t.after(() => { pattern.enabled = true; });
    pattern.enabled = false;
  }
  const roo = animal('roo', 10);
  const { controls, s } = drive(roo);
  controls.press('KeyA', 'left');
  controls.press('KeyD', 'right');
  assert.equal(controls.steer, 0);
  assert.equal(shapeThumb(0.1), 0.1);
  assert.ok(turnWheel(0, 1, tuning.steering.lockSec) < 1);
  honk(s);
  assert.ok(roo.vx < 0);
  assert.equal(s.horn, null);
  advance(s, 0.025, dt => close(dt, 0.025));
});
