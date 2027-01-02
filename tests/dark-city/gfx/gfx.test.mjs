import test from 'node:test';
import assert from 'node:assert/strict';
import * as vocab from '../../../games/dark-city/js/core/vocab.js';
import { LOOKS, resolveLook, mixLook } from '../../../games/dark-city/js/gfx/looks.js';
import { SURFACES } from '../../../games/dark-city/js/gfx/surfaces.js';
import { META } from '../../../games/dark-city/js/gfx/meta.js';
import { flicker, flashLimiter, castLamp, Clusters, GOBOS } from '../../../games/dark-city/js/gfx/lights.js';
import { makeGrid, voxelTri, solve, encode } from '../../../games/dark-city/js/gfx/bake.js';

const ids = v => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/\s+/) : Object.keys(v || {}));
const lum = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;

test('every shared look, material and decal exists', () => {
  for (const id of ids(vocab.LOOKS)) assert.ok(LOOKS[id], id);
  for (const id of ids(vocab.MATERIALS)) assert.ok(SURFACES[id], id);
  for (const id of ids(vocab.DECALS)) assert.ok(META.decals.cells[id], id);
  for (const [id, L] of Object.entries(LOOKS)) assert.ok(META.env[L.env], id);
});

test('looks resolve and blend', () => {
  const a = resolveLook('night', { exposure: 2, fog: 0.05 }, c => c);
  assert.equal(a.exp, LOOKS.night.exp * 2); assert.equal(a.fog, 0.05);
  const m = mixLook(a, resolveLook('dawn', {}, c => c), 0.5);
  assert.ok(Number.isFinite(m.exp) && m.amb.every(Number.isFinite));
});

test('flicker stays bounded and flashes are limited', () => {
  for (const f of [0.5, 'fire', 'neon', 'pulse']) for (let t = 0; t < 20; t += 0.05) { const k = flicker(f, t, 3); assert.ok(k > 0 && k <= 1); }
  const lim = flashLimiter(3); let n = 0;
  for (let i = 0; i < 10; i++) { if (lim(1, i * 0.1) > 0.5) n++; lim(0, i * 0.1 + 0.05); }
  assert.equal(n, 3);
});

test('recasting lamps keeps their brightness', () => {
  const one = [1, 1, 1];
  const warm = castLamp(1, 0.6, 0.3, 1, [0.2, 1, 1], one);
  assert.ok(Math.abs(lum(warm) - lum([1, 0.6, 0.3])) < 1e-6 && warm[1] > warm[0]);
  assert.deepEqual(castLamp(1, 0, 0, 1, [0.2, 1, 1], one), [1, 0, 0]);
  const cool = castLamp(0.2, 0.4, 1, 0, one, one, [0, 0, 0], 1, [0.2, 1, 0.9]);
  assert.ok(cool[1] > cool[2] && Math.abs(lum(cool) - lum([0.2, 0.4, 1])) < 1e-6);
  assert.ok(GOBOS.blinds);
});

test('clusters hold a light in front of the camera', () => {
  const C = new Clusters(8, 4, 6, 4, 8); C.clear(); C.insert(0, 0, 0, -5, 3, 1, 0.6);
  assert.ok(C.count.some(n => n === 1));
});

test('a lamp in a room bounces light', () => {
  const g = makeGrid([-2, -0.5, -2, 2, 3, 2], 2000, 0.25), c = [0.5, 0.5, 0.5];
  voxelTri(g, -2, 0, -2, 2, 0, 2, 2, 0, -2, c); voxelTri(g, -2, 0, -2, -2, 0, 2, 2, 0, 2, c);
  const e = encode(g, solve(g, [{ p: [0, 2, 0], c: [10, 10, 10], range: 8, dir: null, cos: -1 }], { interior: true }));
  assert.ok(e.avg[0] > 0);
});
