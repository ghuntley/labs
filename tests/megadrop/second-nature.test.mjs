import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tuning } from '../../games/megadrop/tuning.js';
import { input, stickResponse } from '../../games/megadrop/input.js';
import { rider, track, step, clearActions, tiers, LAUNCH, PUMP, WINDOW } from '../../games/megadrop/physics.js';
import { trailer } from '../../games/megadrop/trailer.js';
import { EDGE } from '../../games/megadrop/pins.js';
import { View } from '../../games/megadrop/view.js';
import { T } from '../../games/megadrop/gfx.js';

const opening = PUMP - WINDOW;
const ramp = (s, v = 30) => Object.assign(rider(), track(s), { s, v, phase: 'plunge' });
function airborne() {
  const r = ramp(LAUNCH - .01, 35);
  step(r, {}, .001);
  assert.equal(r.phase, 'air');
  return r;
}
function advance(r, seconds, hz, held = {}, cue) {
  while (seconds > 1e-10) {
    const dt = Math.min(seconds, 1 / hz);
    step(r, held, dt, cue);
    seconds -= dt;
  }
}

// Exercise actual input events, one-shot consumption and pause/blur cleanup.
function controller(t, r) {
  const nodes = Object.fromEntries(['game', 'scene', 'sheet', 'steer', 'actions', 'tuck', 'pump', 'flip', 'trick']
    .map(id => [id, Object.assign(new EventTarget(), { id, classList: { add() {}, remove() {} } })]));
  nodes.steer.querySelector = () => ({ style: {} });
  nodes.actions.children = [nodes.tuck, nodes.pump, nodes.flip, nodes.trick];
  globalThis.document = { getElementById: id => nodes[id] };
  globalThis.window = new EventTarget();
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  const controls = input(() => {}, () => {}, () => r.phase, action => clearActions(r, action));
  const send = (type, code, repeat) => window.dispatchEvent(Object.assign(new Event(type), { code, repeat }));
  const pointer = (type, pointerId, id) => (nodes[id] || window).dispatchEvent(Object.assign(new Event(type), { pointerId }));
  return { ...controls, pointer, down: (code, repeat) => send('keydown', code, repeat), up: code => send('keyup', code) };
}

test('opposite keys roll over immediately and restore the newest still-held alias', t => {
  const c = controller(t, rider());
  c.down('KeyA'); c.down('ArrowRight'); c.down('KeyW'); c.down('KeyA', true);
  assert.equal(c.keys.steer, 1);
  c.down('ArrowLeft'); assert.equal(c.keys.steer, -1);
  c.up('ArrowLeft'); assert.equal(c.keys.steer, 1);
  c.up('ArrowRight'); assert.equal(c.keys.steer, -1);
  c.clear(); c.up('KeyW');
  assert.equal(c.keys.steer, 0);
  assert.ok(!c.keys.tuck && !c.keys.pump, 'forced release is not a pump');
});

test('thumb travel is continuous at the dead zone, precise near centre and reaches both stops', () => {
  const { deadZoneRatio: edge } = tuning.stick;
  for (const sign of [-1, 1]) {
    assert.equal(stickResponse(sign * (edge - .001)), 0);
    const small = sign * stickResponse(sign * (edge + .001));
    assert.ok(small > 0 && small < .001);
    assert.ok(sign * stickResponse(sign * .5) > small && sign * stickResponse(sign * .5) < .5);
    assert.equal(stickResponse(sign), sign);
    assert.equal(stickResponse(sign * 2), sign);
  }
});

for (const hz of [30, 60, 144]) {
  test(`${hz} Hz: a released pump just inside the window fires once at edge power; outside expires`, () => {
    for (const offset of [-.002, .002]) {
      const r = ramp(opening - 30 * (tuning.pump.bufferSec + offset));
      const events = [], cue = event => events.push(event);
      step(r, { pump: true }, 1 / hz, cue);
      advance(r, tuning.pump.bufferSec + .05, hz, {}, cue);
      assert.ok(r.s > opening);
      assert.equal(events.filter(e => e === 'pump').length, offset < 0 ? 1 : 0);
      assert.equal(events.filter(e => e === 'earlyPump').length, offset < 0 ? 0 : 1);
      assert.deepEqual(r.queue, {});
      if (offset < 0) assert.equal(r.pump, tuning.pump.peakRatio - tuning.pump.falloffRatio);
      else assert.equal(r.pump, -1);
      const before = r.pump;
      r.s = PUMP;
      step(r, { pump: true }, 1 / hz);
      assert.equal(r.pump, offset < 0 ? before : 1, 'no double boost; an expired tap can be retried');
    }
  });

  test(`${hz} Hz: takeoff judges the crossing within the step, ±1 ms, not metres or button hold`, () => {
    for (const offset of [-.001, .001]) {
      // At the 3 m/s minimum the uphill speed is constant, so the crossing time is exact.
      const r = ramp(LAUNCH - 3 * (tuning.stunts.takeoffBufferSec + offset), 3);
      step(r, { flip: true, trick: true }, 1 / hz);
      advance(r, tuning.stunts.takeoffBufferSec + .04, hz);
      assert.equal(r.phase, 'air');
      assert.equal(r.flip > 0, offset < 0);
      assert.equal(r.grab > 0, offset < 0);
      assert.deepEqual(r.queue, {});
    }
  });

  test(`${hz} Hz: a follow-up rotation waits for recovery only within ±1 ms of the chain window`, () => {
    const { flipSec, chainBufferSec } = tuning.stunts;
    for (const offset of [-.001, .001]) {
      const r = airborne(), waitSec = chainBufferSec + offset;
      step(r, { flip: true }, .01);
      advance(r, flipSec - waitSec - .01, hz);
      step(r, { steer: 1, flip: true }, 1 / hz);
      assert.ok(r.flip && !r.spin);
      advance(r, waitSec + .03, hz);
      assert.deepEqual(r.moves, ['Backflip']);
      assert.equal(r.spin > 0, offset < 0);
      assert.deepEqual(r.queue, {});
    }
  });

  test(`${hz} Hz: lean starts immediately, brakes faster on reversal and releases to exact neutral`, () => {
    const { leanInSec, centerSec, reverseToCenterSec } = tuning.carve;
    const r = rider();
    step(r, { steer: 1 }, .001);
    assert.ok(r.lean > 0);
    advance(r, leanInSec - .002, hz, { steer: 1 });
    assert.ok(r.lean < 1);
    step(r, { steer: 1 }, .002);
    assert.equal(r.lean, 1);
    advance(r, reverseToCenterSec - .001, hz, { steer: -1 });
    assert.ok(r.lean > 0);
    step(r, { steer: -1 }, .002);
    assert.ok(r.lean < 0);
    advance(r, leanInSec, hz, { steer: -1 });
    assert.equal(r.lean, -1);
    advance(r, centerSec - .001, hz);
    assert.ok(r.lean < 0);
    step(r, {}, .002);
    assert.equal(r.lean, 0);
  });
}

test('quicker lean changes the line, but releasing still carries momentum and hook', t => {
  const original = tuning.carve.enabled;
  t.after(() => { tuning.carve.enabled = original; });
  function carve(enabled) {
    tuning.carve.enabled = enabled;
    const r = ramp(-50);
    advance(r, tuning.carve.leanInSec, 120, { steer: 1, tuck: true });
    const reach = r.x;
    advance(r, tuning.carve.centerSec, 120);
    return { reach, r };
  }
  const old = carve(false), quick = carve(true);
  assert.ok(quick.reach > old.reach && quick.r.x > quick.reach);
  assert.ok(quick.r.hook > 0 && quick.r.vx > 0);
  assert.equal(quick.r.lean, 0);
});

test('deliberate Tuck release pumps; releasing steer and Flip before the tick still commits the newest rotation', t => {
  const r = ramp(opening - 2), c = controller(t, r);
  c.down('KeyW'); c.up('KeyW');
  step(r, c.keys, .01); c.consume();
  advance(r, .1, 120, c.keys);
  assert.ok(r.pump > 0 && !c.keys.tuck);
  Object.assign(r, ramp(LAUNCH - 2));
  c.down('KeyF'); c.down('KeyE'); step(r, c.keys, .01); c.consume();
  c.up('KeyF'); c.up('KeyE'); c.down('KeyD'); c.down('KeyF'); c.up('KeyD'); c.up('KeyF');
  step(r, c.keys, .01); c.consume();
  advance(r, .8, 120, c.keys);
  assert.deepEqual(r.moves, ['Grab', '360 Spin']);
  assert.ok(!r.flip && !r.spin && !r.grab);
});

test('cancelling one touch before launch drops only its own buffered action', t => {
  const r = ramp(LAUNCH - 2), c = controller(t, r);
  c.pointer('pointerdown', 1, 'flip'); c.pointer('pointerdown', 2, 'trick');
  step(r, c.keys, .01); c.consume();
  assert.ok(r.queue.rotation && r.queue.grab);
  c.pointer('pointercancel', 1); c.pointer('pointerup', 2);
  advance(r, .1, 120, c.keys);
  assert.ok(!r.flip && r.grab);
});

test('pause and blur discard pending taps, not the stunt already in flight', t => {
  const r = ramp(opening - 2), c = controller(t, r);
  c.down('KeyS'); step(r, c.keys, .01); c.consume();
  assert.ok(r.queue.pumpUntilSec);
  c.clear(); c.up('KeyS'); advance(r, .1, 120, c.keys);
  assert.equal(r.pump, -1);
  Object.assign(r, ramp(LAUNCH - 2));
  c.down('KeyF'); c.down('KeyE'); step(r, c.keys, .01); c.consume();
  assert.ok(r.queue.rotation && r.queue.grab);
  window.dispatchEvent(new Event('blur'));
  advance(r, .1, 120, c.keys);
  assert.ok(!r.flip && !r.grab);
  step(r, { trick: true }, tuning.stunts.grabSec - .05);
  step(r, { trick: true }, .01);
  assert.ok(r.grab && r.queue.grab);
  c.clear(); advance(r, .1, 120, c.keys);
  assert.deepEqual(r.moves, ['Grab']);
  assert.equal(r.grab, 0);
});

test('gutter, bail and a fresh ball cannot carry a pending order', () => {
  const r = ramp(opening - 2);
  step(r, { pump: true, flip: true, trick: true }, .01);
  assert.ok(r.queue.pumpUntilSec && r.queue.rotation && r.queue.grab);
  const next = rider(r.tier, r.run + 1, 0, r.game);
  assert.deepEqual(next.queue, {});
  r.x = EDGE + .1;
  step(r, {}, .01);
  assert.ok(r.gutter);
  advance(r, .12, 120, { pump: true, flip: true });
  assert.deepEqual(r.queue, {});
  assert.equal(r.pump, -1);
  const late = airborne();
  late.y -= .1; late.up = -1;
  late.flip = .5;
  step(late, { flip: true }, .01);
  assert.ok(late.busted);
  assert.deepEqual(late.queue, {});
});

test('A/B switches restore neutral overlap, unshaped input and eased lean; direct actions still work', t => {
  for (const name of ['newestDirection', 'stick', 'carve', 'pump', 'stunts']) {
    const pattern = tuning[name], old = pattern.enabled;
    pattern.enabled = false;
    t.after(() => { pattern.enabled = old; });
  }
  const r = ramp(opening - 1), c = controller(t, r);
  c.down('KeyA'); c.down('KeyD');
  assert.equal(c.keys.steer, 0);
  assert.equal(stickResponse(-.5), -.5);
  step(r, { steer: 1, pump: true }, .05);
  assert.equal(r.lean, 1 - Math.exp(-.05 * tuning.carve.legacyLeanPerSec));
  assert.equal(r.pump, -1);
  step(r, { pump: true }, .01);
  assert.ok(r.pump > 0);
  const p = ramp(LAUNCH - .1);
  step(p, { flip: true }, .01);
  assert.equal(p.flip, 0);
  step(p, { flip: true }, .01);
  assert.ok(p.flip);
});

test('the scripted two-boost carve still strikes at all heights and display rates', t => {
  globalThis.window = {};
  t.after(() => { delete globalThis.window; });
  trailer({ draw() {}, reset() {}, deck: { burst() {} } }, () => {});
  const demo = window.__MEGADROP_TRAILER__;
  for (const hz of [30, 60, 144]) for (const tier of tiers.keys()) {
    demo.reset(tier);
    let { rider: r } = demo.drop(), tapped = false;
    while (r.phase !== 'result' && r.time < 12) {
      if (!tapped && r.s >= LAUNCH - 6) {
        demo.trick('flip'); demo.trick('grab'); tapped = true;
      }
      r = demo.step(1 / hz).rider;
    }
    assert.deepEqual(r.moves, ['Grab', 'Backflip']);
    assert.equal(r.boosts, 2);
    assert.equal(r.result?.mark, 'X', `${tiers[tier].height} m at ${hz} Hz`);
  }
});

test('reduced motion removes POV shake, stunt roll and speed zoom without changing the rider', () => {
  const view = Object.assign(Object.create(View.prototype), { camera: new T.PerspectiveCamera(),
    portrait: 1, lens: {}, sky: new T.Object3D(), reducedMotion: true });
  const r = airborne();
  const pose = time => {
    view.cameraPose(r, 'pov', time);
    return [...view.camera.matrixWorld.elements, view.camera.fov];
  };
  const steady = pose(0);
  Object.assign(r, { flip: .3, spin: .2, grab: .8, v: 10, scrape: .4 });
  assert.deepEqual(pose(.123), steady);
  assert.equal(r.flip, .3);
  r.phase = 'impact'; r.slam = .1;
  assert.deepEqual(pose(.123), pose(.456));
  view.reducedMotion = false;
  assert.notDeepEqual(pose(.123), pose(.456));
});
