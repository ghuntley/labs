// node --test tests/big-lebowski/cast/look.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { cast, mod } from './harness.mjs';

const { A, make } = await cast(1);
const K = A.castKit();
const THREE = await mod('gfx/three.js');
const { B } = await mod('cast/anim/skeleton.js');

test('fig.shape follows the dressed surface', () => {
  const bare = K.create('dude_bath'), coat = K.create('dude_cardigan');
  const a = bare.shape, b = coat.shape;
  assert.equal(a.parts.length, 18);
  for (const p of b.parts) assert.ok(p.radii.every(r => r > 0.005 && r < 0.4) && p.length > 0.02, p.name);
  assert.ok(b.at('chest').point.z > a.at('chest').point.z + 0.004, 'a cardigan adds thickness');
  assert.ok(b.distance([0, 1.3, 0.02]) < -0.05 && b.distance([0, 1.3, 0.8]) > 0.3);
  const hit = b.raycast([0, 1.3, 1], [0, 0, -1]);
  assert.ok(hit && hit.point.z > 0.1 && hit.point.z < 0.3 && hit.normal.z > 0.6);
  const p = new THREE.Vector3(0, 1.3, 0.1); assert.ok(b.push(p, 0.03) > 0); assert.ok(Math.abs(b.distance(p) - 0.03) < 0.02);
  const was = b.at('palmL').point.clone();
  coat.bones.upperArmL.rotation.z = -1.3; coat.update(0.016, { dist: 1 });
  assert.ok(b.at('palmL').point.y < was.y - 0.4);
  for (const n of ['mouth', 'back', 'shoulderR', 'throat', 'soleL', 'crown', 'lapL', 'belly']) assert.ok(b.at(n), n);
  bare.dispose(); coat.dispose();
});

test('fig.shape agrees with the poser', async () => {
  const f = await make('walter'); f.play('sit', 0); for (let i = 0; i < 10; i++) f.update(1 / 30);
  const s = f.fig.shape, P = f.an.P, w = s.sync().at('back').point.clone();
  const m = s.follow(P).at('back').point.clone();
  assert.ok(w.distanceTo(m) < 0.03, `poser and bones differ by ${w.distanceTo(m)}`);
  const S = P.fk(); s.pose(B, S.wp, S.wq); assert.ok(s.at('back').point.distanceTo(m) < 1e-6);
  // seated, the lap faces up
  assert.ok(s.at('lapL').normal.y > 0.7);
  f.dispose();
});

test('every kind of body has a shape', () => {
  for (const id of ['walter', 'maude', 'larry', 'lebowski_coat', 'bowler2', 'stranger', 'dude_robe']) {
    const f = K.create(id), s = f.shape;
    assert.ok(s.parts.length >= 17, id);
    for (const [n, m] of Object.entries(s.points)) assert.ok([...m.p, ...m.n].every(Number.isFinite), `${id} ${n}`);
    const c = s.at('crown').point.y; assert.ok(Math.abs(c - f.height) < 0.12 * f.height, `${id} crown ${c}`);
    f.dispose();
  }
});

test('faces of their own load the maps that were preloaded, on every tier', async () => {
  const fs = await import('node:fs'), { GAME } = await import('./harness.mjs');
  const { createCast, ROSTER } = await mod('cast/fig/index.js');
  const { ownSkin, skinMaps } = await mod('cast/fig/textures.js');
  const own = Object.keys(ROSTER).filter(id => ownSkin(ROSTER[id], K.K));
  assert.ok(own.includes('dude') && own.includes('walter'));
  for (const id of own) for (const p of skinMaps(ROSTER[id], K.K, 3)) assert.ok(fs.existsSync(`${GAME}/assets/cast/${p}`), p);
  for (const detail of [0, 2, 3]) {
    const C = await createCast({ assets: K.ctx.assets, q: { detail } });
    for (const id of ['dude', 'doctor', 'walter_camo']) {
      await C.preload(id);
      const before = new Set(C.ctx.tex.cache.keys()), f = C.create(id);
      for (const k of C.ctx.tex.cache.keys()) if (k.startsWith('skin/')) assert.ok(before.has(k), `${id} asks for ${k} at detail ${detail}`);
      assert.equal(!!f.headMesh.material.defines.C_OWN, id !== 'doctor' && detail > 0);
      f.dispose();
    }
    C.dispose();
  }
});
