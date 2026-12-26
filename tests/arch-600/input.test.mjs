import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bind } from '../../games/arch-600/js/input.js';
import { input, limbs, race, STEP, tick } from '../../games/arch-600/js/race.js';

// Model the TouchList delivered to the two surfaces, without any pointer
// events. browser.mjs exercises the browser's actual event dispatch/hit tests.
function rig(t) {
  const nodes = {};
  for (const id of ['controls', 'scene', 'game', ...limbs, 'look']) {
    const classes = new Set();
    nodes[id] = Object.assign(new EventTarget(), {
      id, children: [], contains(el) { return el === this || this.children.includes(el); },
      closest() { return this; }, classList: { add: c => classes.add(c), remove: c => classes.delete(c) },
      setAttribute(_, value) { this.pressed = value === 'true'; },
    });
  }
  const { controls, scene } = nodes;
  controls.children = [...limbs, 'look'].map(key => nodes[key]);
  globalThis.window = new EventTarget();
  globalThis.document = Object.assign(new EventTarget(), {
    getElementById: id => nodes[id], elementFromPoint: x => controls.children[x] ?? scene,
    querySelector: () => null, body: { dataset: { screen: 'hud' } },
  });
  t.after(() => { delete globalThis.document; delete globalThis.window; });
  const r = race(), edges = [];
  const reset = bind(() => document.body.dataset.screen === 'hud',
    key => { edges.push(`+${key}`); input(r, key); }, key => { edges.push(`-${key}`); input(r, key, false); });
  const finger = (identifier, start, at = start, y = 100) => ({
    identifier, target: nodes[start], clientX: controls.children.indexOf(nodes[at]), clientY: y,
  });
  function touch(type, changedTouches, surface = controls) {
    const event = Object.assign(new Event(type, { cancelable: true }), { changedTouches });
    surface.dispatchEvent(event);
    assert.equal(event.defaultPrevented, document.body.dataset.screen === 'hud');
  }
  function check(keys) {
    assert.equal(limbs.filter(key => r.keys[key]).join(''), keys);
    assert.equal(limbs.filter(key => nodes[key].pressed).join(''), keys);
  }
  return { r, reset, edges, nodes, check, touch, finger };
}

test('only QWOP drive the climber; C and either Shift pass through without starting a run or acting in flight', t => {
  const { r, check, edges } = rig(t);
  const send = (type, code) => {
    const event = Object.assign(new Event(type, { cancelable: true }), { code });
    document.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const ignored = () => {
    const before = structuredClone(r), count = edges.length;
    for (const code of ['KeyC', 'ShiftLeft', 'ShiftRight']) {
      assert.equal(send('keydown', code), false); send('keyup', code);
    }
    assert.equal(edges.length, count); assert.deepEqual(r, before);
  };
  ignored(); assert.equal(r.started, false);
  for (const key of 'QOP') assert.ok(send('keydown', `Key${key}`));
  check('qop');
  for (let i = 0; i < 1 / STEP && !r.move; i++) tick(r);
  assert.ok(r.move); ignored();
  for (let i = 0; i < 1 / STEP && r.move; i++) tick(r);
  assert.equal(r.bar, 3); ignored();
  for (const key of 'QOP') send('keyup', `Key${key}`);
  assert.ok(send('keydown', 'KeyW')); check('w'); send('keyup', 'KeyW'); check('');
});

test('two native thumbs slide between lit pairs through eight catches, including repeated WebKit change lists', t => {
  const { r, touch, finger, check, edges } = rig(t);
  let pair;
  for (let bar = 1; bar <= 8; bar++) {
    const keys = bar % 2 ? 'qp' : 'wo';
    pair = [finger(0, 'q', keys[0]), finger(17, 'p', keys[1])];
    for (let i = 0; i < 2; i++) touch(bar === 1 ? 'touchstart' : 'touchmove', pair);
    check(keys);
    for (let i = 0; i < 360 && r.bar < bar; i++) tick(r);
    assert.equal(r.bar, bar);
    assert.equal(r.fall, null);
  }
  touch('touchend', [pair[1]]); check('w');
  touch('touchcancel', [pair[0]]); check('');
  assert.equal(edges.length, 8 * 4);
});

test('a slightly early two-thumb slide finishes the old sweep without latching its pads', t => {
  const { r, touch, finger, check } = rig(t);
  touch('touchstart', [finger(1, 'q'), finger(2, 'p')]);
  while (r.time < .25 - STEP / 2) tick(r);
  const w = finger(1, 'q', 'w'), o = finger(2, 'p', 'o');
  touch('touchmove', [w]); check('wp');
  touch('touchmove', [w, o]); check('wo');
  assert.equal(r.bar, 0); assert.equal(r.handoff.to, 1);
  while (r.time < .35) tick(r);
  assert.equal(r.bar, 1); assert.equal(r.handoff, null); check('wo');
  touch('touchcancel', [w, o]); check('');
});

test('rapid taps, staggered fingers, shared ownership, gaps and lost touch capture do not drop or latch pads', t => {
  const { touch, finger, check, edges, nodes, reset } = rig(t);
  const q = finger(1, 'q'), p = finger(2, 'p'), second = finger(3, 'q');
  for (const key of 'qwpowq') {
    const tap = finger(1, key);
    touch('touchstart', [tap]); check(key); touch('touchend', [tap]); check('');
  }
  assert.equal(edges.length, 12);
  const pointer = type => Object.assign(new Event(type), { pointerId: 1, pointerType: 'touch', button: 0 });
  nodes.w.dispatchEvent(pointer('pointerdown')); check('');
  touch('touchstart', [q]); touch('touchstart', [p]); touch('touchstart', [second]);
  for (const type of ['lostpointercapture', 'pointercancel', 'pointerup']) window.dispatchEvent(pointer(type));
  touch('touchmove', [finger(2, 'p', 'scene')]); check('qp');
  touch('touchend', [q]); check('qp');
  touch('touchcancel', [second]); check('p');
  reset(); check('');
  touch('touchmove', [finger(2, 'p', 'o')]); check('');
  document.body.dataset.screen = 'paused';
  touch('touchend', [p]); touch('touchstart', [q]); check('');
});

test('sliding through Look does not steal a leg and a Look finger cannot kick', t => {
  const { touch, finger, nodes, check, edges } = rig(t);
  touch('touchstart', [finger(1, 'p'), finger(2, 'look')]);
  touch('touchmove', [finger(1, 'p', 'look'), finger(2, 'look', 'o')]);
  check('p'); assert.ok(nodes.look.pressed);
  touch('touchend', [finger(2, 'look', 'o')]); check('p');
  touch('touchcancel', [finger(1, 'p', 'look')]); check('');
  assert.deepEqual(edges, ['+p', '+look', '-look', '-p']);
});

test('scene drags and pads own different fingers even when WebKit reports them together', t => {
  const { touch, finger, nodes, check } = rig(t);
  const q = finger(4, 'q'), drag = finger(7, 'scene'), other = finger(9, 'scene');
  for (const surface of [nodes.controls, nodes.scene]) touch('touchstart', [q, drag, other], surface);
  for (const surface of [nodes.controls, nodes.scene]) touch('touchmove', [finger(7, 'scene', 'w', 135)], surface);
  check('q'); assert.ok(nodes.look.pressed);
  touch('touchend', [other], nodes.scene); assert.ok(nodes.look.pressed);
  touch('touchcancel', [drag], nodes.scene); assert.equal(nodes.look.pressed, false);
  check('q'); touch('touchend', [q]); check('');
});
