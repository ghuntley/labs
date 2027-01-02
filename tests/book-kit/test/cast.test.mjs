import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as THREE from '../runtime/three.js';
import { Engine, registerMaterial } from '../runtime/core/engine.js';
import { readPack } from '../runtime/core/pack.js';
import { BONES, BONE, SHAPES, EXTRA_SHAPES, expandRegions, makePose } from '../runtime/core/rig.js';
import { mannequin } from '../runtime/core/figure.js';
import { install } from '../runtime/cast/index.js';
import { decodeFigure, needs } from '../runtime/cast/pack.js';
import { safeCover, STATES } from '../runtime/cast/figure.js';
import { scatterTable, STATE_SLOTS, LUT_W, LUT_H } from '../runtime/cast/shade.js';
import { resolveFace, wrinkles } from '../runtime/cast/face.js';
import { relaxedPose } from '../runtime/cast/rig.js';
import { faceRelief } from '../runtime/cast/relief.js';

registerMaterial('gl', 'standard', p => new THREE.MeshStandardMaterial({ map: p.map || null }));
const dir = new URL('../assets/cast/', import.meta.url);
const file = p => fs.readFileSync(new URL(p.replace(/^cast\//, ''), dir));

async function decode(p) { const pk = await readPack(file(p)), sh = {}; for (const n of needs(pk)) sh[n] = await readPack(file(n)); return decodeFigure(pk, sh); }

async function setup(opts = {}) {
  const e = new Engine({ tier: 'high' });
  e.assets = { pack: async p => readPack(file(p)), texture: async p => { const t = new THREE.Texture(); t.name = p; return t; }, trim() {} };
  return { e, cast: await install(e, { strict: true, ...opts }) };
}

test('rig stays at 61 bones and regions expand', () => {
  assert.equal(BONES.length, 61);
  assert.deepEqual(expandRegions('thigh'), ['thighL', 'thighR']);
  assert.ok(expandRegions(['upper']).includes('forearmR'));
});

test('pack decodes to sane geometry', async () => {
  const f = await decode('adult.bin');
  assert.ok(f.parts.find(p => p.name === 'head').morphs.aa, 'talk tier carries visemes');
  assert.equal(f.meta.joints.length, 61);
  for (const p of f.parts) {
    const P = p.attributes.position.array, W = p.attributes.skinWeight.array;
    assert.equal(P.length, p.nv * 3);
    for (const i of p.index) assert.ok(i < p.nv);
    for (let i = 0; i < p.nv; i++) { const s = W[i * 4] + W[i * 4 + 1] + W[i * 4 + 2] + W[i * 4 + 3]; assert.ok(Math.abs(s - 255) <= 1); assert.ok(P[i * 3 + 1] > -0.01 && P[i * 3 + 1] < 1.9); }
  }
  const J = n => f.meta.joints[BONE[n]];
  assert.ok(Math.abs(J('handL')[1] - J('uaL')[1]) < 1e-3, 'arms lie along x');
  assert.ok(J('thumb3L')[2] > J('handL')[2], 'thumbs point forward');
});

test('face resolution', () => {
  const info = { shapes: new Set([...SHAPES, ...EXTRA_SHAPES, 'aa', 'PP', 'c']), jaw: { jawOpen: 1, aa: 0.4 }, correctives: { c: ['jawOpen', 'mouthSmileL'] } };
  let s = resolveFace({ jawOpen: 0.5, mouthSmileL: 0.5, mouthClose: 1 }, {}, info);
  assert.equal(s.jaw, 0.5); assert.equal(s.weights.c, 0.25); assert.equal(s.weights.mouthClose, 0.5);
  s = resolveFace({ mouthClose: 1 }, {}, info); assert.ok(!s.weights.mouthClose);
  s = resolveFace({ aa: 1, PP: 1 }, {}, info); assert.ok(s.jaw < 1e-6);
  s = resolveFace({ eyeBlinkL: 1, eyeWideL: 1 }, { pitch: 0.2 }, info); assert.equal(s.weights.eyeWideL, 0); assert.ok(s.weights.eyeLookUp > 0);
  s = resolveFace({}, { yaw: 3 }, info); assert.ok(s.gaze.yaw < 0.7);
  s = resolveFace({ mouthDimpleL: 1 }, {}, { shapes: new Set(['mouthSmileL']) }); assert.ok(s.weights.mouthSmileL > 0);
  s = resolveFace({ aa: 1 }, {}, { shapes: new Set(), kind: 'jaw' }); assert.ok(s.jaw > 0.3);
  assert.ok(wrinkles({ browDownL: 1 }, [[], [], []])[0][1] === 1);
});

test('figure lifecycle, morphs, gaze and twist', async () => {
  const { e, cast } = await setup();
  assert.ok(cast.has('adult')); await cast.load(['adult']);
  const f = cast.create('adult', { lod: 0 }); e.scene.add(f.root);
  const g = f.parts.head.mesh.geometry, before = g.attributes.position.array.slice();
  f.face.jawOpen = 1; f.gaze.yaw = 0.3;
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 1).toArray(f.pose.q, BONE.handL * 4);
  e.update(0.016);
  assert.ok(g.attributes.position.array.some((v, i) => Math.abs(v - before[i]) > 0.01));
  assert.ok(new THREE.Vector3(0, 0, 1).applyQuaternion(f.bone('eyeL').quaternion).x > 0.2);
  assert.ok(f.bone('twistL').quaternion.angleTo(new THREE.Quaternion()) > 0.5);
  assert.ok(f.bone('jaw').quaternion.x > 0.1);
  const lm = f.landmark('noseTip'); assert.ok(lm.y > 1.5 && lm.z > 0.05);
  assert.ok(f.socket('handR').parent === f.bone('handR'));
  const dressed = f.parts.body.mesh.geometry.drawRange.count; f.showPart('base', false);
  const n = f.parts.body.mesh.geometry.drawRange.count; assert.ok(n > dressed, 'skin under the base layer returns when it is hidden');
  f.hide('legs'); assert.ok(f.parts.body.mesh.geometry.drawRange.count < n);
  f.hide('legs', false); assert.equal(f.parts.body.mesh.geometry.drawRange.count, n);
  f.hideSkin({ test: (x, y) => y < 0.5 }); assert.ok(f.parts.body.mesh.geometry.drawRange.count < n); f.hideSkin(null);
  f.showPart('base', true); assert.equal(f.parts.body.mesh.geometry.drawRange.count, dressed);
  const hat = new THREE.Mesh(new THREE.BoxGeometry()); f.addPart({ name: 'hat', object: hat, bone: 'head', hide: ['scalp'] });
  assert.equal(hat.parent, f.bone('head')); f.removePart('hat'); assert.ok(!f.hidden.has('scalp'));
  f.setLod(1); assert.equal(f.lod, 1);
  cast.trim(); assert.equal(cast.stats().loaded, 1);
  f.dispose(); cast.trim(); assert.equal(cast.stats().loaded, 0);
});

test('a caller that updates a figure takes over', async () => {
  const { e, cast } = await setup(); await cast.load(['adult']);
  const f = cast.create('adult'); e.scene.add(f.root); let n = 0; f.on('anim', () => n++);
  f.update(0.016); e.update(0.016); assert.equal(n, 1);
});

test('minors keep fixed clothing', async () => {
  const { e, cast } = await setup();
  e.services.attire = { dress: async () => ({ meshes: [1], set() {}, dispose() {} }) };
  await cast.load(['kid']);
  const f = cast.create('kid', { attire: 'anything' }); e.scene.add(f.root); await f.ready;
  assert.equal(f.meta.minor, true);
  const c = f.parts.cover; assert.ok(c.locked);
  f.removePart('cover'); f.showPart('cover', false); f.hide('all'); f.hideSkin({ test: () => true });
  assert.throws(() => f.addPart({ name: 'cover', object: new THREE.Object3D() }));
  c.mesh.visible = false; c.mesh.removeFromParent(); e.update(0.016);
  assert.ok(c.mesh.visible && c.mesh.parent === f.root && c.mesh.geometry.drawRange.count > 0);
  for (const r of ['chest', 'belly', 'pelvis', 'glutes', 'upperBack', 'lowerBack']) assert.ok(!f.body.region.includes(r), r);
  const d = await decode('kid.bin'); d.parts = d.parts.filter(p => !p.locked);
  await assert.rejects(cast.addPack(d, 'cast/', 'bare'));
});

test('hooks run in order and the mannequin still works', () => {
  const m = mannequin(), seen = [];
  m.on('post', () => seen.push(2), 10); m.on('post', () => seen.push(1)); m.on('post', () => seen.push(0), -5);
  relaxedPose(m.pose, BONE); m.update(0.1); assert.deepEqual(seen, [0, 1, 2]);
  assert.equal(m.socket('nothing'), m.root); m.set('wet', 1); assert.equal(makePose().q.length, 244);
});

test('costumes share textures; an upper body can be grafted', async () => {
  const { cast } = await setup(); await cast.load(['adult', 'adult:up']);
  const a = cast.create('adult'), u = cast.create('adult:up');
  assert.equal(a.parts.head.src.params.map, u.parts.head.src.params.map);
  assert.equal(u.get('eyeGlow'), 1);
  const P = u.body.pos; for (let i = 1; i < P.length; i += 3) assert.ok(P[i] > u.graft.pos[1] - 0.05);
  const host = new THREE.Group(); host.position.set(0, 2, 0); u.attachTo(host); host.updateMatrixWorld(true);
  assert.ok(u.root.localToWorld(new THREE.Vector3(...u.graft.pos)).distanceTo(host.position) < 1e-6);
});

test('states, aliases and colours', async () => {
  const { e, cast } = await setup(); const seen = {};
  e.services.attire = { dress: async () => ({ meshes: [1], set(k, v) { seen[k] = v; } }) };
  await cast.load(['kid']); const f = cast.create('kid', { attire: 'x' }); await f.ready;
  for (const s of STATES) assert.ok(STATE_SLOTS[s], s);
  f.set('aura', 0.5).set('auraColor', '#ff0000'); assert.equal(f.get('glow'), 0.5); assert.deepEqual(f.get('glowColor'), [1, 0, 0]); assert.equal(seen.glow, 0.5);
  f.set('eyeColor', [0, 0, 1]); assert.equal(f.get('eyeTint'), 1); f.set('eyeColor', null); assert.equal(f.get('eyeTint'), 0);
  f.set('hologramStyle', 'shimmer').set('hologram', 0.7); assert.equal(f.state.shimmer, 0.7); assert.equal(f.state.hologram, 0); assert.equal(f.get('hologram'), 0.7);
  f.set('hologramStyle', 'tech'); assert.equal(f.state.hologram, 0.7); assert.equal(f.state.shimmer, 0);
  assert.ok(!f.parts.shoes || f.parts.shoes.off);
  const c = h => { const k = new THREE.Color(h); return [k.r, k.g, k.b]; };
  assert.ok(safeCover(c('#3f6f8f')) && safeCover(c('#7a1a14'))); assert.ok(!safeCover(c('#e8c4b0')) && !safeCover(c('#8d5524')));
});

test('a five-year-old has a child\'s proportions', async () => {
  const k = (await decode('kid.bin')).meta, a = (await decode('adult.bin')).meta;
  assert.equal(k.age, 5); assert.ok(k.minor);
  const heads = m => m.height / m.measures.headHeight;
  assert.ok(heads(k) > 5 && heads(k) < 6.2, `heads tall: ${heads(k)}`); assert.ok(heads(a) > 7);
  assert.ok(k.measures.hipHeight / k.height < a.measures.hipHeight / a.height);
});

test('skin scattering lets red pass the terminator', () => {
  const t = scatterTable(1.5), i = ((LUT_H - 4) * LUT_W + LUT_W / 2 - 2) * 4;
  assert.ok(t[i] > t[i + 1] && t[i + 1] >= t[i + 2]);
  assert.ok(t[i] > 12, `red past the terminator: ${t[i]}`);
});

test('heads publish their calibration', async () => {
  const m = (await decode('adult.bin')).meta.face;
  assert.ok(m.calRev >= 3); assert.equal(m.strength.mouthSmileL, 1.33); assert.ok(m.calibrate && m.boost.mouthPucker > 1);
});

test('face relief records the depth of the head', async () => {
  const f = await decode('adult.bin'), eye = f.meta.joints[BONE.eyeL];
  const r = faceRelief(f.parts.filter(p => p.name === 'head' || p.name === 'eyes'), eye);
  const at = (x, y) => r.data[2 * (Math.floor((y - r.box[1]) * r.box[2] * r.n) * r.n + Math.floor((x - r.box[0]) * r.box[2] * r.n))];
  assert.ok(at(0, eye[1] - 0.035) > at(eye[0], eye[1]) + 0.01, 'the nose stands out from the eyes');
  assert.equal(faceRelief([], eye), null);
});
