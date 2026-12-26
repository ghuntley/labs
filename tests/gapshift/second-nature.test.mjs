import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera } from '../../games/skyspine/vendor/three.module.min.js';
import { block, COAST } from '../../games/gapshift/js/course.js';
import { disarm, racer, releaseVerdict, step, TICK } from '../../games/gapshift/js/race.js';
import { inputTimeline } from '../../games/gapshift/js/input.js';
import { tuning } from '../../games/gapshift/js/tuning.js';
import { View } from '../../games/gapshift/js/view.js';
import { trickPose } from '../../games/gapshift/js/bike.js';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);
const neutral = { steer: 0, stickY: 0, tuck: false, flip: false, trick: false };
const both = { flipTap: { steer: -1 }, trickTap: { stickY: -1 } };
const insideSec = Math.floor(tuning.aerialBufferSec / TICK) * TICK;
const outsideSec = insideSec + TICK;
function ride(r, sec, input = {}) {
  for (let t = 0; t < sec - TICK / 2; t += TICK) step(r, input, r.time + TICK);
}
// At free-roll speed the front wheel crosses the kicker this long AFTER
// the step that reads the tap. Start halfway between physics samples.
function runUp(delaySec) {
  return Object.assign(racer(), { s: block(0).kicker - 12 * (delaySec + TICK / 2), v: 12 });
}

test('an input edge belongs to its own physics interval, once, even after button-up', () => {
  const q = inputTimeline();
  q.record({ ...neutral, tuck: true }, 0);
  q.record({ ...neutral, jump: true, ...both, flip: true }, 0.150);
  q.record(neutral, 0.151);
  assert.equal(q.sample(0.149).tuck, true);
  const k = q.sample(0.152);
  assert.ok(k.jump && !k.flip && !k.tuck);
  assert.deepEqual(k.flipTap, both.flipTap);
  assert.deepEqual(k.trickTap, both.trickTap);
  q.sample(0.152 + TICK);
  assert.ok(!k.jump && !k.flipTap && !k.trickTap);
});

test('touch cancellation drops one channel; pause/reset drains held and future events', () => {
  const q = inputTimeline();
  q.record({ ...neutral, tuck: true }, 0);
  q.sample(0.01);
  q.record({ ...neutral, jump: true, ...both, steer: 1 }, 0.05);
  q.cancel('tuck'); q.cancel('flip');
  const k = q.sample(0.06);
  assert.ok(!k.jump && !k.tuck && !k.flipTap && k.trickTap && k.steer === 1);
  q.record({ ...neutral, tuck: true, ...both }, 0.07);
  q.cancel();
  assert.deepEqual(q.sample(2), { ...neutral, jump: false, flipTap: false, trickTap: false });
});

test('30, 60 and 144 Hz deliver the same carve, tow release, takeoff, trick and bank', async () => {
  // Use the real frame accumulator and tick controller without constructing WebGL.
  globalThis.location = { search: '?demo=1' };
  let Game;
  try { ({ Game } = await import('../../games/gapshift/js/main.js')); } finally { delete globalThis.location; }
  function replay(hz) {
    const q = inputTimeline(), r = racer(), line = [];
    let verdict, move;
    const game = Object.assign(Object.create(Game.prototype), {
      r, screen: 'play', input: { sample: q.sample, clear: q.cancel }, last: 1000, accumulator: 0, clock: 0,
      audio: { hit() {}, update() {} }, view: { draw() {}, adapt() {} }, hud() {},
      tick(endSec) {
        Game.prototype.tick.call(this, endSec);
        if (r.release) verdict = r.release.label;
        if (r.trick) move = r.trick;
        line.push(r.x);
      },
    });
    // Include exact tick boundaries and a whole tap between renders.
    for (const [sec, input] of [[0, { tuck: true }], [0.3, { tuck: true, steer: 1 }],
      [0.35, { tuck: true }], [0.52, { tuck: true, steer: -1 }], [0.57, { tuck: true }],
      [3.225, { jump: true }], [4.327, { trick: true, trickTap: { stickY: -1 } }], [4.328, {}]]) {
      q.record({ ...neutral, ...input }, 1 + sec);
    }
    for (let elapsed = 1 / hz; elapsed < 6 - TICK / 2; elapsed += 1 / hz) game.frame(1000 * (1 + elapsed));
    game.frame(7000);
    near(game.clock, 6);
    assert.equal(verdict, 'Perfect release');
    assert.equal(move, 'barspin');
    assert.equal(r.bonus, 'Tunnel stunt');
    assert.ok(r.cleared && r.bank && !r.release);
    return { line, r };
  }
  const reference = replay(60);
  for (const hz of [30, 144]) assert.deepEqual(replay(hz), reference);
});

test('released taps survive just inside takeoff grace, expire just outside, and never repeat', () => {
  for (const delay of [insideSec, outsideSec]) {
    const r = runUp(delay);
    ride(r, TICK, both);
    ride(r, delay - TICK);
    assert.equal(r.flight, 0);
    ride(r, TICK);
    assert.ok(r.flight);
    assert.deepEqual(r.combo, delay === insideSec ? ['corkLeft', 'barspin'] : []);
    assert.ok(!r.queuedFlip && !r.queuedTrick);
    ride(r, 1.2);
    assert.equal(r.combo.length, delay === insideSec ? 2 : 0);
  }
});

test('the newest re-tap wins, independently of the other channel; stale orders expire even in slow motion', () => {
  const r = runUp(0);
  ride(r, TICK, { trickTap: true });
  ride(r, 0.49);
  ride(r, TICK, { trickTap: { steer: 1 }, flipTap: true });
  ride(r, TICK, { trickTap: { steer: -1 } });
  ride(r, 0.15);
  assert.deepEqual(r.combo, ['tailwhip', 'backflip', 'tabletop']);
  r.slow = 0.46;
  ride(r, TICK, both);
  ride(r, insideSec);
  assert.ok(r.queuedFlip && r.queuedTrick);
  ride(r, TICK);
  assert.ok(!r.queuedFlip && !r.queuedTrick);
});

test('pause, cancellation, touchdown, bail and reset cannot replay an aerial', () => {
  for (const name of [undefined, 'flip', 'trick']) {
    const r = runUp(insideSec);
    ride(r, TICK, both);
    disarm(r, name);
    ride(r, insideSec);
    assert.deepEqual(r.combo, name === 'flip' ? ['barspin'] : name === 'trick' ? ['corkLeft'] : []);
  }
  const r = runUp(insideSec);
  ride(r, TICK, both);
  r.x = 3.63; r.steer = 1;
  ride(r, TICK, { steer: 1 });
  assert.ok(r.crash && !r.queuedFlip && !r.queuedTrick);
  const fresh = racer();
  ride(fresh, TICK, { jump: true });
  assert.deepEqual(fresh.combo, []);
  fresh.vy = -10;
  ride(fresh, TICK, both);
  assert.ok(fresh.land && !fresh.queuedFlip && !fresh.queuedTrick);
  ride(fresh, TICK, { jump: true });
  assert.deepEqual(fresh.combo, []);
});

test('steering starts immediately, reaches speed, stops without residual drift, and reverses faster', () => {
  const r = racer();
  ride(r, TICK, { steer: 1 });
  assert.ok(r.x > 0 && r.vx > 0);
  ride(r, tuning.steerStartSec - 2 * TICK, { steer: 1 });
  assert.ok(r.vx < tuning.steerSpeedMps);
  ride(r, TICK, { steer: 1 });
  near(r.vx, tuning.steerSpeedMps);
  const turn = structuredClone(r);
  ride(r, tuning.steerStopSec - TICK);
  assert.ok(r.vx > 0);
  ride(r, TICK);
  near(r.vx, 0);
  const stopped = r.x;
  ride(r, 0.5);
  near(r.x, stopped);
  ride(turn, Math.floor(tuning.steerReverseToZeroSec / TICK) * TICK, { steer: -1 });
  assert.ok(turn.vx > 0);
  ride(turn, TICK, { steer: -1 });
  assert.ok(turn.vx < 0);
});

test('release grades distinguish the inner 50 ms from green, and measure misses from either edge', () => {
  const r = racer();
  assert.equal(releaseVerdict(r).label, 'Tow not ready');
  r.target = r.gate.at;
  for (const direction of [-1, 1]) {
    const grade = sec => {
      r.error = direction * sec * (1 / COAST - 1);
      r.green = sec < r.gate.width / 2;
      return releaseVerdict(r);
    };
    assert.equal(grade(tuning.perfectReleaseHalfWidthSec - 0.001).label, 'Perfect release');
    assert.equal(grade(tuning.perfectReleaseHalfWidthSec + 0.001).label, 'On time');
    assert.equal(grade(r.gate.width / 2 - 0.001).missed, false);
    assert.deepEqual(grade(r.gate.width / 2 + 0.001), { missed: true, label: direction > 0 ? '1 ms early' : '1 ms late' });
  }
});

test('input timing, buffering, steering and verdicts can be compared independently', t => {
  const original = { ...tuning };
  t.after(() => Object.assign(tuning, original));
  const q = inputTimeline();
  q.record({ ...neutral, tuck: true }, 1);
  assert.equal(q.sample(0.9).tuck, false);
  tuning.timedInputEnabled = false;
  assert.equal(q.sample(0.9).tuck, true);
  tuning.aerialBufferEnabled = false;
  const r = runUp(insideSec);
  ride(r, TICK, both);
  ride(r, insideSec);
  assert.deepEqual(r.combo, []);
  ride(r, TICK, both);
  assert.deepEqual(r.combo, ['corkLeft', 'barspin']);
  tuning.quickSteeringEnabled = false;
  const legacy = racer();
  ride(legacy, tuning.steerStartSec, { steer: 1 });
  assert.ok(legacy.vx > 0 && legacy.vx < tuning.steerSpeedMps);
  tuning.releaseFeedbackEnabled = false;
  assert.equal(releaseVerdict(legacy), null);
});

test('adaptive resolution samples elapsed time, not the number of renders', () => {
  for (const hz of [30, 60, 144]) {
    const view = { quality: 0.8, sampleSec: 0, slowSec: 0, resize() {} };
    let elapsed = 0;
    while (elapsed + 1 / hz < tuning.qualitySampleSec) {
      View.prototype.adapt.call(view, 1 / hz);
      elapsed += 1 / hz;
    }
    near(view.quality, 0.8);
    View.prototype.adapt.call(view, 1 / hz);
    assert.ok(hz === 30 ? view.quality < 0.8 : view.quality > 0.8);
  }
});

test('reduced POV removes shake, stunt rotation and lens kicks without mutating the stunt', () => {
  const camera = new PerspectiveCamera(), r = racer();
  const view = { camera, aspect: 1, reduced: true, self: { root: { position: {} } }, local: trickPose,
    opponents() {}, render() {}, cockpit(_renderer, _r, _aspect, shake) { near(shake, 0); } };
  function draw() {
    View.prototype.draw.call(view, r, [], 0, false);
    return [camera.fov, camera.rotation.x, camera.rotation.y, camera.rotation.z, camera.position.y - r.air];
  }
  const level = draw();
  Object.assign(r, { flight: 0.4, air: 2, v: 28, flip: 'corkLeft', flipPhase: 0.5, steer: -1, lean: -0.4, land: 1 });
  draw().forEach((n, i) => near(n, level[i]));
  near(trickPose(r).roll, Math.PI);
});
