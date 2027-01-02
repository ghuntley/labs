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
  assert.ok(own.length >= 7);
  for (const n of ['neo', 'trinity', 'morpheus', 'smith', 'cypher', 'oracle', 'tank']) assert.ok(cast.K.heads[n].face?.hero, n);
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

test('the hooks a separate hair layer wraps stay in place', async () => {
  const cast = await load(3), C = cast.ctx;
  for (const k of ['assemble', 'dress', 'release']) assert.equal(typeof C[k], 'function', k);
  const f = cast.create('neo:black');
  for (const k of ['mesh', 'mat']) assert.equal(typeof f[k], 'function', k);
  assert.ok(f.lightU.uAnchor && f.lightU.uTone && f.headU.uGroom && f.headU.uFace);
  assert.equal(f.face.P.length, f.face.base.length); assert.equal(f.face.P.length, cast.K.face.n * 3);
  assert.ok(Array.isArray(f.asm.hairs) && f.asm.hairs.length && f.asm.scalp);
  let moved = 0; f.onFace = () => moved++;
  f.setFace({ smile: 1, blink: 0 }); settle(f, 0.3); assert.ok(moved > 0);
  f.dispose(); cast.dispose();
});

test('eyes compile with their own cornea and take the iris of the portrait', async () => {
  const cast = await load(3), f = cast.create('trinity');
  assert.equal(cast.K.heads.trinity.face.iris.length, 3);
  assert.ok(f.eyeU.uIris.value.b > f.eyeU.uIris.value.r);
  const lib = THREE.ShaderLib.standard, sh = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  f.eyeMesh.material.onBeforeCompile(sh);
  assert.ok(sh.fragmentShader.includes('cEyeRad = radiance;') && sh.uniforms.uEyeQ);
  f.dispose(); cast.dispose();
});

test('the children\'s robe covers shoulders, arms and chest', async () => {
  const cast = await load(3);
  for (const [id, seed] of [['spoonboy', 1], ['child:boy', 13]]) {
    const f = cast.create(id, { seed });
    assert.ok(f.rec.wear.some(w => w.g === 'kid_robe'), id);
    const K = cast.K, at = b => f.body.jb[K.bi[b]].clone().multiplyScalar(f.k);
    const P = f.meshes.find(m => m.name === 'wear').geometry.attributes.position, v = new THREE.Vector3();
    const near = (p, r) => { let n = 0; for (let i = 0; i < P.count; i++) if (v.fromBufferAttribute(P, i).distanceTo(p) < r) n++; return n; };
    for (const s of 'LR') {
      assert.ok(near(at('upperArm' + s).lerp(at('foreArm' + s), 0.5), 0.06) > 10, `${id}: upper arm ${s}`);
      assert.ok(near(at('foreArm' + s).lerp(at('hand' + s), 0.7), 0.06) > 10, `${id}: forearm ${s}`);
    }
    // the front of the neckline closes just below the base of the neck
    const neck = at('neck'); let top = 0;
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (Math.abs(v.x) < 0.015 && v.z > neck.z + 0.02) top = Math.max(top, v.y); }
    assert.ok(top > neck.y - 0.04, `${id}: neckline ${(neck.y - top).toFixed(3)} m below the neck`);
    f.dispose();
  }
  cast.dispose();
});

test('every child is covered from neck to ankles', async () => {
  const cast = await load(2);
  for (const [id, seed] of [['spoonboy', 1], ['child:boy', 13], ['child:boy', 1], ['child:boy', 2], ['child:girl', 10], ['child:girl', 11], ['child:girl', 12]]) {
    const f = cast.create(id, { seed });
    const K = cast.K, at = b => f.body.jb[K.bi[b]].clone().multiplyScalar(f.k);
    const P = f.meshes.find(m => m.name === 'wear').geometry.attributes.position, v = new THREE.Vector3();
    const near = (p, r) => { let n = 0; for (let i = 0; i < P.count; i++) if (v.fromBufferAttribute(P, i).distanceTo(p) < r) n++; return n; };
    const spots = { chest: at('upperChest'), belly: at('spine'), hips: at('hips') };
    for (const s of 'LR') Object.assign(spots, { ['thigh' + s]: at('thigh' + s).lerp(at('shin' + s), 0.5), ['shin' + s]: at('shin' + s).lerp(at('foot' + s), 0.6), ['arm' + s]: at('upperArm' + s).lerp(at('foreArm' + s), 0.25) });
    for (const k in spots) assert.ok(near(spots[k], k.startsWith('arm') ? 0.07 : 0.13) > 8, `${id} ${seed}: ${k} uncovered`);
    f.dispose();
  }
  cast.dispose();
});

test('eyes answer the finale\'s portrait key when it is spliced in', async () => {
  const splice = sh => {
    for (const n of ['finP0', 'finP1', 'finP2']) sh.uniforms[n] = { value: new THREE.Vector4() };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 finP0, finP1, finP2, finP3, finP4;\n');
  };
  const cast = await load(3), f = cast.create('neo'), m = f.eyeMesh.material;
  const lib = THREE.ShaderLib.standard, make = () => ({ uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader });
  const plain = make(); m.onBeforeCompile(plain);
  assert.ok(!plain.fragmentShader.includes('#define C_FINKEY'));
  const prev = m.onBeforeCompile; m.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); splice(sh); };
  const sh = make(); m.onBeforeCompile(sh);
  assert.ok(sh.fragmentShader.includes('#define C_FINKEY'));
  f.dispose(); cast.dispose();
});
