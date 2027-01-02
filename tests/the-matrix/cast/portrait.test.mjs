import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { load, imageSize, GAME } from './harness.mjs';

const settle = (f, s = 1.5) => { for (let i = 0; i < s * 30; i++) f.update(1 / 30, { dist: 1 }); };

test('fitted heads bring their own maps, and children keep the shared ones', async () => {
  const cast = await load(3);
  const own = Object.values(cast.K.heads).filter(h => h.face);
  assert.ok(own.length >= 2);
  for (const h of own) {
    for (const s of ['', '_n', '_m']) assert.ok(existsSync(join(GAME, `assets/cast/face/${h.name}${s}.webp`)), h.name + s);
    if (h.face.hero) assert.equal(imageSize(`face/${h.name}.webp`)[0], 2048);
  }
  for (const n of ['spoonboy', 'girl', 'girl2', 'boy']) assert.ok(!cast.K.heads[n].face, n);
  const f = cast.create('neo');
  assert.ok(f.headMesh.material.defines.C_FACE);
  const lib = THREE.ShaderLib.standard, sh = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  f.headMesh.material.onBeforeCompile(sh);
  assert.ok(sh.uniforms.tFaceN && sh.fragmentShader.includes('diffuseColor.rgb = alb;'));
  // the three maps sharpen together
  f.update(1 / 30, { dist: 1 });
  for (const u of [f.headU.tAlb, f.headU.tFaceN, f.headU.tFaceM]) assert.ok(u.e.sharp && u.e.max > u.e.lo);
  f.dispose(); cast.dispose();
});

test('phones load face maps small', async () => {
  const cast = await load(2), f = cast.create('morpheus');
  assert.ok(f.headU.tAlb.e.max <= 512 && f.headU.tFaceN.e.max <= 256);
  f.dispose(); cast.dispose();
});

test('lids and folds answer on each side separately', async () => {
  const cast = await load(2), f = cast.create('neo');
  f.setFace({ lidL: 1, browUpR: 1, blink: 0 }); settle(f);
  const L = f.eyeU.uLids.value, R = f.eyeU.uLidsR.value;
  assert.ok(L.z - L.w < 0.05 && R.z - R.w > 0.3);
  assert.ok(f.headU.uWrR.value.x > 0.5 && f.headU.uWr.value.x < 0.1);
  f.dispose(); cast.dispose();
});
