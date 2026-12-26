import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera } from '../../games/skyspine/vendor/three.module.min.js';
import { Race } from '../../games/skyspine/js/main.js';
import { View } from '../../games/skyspine/js/view.js';
import { trickPose } from '../../games/skyspine/js/bike.js';
import { chunk, origin } from '../../games/skyspine/js/course.js';
import { racer, step, disarm, MAX_SPEED } from '../../games/skyspine/js/race.js';
import { encode } from '../../games/skyspine/js/net.js';
import { tuning } from '../../games/skyspine/js/tuning.js';
import { registry } from '../../services/realtime/registry.mjs';

const dt = tuning.stepSec, epsilonSec = 0.001;
const { lip } = chunk(0);
const taps = { flipTap: { steer: -1 }, trickTap: { stickY: -1 } };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);
function advance(r, seconds, held = {}) {
  for (let left = seconds; left > tuning.clockToleranceSec; left -= dt) step(r, held, Math.min(dt, left));
}
function launch(ageSec, v = 18, charge = 1) {
  const r = { ...racer(lip - 0.01), v, charge };
  step(r, { tuck: true }, dt);
  assert.ok(r.air && !r.charge && r.flight > 0 && r.flight < dt);
  advance(r, ageSec - r.flight, { tuck: true });
  near(r.flight, ageSec);
  return r;
}

test('a released directional tap survives to the first possible hop, but not beyond the buffer', () => {
  for (const delta of [-epsilonSec, 0, epsilonSec]) {
    const r = racer();
    step(r, taps, dt);
    assert.deepEqual(r.combo, []);
    advance(r, tuning.aerialBufferSec + delta - dt);
    step(r, { jump: true, steer: 1, flip: false, trick: false }, dt);
    assert.ok(r.air);
    assert.deepEqual(r.combo, delta > 0 ? [] : ['corkLeft', 'barspin']);
    assert.ok(!r.queuedFlip && !r.queuedTrick);
  }
});

test('takeoff keeps the newest tap per channel, never replays one, and respects individual cancellations', () => {
  for (const cancel of [undefined, 'flip', 'trick']) {
    const r = { ...racer(lip - 1.6), v: 18 };
    step(r, taps, dt);
    step(r, { flipTap: { steer: 1 } }, dt);
    if (cancel) disarm(r, cancel);
    while (!r.air && r.time < tuning.aerialBufferSec) step(r, {}, dt);
    assert.ok(r.air && r.jumps === 1);
    const expected = [cancel !== 'flip' && 'corkRight', cancel !== 'trick' && 'barspin'].filter(Boolean);
    assert.deepEqual(r.combo, expected);
    advance(r, 1.2);
    assert.ok(!r.flip && !r.trick);
    assert.deepEqual(r.combo, expected);
  }
  const r = racer();
  step(r, taps, dt);
  advance(r, tuning.aerialBufferSec / 2);
  step(r, { trickTap: { stickY: 1 } }, dt);
  advance(r, tuning.aerialBufferSec / 2);
  step(r, { jump: true }, dt);
  assert.deepEqual(r.combo, ['noHander']);
});

test('late release uses the held preload once, measured from the fractional lip crossing', () => {
  for (const delta of [-epsilonSec, 0, epsilonSec]) {
    const r = launch(tuning.pumpGraceSec + delta), plain = structuredClone(r);
    step(plain, {}, dt);
    step(r, { jump: true }, dt);
    const earned = delta <= 0;
    assert.equal(r.style, earned ? tuning.pumpPoints : 0);
    near(r.v - plain.v, earned ? tuning.pumpBoostMps : 0);
    assert.equal(r.vy > plain.vy, earned);
    near(r.flight, plain.flight);
    assert.ok(!r.pumpGrace && !r.pump && !r.charge);
    const vy = r.vy;
    step(r, { jump: true }, dt);
    assert.ok(r.vy < vy && r.jumps === 1);
    assert.equal(r.style, earned ? tuning.pumpPoints : 0);
  }
});

test('late pump honours the roll-out floor, charge curve and speed cap; no free midair press or second pump', () => {
  const boosts = [0, 0.5, 1].map(charge => {
    const r = launch(0.04, 18, charge);
    step(r, { jump: true }, dt);
    return r.v;
  });
  assert.ok(boosts[0] < boosts[1] && boosts[1] < boosts[2]);
  for (const v of [5, MAX_SPEED]) {
    const r = launch(0.04, v), plain = structuredClone(r);
    step(plain, {}, dt); step(r, { jump: true }, dt);
    assert.equal(r.v, plain.v);
    assert.ok(r.v <= MAX_SPEED && r.vy > plain.vy);
  }
  for (const pumped of [false, true]) {
    const r = racer(lip - 0.3);
    if (pumped) step(r, { jump: true }, dt);
    while (!r.air && r.time < 0.1) step(r, { tuck: pumped }, dt);
    assert.ok(r.air && !r.pumpGrace);
    step(r, { tuck: true }, dt);
    step(r, { jump: true }, dt);
    assert.equal(r.style, pumped ? tuning.pumpPoints : 0);
    assert.equal(r.jumps, 1);
  }
});

test('pause cancels pending moves and pump grace, not an airborne move already in progress', () => {
  const approach = racer(lip - 0.3);
  step(approach, { ...taps, jump: true }, dt);
  assert.ok(approach.queuedFlip && approach.queuedTrick && approach.pump);
  disarm(approach);
  advance(approach, 0.08);
  assert.ok(approach.air && !approach.style && !approach.combo.length);
  const air = launch(0.03);
  step(air, { ...taps, tuck: true }, dt);
  step(air, { ...taps, tuck: true }, dt);
  assert.ok(air.queuedFlip && air.queuedTrick && air.pumpGrace);
  disarm(air);
  assert.ok(!air.tuck && !air.pumpGrace && !air.queuedFlip && !air.queuedTrick);
  step(air, { jump: true }, dt);
  assert.ok(!air.style && air.flip && air.trick);
  advance(air, 1.2);
  assert.deepEqual(air.combo, ['corkLeft', 'barspin']);
});

test('a fall, inputs during recovery and a new ride leave no pending actions', () => {
  const r = { ...racer(lip - 0.4), x: 1.6 };
  step(r, { ...taps, jump: true }, dt);
  assert.ok(r.crash && !r.pump && !r.queuedFlip && !r.queuedTrick);
  while (r.crash) step(r, { ...taps, tuck: true }, dt);
  for (const rider of [r, racer(lip - 0.4)]) {
    advance(rider, 0.075);
    assert.ok(rider.air && !rider.pumpGrace && !rider.style && !rider.combo.length);
  }
});

test('on the timber deck the bike responds at once, reverses promptly and carries less than 10 cm on release', () => {
  const r = racer(26);
  step(r, { steer: 1 }, dt);
  assert.ok(r.vx > 0 && r.x > 0 && r.steer > 0);
  advance(r, tuning.carveStartSec - dt, { steer: 1 });
  near(r.steer, 0.9);
  advance(r, 0.25 - tuning.carveStartSec, { steer: 1 });
  const release = r.x, reverse = structuredClone(r), partial = structuredClone(r);
  advance(partial, tuning.carveStopSec, { steer: 0.35 });
  near(partial.steer, 0.35 + (r.steer - 0.35) * 0.1);
  advance(reverse, 0.025, { steer: -1 });
  assert.ok(reverse.vx < 0 && reverse.steer < 0);
  const initial = r.steer;
  let farthest = r.x;
  while (r.time < 0.25 + tuning.carveStopSec - tuning.clockToleranceSec) {
    step(r, {}, Math.min(dt, 0.25 + tuning.carveStopSec - r.time));
    farthest = Math.max(farthest, r.x);
  }
  near(r.steer, initial * 0.1);
  assert.ok(farthest - release < 0.1 && r.vx < 0);
});

test('switching off individual patterns preserves the original inputs and in-flight commitments', t => {
  const defaults = { ...tuning };
  t.after(() => Object.assign(tuning, defaults));
  tuning.aerialBufferEnabled = false;
  const r = racer();
  step(r, taps, dt); step(r, { jump: true }, dt);
  assert.deepEqual(r.combo, []);
  step(r, taps, dt);
  assert.deepEqual(r.combo, ['corkLeft', 'barspin']);
  tuning.latePumpEnabled = false;
  const late = launch(0.05);
  step(late, { jump: true }, dt);
  assert.equal(late.style, 0);
  tuning.quickCarveEnabled = false;
  const old = racer(26);
  advance(old, 0.25, { steer: 1 });
  const release = old.x;
  advance(old, 0.25);
  assert.ok(old.x - release > 0.5);
});

test('the real accumulator at 30/60/144 Hz preserves taps, launch, bank and valid ridge-v1 snapshots', () => {
  const { validate } = registry.get('skyspine').liveModes['ridge-v1'];
  function run(hz) {
    const r = { ...racer(lip - 1.1), v: 18, charge: 0.8 }, hits = [];
    const race = Object.assign(Object.create(Race.prototype), {
      r, screen: 'play', run: 1, input: {}, last: 1000, lastSent: 0, accumulator: 0, split: 0,
      bots: [], peers: new Map(), hud() {}, view: { adapt() {}, draw() {} }, audio: { update() {}, hit: id => hits.push(id) },
    });
    let sec = 0, previous;
    function through(endSec, keys) {
      race.input.keys = keys;
      while (sec < endSec) {
        sec = Math.min(endSec, sec + 1 / hz);
        race.frame(1000 + sec * 1000);
        const wire = encode(r, 1);
        assert.ok(validate(wire, previous));
        previous = wire;
      }
    }
    through(0.125, { tuck: true, steer: 0.45, flipTap: { steer: 1 }, trickTap: { stickY: -1 } });
    assert.deepEqual(r.combo, ['corkRight', 'barspin']);
    through(0.2, { jump: true, steer: -0.3 });
    assert.equal(r.style, tuning.pumpPoints);
    through(3, {});
    near(r.time, 3);
    assert.ok(r.bank && !r.crash);
    assert.equal(hits.filter(id => id === 'bank').length, 1);
    return { r, hits };
  }
  const baseline = run(60);
  for (const hz of [30, 144]) assert.deepEqual(run(hz), baseline);
});

test('steady cameras keep a fixed lens and level horizon, with no shake or change to the wire stunt', () => {
  const view = Object.assign(Object.create(View.prototype), {
    camera: new PerspectiveCamera(), aspect: 390 / 844, base: origin(0), steady: true,
  });
  const ground = { ...racer(30), land: 1, lean: 0.6, steer: 1 };
  const air = { ...racer(65), air: 5, v: MAX_SPEED, flip: 'backflip', flipPhase: 0.5, trick: 'tabletop', phase: 0.5 };
  const pose = trickPose(air), before = encode(air, 1);
  for (const chase of [false, true]) {
    assert.equal(view.follow(ground, trickPose(ground), chase, dt), 0);
    const fov = view.camera.fov;
    view.follow(air, pose, chase, dt);
    assert.equal(view.camera.fov, fov);
    assert.equal(view.camera.rotation.z, 0);
    assert.ok(Math.abs(view.camera.rotation.x) < Math.PI / 2);
  }
  assert.deepEqual(encode(air, 1), before);
  view.steady = false;
  assert.notEqual(view.follow(ground, trickPose(ground), false, dt), 0);
  view.follow(air, pose, false, dt);
  assert.ok(view.camera.rotation.x > Math.PI / 2);
});
