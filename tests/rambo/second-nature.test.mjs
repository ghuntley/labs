import test from 'node:test';
import assert from 'node:assert/strict';
import { controls } from '../../games/rambo/js/input.js';
import { guns, SAW, SHIELD_TIME } from '../../games/rambo/js/rules.js';
import { tuning } from '../../games/rambo/js/tuning.js';
import { Vector3 } from '../../games/rambo/vendor/three-0.170.0.module.min.js';
import { idle, yard } from './yard.mjs';

const tap = { ...idle, shoot: true, trigger: true };
const hold = { ...idle, shoot: true };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} should be ${b}`);
function advance(seconds, hz, tick) {
  for (let time = 0; seconds - time > 1e-9;) {
    const dt = Math.min(1 / hz, seconds - time);
    time += dt;
    tick(dt, time);
  }
}

// Exercise actual bindings and pointer ownership, not hand-built axis values.
function controller(t) {
  const { game, p } = yard();
  const none = () => {};
  const elements = {};
  globalThis.window = new EventTarget();
  globalThis.document = Object.assign(new EventTarget(), {
    querySelector: () => null,
    getElementById: id => elements[id] ??= Object.assign(new EventTarget(), {
      setPointerCapture: none, classList: { add: none, remove: none }, firstElementChild: { style: {} },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    }),
  });
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  const input = controls({ active: () => true, pause: () => game.clearControls(), mute: none, unlock: none });
  game.input = input;
  const key = (code, down = true, repeat = false) =>
    document.dispatchEvent(Object.assign(new Event(down ? 'keydown' : 'keyup'), { code, repeat }));
  const pointer = (type, pointerId, props = {}) =>
    window.dispatchEvent(Object.assign(new Event(type), { pointerId, pointerType: 'touch', ...props }));
  return { game, p, input, key, pointer, ...elements };
}

for (const hz of [30, 60, 144]) {
  test(`held weapons keep their specified intervals without bursts or release debt at ${hz} Hz`, () => {
    for (const [w, gun] of guns.entries()) {
      const { game, p } = yard();
      p.w = w;
      game.control(1 / hz, tap);
      assert.equal(p.f, 1);
      advance(4.32, hz, (dt, time) => {
        game.control(dt, hold);
        assert.equal(p.f, 1 + Math.floor((time + 1e-9) / gun.interval), `${gun.name} at ${time}s`);
      });
      const shots = p.f;
      advance(1, hz, dt => game.control(dt, idle));
      assert.equal(p.f, shots);
      game.control(1 / hz, tap);
      near(p.cool, gun.interval);
    }
  });

  test(`a released gun tap has a single precise deadline at ${hz} Hz, including boosted reloads`, () => {
    for (const offset of [-0.001, 0, 0.001]) {
      for (const gate of ['pump', 'reload', 'boosted']) {
        const { game, p } = yard();
        p.w = 1;
        // Time remaining at the input sample; both deadlines can cross in one step.
        const wait = tuning.fireBufferSec + offset;
        if (gate === 'pump') p.cool = wait + 1 / hz;
        else {
          p.rounds[1] = 0;
          if (gate === 'boosted') p.boost = 1;
          p.reload = (wait + 1 / hz) * (p.boost ? tuning.boostedReloadRatio : 1);
        }
        game.control(1 / hz, tap);
        advance(wait - 0.002, hz, dt => game.control(dt, idle));
        assert.equal(p.f, 0);
        game.control(0.005, idle);
        assert.equal(p.f, Number(offset <= 0), `${gate}, offset ${offset}`);
        advance(1, hz, dt => game.control(dt, idle));
        assert.equal(p.rounds[1], guns[1].mag - Number(offset <= 0));
      }
    }
  });

  test(`aim stays live and only the exact kill stop is withheld from simulation at ${hz} Hz`, () => {
    const { game, p } = yard();
    game.hitstop = tuning.killStopSec;
    const look = dt => ({ dx: dt, dy: 0 });
    game.input = { sampleAim: look, sample: dt => ({ ...idle, ...look(dt) }) };
    advance(0.25, hz, (dt, time) => {
      game.update(dt);
      near(p.yaw, time);
      near(game.time, Math.max(0, time - tuning.killStopSec));
      near(p.shield, SHIELD_TIME - time);
    });
  });
}

test('the newest press replaces an early one; a switch discards the old gun’s order', () => {
  const { game, p } = yard();
  p.w = 1;
  p.cool = tuning.fireBufferSec + 0.04;
  game.control(0.01, tap);
  game.control(0.05, tap);
  advance(0.2, 60, dt => game.control(dt, idle));
  assert.equal(p.f, 1);
  game.control(0.01, tap);
  game.control(0.01, { ...idle, swap: 0 });
  advance(0.2, 60, dt => game.control(dt, idle));
  assert.equal(p.f, 1);
  game.control(0.01, { ...tap, swap: 1 });
  advance(tuning.equipSec - 0.001, 60, dt => game.control(dt, idle));
  assert.equal(p.f, 1);
  game.control(0.002, idle);
  assert.equal(p.f, 2);
});

test('cadence only repays a short step and never a fresh press', () => {
  for (const offset of [-0.001, 0.001]) {
    const { game, p } = yard();
    const dt = tuning.maxCadenceStepSec + offset;
    p.cool = dt - 0.01;
    game.control(dt, hold);
    near(p.cool, guns[SAW].interval - (offset < 0 ? 0.01 : 0));
    p.cool = 0.01;
    game.control(dt, tap);
    near(p.cool, guns[SAW].interval);
  }
});

test('no delayed saw rev, stagger shot or catch-up burst after a stall', () => {
  const { game, p } = yard();
  p.cool = 0.04;
  game.control(0.01, tap);
  game.control(0.05, idle);
  assert.equal(p.rev, 0);
  p.w = 0;
  p.stagger = 0.04;
  game.control(0.01, tap);
  game.control(0.05, idle);
  assert.equal(p.f, 0);
  p.cool = 0.001;
  game.control(0.085, hold);
  assert.equal(p.f, 1);
  near(p.cool, guns[0].interval);
});

test('pause, death and respawn drop buffered and held input, including presses while down', t => {
  const { game, p, key } = controller(t);
  p.w = 0;
  p.cool = 0.06;
  key('Space');
  game.update(0.01);
  key('Escape');
  key('Space', true, true); // OS repeat from the old hold, not a new press
  game.update(0.06);
  assert.equal(p.f, 0);
  p.shield = 0;
  p.cool = 0.06;
  key('Space');
  game.update(0.01);
  game.damage(100, 10, { x: 0, z: -10, w: 0 });
  assert.equal(game.fireBufferSec, 0);
  key('Space');
  key('KeyW');
  game.spawn();
  const { x, z } = p;
  game.update(0.02);
  assert.deepEqual([p.x, p.z, p.f], [x, z, 0]);
  assert.ok(p.shield > 0);
});

test('rolling opposite keys wins immediately on each axis and release restores the older hold', t => {
  const { input, key } = controller(t);
  for (const code of ['KeyA', 'KeyW', 'ArrowRight', 'ArrowDown', 'KeyD', 'KeyS', 'ArrowLeft', 'ArrowUp']) key(code);
  key('KeyA', true, true);
  const first = input.sample(0.02);
  assert.deepEqual([first.x, first.z], [1, -1]);
  near(first.dx, -0.02 * tuning.keyYawRadPerSec);
  near(first.dy, 0.02 * tuning.keyPitchRadPerSec);
  for (const code of ['KeyD', 'KeyS', 'ArrowLeft', 'ArrowUp']) key(code, false);
  const second = input.sample(0.02);
  assert.deepEqual([second.x, second.z, second.dx, second.dy], [-1, 1, -first.dx, -first.dy]);
  input.clear();
  assert.equal(input.sample(0.02).x, 0);
});

test('radial stick has a quiet centre, fine midrange and full diagonals; cancelling Fire drops its queued tap', t => {
  const { game, p, stick, input, fire, pointer } = controller(t);
  const steer = distance => {
    const r = 100 * tuning.stickTravelWidthRatio * distance;
    stick.onpointerdown({ pointerId: 1, clientX: 50 + 0.6 * r, clientY: 50 - 0.8 * r });
    return input.sample(0.01);
  };
  const inside = steer(tuning.stickDeadZoneRatio - 0.001);
  assert.deepEqual([inside.x, inside.z], [0, 0]);
  assert.ok(steer(tuning.stickDeadZoneRatio + 0.001).x > 0);
  const half = steer(0.5);
  assert.ok(Math.hypot(half.x, half.z) < 0.5);
  const full = steer(1.2);
  near(full.x, 0.6);
  near(full.z, 0.8);
  p.w = 0;
  p.cool = 0.05;
  fire.onpointerdown({ pointerId: 2, preventDefault() {} });
  game.update(0.01);
  pointer('pointercancel', 2);
  game.update(0.05);
  assert.equal(p.f, 0);
  assert.ok(p.speed > 0);
  pointer('lostpointercapture', 1);
  game.update(0.01);
  assert.equal(p.speed, 0);
});

test('hit stop consumes drag once, but not a released trigger or swap', t => {
  const { game, p, scene, pointer, key } = controller(t);
  p.w = 0;
  game.hitstop = tuning.killStopSec;
  scene.onpointerdown({ pointerId: 7, clientX: 0, clientY: 0, preventDefault() {} });
  pointer('pointermove', 7, { clientX: 10, clientY: 2 });
  key('Digit3'); key('Digit3', false);
  key('Space'); key('Space', false);
  game.update(tuning.killStopSec - 0.001);
  assert.equal(p.w, 0);
  assert.equal(p.f, 0);
  const yaw = p.yaw;
  assert.ok(yaw > 0);
  game.update(0.002);
  near(p.yaw, yaw);
  near(game.time, 0.001);
  assert.equal(p.w, SAW);
  assert.equal(p.f, 1);
  advance(0.3, 60, dt => game.update(dt));
  assert.equal(p.f, 1);
});

test('the five pattern switches restore neutral opposites, linear steering and unassisted timing', t => {
  const { game, p, input, stick, key } = controller(t);
  const defaults = { ...tuning };
  t.after(() => Object.assign(tuning, defaults));
  tuning.newestDirectionEnabled = tuning.precisionStickEnabled = tuning.steadyCadenceEnabled = false;
  tuning.fireBufferEnabled = tuning.liveAimEnabled = false;
  key('KeyA'); key('KeyD');
  assert.equal(input.sample(0.01).x, 0);
  stick.onpointerdown({ pointerId: 1, clientX: 50 + 50 * tuning.stickTravelWidthRatio, clientY: 50 });
  near(input.sample(0.01).x, 0.5);
  key('ArrowRight');
  game.hitstop = tuning.killStopSec;
  game.update(0.01);
  assert.equal(p.yaw, 0);
  p.w = 0;
  p.cool = 0.02;
  game.control(0.01, tap);
  game.control(0.02, idle);
  assert.equal(p.f, 0);
  p.cool = 0.015;
  game.control(0.02, hold);
  near(p.cool, guns[0].interval);
});

function display(game) {
  delete game.draw;
  game.hud.update = () => {};
  game.reflectionSec = game.resolutionSec = 0;
  game.costSec = tuning.renderBudgetSec;
  game.ratio = 1;
  game.cap = 2;
  const reflections = [], draws = [];
  game.reflect = () => reflections.push(game.time);
  game.post = { draw: (...args) => draws.push(args) };
  return { reflections, draws };
}

test('reflection budget and resolution sampling use seconds, not display refresh counts', () => {
  for (const hz of [30, 60, 144]) {
    const { game } = yard();
    const { reflections } = display(game);
    game.draw(0);
    advance(tuning.resolutionCheckSec - 0.001, hz, dt => game.draw(dt));
    assert.equal(game.ratio, 1);
    game.draw(0.002);
    assert.ok(hz === 30 ? game.ratio < 1 : game.ratio > 1);
    assert.ok(reflections.length <= 1 + Math.floor(tuning.resolutionCheckSec / tuning.reflectionPeriodSec));
    assert.ok(reflections.length > 1);
  }
});

test('zero effects remove camera roll, lamp and lens pulses without changing the shot ray', t => {
  const { game, p } = yard();
  t.after(() => { tuning.reducedEffects = false; });
  delete game.follow;
  const { draws } = display(game);
  p.speed = 4;
  p.kick = 1;
  p.hp = 10;
  game.time = game.stride = game.red = game.trauma = 1;
  game.follow(0.02);
  assert.notEqual(game.camera.rotation.z, 0);
  const origin = game.camera.position.clone();
  const aim = game.camera.getWorldDirection(new Vector3());
  tuning.reducedEffects = true;
  game.light(origin, 1);
  game.follow(0.02);
  game.draw(0.02);
  near(game.camera.getWorldDirection(new Vector3()).distanceTo(aim), 0);
  near(game.camera.position.distanceTo(origin), 0);
  assert.equal(game.camera.rotation.z, 0);
  assert.equal(game.lamp.intensity, 0);
  assert.deepEqual(draws, [[1, 0, 0]]);
});
