import test from 'node:test';
import assert from 'node:assert/strict';
import { keyboardVector, stickVector } from '../../games/trash-panda/js/input.js';
import { tuning } from '../../games/trash-panda/js/tuning.js';
import { World } from '../../games/trash-panda/js/world.js';

const idle = { x: 0, y: 0 };
const right = { x: 1, y: 0 };
const left = { x: -1, y: 0 };
const marginSec = .001;
function run(world, seconds, input = idle, dt = tuning.stepSec) {
  while (seconds > 1e-10) {
    const slice = Math.min(dt, seconds);
    world.step(slice, input);
    seconds -= slice;
  }
}
function place(world, x, y = 638) {
  Object.assign(world.player, { x, y });
  world.context();
}
function disable(t, key) {
  const saved = tuning[key];
  t.after(() => { tuning[key] = saved; });
  tuning[key] = false;
}

test('opposites follow press order per axis and fall back through physical aliases', t => {
  const keys = new Set(['KeyA', 'ArrowRight', 'ArrowLeft', 'KeyW', 'KeyS']);
  const diagonal = keyboardVector(keys);
  assert.ok(diagonal.x < 0 && diagonal.y > 0);
  assert.equal(Math.hypot(diagonal.x, diagonal.y), 1);
  keys.delete('ArrowLeft');
  assert.ok(keyboardVector(keys).x > 0);
  keys.delete('ArrowRight');
  keys.add('ShiftRight');
  const sneak = keyboardVector(keys);
  assert.ok(sneak.x < 0);
  assert.ok(Math.abs(Math.hypot(sneak.x, sneak.y) - tuning.sneakSpeedRatio) < 1e-10);
  keys.add('KeyD');
  const w = new World(1);
  w.step(tuning.stepSec, { ...keyboardVector(keys), toss: true });
  assert.ok(w.cans[0].vx > 0 && w.cans[0].vy > 0);
  disable(t, 'newestDirectionEnabled');
  assert.deepEqual(keyboardVector(keys), idle);
});

test('stick dead zone is round, continuous and precise without losing the full scurry', t => {
  const dead = tuning.stickDeadZoneRatio;
  assert.deepEqual(stickVector(0, 0), idle);
  assert.deepEqual(stickVector(.6 * (dead - .001), .8 * (dead - .001)), idle);
  const near = stickVector(dead + .001, 0);
  assert.ok(near.x > 0 && near.x < .001);
  const diagonal = stickVector(.36, .48);
  const tilt = Math.hypot(diagonal.x, diagonal.y);
  assert.ok(Math.abs(tilt - stickVector(.6, 0).x) < 1e-10);
  assert.ok(tilt < tuning.scurryThresholdRatio);
  assert.deepEqual(stickVector(1.2, 1.6), { x: .6, y: .8 });
  const quiet = new World(1), loud = new World(1);
  quiet.step(tuning.stepSec, diagonal);
  loud.step(tuning.stepSec, stickVector(1, 0));
  assert.equal(quiet.rings.length, 0);
  assert.equal(loud.rings.length, 1);
  assert.ok(quiet.player.speed > 0 && quiet.player.speed < loud.player.speed);
  disable(t, 'stickCurveEnabled');
  assert.equal(stickVector(.6, 0).x, .6);
});

for (const hz of [30, 60, 144]) {
  const dt = 1 / hz;
  test(`${hz} Hz: a released approach tap starts exactly one pry just inside, none just outside`, () => {
    for (const inside of [true, false]) {
      const sounds = [], w = new World(1, {}, cue => sounds.push(cue));
      const age = tuning.rummageBufferSec + (inside ? -marginSec : marginSec);
      w.step(dt, { ...idle, rummage: true });
      run(w, age - dt, idle, dt);
      place(w, 780);
      w.step(dt, idle);
      assert.equal(!!w.player.prying, inside);
      run(w, 1, idle, dt);
      assert.equal(sounds.filter(s => s === 'rattle').length, Number(inside));
      assert.equal(w.player.load, Number(inside));
      assert.equal(w.queued, null);
    }
  });

  for (const [key, cooldown] of [['dash', 'cd'], ['toss', 'canCD']]) {
    test(`${hz} Hz: ${key} on cooldown fires once on readiness, never early or past its window`, () => {
      for (const inside of [true, false]) {
        const w = new World(1);
        const delay = tuning.actionBufferSec + (inside ? -marginSec : marginSec);
        w.player[cooldown] = delay;
        w.step(dt, { ...idle, [key]: true });
        run(w, delay - dt - marginSec, idle, dt);
        assert.equal(w.player.dash, 0);
        assert.equal(w.player.cans, 3);
        w.step(dt, idle);
        assert.equal(!!w.player.dash, inside && key === 'dash');
        assert.equal(w.player.cans, inside && key === 'toss' ? 2 : 3);
        assert.equal(w.queued, null);
        run(w, tuning.dashCooldownSec + .1, idle, dt);
        assert.equal(w.player[cooldown], 0);
        assert.equal(w.player.cans, inside && key === 'toss' ? 2 : 3);
      }
    });
  }
}

test('running into range begins prying on arrival, not a tick early, and cannot reach through a wall', () => {
  const w = new World(1);
  place(w, 776);
  assert.equal(w.bin, null);
  w.step(tuning.stepSec, { ...right, rummage: true });
  assert.equal(w.player.prying, w.level.bins[0]);
  assert.equal(w.bin.pry, 0);
  assert.equal(w.texts.length, 0);
  const blocked = new World(1);
  blocked.level.blocks.push({ x: 804, y: 638, w: 5, h: 100 });
  place(blocked, 780);
  blocked.step(tuning.stepSec, { ...right, rummage: true });
  run(blocked, .3, right);
  assert.equal(blocked.player.prying, null);
  assert.equal(blocked.texts.filter(t => t.text === 'MOVE CLOSER').length, 1);
});

test('dash into a bin: tap through the last part of the roll, or hold from before it', () => {
  for (const hold of [false, true]) {
    const w = new World(1);
    w.step(tuning.stepSec, { ...right, dash: true });
    if (!hold) run(w, .1);
    w.step(tuning.stepSec, { ...idle, rummage: true, rummageHeld: hold });
    assert.equal(w.player.prying, null);
    run(w, .25, { ...idle, rummageHeld: hold });
    assert.equal(w.player.prying, w.level.bins[0]);
  }
});

test('grab checks the live item and pouch; a held rejection is not retried every step', () => {
  const w = new World(1);
  w.loose.push({ id: 'donut', x: 790, y: 638 });
  w.step(tuning.stepSec, { ...right, rummage: true });
  assert.deepEqual(w.player.bag, ['donut']);
  assert.equal(w.loose.length, 0);
  place(w, 780);
  w.player.max = w.player.load;
  w.step(tuning.stepSec, { ...idle, rummage: true, rummageHeld: true });
  run(w, .5, { ...idle, rummageHeld: true });
  assert.equal(w.texts.filter(t => t.text === 'POUCH FULL!').length, 1);
  assert.equal(w.player.prying, null);
});

test('hit stop counts against one queue slot; a newer tap replaces the older order', () => {
  const w = new World(1);
  w.hitstop = .06;
  w.step(tuning.stepSec, { ...idle, dash: true });
  w.step(tuning.stepSec, { ...idle, toss: true });
  assert.equal(w.player.cans, 3);
  run(w, .1);
  assert.equal(w.player.cans, 2);
  assert.equal(w.player.dash, 0);
  w.hitstop = tuning.actionBufferSec + .1;
  w.step(tuning.stepSec, { ...idle, dash: true });
  run(w, .3);
  assert.equal(w.player.dash, 0);
});

test('simultaneous legal actions work together, but only the latest blocked action survives', () => {
  for (const blocked of [false, true]) {
    const w = new World(1);
    if (blocked) w.player.cd = w.player.canCD = .08;
    w.step(tuning.stepSec, { ...right, dash: true, toss: true, latest: 'toss' });
    run(w, .1);
    assert.equal(w.player.cans, 2);
    assert.equal(!!w.player.dash, !blocked);
  }
});

test('a queued roll cannot become Hide when the context changes', () => {
  const w = new World(1);
  w.player.cd = .09;
  w.step(tuning.stepSec, { ...left, dash: true });
  place(w, 680);
  assert.ok(w.hideout);
  run(w, .2);
  assert.equal(w.player.hidden, null);
  assert.equal(w.player.dash, 0);
});

test('holding into cover stays safe; turning, re-pressing or explicitly exiting leaves immediately', () => {
  for (const exit of ['turn', 'release', 'button']) {
    const w = new World(1);
    place(w, 680);
    w.step(tuning.stepSec, { ...left, dash: true });
    run(w, tuning.legacyHideLockSec + .5, left);
    const steer = delta => ({ x: -Math.cos(delta), y: Math.sin(delta) });
    w.step(tuning.stepSec, steer(tuning.coverTurnRad - .001));
    assert.ok(w.player.hidden);
    if (exit === 'release') w.step(tuning.stepSec, idle);
    w.step(tuning.stepSec, exit === 'turn' ? steer(tuning.coverTurnRad + .001) : { ...left, dash: exit === 'button' });
    assert.equal(w.player.hidden, null);
    assert.equal(w.player.dash, 0);
  }
});

test('pause clears pending taps and re-arms movement without ejecting a hidden player', () => {
  for (const key of ['rummage', 'dash', 'toss']) {
    const w = new World(1);
    w.player.cd = w.player.canCD = .08;
    w.step(tuning.stepSec, { ...idle, [key]: true });
    assert.equal(w.queued.key, key);
    w.clearInput(); // same transition hook as Pause / Resume
    place(w, 780);
    run(w, .14);
    assert.equal(w.player.prying, null);
    assert.equal(w.player.dash, 0);
    assert.equal(w.player.cans, 3);
  }
  const w = new World(1);
  place(w, 680);
  w.step(tuning.stepSec, { ...left, dash: true });
  w.clearInput();
  w.step(tuning.stepSec, idle);
  assert.ok(w.player.hidden);
  w.step(tuning.stepSec, left);
  assert.equal(w.player.hidden, null);
});

test('getting caught, the last heart, and a fresh raid discard old taps', () => {
  for (const hearts of [3, 1]) {
    const w = new World(1);
    w.player.hearts = hearts;
    w.step(tuning.stepSec, { ...idle, rummage: true });
    w.caught();
    assert.equal(w.queued, null);
    w.step(tuning.stepSec, { ...idle, toss: true });
    run(w, .6);
    assert.equal(w.player.cans, 3);
    assert.equal(w.result, hearts === 1 ? 'caught' : null);
  }
  const next = new World(1);
  place(next, 780);
  run(next, .2);
  assert.equal(next.player.prying, null);
  assert.equal(next.player.cans, 3);
});

test('a pre-hit hold cannot start prying on recovery without a new press', () => {
  const w = new World(1);
  const held = { ...idle, rummageHeld: true };
  w.step(tuning.stepSec, { ...held, rummage: true });
  w.caught();
  run(w, .5, held);
  place(w, 780);
  w.step(tuning.stepSec, held);
  assert.equal(w.player.prying, null);
  w.step(tuning.stepSec, idle);
  w.step(tuning.stepSec, { ...held, rummage: true });
  assert.equal(w.player.prying, w.level.bins[0]);
});

test('each switch can restore the original timing independently', t => {
  disable(t, 'rummageBufferEnabled');
  const w = new World(1);
  w.step(tuning.stepSec, { ...idle, rummage: true });
  assert.equal(w.queued, null);
  w.player.cd = .09;
  w.step(tuning.stepSec, { ...idle, dash: true });
  assert.equal(w.queued.key, 'dash');
  disable(t, 'actionBufferEnabled');
  w.step(tuning.stepSec, { ...idle, dash: true });
  run(w, .12);
  assert.equal(w.player.dash, 0);
  disable(t, 'coverLatchEnabled');
  place(w, 680);
  w.step(tuning.stepSec, { ...left, dash: true });
  run(w, tuning.legacyHideLockSec - marginSec, left);
  assert.ok(w.player.hidden);
  run(w, 2 * marginSec, left);
  assert.equal(w.player.hidden, null);
});
