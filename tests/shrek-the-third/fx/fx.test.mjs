import test from 'node:test';
import assert from 'node:assert/strict';
const G = '../../../games/shrek-the-third/';
const V = await import(G + 'core/vocab.js');
const { EXTRA } = await import(G + 'fx/extra.js');
const { R: RECIPES } = await import(G + 'fx/recipes.js');
const { E: EMIT } = await import(G + 'fx/emitters.js');
const { Body, Rope, Cloth, PHYS } = await import(G + 'fx/physics.js');
const { TUNE, SURF, KIND_SURF, DECALS, surfaceOf, scaled, boltPath, anchorOf } = await import(G + 'fx/tuning.js');
const { S, SPRITES } = await import(G + 'fx/atlas.js');
const { SHAPES, ALIAS } = await import(G + 'fx/visions.js');
const { SHOT_MODELS } = await import(G + 'fx/debris.js');
const { Particles } = await import(G + 'fx/particles.js');
const { rng } = await import(G + 'core/math.js');
const THREE = await import(G + 'vendor/three.module.min.js');

test('every effect id is provided', () => {
  for (const id of [...V.FX, ...EXTRA.FX]) assert.ok(RECIPES[id] || EMIT[id], id);
  for (const id of V.FX) assert.ok(RECIPES[id], id);
  for (const id of [...V.EMITTERS, ...EXTRA.EMITTERS]) assert.ok(EMIT[id], id);
  for (const id of Object.keys(RECIPES)) assert.ok(V.FX.includes(id) || EXTRA.FX.includes(id), `${id} missing from extra.js`);
  for (const id of Object.keys(EMIT)) assert.ok(V.EMITTERS.includes(id) || EXTRA.EMITTERS.includes(id), `${id} missing from extra.js`);
  for (const id in anchorOf) assert.ok(RECIPES[id], id);
});
test('tables are consistent', () => {
  assert.equal(SPRITES.length, 64);
  for (const s of V.SURFACES) assert.ok(SURF[s], s);
  for (const k in KIND_SURF) { assert.ok(SURF[KIND_SURF[k]], k); assert.ok(V.PROPS.includes(k), k); }
  for (const d in DECALS) assert.ok(S[DECALS[d].cell] !== undefined, d);
  for (const k of ['scorch', 'mud', 'splat', 'crack', 'footprint']) assert.ok(DECALS[k]);
  for (const k of ['pram', 'bird', 'cage', 'father', 'waffle', 'unicorn', 'nest', 'chick']) assert.ok(SHAPES[k], k);
  for (const k in ALIAS) assert.ok(SHAPES[ALIAS[k]]);
  for (const k of ['arrow', 'tomato', 'rock', 'pie', 'slipper', 'apple']) assert.ok(SHOT_MODELS.includes(k), k);
  assert.equal(surfaceOf('castle_stone'), 'stone'); assert.equal(surfaceOf('planks'), 'wood'); assert.equal(surfaceOf('stained_glass'), 'glass'); assert.equal(surfaceOf('???', 'wood'), 'wood');
});
test('counts scale with quality and never vanish', () => {
  assert.equal(scaled(20, 1), 20); assert.equal(scaled(20, 0.4), 8); assert.equal(scaled(2, 0.2), 1); assert.equal(scaled(0, 1), 0);
  assert.ok(TUNE.flashGapSec >= 1 / 3);
});
test('bodies fall, bounce and come to rest', () => {
  const W = { ground: () => 0 }, b = new Body({ pos: [0, 3, 0], vel: [2, 0, 0], radius: 0.2 });
  for (let i = 0; i < 600; i++) b.step(PHYS.stepSec, W);
  assert.ok(b.asleep); assert.ok(Math.abs(b.p[1] - 0.2) < 1e-6); assert.ok(b.hits > 0); assert.ok(b.p[0] > 0.5);
  b.push([0, 5, 0]); assert.ok(!b.asleep);
});
test('ropes hang between their ends', () => {
  const a = [0, 5, 0], b = [4, 5, 0], r = new Rope(a, b, 5, 16);
  for (let i = 0; i < 300; i++) r.step(1 / 60, a, b);
  const m = r.at(0.5); assert.ok(m[1] < 4.6 && m[1] > 2.5, String(m)); assert.deepEqual(r.at(1), b);
  const f = new Rope(a, null, 3, 12); f.place(a, [3, 5, 0]);
  for (let i = 0; i < 900; i++) f.step(1 / 60, a, null);
  assert.ok(Math.abs(f.at(1)[1] - 2) < 0.4, String(f.at(1)));
});
test('cloth hangs and flags fly', () => {
  const c = new Cloth(1, 2, 6, 10, 'top');
  for (let i = 0; i < 200; i++) c.step(1 / 60, [0, 0, 1]);
  assert.ok(c.P[(c.n - 1) * 3 + 1] < -1.8 && c.P[(c.n - 1) * 3 + 1] > -2.6);
  const f = new Cloth(1.6, 1, 10, 6, 'left');
  for (let i = 0; i < 200; i++) f.step(1 / 60, [35, 2.5, 0], 3);
  assert.ok(f.P[(f.n - 1) * 3] > 1.1);
  assert.ok(f.P.every(Number.isFinite));
});
test('lightning is repeatable', () => {
  const a = boltPath([0, 10, 0], [0, 0, 0], rng(3)), b = boltPath([0, 10, 0], [0, 0, 0], rng(3));
  assert.deepEqual(a, b); assert.deepEqual(a.slice(-3), [0, 0, 0]);
});
test('particle pool is bounded and reusable', () => {
  const P = new Particles(300, new THREE.MeshBasicMaterial()), cam = { x: 0, y: 0, z: 0 }, wind = { x: 1, y: 0, z: 1 };
  for (let i = 0; i < 500; i++) P.spawn(0, 1, 0).life = 0.5;
  assert.equal(P.count, 100);
  P.list[0].keep = true; P.clear(false); assert.equal(P.count, 1);
  let landed = 0; const q = P.spawn(0, 0.1, 0); q.vy = -5; q.floor = 0; q.bounce = -1; q.onLand = () => { landed++; P.spawn(0, 0, 0); };
  P.update(0.1, cam, wind, 0); assert.equal(landed, 1); assert.equal(P.count, 3);
  P.flush(); assert.equal(P.g.instanceCount, 3);
  for (let i = 0; i < 20; i++) P.update(0.1, cam, wind, i);
  assert.equal(P.count, 0);
});
