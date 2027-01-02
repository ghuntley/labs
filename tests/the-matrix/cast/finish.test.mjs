import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { createCast } from '../../../games/the-matrix/cast/index.js';
import { FABRICS, MATERIALS, RELIEF, KINDS, finishOf } from '../../../games/the-matrix/cast/materials.js';
import { finishLevel, FAB_SLOTS } from '../../../games/the-matrix/cast/surface.js';
import { mat } from '../../../games/the-matrix/cast/wardrobe.js';
import { Model, rbox, turned } from '../../../games/the-matrix/cast/geom.js';
import { PROP_IDS } from '../../../games/the-matrix/cast/props.js';
import { glassesGeometry } from '../../../games/the-matrix/cast/glasses.js';
import { clothOf } from '../../../games/the-matrix/cast/crowd.js';
import { layerSet, headLayers } from '../../../games/the-matrix/cast/textures.js';
import { load, assets, imageSize } from './harness.mjs';

const compile = m => {
  const lib = THREE.ShaderLib.standard, sh = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  m.onBeforeCompile(sh); return sh;
};
const v3 = (a, i) => new THREE.Vector3().fromBufferAttribute(a, i);
/** Share of triangles whose winding disagrees with their normals. */
function inverted(g) {
  const { position: P, normal: N } = g.attributes, I = g.index.array; let bad = 0, n = 0;
  for (let i = 0; i < I.length; i += 3) {
    const a = v3(P, I[i]), f = v3(P, I[i + 1]).sub(a).cross(v3(P, I[i + 2]).sub(a));
    if (f.length() < 1e-12) continue;
    n++; if (f.dot(v3(N, I[i]).add(v3(N, I[i + 1])).add(v3(N, I[i + 2]))) < 0) bad++;
  }
  return bad / n;
}
const meshes = o => { const l = []; o.traverse(m => m.isMesh && l.push(m)); return l; };

test('the finish scales down on phones and is off on min', async () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(d => finishLevel(d)), [0, 1, 2, 2, 2]);
  assert.deepEqual([0, 1, 2, 3].map(d => finishLevel(d, true)), [0, 1, 1, 2]);
  for (const [detail, handheld, want] of [[0, false, 0], [2, true, 1], [2, false, 2]]) {
    const cast = await createCast({ assets, q: { detail, handheld, cloth: 0, crowd: 1 }, settings: { flash: 1 } });
    const f = cast.create('smith'), m = f.wearMesh.material;
    assert.equal(m.defines.C_FIN, want);
    assert.equal(!!m.userData.u.tMarks, want > 0);
    assert.equal(m.userData.finish, false, 'characters keep their own finish');
    const prop = meshes(cast.prop('briefcase'))[0].material, crowd = cast.crowd(6);
    assert.equal(prop.defines.C_FIN, want);
    assert.equal(crowd.object.children[0].material.defines.C_FIN, want);
    for (const x of [...f.mats, prop, crowd.object.children[0].material]) { const sh = compile(x); assert.doesNotMatch(sh.vertexShader + sh.fragmentShader, /undefined|NaN/); }
    crowd.dispose(); f.dispose(); cast.dispose();
  }
});

test('shared map arrays start at layer 0 and are smaller on phones', async () => {
  const cast = await load(2), T = cast.ctx.tex;
  const u = layerSet(T, ['a', 'b'], 8, [[1, 2, 3, 4], [5, 6, 7, 8]]);
  const A = T.arrays.at(-1); await T.ready(); await Promise.resolve();
  assert.equal(u.value.image.depth, 2);
  assert.deepEqual([...A.data.slice(0, 4)], [1, 2, 3, 4]); assert.deepEqual([...A.data.slice(A.bytes, A.bytes + 4)], [5, 6, 7, 8]);
  assert.equal(headLayers(T, 2).value.image.width, 1024);
  cast.dispose();
  const phone = await createCast({ assets, q: { detail: 2, handheld: true }, settings: { flash: 1 } });
  assert.equal(headLayers(phone.ctx.tex, 2).value.image.width, 768);
  phone.dispose();
});

test('every fabric has its map, and the build agrees on which carry height', () => {
  const src = readFileSync(new URL('./build/fabric.py', import.meta.url), 'utf8');
  const listed = /RELIEF = \(([^)]*)\)/.exec(src)[1].match(/\w+/g);
  assert.deepEqual(listed.sort(), [...RELIEF].sort());
  assert.ok(Object.keys(FABRICS).length < FAB_SLOTS);
  for (const n of Object.keys(FABRICS)) { const [w, h] = imageSize(`fabric/${n}.webp`); assert.equal(h, w * 2, n); }
  const [w, h] = imageSize('fx/marks.webp'); assert.equal(h, w * 2);
  for (const [n, m] of Object.entries(MATERIALS)) { assert.ok(FABRICS[m.f], n); assert.ok(!m.k || KINDS.includes(m.k), n); }
});

test('boots and the crew wear harder than agents and evening dress', async () => {
  const wear = (m, g, a) => finishOf(mat(m), g, a).wear;
  assert.ok(wear('leather', 'boots') > wear('leather', 'neo_coat'));
  assert.ok(wear('wool', 'overcoat', 0.6) >= 0.6);
  assert.ok(wear('vinyl', 'catsuit') < 0.05);
  assert.deepEqual(finishOf(mat('skinlike'), 'briefs', 1), { kind: KINDS.indexOf('none'), imp: 0, wear: 0 });

  const cast = await load(2);
  const mean = id => {
    const f = cast.create(id), { aTex, aFin } = f.wearMesh.geometry.attributes; let w = 0, e = 0, r = 0;
    for (let i = 0; i < aTex.count; i++) {
      w += aTex.getW(i); e = Math.max(e, aFin.getX(i)); r = Math.max(r, aFin.getY(i));
      assert.ok(Math.floor(aTex.getY(i) / 32) < KINDS.length && aTex.getZ(i) > 0);
    }
    f.dispose(); return { w: w / aTex.count, e, r };
  };
  const ship = mean('neo:ship'), agent = mean('smith');
  assert.ok(ship.w > 0.5 && agent.w < 0.15, `${ship.w} ${agent.w}`);
  assert.ok(ship.e > 0.8 && ship.r > 0.6, 'hems and rubbing places are marked');
  for (const [n, it] of Object.entries(cast.W.items)) if (it.raw.kind === 'wear') assert.ok(it.raw.scuff, `${n} has no wear marks`);
  cast.dispose();
});

test('sleeves are told apart so their grain runs down the arm', async () => {
  const cast = await load(2), f = cast.create('neo:ship'), { position: P, aFin } = f.wearMesh.geometry.attributes;
  const arm = f.wearMesh.material.userData.u.uArm.value;
  assert.ok(arm.z < -0.3 && arm.z > -1.6, `turn ${arm.z}`);
  let chest = 0, cuff = 1;
  for (let i = 0; i < P.count; i++) {
    if (Math.abs(P.getX(i)) < 0.05) chest = Math.max(chest, aFin.getW(i));
    if (Math.abs(P.getX(i)) > arm.x + 0.25) cuff = Math.min(cuff, aFin.getW(i));
  }
  assert.ok(chest < 0.05 && cuff > 0.9);
  f.dispose(); cast.dispose();
});

test('light passes through fingers and not through the torso', async () => {
  const cast = await load(2), f = cast.create('neo:shirtless'), { position: P, aAO } = f.bodyMesh.geometry.attributes;
  assert.equal(aAO.itemSize, 2);
  let far = 0, at = 0, mid = 0;
  for (let i = 0; i < P.count; i++) { if (P.getX(i) > far) { far = P.getX(i); at = i; } if (Math.abs(P.getX(i)) < 0.1) mid = Math.max(mid, aAO.getY(i)); }
  assert.ok(aAO.getY(at) > 0.6); assert.equal(mid, 0);
  f.dispose(); cast.dispose();
});

test('bevelled solids face outward, keep their size and mark their edges', () => {
  for (const g of [rbox(0.1, 0.05, 0.2, 0.002, 1), rbox(0.1, 0.05, 0.2, 0.01, 2), rbox(0.01, 0.005, 0.01, 0.001, 1, false)]) {
    assert.equal(inverted(g), 0);
    const E = g.userData.edge; assert.equal(Math.max(...E), 1); assert.ok(Math.min(...E) < 0.5);
  }
  const b = rbox(0.1, 0.05, 0.2, 0.002, 1); b.computeBoundingBox();
  assert.ok(Math.abs(b.boundingBox.max.z - 0.1) < 1e-6);
  const m = new Model({ bevel: 0.0012 }).cyl(0.02, 0.02, 0.1, '#888888'); const c = m.geometry();
  assert.equal(inverted(c), 0); assert.ok(c.index.count > 12 * 16);
  assert.equal(inverted(turned([[0, -0.05], [0.036, -0.05], [0.042, -0.04], [0.042, 0.05], [0.036, 0.05], [0.036, -0.04], [0, -0.04]], 0.0012)), 0);
});

test('props stay light and food stays clean', async () => {
  const cast = await load(3);
  for (const id of PROP_IDS) {
    let tris = 0; for (const m of meshes(cast.prop(id))) tris += m.geometry.index.count / 3;
    assert.ok(tris < 8000, `${id}: ${tris} triangles`);
  }
  const share = id => meshes(cast.prop(id))[0].geometry.attributes.uv.getX(0);
  assert.equal(share('cookie'), 0); assert.equal(share('pill_red'), 0); assert.equal(share('flashlight'), 1);
  cast.dispose();
});

test('chamfered glasses frames face outward', () => {
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const fit = { eye: v(0.031, 1.65, 0.07), nasion: v(0, 1.655, 0.1), temple: v(0.07, 1.66, 0.04), ear: v(0.075, 1.65, -0.02), k: 1 };
  for (const s of ['neo', 'trinity', 'agent', 'clear']) {
    const { frame } = glassesGeometry(s, fit, true);
    assert.ok(inverted(frame) < 0.05, `${s}: ${inverted(frame)}`);
    assert.ok(frame.index.count / 3 < 5000);
  }
});

test('crowd figures differ in what they are made of', async () => {
  const cast = await load(2), seen = new Set();
  for (const n of Object.keys(cast.ctx.crowdData.v)) { const c = clothOf(n); assert.ok(c[0] > 0.3 && c[0] <= 1 && c[1] > 0.3 && c[1] <= 1, n); seen.add(c.join()); }
  assert.ok(seen.size >= 5);
  assert.ok(clothOf('knit_f')[0] > clothOf('dress_f')[0]);
  cast.dispose();
});
