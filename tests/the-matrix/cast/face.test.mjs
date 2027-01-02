import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { CAST, FACES } from '../../../games/the-matrix/core/vocab.js';
import { ROSTER, resolve } from '../../../games/the-matrix/cast/roster.js';
import { rng } from '../../../games/the-matrix/cast/figure.js';
import { glassesGeometry } from '../../../games/the-matrix/cast/glasses.js';
import { EXPOSURE, followExposure, gradeGain } from '../../../games/the-matrix/cast/exposure.js';
import { skinHook } from '../../../games/the-matrix/cast/skinlight.js';
import { FX_SLOTS } from '../../../games/the-matrix/cast/shaders.js';
import { TUNING as T } from '../../../games/the-matrix/cast/tuning.js';
import { facePositions } from '../../../games/the-matrix/cast/kit.js';
import { Grid, nearest } from '../../../games/the-matrix/cast/bind.js';
import { load } from './harness.mjs';

const settle = (f, s = 1.5) => { for (let i = 0; i < s * 30; i++) f.update(1 / 30, { dist: 1 }); };
const compile = m => {
  const lib = THREE.ShaderLib.standard, sh = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  m.onBeforeCompile(sh); return sh;
};

test('neo:shirt is a shirt and tie without a jacket', async () => {
  const cast = await load(2), f = cast.create('neo:shirt');
  assert.equal(f.costume, 'shirt');
  assert.equal(f.rec.hair, 'h_neo_loose');
  const worn = f.rec.wear.map(w => w.g);
  assert.ok(worn.includes('neo_shirt') && worn.includes('neo_tie'));
  assert.ok(!worn.some(g => /suit|coat|jacket|blazer/.test(g)));
  settle(f, 0.3);
  for (const me of f.meshes) assert.ok(me.geometry.attributes.position.array.every(Number.isFinite), me.name);
  f.dispose(); cast.dispose();
});

test('one wire crosses the nose of Morpheus\'s glasses', async () => {
  const cast = await load(2), f = cast.create('morpheus:coat');
  const lens = f.root.getObjectByName('glassesLens'), frame = f.root.getObjectByName('glassesFrame');
  assert.ok(lens.isSkinnedMesh, 'awakening measures this mesh');
  lens.geometry.computeBoundingBox();
  const b = lens.geometry.boundingBox, cy = (b.min.y + b.max.y) / 2, P = frame.geometry.attributes.position;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i)) < 0.006) { lo = Math.min(lo, P.getY(i)); hi = Math.max(hi, P.getY(i)); }
  assert.ok(hi > lo && hi - lo < 0.006, `frame spans ${((hi - lo) * 1000).toFixed(1)} mm over the nose`);
  assert.ok(lo > cy, 'nothing hangs below the middle of the lenses');
  f.dispose(); cast.dispose();
});

test('lenses face outward and carry coordinates across each lens', () => {
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const fit = { eye: v(0.031, 1.65, 0.07), nasion: v(0, 1.655, 0.1), temple: v(0.07, 1.66, 0.04), ear: v(0.075, 1.65, -0.02), k: 1 };
  for (const s of ['neo', 'trinity', 'morpheus', 'agent', 'switch', 'clear']) {
    const { lens } = glassesGeometry(s, fit), { position: P, normal: N, uv } = lens.attributes, I = lens.index.array;
    let front = 0, back = 0, top = 0;
    for (let i = 0; i < I.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(P, I[i + k]));
      const z = b.sub(a).cross(c.sub(a)).z; if (z > 1e-10) front++; else if (z < -1e-10) back++;
    }
    assert.ok(front > 100 && back === 0, `${s}: ${back} faces turned away`);
    for (let i = 0; i < uv.count; i++) { assert.ok(N.getZ(i) > 0.3); top = Math.max(top, Math.abs(uv.getX(i))); }
    assert.ok(top > 0.8 && top < 1.2, `${s}: uv reach ${top}`);
  }
});

test('lids close fully, follow the gaze and keep wide glances in check', async () => {
  const cast = await load(2);
  for (const id of ['neo', 'trinity', 'morpheus', 'smith']) {
    const f = cast.create(id), o = f.opening;
    assert.ok(f.headDef.lids && f.headDef.nfix, `${id} has fitted lids and normals`);
    assert.ok(o[2] - o[3] > 0.4 && o[2] - o[3] < 0.8, `${id}: opening ${o[2] - o[3]}`);
    f.setFace({ sleep: 1 }); settle(f);
    const L = f.eyeU.uLids.value;
    assert.ok(f.face.lids > 0.98 && L.z - L.w < 0.02, `${id}: lids shut`);
    f.setFace({ blink: 0 }); settle(f);
    assert.ok(f.face.lids < 0.02);
    for (const e of ['eyeL', 'eyeR']) f.bones[e].rotation.set(-0.8, 1.0, 0, 'YXZ');
    settle(f, 0.2);
    assert.ok(Math.abs(f.face.gaze[0]) <= T.gazeSide && f.face.gaze[1] <= T.gazeUp && f.face.gaze[1] > 0.05);
    f.dispose();
  }
  const f = cast.create('trinity');
  for (const e of [].concat(FACES)) { f.setFace({ [e]: 1 }); settle(f, 0.5); assert.ok(f.face.P.every(Number.isFinite), e); }
  f.dispose(); cast.dispose();
});

test('every extra at every seed is built from real parts', async () => {
  const cast = await load(1), errs = new Set();
  for (const [id, R] of Object.entries(ROSTER)) if (R.vary) for (const c of Object.keys(R.wear)) for (const most of [2, 3, 4, 8]) for (let s = 1; s <= 500; s += s < 100 ? 1 : 7) {
    const r = resolve(id, c, CAST[id], s, rng(s * 31 + 17), most);
    for (const h of [].concat(r.hair || [], r.beard || [])) if (!cast.W.has(h)) errs.add(`${id}:${c} ${h}`);
    for (const w of r.wear) if (!cast.W.has(w.g)) errs.add(`${id}:${c} ${w.g}`);
  }
  assert.deepEqual([...errs], []);
  const f = cast.create('civilianf:old', { seed: 404 }); assert.notEqual(f.rec.hair, 'h_curly'); f.dispose();
  cast.dispose();
});

test('the battery is pinched between the fingers and lets them go again', async () => {
  const cast = await load(2), f = cast.create('morpheus:suit'), b = f.bones.index2R;
  b.rotation.set(0.1, 0.2, 0.3); const was = b.quaternion.clone();
  const p = cast.prop('battery'); f.attach('handR', p); settle(f, 0.1);
  assert.ok(!b.quaternion.equals(was));
  assert.ok(p.userData.inner.position.length() < 0.2);
  p.removeFromParent(); settle(f, 0.1);
  assert.ok(b.quaternion.angleTo(was) < 1e-3);
  f.dispose(); cast.dispose();
});

test('a crowd of one business figure is varied unless asked to be exact', async () => {
  const cast = await load(2);
  const a = cast.crowd(30, { kind: 'business', variants: ['suit_m'] }), b = cast.crowd(30, { kind: 'business', variants: ['suit_m'], exact: true });
  assert.ok(a.object.children.length > 1); assert.equal(b.object.children.length, 1);
  assert.equal(a.object.children.reduce((n, m) => n + m.count, 0), 30);
  a.dispose(); b.dispose(); cast.dispose();
});

test('skin follows exposure and takes back part of a grade\'s tint', () => {
  const enc = c => Math.pow(Math.min(1, c * 1.8), 1 / 2.2);
  const green = (r, g, b) => [enc(r * 0.8), enc(g * 1.15), enc(b * 0.85)];
  const k = gradeGain(green, [0.5, 0.27, 0.19], 0.15, 0.6);
  assert.ok(k[1] < 1 && k[0] > 1, `gain ${k}`);
  let hook; const R = { exposure: 2, lookId: 'subway', fxLight: { key: 0.1 }, grade: { key: 'a', spec: {}, color: green }, onBeforeRender: f => { hook = f; return () => { hook = null; }; } };
  const off = followExposure(R);
  assert.equal(EXPOSURE.uExp.value.x, 2); assert.equal(EXPOSURE.uSkinG.value.z, T.skinGuard); assert.ok(EXPOSURE.uSkinC.value.y < 1);
  R.lookId = 'alarm'; hook(); assert.equal(EXPOSURE.uSkinC.value.y, 1);
  R.grade = null; R.lookId = 'matrix-rain'; hook(); assert.ok(EXPOSURE.uSkinC.value.y < 1);
  off(); assert.equal(hook, null); assert.equal(EXPOSURE.uSkinG.value.z, 0);
});

test('what other packages read from a figure stays in place', async () => {
  assert.deepEqual([FX_SLOTS[2], FX_SLOTS[3], FX_SLOTS[11]], ['morph', 'glow', 'cracks']);
  const cast = await load(2), f = cast.create('neo:coat');
  for (const l of [f.headPart, ...f.lods]) {
    const r = l.L.range[l.L.range.length - 1];
    assert.ok(r.length === 2 && r[1] > 0 && r[0] + r[1] <= l.L.index.count);
  }
  for (const m of f.mats) {
    const sh = compile(m);
    assert.ok(sh.fragmentShader.includes('vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;'));
    assert.ok(sh.fragmentShader.includes('float cAO'));
    assert.doesNotMatch(sh.vertexShader + sh.fragmentShader, /undefined|NaN/);
  }
  f.dispose(); cast.dispose();
});

test('skin lighting still finds the renderer\'s light code', async t => {
  const gfx = await import('../../../games/the-matrix/gfx/shaders.js').catch(() => null);
  if (!gfx?.installChunks) return t.skip('no renderer in this checkout');
  gfx.installChunks();
  assert.ok(skinHook(), 'gfx/shaders.js changed where cast/skinlight.js reads it');
  // a rim the renderer adds to skin is taken over, so skin is not rimmed twice
  if (THREE.ShaderChunk.lights_fragment_maps.includes('defined(C_PROBE) && defined(C_SKIN)')) assert.ok(skinHook().maps.includes('#define C_RIM'), 'the renderer\'s rim on skin changed shape');
  const cast = await load(2), f = cast.create('morpheus:coat');
  for (const m of f.mats) {
    const sh = compile(m), k = m.userData.kind;
    assert.equal(sh.fragmentShader.includes('#define C_PROBE'), ['skin', 'body', 'mouth', 'eye', 'hair', 'lens'].includes(k), k);
  }
  f.dispose(); cast.dispose();
});

test('shoulders draw in under the close-cut shirt, also when another figure borrows it', async () => {
  const cast = await load(2), donor = cast.create('neo:shirt', { hero: true, lod: 0 }), host = cast.create('neo:shirtless');
  const pos = f => f.bodyMesh.geometry.attributes.position, sh = host.body.jb[host.K.bi.upperArmL], hand = host.body.jb[host.K.bi.handL];
  // the wearer's own hands keep their shape
  const reach = f => { let m = 0; const P = pos(f); for (let i = 0; i < P.count; i++) m = Math.max(m, P.getX(i)); return m; };
  assert.ok(Math.abs(reach(donor) - reach(host)) < 1e-4);
  const before = Float32Array.from(pos(host).array), neck = Float32Array.from(host.face.base);
  const lent = new THREE.SkinnedMesh(donor.wearMesh.geometry, donor.wearMesh.material);
  host.root.add(lent);
  let moved = 0, P = pos(host).array;
  for (let i = 0; i < P.length; i += 3) {
    const d = Math.hypot(P[i] - before[i], P[i + 1] - before[i + 1], P[i + 2] - before[i + 2]);
    moved = Math.max(moved, d);
    if (Math.abs(before[i]) > hand.x * 0.95 || Math.abs(before[i]) < sh.x * 0.3) assert.equal(d, 0);
  }
  assert.ok(moved > 0.01 && moved < 0.05, `moved ${moved}`);
  assert.notDeepEqual(host.face.base, neck);
  lent.removeFromParent();
  assert.deepEqual(Float32Array.from(pos(host).array), before); assert.deepEqual(host.face.base, neck);
  host.root.add(lent); host.update(1 / 30, { dist: 1 });
  host.dispose(); donor.dispose(); cast.dispose();
});

// distance from each point of Q to the nearest vertex of a face
const offSkin = (f, P, Q) => {
  const b = nearest(new Grid(P.subarray(0, f.K.face.nskin * 3), 0.01), Q);
  return Array.from(b, (j, i) => Math.hypot(Q[i * 3] - P[j * 3], Q[i * 3 + 1] - P[j * 3 + 1], Q[i * 3 + 2] - P[j * 3 + 2])).sort((a, c) => a - c);
};

test('the woman in red has hair of her own and an even join between neck and chest', async () => {
  const cast = await load(2), f = cast.create('reddress'), it = cast.W.item(f.rec.hair);
  assert.equal(f.rec.hair, 'h_reddress');
  assert.ok(it.rigid && it.raw.scalp, 'fitted when built, with the scalp shaded beneath');
  const n = it.lods.map(l => l.length / 3);
  assert.ok(n[0] < 10000 && n[1] < n[0] * 0.6 && n[2] < n[1] * 0.5 && n[2] > 200, `triangles ${n}`);
  assert.equal(f.headU.uMake2.value.w, 1);
  const other = cast.create('trinity'); assert.equal(other.headU.uMake2.value.w, 0);
  f.dispose(); other.dispose(); cast.dispose();
});

test('Cypher\'s goatee lies on his face and each tuft moves whole with the jaw', async () => {
  const cast = await load(2), f = cast.create('cypher'), it = cast.W.item(f.rec.beard), h = f.asm.hairs.find(a => a.beard);
  assert.ok(h && f.hairMesh.material.defines.C_BEARD);
  const P = f.hairMesh.geometry.attributes.position.array, d = offSkin(f, f.face.base, P);
  assert.ok(d[d.length >> 1] < 0.005 && d.at(-1) < 0.012, `goatee stands ${d.at(-1)} off the skin`);
  let tufts = 0; for (let i = 0; i < it.n; i++) if (it.root[i] !== i) { tufts++; assert.equal(h.bind[i], h.bind[it.root[i]]); }
  assert.ok(tufts > 300);
  const before = Float32Array.from(P); f.setMouth(1, 'A'); settle(f, 0.5);
  let moved = 0; for (let i = 1; i < P.length; i += 3) moved = Math.max(moved, before[i] - P[i]);
  assert.ok(moved > 0.004, `chin hair dropped ${moved}`);
  f.dispose(); cast.dispose();
  // lower tiers blend it over the skin in a single pass
  const low = await load(1), g = low.create('cypher');
  assert.ok(g.hairMesh.material.transparent && g.hairMesh.material.userData.u.uHairP.value.w > 1);
  g.dispose(); low.dispose();
});

test('teeth take light as one curved row', async () => {
  const cast = await load(2), f = cast.create('smith'), F = f.K.face;
  assert.ok(f.mouthMesh.material.defines.C_MOUTH);
  assert.doesNotMatch(compile(f.mouthMesh.material).fragmentShader, /undefined|NaN/);
  for (let i = F.nskin; i < F.nskin + F.nmouth; i++) if (F.pos[i * 3 + 2] > 0.11) assert.ok(f.faceN[i * 3 + 2] > 0.6);
  f.dispose(); cast.dispose();
});

test('the helmet strap follows the jaw of whoever wears it', async () => {
  const cast = await load(2), it = cast.W.item('helmet');
  for (const seed of [1, 2, 5]) {
    const f = cast.create('soldier', { seed }), FP = facePositions(f.K, f.body, f.headDef), Q = cast.W.place(it, it, f.body, FP, 1, {}), low = [];
    for (let i = 0; i < it.n; i++) if (it.pos[i * 3 + 1] < 0.26) low.push(Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]);
    const d = offSkin(f, FP, Float32Array.from(low));
    assert.ok(d.length > 50 && d[d.length >> 1] < 0.007 && d.at(-1) < 0.013, `seed ${seed}: strap ${d.at(-1)} off the skin`);
    f.dispose();
  }
  cast.dispose();
});
