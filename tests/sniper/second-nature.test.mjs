import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../../games/sniper/js/game.js';
import { controls, shapeStick } from '../../games/sniper/js/input.js';
import { tuning } from '../../games/sniper/js/tuning.js';
import { PerspectiveCamera, Vector3 } from '../../games/sniper/vendor/three-0.170.0.module.min.js';

const noop = () => {};
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
const rates = [30, 60, 144];

// Run the actual controls, update, weapon and camera on a clear sightline.
// No WebGL, wall clock, network or scheduled callbacks in the timing tests.
function range(t) {
  const nodes = new Map();
  function el(id) {
    if (!nodes.has(id))
      nodes.set(id, {
        dataset: {},
        firstElementChild: { style: {} },
        setPointerCapture: noop,
        querySelector: () => ({}),
      });
    return nodes.get(id);
  }
  globalThis.window = new EventTarget();
  globalThis.document = Object.assign(new EventTarget(), {
    body: el('body'),
    getElementById: el,
    querySelector: () => null,
  });
  const defaults = { ...tuning };
  t.after(() => {
    delete globalThis.document;
    delete globalThis.window;
    Object.assign(tuning, defaults);
  });
  const key = (code, down, repeat = false) =>
    document.dispatchEvent(Object.assign(new Event(down ? 'keydown' : 'keyup'), { code, repeat }));
  const game = new Game({
    input: controls((action) => game.action(action), noop),
    player: { rig: { root: {}, pose: noop, tip: { getWorldPosition: (v) => v } } },
    map: { solids: [], barrels: [], sky: { position: new Vector3() } },
    peers: new Map(),
    npcs: [],
    camera: new PerspectiveCamera(),
    baseFov: 50,
    ratio: 1,
    max: 1,
    renderer: { getContext: () => ({ isContextLost: () => false, getError: () => 0, NO_ERROR: 0 }) },
    film: { start: noop, clear: noop },
    lens: { draw: t.mock.fn() },
    fx: { fire: noop, tracer: noop, dust: noop, update: noop },
    audio: { shot: t.mock.fn(), blocked: t.mock.fn() },
    net: {},
    lifeStart: noop,
    lifeEnd: noop,
    live: noop,
    screen: (view) => (document.body.dataset.screen = view),
    hud: noop,
    checkpoint: noop,
    resize: noop,
  });
  game.start({});
  function advance(sec, hz = 60) {
    while (sec > 1e-12) {
      const dt = Math.min(sec, 1 / hz);
      game.update(dt);
      sec -= dt;
    }
  }
  return { game, p: game.player, el, key, advance };
}

test('combat responds on down, not again on a late click; keyboard activation still works', (t) => {
  const { el, game, p } = range(t);
  const press = { pointerType: 'touch', pointerId: 7, button: 0, isPrimary: true };
  for (const id of ['scope', 'crouch', 'zoom', 'fire']) {
    el(id).onpointerdown(press);
    game.update(1 / 144);
    assert.ok(id === 'fire' ? p.shot : p[id]);
    el(id).onclick({ detail: 1, timeStamp: 2500 });
  }
  assert.deepEqual([p.scope, p.crouch, p.zoom, p.shot], [true, true, 1, 1]);
  assert.equal(game.audio.blocked.mock.callCount(), 0);
  el('scope').onclick({ detail: 0 });
  assert.equal(p.scope, false);
  tuning.pressActionsEnabled = false;
  el('scope').onpointerdown(press);
  assert.equal(p.scope, false);
  el('scope').onclick({ detail: 1 });
  assert.equal(p.scope, true);
  el('scope').onpointerdown({ ...press, isPrimary: false });
  assert.equal(p.scope, false);
});

test('cycle and reload compare the actual press time with the same 160 ms window at every rate', (t) => {
  const { game, p, advance } = range(t);
  for (const hz of rates) {
    for (const ammo of [4, 0]) {
      for (const marginSec of [-0.0001, 0, 0.0001]) {
        game.start({});
        const sinceUpdateSec = 0.8 / hz;
        p.ammo = ammo;
        p.cool = sinceUpdateSec + tuning.fireBufferSec + marginSec;
        game.action('fire', sinceUpdateSec);
        const accepted = marginSec <= 0;
        assert.equal(game.trigger, accepted);
        advance(p.cool - 0.00001, hz);
        assert.equal(p.shot, 0);
        assert.ok(p.shield);
        game.update(1 / hz); // first opportunity, including a step past the deadline
        assert.equal(p.shot, +accepted);
        assert.equal(p.ammo, (ammo || 5) - Number(accepted));
        assert.equal(game.trigger, false);
        if (accepted) {
          assert.equal(p.shield, 0);
          near(p.cool, tuning.cycleSec);
        }
      }
    }
  }
  tuning.fireBufferEnabled = false;
  p.cool = 0.001;
  game.action('fire');
  assert.equal(game.trigger, false);
  game.action('fire', 0.002);
  game.update(0.003);
  assert.equal(p.shot, 1);
});

test('a released tap commits exactly once, holds never repeat, and early clicks are rate limited', (t) => {
  const { game, p, key, advance } = range(t);
  p.ammo = 1;
  key('Space', true);
  key('Space', false);
  game.update(1 / 60);
  near(p.cool, tuning.reloadSec);
  for (let i = 0; i < 4; i++) game.action('fire');
  advance(tuning.refusalSec - 0.0001);
  game.action('fire');
  assert.equal(game.audio.blocked.mock.callCount(), 1);
  advance(0.0002);
  game.action('fire');
  assert.equal(game.audio.blocked.mock.callCount(), 2);
  advance(p.cool - tuning.fireBufferSec / 2);
  for (let i = 0; i < 2; i++) {
    key('Space', true);
    key('Space', false);
  }
  advance(tuning.fireBufferSec);
  assert.deepEqual([p.shot, p.ammo], [2, 4]);
  advance(tuning.cycleSec);
  key('Space', true);
  advance(tuning.cycleSec + 0.1);
  key('Space', true, true);
  game.update(1 / 60);
  assert.equal(p.shot, 3);
  assert.equal(game.audio.shot.mock.callCount(), 3);
});

test('pause/blur, death and respawn, replay, and a new run discard both ready and queued fire', (t) => {
  const { game, p, key, advance } = range(t);
  for (const interrupt of [
    () => game.clearInput(), // pause or blur, no simulation while paused
    () => {
      p.shield = 0;
      game.wound(100, 'Patrol');
      assert.equal(game.trigger, false);
      game.action('fire');
      game.spawn();
    },
    () => {
      game.watch({}, true);
      game.endFilm();
    },
    () => game.start({}),
  ]) {
    for (const cool of [0, tuning.fireBufferSec / 2]) {
      p.cool = cool;
      key('ShiftLeft', true);
      game.action('fire');
      assert.ok(game.trigger);
      interrupt();
      key('ShiftLeft', true, true);
      p.scope = true;
      advance(tuning.fireBufferSec + 0.1);
      assert.equal(game.trigger, false);
      assert.equal(p.focus, false);
      assert.equal(p.shot, 0);
    }
  }
  assert.equal(game.audio.shot.mock.callCount(), 2); // only the two manual replays
});

test('stick centre is quiet, tiny peeks stay round, full travel still runs', (t) => {
  const { stickDeadZoneRatio: dead } = tuning;
  const length = (r) => {
    const { x, z } = shapeStick(0.6 * r, -0.8 * r);
    near(4 * x, -3 * z);
    return Math.hypot(x, z);
  };
  assert.equal(length(dead - 0.0001), 0);
  assert.ok(length(dead + 0.0001) > 0);
  near(length(0.5), shapeStick(0.5, 0).x);
  assert.ok(length(0.5) < 0.25);
  near(length(1), 1);
  near(length(2), 1);
  t.after(() => (tuning.precisionStickEnabled = true));
  tuning.precisionStickEnabled = false;
  near(length(0.5), 0.5);
});

test('a scoped half-stick peek covers the same distance and stops on cancellation at every rate', (t) => {
  const { game, p, el, advance } = range(t);
  game.map.floors = [{ x1: -10, x2: 10, z1: 50, z2: 75, y: 18, slope: 0 }];
  const stick = el('stick');
  stick.getBoundingClientRect = () => ({ x: 0, y: 0, width: 100, height: 100 });
  for (const hz of rates) {
    game.start({});
    game.action('scope');
    stick.onpointerdown({ pointerId: 5, clientX: 50 + 50 * tuning.stickTravelWidthRatio, clientY: 50 });
    advance(0.5, hz);
    near(p.x, shapeStick(0.5, 0).x * tuning.scopeMPerSec * 0.5);
    const stopped = p.x;
    window.dispatchEvent(Object.assign(new Event('pointercancel'), { pointerId: 5 }));
    advance(0.1, hz);
    near(p.x, stopped);
    assert.equal(p.stride, 0);
  }
});

test('scope travel integrates the same pan on entry and exit, never scales pointer pixels by dt', (t) => {
  const { game, p, key, el, advance } = range(t);
  const travel = tuning.scopeTravelSec;
  for (const hz of rates) {
    for (const [index, zoom] of tuning.zoomRatios.entries()) {
      game.start({});
      p.zoom = index;
      game.action('scope');
      key('ArrowRight', true);
      advance(0.25, hz);
      const sweep = (travel * Math.log(zoom)) / (zoom - 1);
      near(p.yaw, tuning.yawRadPerSec * (sweep + (0.25 - travel) / zoom));
      key('ArrowRight', false);
      const start = p.yaw;
      const scene = el('scene');
      scene.onpointerdown({ pointerId: 1, pointerType: 'touch', clientX: 0, clientY: 0 });
      scene.onpointermove({ pointerId: 1, pointerType: 'touch', clientX: 15, clientY: 0 });
      advance(0.1, hz);
      near(p.yaw - start, (15 * tuning.lookRadPerPx * tuning.touchGainRatio) / zoom);
      game.action('scope');
      key('ArrowRight', true);
      const out = p.yaw;
      advance(0.25, hz);
      near(p.yaw - out, tuning.yawRadPerSec * (sweep + 0.25 - travel));
    }
  }
  tuning.zoomMatchedAimEnabled = false;
  game.start({});
  game.action('scope');
  key('ArrowRight', true);
  advance(0.1);
  near(p.yaw, (tuning.yawRadPerSec * 0.1) / tuning.zoomRatios[0]);
});

test('same-step recoil never steers a shot, has a fixed screen amplitude, and settles on time', (t) => {
  const { game, p, advance } = range(t);
  const kick = () => Math.asin(game.camera.getWorldDirection(new Vector3()).y) - game.pitch;
  for (const hz of rates) {
    for (const [index, zoom] of tuning.zoomRatios.entries()) {
      game.start({});
      p.zoom = index;
      p.scope = true;
      game.scope = 1;
      game.action('fire');
      game.update(1 / hz);
      near(game.bullets[0].pitch, game.pitch);
      near(kick() * zoom, tuning.recoilPeakRad);
      advance(tuning.shotFlashSec - 0.0001, hz);
      assert.ok(game.flash > 0);
      advance(0.0002, hz);
      assert.equal(game.flash, 0);
      advance(tuning.recoilReturnSec - tuning.shotFlashSec - 0.0002, hz);
      assert.ok(kick() > 0);
      advance(0.0002, hz);
      near(kick(), 0);
    }
  }
  tuning.recoilEnabled = false;
  game.start({});
  game.action('fire');
  game.update(0.01);
  assert.equal(p.kick, 0);
  tuning.recoilEnabled = true;
  game.start({});
  game.reducedMotion = true;
  game.hurt = 1;
  game.action('fire');
  game.update(0.01);
  const draw = game.lens.draw.mock.calls.at(-1).arguments;
  assert.deepEqual([p.shot, p.kick, game.flash, draw[4], draw[6]], [1, 0, 0, 0, 0]);
});
