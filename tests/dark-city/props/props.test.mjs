// node --test tests/dark-city/props/props.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const real = globalThis.fetch;
globalThis.fetch = async (u, o) => (String(u).startsWith('file:') ? new Response(fs.readFileSync(fileURLToPath(String(u)))) : real(u, o));

const G = '../../../games/dark-city/js/';
const THREE = await import(G + 'vendor/three.js');
const { PROPS, HELD } = await import(G + 'core/vocab.js');
const { tier } = await import(G + 'core/quality.js');
const { solid } = await import(G + 'core/world.js');
const { createProps, pickVariant, VARIANTS, TUNE } = await import(G + 'props/index.js');
const { LIB } = await import(G + 'props/meta.js');
const { THEMES, scatter } = await import(G + 'props/clutter.js');

const R = { q: tier('min'), settings: { motion: 1, flash: 1, shake: 1 }, shared: { uTime: { value: 0 } }, material: () => new THREE.MeshBasicMaterial(),
  box: (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m),
  light: o => { const h = { o, i: o.intensity, set(p) { h.i = p.intensity; }, remove() { h.gone = true; } }; return h; } };
const props = await createProps(R);
const WALL = new Set(['frame', 'wallMirror', 'clockWall', 'sconce', 'window', 'windowBlinds']);

test('every prop and held item exists and decodes', async () => {
  for (const id of Object.keys(PROPS)) assert.ok(LIB[id], id);
  for (const id of HELD) assert.ok(LIB['h:' + id], id);
  for (const [id, [, ...vs]] of Object.entries(LIB)) for (const variant of vs) {
    const o = id.startsWith('h:') ? await props.held(id.slice(2), { variant }) : await props.get(id, { variant });
    assert.ok(!o.userData.missing, `${id}.${variant}`);
    let n = 0;
    o.traverse(m => { if (!m.isMesh) return; const p = m.geometry.attributes.position; n += p.count; for (let i = 0; i < p.array.length; i += 31) assert.ok(Number.isFinite(p.array[i])); });
    assert.ok(n > 2, `${id}.${variant} is empty`);
    o.clone(); // shattering clones props
    o.userData.dispose();
  }
});

test('default props keep to their nominal size and origin', async () => {
  for (const [id, [w, h, d]] of Object.entries(PROPS)) {
    if (id === 'curtains') continue; // thinner than nominal, and soft
    const b = (await props.get(id)).userData.bounds, got = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
    [w, h, d].forEach((want, i) => assert.ok(Math.abs(got[i] - want) <= Math.max(want * 0.12, 0.11), `${id} axis ${i}: ${got[i]} for ${want}`));
    assert.ok(Math.abs(b[1]) < 0.02, `${id} stands on y=0`);
    if (WALL.has(id)) assert.ok(Math.abs(b[2]) < 0.02, `${id} backs onto z=0`);
  }
});

test('variants', () => {
  for (const v of ['poor', 'plain', 'grand']) assert.equal(pickVariant('sofa', v), v);
  assert.equal(pickVariant('sofa', 'rich'), 'grand');
  assert.equal(pickVariant('sofa'), 'plain');
  assert.equal(pickVariant('sofa', 'nonsense'), 'plain');
  assert.ok(VARIANTS.bottle.includes(pickVariant('bottle', 3)));
  assert.equal(pickVariant('chair', 'any', 5), pickVariant('chair', 'any', 5));
});

test('state, easing and the stage drive', async () => {
  const world = new THREE.Group(), door = await props.get('door'); world.add(door);
  const u = door.userData;
  u.set({ open: 1 }); assert.ok(Math.abs(u.parts.leaf.rotation.y) > 1.5);
  u.set({ open: 0, over: 1 }); props.update(0.5);
  assert.ok(u.state.open > 0.2 && u.state.open < 0.8);
  props.update(0.6); assert.equal(u.state.open, 0);
  u.set({ open: 1, t: 1 }); assert.equal(u.state.open, 1);

  const clock = (await props.get('clockWall')).userData, t0 = clock.state.t;
  clock.set({ open: 0, t: 0 }); assert.equal(clock.state.t, t0);
  clock.set({ open: 0.5, t: 0.5 }); assert.equal(clock.state.t, t0 + 0.5);

  const bowl = (await props.get('fishbowl')).userData;
  bowl.set({ open: 0, t: 0 }); assert.ok(bowl.parts.water.visible && bowl.parts.fish.visible);
  bowl.set({ open: 1 }); assert.ok(!bowl.parts.fish.visible);

  const radio = (await props.get('radio')).userData;
  assert.equal(radio.state.on, 0); radio.set({ open: 1, t: 1 }); assert.equal(radio.state.on, 1);

  const lamp = (await props.get('lampTable')).userData, L = lamp.illuminate();
  lamp.set({ on: 0.5 }); assert.equal(L.i, lamp.light.intensity / 2);
  lamp.dispose(); assert.ok(L.gone);
});

test('idle motion follows the motion setting', async () => {
  const world = new THREE.Group(), c = await props.get('clockGrand'); world.add(c);
  props.update(0.3); const a = c.userData.parts.pendulum.rotation.z; props.update(0.3);
  assert.notEqual(a, c.userData.parts.pendulum.rotation.z);
  R.settings.motion = 0; props.update(0.3); assert.equal(Math.abs(c.userData.parts.pendulum.rotation.z), 0); R.settings.motion = 1;
});

test('held frames', async () => {
  const s = await props.held('suitcase'); assert.equal(s.userData.grip, 'hang'); assert.ok(s.userData.bounds[1] < -0.3);
  for (const id of HELD) { const r = await props.held(id, { frame: 'rest' }); assert.ok(Math.abs(r.userData.bounds[1]) < 0.002, id); }
});

test('clutter is repeatable and keeps clear', async () => {
  for (const [theme, list] of Object.entries(THEMES)) {
    for (const [id] of list) assert.ok(LIB[id], id);
    const a = scatter(theme, [0, 0, 8, 6], { seed: 4, avoid: [[3, 2, 5, 4], solid(1, 0, 1, 1, 1, 1)] });
    assert.deepEqual(a, scatter(theme, [0, 0, 8, 6], { seed: 4, avoid: [[3, 2, 5, 4], solid(1, 0, 1, 1, 1, 1)] }));
    assert.ok(a.length > 10, theme);
    for (const q of a) {
      assert.ok(q.x >= 0 && q.x <= 8 && q.z >= 0 && q.z <= 6);
      assert.ok(!(q.x > 3 && q.x < 5 && q.z > 2 && q.z < 4)); assert.ok(!(Math.abs(q.x - 1) < 0.5 && Math.abs(q.z - 1) < 0.5));
    }
  }
  assert.ok(scatter('alley', [0, 0, 500, 500]).length <= TUNE.clutterMax);
  const c = await props.clutter('office', [0, 0, 5, 5], { seed: 1 });
  assert.ok(c.children.length >= 1 && c.children.length <= 6 && c.userData.items.length > 3);
  c.userData.dispose();
});

test('assets fit the budget', () => {
  const d = new URL('../../../games/dark-city/assets/props/', import.meta.url);
  const n = fs.readdirSync(d).reduce((s, f) => s + fs.statSync(new URL(f, d)).size, 0);
  assert.ok(n < 12e6, `${n} bytes`);
  props.dispose();
});
