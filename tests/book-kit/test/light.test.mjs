import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import * as THREE from '../runtime/three.js';
import { Engine, registerMaterial } from '../runtime/core/engine.js';
import { readPack } from '../runtime/core/pack.js';
import { makeSample } from '../runtime/core/lighting.js';
import { LightList } from '../runtime/core/lightlist.js';
import { install, embed } from '../runtime/light/index.js';
import { decoder } from '../runtime/light/textures.js';
import { decodeBind, decodeVolume, decodeRefs, decodeVertexLight, present } from '../runtime/light/format.js';
import { Field, shape, blend, approach, dering, evalField } from '../runtime/light/volume.js';
import { textureCap } from '../runtime/light/set.js';
import { captureScene, meshKeys } from '../runtime/light/capture.js';
import { corridor } from '../runtime/light/solve.js';
import { flickerAt } from '../runtime/light/mix.js';
import { TUNING } from '../runtime/light/tuning.js';

const ASSETS = path.join(path.dirname(fileURLToPath(import.meta.url)), '../assets');
const fetched = [];
globalThis.fetch = async u => {
  const f = path.join(ASSETS, new URL(u).pathname); fetched.push(u);
  return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response('', { status: 404 });
};
// images decode to a flat grey that differs per file
decoder.pixels = async (p, w = 16, h = 8) => { const v = p.includes('night') ? 60 : 160; return { w, h, data: new Uint8Array(w * h * 4).fill(v) }; };
const pack = f => readPack(fs.readFileSync(path.join(ASSETS, 'light', f)));

function fakeEngine(tier = 'high') {
  const lights = new LightList(), probes = [];
  const impl = {
    environment: { preset: 'before' }, look: { preset: 'neutral' }, irradiance: null, envs: [],
    setEnvironment(d, s) { impl.environment = d; impl.envs.push([d, s]); return d; },
    updateEnvironment(d) { impl.environment = { ...impl.environment, ...d }; },
    setLook(l) { impl.look = l; },
    setIrradiance(v) { impl.irradiance = v; return v; },
    addLight: d => lights.add(d), lights: () => lights.items,
    addProbe(d) { const p = { ...d, remove() { probes.splice(probes.indexOf(p), 1); } }; probes.push(p); return p; },
    probes, invalidate() {},
    lightObject: (o, { sample }) => ({ sample, set(s) { this.sample = s; }, remove() {} }),
  };
  registerMaterial('gl', 'standard', p => {
    const m = new THREE.MeshStandardMaterial(); m.userData.bake = p.bake || null;
    m.userData.kit = { set(k, v) { m[k] = v; }, setBake(b) { m.userData.bake = b; }, setLight() {} };
    return m;
  });
  registerMaterial('gl', 'unlit', () => new THREE.MeshBasicMaterial());
  const e = new Engine({ backend: 'gl', tier, base: 'http://kit/', impl });
  e.camera.position.set(1.5, 1.6, 1);
  return e;
}
const level = s => s.level;
const run = (e, sec, dt = 1 / 30) => { for (let t = 0; t < sec; t += dt) e.update(dt); };
const tick = () => new Promise(r => setTimeout(r, 5));

test('baked packs decode', async () => {
  const man = (await pack('fixture/set.bin')).meta;
  assert.deepEqual(Object.keys(man.variants), ['day', 'night', 'cheap']);
  assert.equal(new Set(Object.values(man.variants).map(v => v.geo)).size, 1, 'variants share geometry');
  assert.ok(man.cost.tris > 0 && man.variants.day.kb > 0);
  const geo = await pack('fixture/geo.bin'), day = await pack('fixture/day.lit.bin'), cheap = await pack('fixture/cheap.lit.bin');
  const vl = decodeVertexLight(day, decodeRefs(geo));
  assert.ok(vl.light.every(Number.isFinite) && vl.light.some(v => v > 0));
  for (const pk of [day, cheap]) {
    const V = decodeVolume(pk, pk.meta.volumes[0]);
    assert.ok(V.sh.every(Number.isFinite)); assert.ok(V.shares.lamps.some(v => v > 0.3));
    assert.ok(V.kid instanceof Uint16Array);
  }
  assert.equal(cheap.meta.lightmaps, undefined);
  assert.ok(present({ variants: ['a'] }, 'a') && !present({ notIn: 'a' }, 'a'));
});

test('walls stop light and keys point at their source', async () => {
  const e = fakeEngine(), light = await install(e), set = await light.loadSet('fixture', { variant: 'night' });
  const near = set.sample([-1.5, 1.5, -0.5], makeSample(), { raw: true }), far = set.sample([1.0, 1.5, -1.2], makeSample(), { raw: true });
  const lamp = near.keys.find(k => k.id === 'lamp');
  assert.ok(lamp && lamp.dir[1] > 0.8);
  const farLamp = far.keys.find(k => k.id === 'lamp');
  assert.ok(!farLamp || farLamp.col[0] < lamp.col[0] * 0.2);
  assert.ok(level(near) > level(far));
  light.dispose();
});

test('shaping lifts dark samples and tames hot ones', () => {
  const s = makeSample(); s.sun = 0; shape(s, TUNING.shape); assert.ok(s.level > TUNING.shape.floorE * 0.8);
  const h = makeSample(); h.sh.set([20, 10, 5]); shape(h, TUNING.shape); assert.ok(h.level < 11);
  // easing a hot window keeps the bounce on the shadow side
  const w = makeSample(); w.sun = 0; w.sh.set([1.5, 1.2, 1]); w.keys = [{ id: 'w', dir: [0, 0, -1], col: [30, 30, 30], soft: 0.8 }];
  shape(w, TUNING.shape); assert.ok(w.level < 8); assert.ok(w.sh[1] + w.sh[10] > 1.1);
  const a = makeSample(), b = makeSample(); b.sh[0] = 2; b.keys = [{ id: 'k', dir: [0, 1, 0], col: [2, 2, 2] }];
  const m = blend(a, b, 0.5); assert.equal(m.sh[0], 1); assert.equal(m.keys[0].col[0], 1);
  assert.equal(approach(makeSample(), b, 1).keys.length, 1);
});

test('strong directional harmonics do not ring below zero', () => {
  const ind = Float32Array.from([1, 0.8, 0.6, 0, 0, 0, 0, 0, 0, 0, 0, 0]), dir = Float32Array.from([5, 5, 6, 0, 0, 0, 0, 0, 0, -10, -10, -12]);
  const o = dering(new Float32Array(12), ind, dir);
  for (let c = 0; c < 3; c++) assert.ok(o[c] + o[9 + c] >= ind[c] * 0.99 && o[c] - o[9 + c] > o[c]);
  const sum = ind.map((v, i) => v + dir[i]);
  assert.ok(evalField(sum, 0, 0, 1)[1] > 0 && evalField(sum, 0, 0, -1)[1] > 15);
});

test('a set loads, switches variants and cleans up', async () => {
  const e = fakeEngine(), light = await install(e), set = await light.loadSet('fixture');
  assert.equal(e.light, light); assert.equal(light.active, set);
  assert.ok(e.impl.irradiance && e.impl.environment.indoor && e.impl.probes.length === 1);
  assert.ok(set.mark('start').position.distanceTo(new THREE.Vector3(1.5, 0, 1.2)) < 1e-3);
  const dayCalls = set.stats().calls, dayCol = set.colliders.length;
  assert.ok(set.object('ball').visible);
  await set.setVariant('night');
  assert.equal(set.variant, 'night'); assert.ok(!set.object('ball').visible);
  assert.equal(set.data.mood, 'dark'); assert.equal(set.data.room, 1);
  assert.equal(set.colliders.length, dayCol + 1);
  assert.ok(set.parts.some(p => p.scope && p.mesh.visible));
  await set.setVariant('cheap');
  assert.ok(set.parts.filter(p => p.lit === 'lightmap').every(p => !p.mesh.material.userData.bake), 'a volume-only variant reads the volume');
  await set.setVariant('day');
  assert.equal(set.stats().calls, dayCalls);
  assert.ok(set.parts.filter(p => p.lit === 'lightmap').every(p => p.mesh.material.userData.bake.map));
  await assert.rejects(set.setVariant('nope'), /no variant/);
  set.dispose();
  assert.equal(e.scene.children.length, 0); assert.equal(e.impl.irradiance, null); assert.equal(e.impl.lights().length, 0);
  assert.equal(e.impl.probes.length, 0); assert.equal(e.impl.environment.preset, 'before'); assert.equal(e.light, null);
  light.dispose();
});

test('variants crossfade', async () => {
  const e = fakeEngine(), light = await install(e), set = await light.loadSet('fixture', { keepVariants: true, flicker: false });
  const p = [1.5, 1.5, 0], at = () => set.sample(p, makeSample(), { raw: true }).level;
  const a = at(); await set.setVariant('night'); const b = at(); await set.setVariant('day');
  const part = set.parts.find(q => q.lit === 'lightmap'), vp = set.vparts[0], v0 = vp.light.array[0];
  let done = false; const job = set.setVariant('night', { fade: 1 }).then(() => { done = true; });
  await tick();
  assert.equal(set.variant, 'night'); assert.ok(Math.abs(at() - a) < 1e-4);
  run(e, 0.5);
  const mid = at(); assert.ok(mid > Math.min(a, b) && mid < Math.max(a, b), `${a} ${mid} ${b}`);
  assert.equal(part.mesh.material.userData.bake.encoding, 'sqrt');
  assert.notEqual(vp.light.array[0], v0);
  assert.ok(e.env.sunIntensity > 0);
  assert.ok(!done);
  run(e, 0.6); await job;
  assert.ok(Math.abs(at() - b) < 1e-4); assert.deepEqual(part.mesh.material.userData.bake.map.image.data, set.L.maps[0].map.image.data);
  // a second switch during a fade finishes the first
  const j1 = set.setVariant('day', { fade: 2 }); await tick(); run(e, 0.3);
  await set.setVariant('cheap'); await j1;
  assert.equal(set.variant, 'cheap'); assert.ok(!set.mixer.fade);
  light.dispose();
});

test('light groups and flicker move the bake', async () => {
  const e = fakeEngine(), light = await install(e), set = await light.loadSet('fixture', { variant: 'night' });
  assert.ok(set.liveGroups.includes('lamps'));
  const p = [-1.5, 1.2, -0.5], before = set.sample(p, makeSample(), { raw: true }).level;
  const sum = () => set.vparts.reduce((s, v) => s + v.light.array.reduce((x, y) => x + y, 0), 0), v0 = sum();
  set.setGroup('lamps', 0); e.update(0.016);
  assert.ok(set.sample(p, makeSample(), { raw: true }).level < before * 0.6);
  assert.ok(sum() < v0);
  set.setGroup('lamps', 1); e.update(0.016);
  assert.ok(Math.abs(sum() - v0) / v0 < 1e-4);
  const g = new Set(); for (let i = 0; i < 30; i++) { e.update(0.05); g.add(set.gain.toFixed(4)); }
  assert.ok(g.size > 3, 'candle flicker reaches the bake');
  assert.ok(flickerAt('fire', 1.3) > 0.5);
  set.setIntensity(0.5); assert.equal(e.impl.irradiance.intensity, 0.5);
  light.dispose();
});

test('a suspended set leaves the world and comes back', async () => {
  const e = fakeEngine(), light = await install(e), a = await light.loadSet('fixture');
  const obj = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); obj.position.set(0.5, 1, 0); e.scene.add(obj);
  light.attach(obj);
  a.active = false;
  assert.ok(!a.root.visible); assert.equal(e.impl.irradiance, null); assert.equal(e.impl.lights().length, 0);
  assert.equal(e.impl.environment.preset, 'before'); assert.equal(light.active, null); assert.equal(e.light, null);
  const b = await light.loadSet('fixture', { variant: 'night' });
  assert.equal(light.active, b);
  await a.setVariant('cheap');
  assert.equal(e.impl.environment.sun, false, 'a suspended set does not touch the world');
  a.resume(); assert.equal(light.active, a); assert.ok(e.impl.environment.sun);
  a.suspend(); assert.equal(light.active, b); assert.equal(e.impl.environment.sun, false);
  b.dispose(); assert.equal(e.impl.environment.preset, 'before');
  a.active = true; assert.ok(a.root.visible && e.impl.irradiance);
  const c = await light.loadSet('fixture', { active: false });
  assert.ok(!c.root.visible); assert.equal(light.active, a);
  light.dispose();
  assert.equal(e.impl.lights().length, 0);
});

async function host() {
  const root = new THREE.Group(), bind = decodeBind(await pack('fixture-relight/geo.bind.bin'));
  for (const [k, e] of bind) {
    const g = new THREE.BufferGeometry(), P = new Float32Array(e.n * 3).map((_, i) => (i * 0.37) % 2);
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(e.n * 3).fill(0.577), 3));
    g.setAttribute('hostBake', new THREE.BufferAttribute(new Float32Array(e.n * 3), 3));
    g.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: e.ni || e.n - e.n % 3 }, (_, i) => i % e.n), 1));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial()); m.userData.lightKey = k; root.add(m);
  }
  return root;
}
const hostLight = () => embed({ scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), base: 'http://kit/' });

test('relight binds host meshes, fades, suspends and restores', async () => {
  const light = await hostLight(), root = await host(), m = root.children[2], g = m.geometry, mat = m.material;
  const r = await light.relight('fixture-relight', root);
  assert.equal(r.mode, 'full'); assert.ok(r.report.lightmap > 0 && r.report.vertex > 0); assert.equal(r.report.missing, 0);
  assert.notEqual(m.geometry, g); assert.ok(m.geometry.attributes.klUv);
  const job = r.setVariant('night', { fade: 0.5 });
  while (r.variant !== 'night') await tick();
  for (let i = 0; i < 20; i++) light.update(0.05);
  await job;
  assert.ok(r.bound.some(b => b.mesh === root.children.at(-1) && b.e), 'geometry of the night variant is bound');
  r.active = false; assert.equal(m.geometry, g); assert.equal(m.material, mat);
  r.active = true; assert.notEqual(m.material, mat);
  r.dispose(); assert.equal(m.geometry, g); assert.equal(m.material, mat);
});

test('volume-only relight ignores geometry keys', async () => {
  const light = await hostLight(), root = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1, 3, 3, 3), new THREE.MeshStandardMaterial()); root.add(m);
  fetched.length = 0;
  const r = await light.relight('fixture-relight', root, { mode: 'volume', key: () => { throw new Error('keys were read'); } });
  assert.equal(r.mode, 'volume'); assert.equal(r.report.volume, 1); assert.ok(!fetched.some(u => u.includes('bind')));
  assert.equal(r.L.maps.length, 0);
  const late = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); root.add(late);
  light.update(1); assert.equal(r.report.volume, 2, 'meshes added later are lit too');
  r.dispose();
  const warn = console.warn; console.warn = () => {};
  const auto = await light.relight('fixture-relight', root); console.warn = warn;
  assert.equal(auto.mode, 'volume', 'unmatched geometry falls back to the volume');
  auto.dispose();
  const v = await light.relight('fixture-volume', root); assert.equal(v.mode, 'volume'); await v.setVariant('night'); v.dispose();
  const h2 = await host(), orig = h2.children[0].geometry.attributes.hostBake;
  const w = await light.relight('fixture-relight', h2, { into: { attr: 'hostBake' } });
  assert.ok(h2.children[0].geometry.attributes.hostBake.array.some(x => x > 0));
  w.dispose(); assert.equal(h2.children[0].geometry.attributes.hostBake, orig);
});

test('capture writes a readable scene', async () => {
  const scene = new THREE.Scene(), mat = new THREE.MeshStandardMaterial({ color: 0x808080, vertexColors: true });
  const g = new THREE.BoxGeometry(); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.5), 3));
  g.setAttribute('bake', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(2), 1));
  const a = new THREE.Mesh(g, mat); a.name = 'crate'; scene.add(a);
  const dyn = new THREE.Mesh(g, mat); dyn.userData.dynamic = true; scene.add(dyn);
  const l = new THREE.PointLight(0xffffff, 5); l.position.set(0, 2, 0); scene.add(l);
  const cap = await captureScene(scene, { id: 'c', material: () => ({ vertexEmit: 2 }), hostLight: { attr: 'bake' } });
  assert.equal(cap.report.meshes, 1); assert.equal(cap.report.skipped.dynamic, 1); assert.equal(cap.report.lights, 1);
  const pk = await readPack(cap.bytes);
  assert.equal(pk.meta.mode, 'relight'); assert.equal(pk.meta.meshes[0].key, meshKeys(scene).get(a));
  assert.equal(pk.arrays['g0.emit'][0], 2); assert.equal(pk.arrays['g0.hostE'][0], 2);
});

test('runtime solve, corridors and suspension', async () => {
  const light = await hostLight(), root = new THREE.Group(), mat = new THREE.MeshStandardMaterial();
  const floor = new THREE.Mesh(new THREE.BoxGeometry(8, 0.2, 8), mat); root.add(floor);
  const h = await light.solve(root, { bounds: [-4, -0.2, -4, 4, 3, 4], lights: [{ pos: [0, 2, 0], intensity: 10 }], yield: false, res: 24, max: 200 });
  assert.ok(h.sample([0, 1, 0], makeSample(), { raw: true }).level > 0);
  h.active = false; assert.ok(!light.gl.isPatched(mat)); h.active = true; assert.ok(light.gl.isPatched(mat));
  h.dispose();
  const tiles = corridor([[0, 0], [0, -1000]], 40, 100); assert.equal(tiles.length, 10); assert.equal(tiles[0][3] - tiles[0][0], 40);
  const c = await light.solve(root, { path: [[0, 0], [0, -200]], width: 10, segment: 50, res: 16, max: 64, yield: false });
  assert.equal(c.stats().tiles, 4);
  light.engine.camera.position.set(0, 1, -120); light.update(0.5); await tick();
  assert.ok(c.L.field.volumes[0].min[2] < -100);
  c.dispose();
});

test('texture cap fits the budget', () => {
  const dims = Array(20).fill([2048, 2048]);
  assert.ok(textureCap(dims, 2048, 100 * 1048576) < 2048); assert.equal(textureCap([[256, 256]], 2048, 1e8), 2048);
});

test('figures are grounded on baked floors', async () => {
  const { mannequin } = await import('../runtime/core/figure.js');
  const { floorLight } = await import('../runtime/light/ground.js');
  const s = makeSample(); s.keys = [{ dir: [0.6, 0.8, 0], col: [3, 3, 3] }];
  assert.ok(floorLight(s).x < -0.9, 'shadow falls away from the light');
  const e = fakeEngine(), f = mannequin(); f.root.position.set(-1.5, 0, 0); e.scene.add(f.root);
  e.services.cast = { figures: new Set([f]) };
  const light = await install(e), set = await light.loadSet('fixture', { variant: 'night' });
  e.update(0.016);
  const g = e.scene.getObjectByName('light:ground');
  assert.ok(g.visible && g.geometry.drawRange.count >= 18);
  set.suspend(); e.update(0.016); assert.ok(!g.visible);
  light.dispose(); assert.equal(e.scene.getObjectByName('light:ground'), undefined);
});
