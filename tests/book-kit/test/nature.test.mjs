import test from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from '../runtime/three.js';
import { Engine, registerMaterial } from '../runtime/core/engine.js';
import { install, dirOf } from '../runtime/nature/index.js';
import { readPack } from '../runtime/core/pack.js';
import { SkyModel, SKIES, solarDir } from '../runtime/nature/skymodel.js';
import { decodeTerrain, shapeFn, RELIEF } from '../runtime/nature/heightfield.js';
import { BIOMES } from '../runtime/nature/biomes.js';
import { spectrum, displace, waveHeight } from '../runtime/nature/waves.js';
import { coverageMips } from '../runtime/nature/mips.js';
import { TIERS } from '../runtime/nature/tuning.js';
import { region, regions } from '../runtime/nature/util.js';
import { writePack } from '../tools/nature/pack.mjs';
import { select } from '../tools/nature/fetch.mjs';
import { bakeSky } from '../tools/nature/sky.mjs';
registerMaterial('gl', 'standard', p => new THREE.MeshStandardMaterial({ color: p.color ?? 0xffffff }));

test('azimuth convention', () => { const d = dirOf({ azimuthDeg: 90, elevationDeg: 0 }); assert.ok(Math.abs(d.x - 1) < 1e-6); });
test('factories and disposal', async () => {
  const e = new Engine({ tier: 'min', fixedStep: true }), n = await install(e);
  assert.equal(e.services.nature, n);
  const sky = await n.sky({ time: 12 }); assert.ok(sky.state.sunIntensity > 0);
  const t = await n.terrain({ height: (x, z) => x * 0.1 + z * 0.05, bounds: [-32, -32, 32, 32] });
  assert.equal(t.heightAt(10, 4), 1.2);
  await n.scatter({ terrain: t }); await n.water({ kind: 'lake', terrain: t, levelM: 0 }); await n.planet('terra');
  e.update(1 / 60); n.dispose(); assert.equal(e.scene.children.length, 0); assert.equal(e.systems.length, 0);
});

const make = async (tier = 'min', o) => { const e = new Engine({ tier, fixedStep: true }); return { e, n: await install(e, o) }; };
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

test('every sky preset yields finite light', () => {
  for (const preset of Object.keys(SKIES)) {
    const s = new SkyModel({ preset }, { skyLut: [16, 16], skySteps: 6 }).state;
    for (const v of [...s.sunDir, ...s.sunColor, s.sunIntensity, ...s.sky, ...s.ground, ...s.fog.color, s.fog.density, s.exposure, ...s.sh]) assert.ok(Number.isFinite(v), preset);
    assert.ok(s.sunIntensity >= 0 && s.exposure > 0, preset);
  }
});

test('sun path and colour through the day', () => {
  assert.ok(solarDir(12)[1] > 0.8 && solarDir(0)[1] < 0);
  assert.ok(solarDir(8)[0] > 0, 'morning sun in the east (+x)');
  assert.ok(solarDir(12)[2] > 0, 'noon sun in the south (+z)');
  const q = { skyLut: [16, 16], skySteps: 6 };
  const noon = new SkyModel({ preset: 'clear', time: 12 }, q).state, eve = new SkyModel({ preset: 'clear', sun: { azimuthDeg: 270, elevationDeg: 4 } }, q).state, night = new SkyModel({ preset: 'clear', time: 0 }, q).state;
  assert.ok(noon.sunIntensity > 2.5 && noon.sunIntensity < 4.6);
  assert.ok(eve.sunColor[2] < noon.sunColor[2] - 0.2, 'low sun is warmer');
  assert.ok(night.night > 0.9 && night.sunIntensity < noon.sunIntensity * 0.1 && night.exposure > noon.exposure);
  const over = new SkyModel({ preset: 'overcast', time: 12 }, q).state;
  assert.ok(over.sunIntensity < noon.sunIntensity * 0.3 && lum(over.sky) > 0.1);
});

test('sky drives engine.env and can opt out', async () => {
  const { e, n } = await make();
  const sky = await n.sky({ preset: 'clear', time: 10 });
  near(e.env.sunIntensity, sky.state.sunIntensity);
  let calls = 0; sky.onChange(() => calls++);
  sky.setTime(15); assert.equal(calls, 1); assert.equal(e.env.timeOfDay, 15);
  const img = sky.environment({ width: 32 }); assert.equal(img.data.length, 32 * 16 * 3);
  sky.dispose();
  e.env.sunIntensity = 7; await n.sky({ time: 12, drive: false }); assert.equal(e.env.sunIntensity, 7);
  n.dispose();
});

test('terrain follows a height function exactly and continues beyond it', async () => {
  const { n } = await make();
  const f = (x, z) => 3 * Math.sin(x / 20) + z * 0.05;
  const t = await n.terrain({ height: f, bounds: [-50, -400, 50, 400], paths: [{ points: [[0, -300], [0, 300]], widthM: 8, flatten: 1 }] });
  for (const [x, z] of [[0, 0], [-50, 400], [13.3, -222.2]]) assert.equal(t.heightAt(x, z), f(x, z));
  near(t.heightAt(50.01, 0), f(50, 0), 0.1);
  assert.ok(Number.isFinite(t.heightAt(3000, 2000)));
  assert.ok(t.masksAt(0, 100).path > 0.5); assert.equal(t.surfaceAt(0, 100), 'dirt'); assert.equal(t.surfaceAt(40, 100), 'grass');
  const hit = t.raycast([10, 100, 5], [0, -1, 0]); near(hit.point.y, f(10, 5), 0.05);
  t.stamp({ x: 40, z: 100, radiusM: 20, kind: 'snow' }); assert.equal(t.surfaceAt(40, 100), 'snow');
  n.dispose();
});

test('clearings flatten generated ground', async () => {
  const { n } = await make();
  const t = await n.terrain({ shape: 'hills', bounds: [-100, -100, 100, 100], far: false, clearings: [{ center: [0, 0], radiusM: 20, flatten: true, y: 5 }] });
  near(t.heightAt(10, 10), 5, 1e-6);
  n.dispose();
});

test('runtime shapes are finite and seeded', () => {
  for (const s of Object.keys(RELIEF)) {
    const a = shapeFn(s, { seed: 3 }), b = shapeFn(s, { seed: 3 });
    for (let i = 0; i < 20; i++) { const v = a(i * 97 - 900, i * 53 - 500); assert.ok(Number.isFinite(v), s); assert.equal(v, b(i * 97 - 900, i * 53 - 500)); }
  }
});

test('terrain packs decode with offset and land cover', async () => {
  const N = 9, q = new Uint16Array(N * N), enc = new Uint8Array(N * N * 2);
  for (let k = 0; k < N * N; k++) q[k] = 20000 + (k * 7919) % 10000;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, p = i && j ? q[k - 1] + q[k - N] - q[k - N - 1] : i ? q[k - 1] : j ? q[k - N] : 0, d = q[k] - p, z = ((d << 1) ^ (d >> 31)) & 0xffff;
    enc[k] = z & 255; enc[N * N + k] = z >> 8;
  }
  const cover = new Uint8Array(4 * 4 * 4); for (let k = 0; k < 16; k++) cover[k * 4] = 255;
  const buf = writePack({ kind: 'terrain', v: 1, nx: N, nz: N, sizeM: [80, 80], minM: 0, maxM: 65535, enc: 'grad16', maskRes: 4, waterLevelM: 2 }, { height: enc, cover: [cover, 4] });
  const pk = await readPack(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const F = decodeTerrain(pk, [100, 10, 0]);
  assert.deepEqual(Array.from(F.data), Array.from(q, v => v + 10)); assert.equal(F.x0, 60);
  const flat = { meta: { ...pk.meta, enc: 'u16' }, arrays: { height: new Uint16Array(N * N).fill(100), cover } };
  const { n } = await make();
  const t = await n.terrain({ pack: flat, far: false });
  near(t.heightAt(0, 0), 100, 1e-3); assert.equal(t.waterLevelM, 2); near(t.coverAt(5, 5), 1);
  n.dispose();
});

test('scatter is seeded, respects exclusions and reports colliders', async () => {
  const { n } = await make();
  const t = await n.terrain({ shape: 'flat', bounds: [-100, -100, 100, 100], far: false });
  const d = { terrain: t, seed: 5, cover: 1, exclude: [{ center: [0, 0], radiusM: 30 }], instances: [{ id: 'oak', x: 60, z: 60 }] };
  const a = await n.scatter(d), A = a.instances;
  assert.ok(A.length > 20); assert.equal(A[0].x, 60);
  assert.ok(A.every(i => Math.hypot(i.x, i.z) > 27));
  assert.ok(a.colliders.length > 0 && a.canopyAt(-60, -60) >= 0);
  assert.ok(a.removeNear(60, 60, 1) >= 1);
  a.dispose();
  const b = await n.scatter(d); assert.deepEqual(b.instances, A);
  const bake = n.exportBake({ bounds: [-100, -100, 100, 100] });
  assert.equal(bake.meshes[0].id, 'terrain'); assert.ok(bake.instances.length > 0);
  const one = await n.place('boulder', { position: [5, undefined, 5] }); assert.equal(one.instances.length, 1);
  n.dispose();
});

test('every biome scatters without assets', async () => {
  const { n } = await make();
  for (const biome of Object.keys(BIOMES)) {
    const s = await n.scatter({ biome, height: () => 0, bounds: [-60, -60, 60, 60] });
    for (const i of s.instances) assert.ok(Number.isFinite(i.y) && i.scale > 0, biome);
    s.dispose();
  }
  n.dispose();
});

test('waves carry the requested height and invert cleanly', () => {
  const W = spectrum({ waveM: 1.2, n: 12 });
  let s2 = 0; for (const c of W) s2 += c.amp * c.amp / 2;
  near(4 * Math.sqrt(s2), 1.2, 1e-6);
  const d = displace(W, 3, 4, 1.5); near(waveHeight(W, 3 + d[0], 4 + d[2], 1.5), d[1], 0.01);
});

test('water queries', async () => {
  const { e, n } = await make();
  const t = await n.terrain({ height: x => x * 0.1, bounds: [-100, -100, 100, 100], far: false, waterLevelM: 0 });
  const w = await n.water({ kind: 'lake', terrain: t, levelM: 0, waveM: 0.2 });
  near(w.depthAt(-50, 0), 5); assert.equal(w.depthAt(50, 0), 0);
  assert.ok(w.isUnderwater([-50, -2, 0]) && !w.isUnderwater([-50, 2, 0]));
  const h0 = w.heightAt(-50, 0); e.update(0.5); assert.notEqual(w.heightAt(-50, 0), h0);
  assert.equal(n.groundAt(-50, 0).surface, 'water'); assert.notEqual(n.groundAt(50, 0).surface, 'water');
  w.dispose();
  const r = await n.water({ kind: 'river', path: [[0, 5, -80], [0, 3, 0], [0, 1, 80]], widthM: 10, flowMps: 2, terrain: null });
  assert.ok(r.contains(2, 0) && !r.contains(20, 0)); near(r.heightAt(0, 0), 3, 0.2); assert.ok(r.flowAt(0, 0).z > 1);
  const g = await n.water({ kind: 'globe', center: [0, 10, 0], radiusM: 2 }); assert.ok(g.isUnderwater([0, 10, 1]));
  n.dispose();
});

test('weather eases in and follows fx', async () => {
  const { e, n } = await make();
  e.services.fx = { weatherState: { kind: 'rain', k: 1, rain: 1, snow: 0, dust: 0, ash: 0 } };
  for (let i = 0; i < 100; i++) e.update(0.1);
  assert.ok(e.env.wet > 0.2 && e.env.wet < 1, `wet ${e.env.wet}`);
  n.weather('snow', 1, { immediate: true }); assert.equal(e.env.snow, 1);
  n.weather({ wet: 0.3, snow: 0 }); assert.equal(e.env.wet, 0.3);
  n.dispose();
});

test('light samples darken under canopy', async () => {
  const { e, n } = await make('min', { provideLight: true });
  await n.sky({ time: 12 });
  const t = await n.terrain({ shape: 'flat', bounds: [-100, -100, 100, 100], far: false });
  t.setCanopy([], x => (x > 0 ? 1 : 0));
  const open = n.sample(new THREE.Vector3(-50, 1, 0)), shut = e.light.sample(new THREE.Vector3(50, 1, 0));
  assert.ok(shut.sun < open.sun && shut.sh[1] < open.sh[1]);
  n.dispose(); assert.equal(e.light, null);
});

test('mips keep cutout coverage', () => {
  const S = 64, a = new Uint8Array(S * S * 4); let seed = 1;
  for (let i = 0; i < S * S; i++) { seed = (seed * 16807) % 2147483647; a[i * 4 + 1] = 120; a[i * 4 + 3] = seed % 100 < 40 ? 255 : 0; }
  const m = coverageMips(a, S, S); assert.equal(m.length, 7);
  const cov = L => { let c = 0; for (let i = 3; i < L.data.length; i += 4) if (L.data[i] >= 128) c++; return c / (L.width * L.height); };
  near(cov(m[2]), cov(m[0]), 0.15);
});

test('tiers grow monotonically', () => {
  const T = ['min', 'low', 'medium', 'high', 'ultra'].map(k => TIERS[k]);
  for (const k of ['treeTris', 'maxTrees', 'treeRangeM', 'grassBlades', 'waterWaves']) for (let i = 1; i < 5; i++) assert.ok(T[i][k] >= T[i - 1][k], k);
});

test('regions', () => {
  assert.equal(region({ center: [0, 0], radiusM: 5 }).at(0, 0), 1);
  assert.equal(region({ polygon: [[0, 0], [10, 0], [10, 10], [0, 10]] }).at(5, 5), 1);
  assert.equal(regions({ bounds: [0, 0, 10, 10] })(20, 5), 0);
});

test('fetch selects a biome with its dependencies', () => {
  const items = { oak: { deps: ['canopy'] }, canopy: {}, grass: {}, meadow_valley: { deps: ['meadow_valley_far'] }, meadow_valley_far: {}, boulder_desert: {}, spruce: {} };
  assert.deepEqual(select(items, ['temperate']).ids.sort(), ['canopy', 'grass', 'oak', 'spruce']);
  assert.deepEqual(select(items, ['meadow_valley', 'nope']), { ids: ['meadow_valley', 'meadow_valley_far'], unknown: ['nope'] });
  assert.deepEqual(select(items, ['fir']).ids, ['spruce']);
  assert.deepEqual(select(items, ['desert']).ids, ['boulder_desert']);
});

test('sky bake writes a pack', async () => {
  const r = bakeSky({ preset: 'earth', time: 12 }, { width: 32 });
  const pk = await readPack(r.pack.buffer.slice(r.pack.byteOffset, r.pack.byteOffset + r.pack.byteLength));
  assert.equal(pk.meta.enc, 'rgbe'); assert.equal(pk.arrays.rgbe.length, 32 * 16 * 4); assert.equal(r.json.sh.length, 12);
});
