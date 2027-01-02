import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const G = '../../../games/shrek-the-third/';
const V = await import(G + 'core/vocab.js');
const { LOOK_DEFS, resolveLook, blendLook, applyEnv, PROBES, rgb } = await import(G + 'gfx/looks.js');
const { LIB, EXTRA_MATERIALS, resolveId, ALIASES } = await import(G + 'gfx/library.js');
const { TEX, SKY } = await import(G + 'gfx/baked.js');
const { EXTRA } = await import(G + 'gfx/extra.js');
const { TIERS, pickTier, Governor, GOV } = await import(G + 'gfx/quality.js');
const { analyse, OPEN } = await import(G + 'gfx/shape.js');
const { makeWaves, waveHeight } = await import(G + 'gfx/waves.js');
const THREE = await import(G + 'vendor/three.module.min.js');
const dir = new URL(G, import.meta.url).pathname;

test('every look resolves to finite values', () => {
  for (const id of V.LOOKS) {
    assert.ok(LOOK_DEFS[id], id);
    const L = resolveLook(id);
    assert.ok(PROBES.includes(L.probe) && SKY[L.probe], id + ' probe');
    for (const [k, v] of Object.entries(L)) for (const x of [].concat(v)) if (typeof x !== 'string') assert.ok(Number.isFinite(x), `${id}.${k}`);
  }
});

test('env overrides and blending', () => {
  const L = resolveLook('day', { sun: { dir: [0, 2, 0], intensity: 5, color: '#ff0000' }, fog: 0.01, ambient: 2, wind: [0, 3], sky: { clouds: 0.9 }, grade: { saturation: 0.5 } });
  assert.deepEqual(L.dir, [0, 1, 0]); assert.equal(L.power, 5); assert.deepEqual(L.sun, [1, 0, 0]);
  assert.equal(L.fogD, 0.01); assert.equal(L.ambient, 2); assert.equal(L.wind, 3); assert.equal(L.clouds, 0.9); assert.equal(L.sat, 0.5);
  assert.equal(resolveLook('day', { fog: false, sun: false }).power, 0);
  assert.equal(resolveLook('night', { sky: '#000000' }).flat, 1);
  assert.equal(resolveLook('nope').id, 'neutral');
  const a = resolveLook('day'), b = resolveLook('night'), m = blendLook(a, b, 0.5);
  assert.ok(Math.abs(m.power - (a.power + b.power) / 2) < 1e-9);
  assert.ok(Math.abs(Math.hypot(...m.dir) - 1) < 1e-9);
  assert.deepEqual(rgb('#fff'), [1, 1, 1]);
  applyEnv(a, { interior: true, reverb: 'hall', dress: { theme: 'x' } });
  assert.equal(a.backdrop, 0); assert.equal(resolveLook('tavern', { interior: true }).interior, 1);
});

test('every material has data and textures', () => {
  for (const id of [...V.MATERIALS, ...EXTRA.MATERIALS]) {
    assert.ok(LIB[id] && TEX[id], id);
    for (const s of ['', '_n']) assert.ok(existsSync(join(dir, `assets/gfx/tex/${id}${s}.webp`)), id + s);
    assert.ok(TEX[id].every(Number.isFinite), id);
  }
  assert.deepEqual([...EXTRA.MATERIALS].sort(), [...EXTRA_MATERIALS].sort());
  for (const s of V.SURFACES) assert.ok(resolveId(s), s);
  for (const v of Object.values(ALIASES)) assert.ok(LIB[v], v);
  assert.ok(Object.keys(LIB).length <= 80);
  for (const p of PROBES) assert.ok(existsSync(join(dir, `assets/gfx/sky/${p}.webp`)), p);
});

test('assets fit the 14 MB budget', () => {
  const walk = d => readdirSync(d, { withFileTypes: true }).reduce((s, e) => s + (e.isDirectory() ? walk(join(d, e.name)) : statSync(join(d, e.name)).size), 0);
  assert.ok(walk(join(dir, 'assets/gfx')) < 14e6);
});

test('tiers keep their fields and auto suits devices', () => {
  for (const t of Object.values(TIERS)) for (const k of ['scale', 'maxPixels', 'shadows', 'texSize', 'lights', 'particles', 'debris', 'cloth', 'crowd', 'foliage', 'post', 'detail']) assert.equal(typeof t[k], 'number', k);
  assert.equal(pickTier('ANGLE (Google, SwiftShader)'), 'min');
  assert.equal(pickTier('Mali-G52', true), 'low');
  assert.equal(pickTier('Apple GPU', true), 'medium');
  assert.equal(pickTier('NVIDIA GeForce RTX 4070'), 'high');
});

test('governor lowers resolution when slow and restores it', () => {
  const g = new Governor();
  for (let i = 0; i < 200; i++) g.sample(1 / 25 + (i % 3) * 0.004);
  assert.ok(g.scale < 1 && g.scale >= GOV.minScale);
  for (let i = 0; i < 2000; i++) g.sample(1 / 60);
  assert.equal(g.scale, 1);
});

test('shape analysis finds box edges and cylinder curvature', () => {
  const b = new THREE.BoxGeometry(2, 2, 2), r = analyse(b.attributes.position.array, b.attributes.normal.array, b.index.array);
  assert.equal(r.s[3], 1);
  const e = [...r.e.slice(0, 4)].sort();
  assert.ok(Math.abs(e[0]) < 1e-5 && Math.abs(e[3] - 2) < 1e-5);
  const p = new THREE.PlaneGeometry(4, 4), q = analyse(p.attributes.position.array, p.attributes.normal.array, p.index.array);
  assert.equal(q.s[3], 0); assert.equal(q.e[0], OPEN);
  const c = new THREE.CylinderGeometry(0.5, 0.5, 2, 24, 1, true), k = analyse(c.attributes.position.array, c.attributes.normal.array, c.index.array);
  assert.ok(Math.abs(k.s[0] - 2) < 0.2, 'curvature ' + k.s[0]);
});

test('swell is bounded and continuous', () => {
  const w = makeWaves(1), max = w.reduce((s, x) => s + x.a, 0);
  for (let i = 0; i < 100; i++) {
    const h = waveHeight(w, i * 0.7, i * 0.3, i * 0.1);
    assert.ok(Math.abs(h) <= max + 1e-6);
    assert.ok(Math.abs(h - waveHeight(w, i * 0.7, i * 0.3, i * 0.1 + 0.01)) < 0.05);
  }
  assert.equal(waveHeight(w, 3, 4, 5, 0) + 0, 0);
});

test('kit slots hold a full set on every tier and the hooks stay exported', async () => {
  for (const [id, t] of Object.entries(TIERS)) assert.ok(t.kit[1] >= 40, id);
  const M = await import(G + 'gfx/materials.js'), S = await import(G + 'gfx/shade.js');
  for (const k of ['kitTrim', 'kitUse', 'kitIndex', 'kitMaterial', 'kitKeep', 'materialMaps']) assert.equal(typeof M[k], 'function', k);
  assert.equal(typeof S.patch, 'function');
  assert.ok(M.KIT_IDS.length <= 96);
  M.kitTrim();
});
