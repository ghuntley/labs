import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../runtime/three.js';
import { solveIrradiance } from '../runtime/webgpu/gi.js';
import { sampleVolume } from '../runtime/core/irradiance.js';
import { cascadeSplits } from '../runtime/webgpu/shadows.js';
import * as lib from '../runtime/webgpu/lighting.js';
import { GpuEngine } from '../runtime/webgpu/engine.js';
import { makePost } from '../runtime/core/poststate.js';
import { registerFamilies } from '../runtime/webgpu/families.js';
import { materialFamilies } from '../runtime/core/engine.js';
import { prepareHandover } from '../runtime/webgpu/handover.js';
import { LightList } from '../runtime/core/lightlist.js';
import { Engine } from '../runtime/core/engine.js';
import { diffusionKernel, burleyCDF, burleyRadius } from '../runtime/webgpu/screenlight.js';
import { fitEye } from '../runtime/webgpu/character.js';
import { growStrands } from '../runtime/webgpu/strands.js';

test('every GLSL kit function has a TSL twin', () => {
  const f = new URL('../runtime/render/gl/glsl.js', import.meta.url); if (!fs.existsSync(f)) return;
  const names = new Set([...fs.readFileSync(f, 'utf8').matchAll(/^\w+ (kit[A-Z]\w*)\(/gm)].map(m => m[1])); names.delete('kitFetch');
  assert.ok(names.size > 30);
  for (const n of names) assert.equal(typeof lib[n], 'function', n);
});

test('impl covers the documented surface', () => {
  const I = GpuEngine.prototype.makeImpl.call({ engine: { post: makePost() }, state: {}, post: {} });
  for (const n of 'resize render update setTier setEnvironment updateEnvironment setLook updateLook addLight lights flash addProbe addVolume addReflector setIrradiance bakeIrradiance sampleLight lightObject setSunMask prepare invalidate clearScene cut setSubject setFocus pulse addPass buffers setHostBuffers capture readPixels stats debug dispose sceneBuffers lightsNear shake getExposure fadeTo setScale setFeatures lit kitShader crowd strands families'.split(' ')) assert.equal(typeof I[n], 'function', n);
  for (const n of ['post', 'exposure', 'features', 'memory']) assert.ok(n in I, n);
});

test('cascade splits ascend to the far plane', () => {
  const s = cascadeSplits(0.5, 80, 4); assert.equal(s.length, 4); assert.ok(Math.abs(s[3] - 80) < 1e-6);
  for (let i = 1; i < 4; i++) assert.ok(s[i] > s[i - 1]);
});

test('interior GI sees through glazing bars and ignores probes above the roof', () => {
  const root = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x808080 });
  const box = (x0, y0, z0, x1, y1, z1) => { const o = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m); o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); root.add(o); };
  box(-4.3, -0.3, -4.3, 4.3, 0, 4.3); box(-4.3, 4, -4.3, 4.3, 4.3, 4.3); box(-4.3, 0, -4.3, -4, 4, 4.3); box(-4, 0, -4.3, 4, 4, -4); box(-4, 0, 4, 4, 4, 4.3);
  box(4, 0, -4, 4.3, 1, 4); box(4, 3, -4, 4.3, 4, 4);
  for (let z = -3.5; z < 4; z += 1) box(4.1, 1, z, 4.13, 3, z + 0.03);
  const v = solveIrradiance(root, { indoor: true, bounds: [-4, 0, -4, 4, 7, 4], probes: 400, rays: 48, sky: (x, y, z, o) => { o[0] = o[1] = o[2] = 1; return o; } });
  const near = {}, far = {}, roof = {}; const at = (x, y, z, i) => { const o = new Float32Array(12); sampleVolume(v, x, y, z, o, i); return o; }, a = at(3, 2, 0, near), b = at(-3, 2, 0, far), c = at(0, 6.5, 0, roof);
  assert.ok(near.vis > 0.05 && near.vis > far.vis, `vis ${near.vis} ${far.vis}`);
  assert.ok(a[0] > b[0] && b[0] > 0, `E ${a[0]} ${b[0]} vis ${near.vis} ${far.vis}`);
  assert.ok(roof.vis < 0.5 && c[0] < 2, `roof ${roof.vis} ${c[0]}`);
});

test('every family webgpu registers belongs to both backends', () => {
  registerFamilies({ impl: {} });
  const shared = 'standard unlit emissive surface glass terrain foliage water skin eye hair cloth creature particle hologram shield dissolve distort'.split(' ');
  for (const f of materialFamilies('gpu')) assert.ok(shared.includes(f), `${f} has no gl counterpart`);
});

test('old handles drive their replacements after a fallback', async () => {
  const mk = backend => { const L = new LightList(); const e = new Engine({ backend, impl: { addLight: d => L.add(d), lights: () => L.items, addVolume: d => ({ ...d, enabled: true, remove() { this.gone = true; } }) } }); return e; };
  const old = mk('gpu'), next = mk('gl');
  const a = old.addLight({ pos: [0, 1, 0], intensity: 3 }), b = old.addLight({ intensity: 1 }), c = old.addLight({ intensity: 2 }), v = old.addVolume({ density: 0.5 });
  a.position.x = 4; a.color.setRGB(1, 0, 0); v.enabled = false;
  const mover = { rebuild(n) { n.add(this); }, dispose() { c.remove(); } }, stays = { sample() {}, dispose() { b.remove(); } };
  old.add(mover); old.add(stays); old.services.mover = mover; old.services.light = stays; old.services.idle = {}; old.light = next.light = stays;
  const h = prepareHandover({ subjects: [], scale: 1 }, old, 'device-lost');
  assert.equal(old.journal.items.size, 0);
  for (const s of old.systems) await s.rebuild?.(next, old);
  h.before();
  assert.deepEqual(next.fallback.rebuilt, ['mover']); assert.deepEqual(next.fallback.notRebuilt, ['light', 'idle']); assert.equal(next.light, null);
  const n = next.fallback.handle(a); assert.notEqual(n, a);
  assert.equal(n.position.x, 4); assert.equal(n.color.g, 0); assert.equal(next.fallback.handle(v).enabled, false);
  a.intensity = 9; a.position.y = 2; a.set({ range: 7 }); assert.equal(n.intensity, 9); assert.equal(n.position.y, 2); assert.equal(n.range, 7);
  v.remove(); assert.ok(next.fallback.handle(v).gone);
  h.after(); old.dispose();
  assert.deepEqual(next.impl.lights().map(l => l.intensity), [9, 2]);
  a.remove(); assert.equal(next.impl.lights().length, 1);
});

test('diffusion kernel conserves energy and spreads red furthest', () => {
  assert.ok(Math.abs(burleyCDF(burleyRadius(0.5, 2), 2) - 0.5) < 1e-6);
  const K = diffusionKernel(16), sum = c => K.reduce((s, k) => s + k.w[c], 0), mean = c => K.reduce((s, k) => s + k.w[c] * k.r, 0);
  for (let c = 0; c < 3; c++) assert.ok(Math.abs(sum(c) - 1) < 1e-9);
  assert.ok(mean(0) > mean(1) && mean(1) > mean(2));
});

test('eyeball frame is recovered from its uv layout', () => {
  const g = new THREE.SphereGeometry(1, 32, 24).rotateY(0.4), p = g.attributes.position, uv = g.attributes.uv, q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -0.4);
  for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i).normalize().applyQuaternion(q), a = Math.acos(Math.min(1, v.z)) / 2.3 * 0.5, l = Math.hypot(v.x, v.y) || 1; uv.setXY(i, 0.5 + v.x / l * a, 0.5 - v.y / l * a); }
  const f = fitEye(g); assert.ok(f);
  assert.ok(Math.abs(f.perRad - 0.5 / 2.3) < 0.01, String(f.perRad));
  assert.ok(new THREE.Vector3(...f.axis).dot(new THREE.Vector3(Math.sin(0.4), 0, Math.cos(0.4))) > 0.99);
  assert.equal(f.sign, -1);
  assert.equal(fitEye(new THREE.PlaneGeometry(1, 1)), null);
});

test('grown strands stay near their guides', () => {
  const G = new Float32Array([0, 0, 0, 0, -0.05, 0, 0, -0.1, 0]), S = growStrands(G, 3, { perGuide: 10, spread: 0.004 });
  assert.equal(S.length, 90);
  for (let i = 0; i < 10; i++) { assert.ok(Math.hypot(S[i * 9], S[i * 9 + 2]) <= 0.0041); assert.ok(S[i * 9 + 7] < -0.07 && S[i * 9 + 7] >= -0.1001); }
});
