// The maps, measures and procedural geometry behind the richer rendering tiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzip, unpack } from '../../games/electric-sheep/js/pack.js';
import { rng } from '../../games/electric-sheep/core/rng.js';
import { QUALITY, LEVELS } from '../../games/electric-sheep/js/gfx/renderer.js';
import { curvature } from '../../games/electric-sheep/js/gfx/surface.js';
import { Kit, bevelBlock, cityKit, wasteKit, boulder } from '../../games/electric-sheep/js/gfx/clutter.js';
import { SETS } from '../../games/electric-sheep/js/gfx/looks.js';
import * as THREE from '../../games/electric-sheep/js/gfx/three.js';

const dir = new URL('../../games/electric-sheep/assets/', import.meta.url);
const has = f => fs.existsSync(new URL(f, dir));
const load = async f => { const b = fs.readFileSync(new URL(f, dir)); return unpack(await gunzip(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))); };

test('every model and flight material ships a height map, and every sky is there', () => {
  for (const f of fs.readdirSync(new URL('models/', dir)).filter(f => f.endsWith('.bin'))) for (const s of ['', '_r', '_h']) assert.ok(has(`models/${f.slice(0, -4)}${s}.webp`), f + s);
  for (const s of ['city', 'waste']) for (const k of ['', '_r', '_h']) assert.ok(has(`img/${s}${k}.webp`), s + k);
  for (const n of ['wear', 'grain', 'decals', 'sky_day', 'sky_dusk', 'sky_night', 'sky_waste']) assert.ok(has(`img/${n}.webp`), n);
});

test('cost rises with each tier and phones get a lighter share', () => {
  const q = LEVELS.map(l => QUALITY[l]);
  for (let i = 1; i < q.length; i++) {
    assert.ok(q[i].pom > q[i - 1].pom);
    if (q[i - 1].atmos) for (let k = 0; k < 3; k++) assert.ok(q[i].atmos[k] > q[i - 1].atmos[k]);
  }
  assert.ok(QUALITY.low.pom > 0 && QUALITY.low.atmos);
});

test('curvature measures the radius of a ball', () => {
  const g = new THREE.SphereGeometry(0.5, 24, 16), k = curvature(g.attributes.position.array, g.attributes.normal.array, g.index.array);
  const mid = [...k].sort((a, b) => a - b)[k.length >> 1];
  assert.ok(Math.abs(mid - 2) < 0.2, `curvature ${mid}`);
});

// Share of triangles wound against their normals.
function flipped(g) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, I = g.index.array; let bad = 0;
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], u = [0, 1, 2].map(k => p[b + k] - p[a + k]), v = [0, 1, 2].map(k => p[c + k] - p[a + k]);
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (Math.hypot(...f) > 1e-9 && [0, 1, 2].reduce((s, k) => s + f[k] * (n[a + k] + n[b + k] + n[c + k]), 0) < 0) bad++;
  }
  return bad;
}

test('chamfered blocks and clutter face outward', () => {
  assert.equal(flipped(new Kit().box(1, 2, 3).build()), 0);
  assert.equal(bevelBlock().index.count, 44 * 3);
  for (const [name, g] of Object.entries({ ...cityKit(rng(3)), ...wasteKit(rng(3)), rock: boulder(2, 1) })) {
    assert.ok(g.index.count > 0 && g.attributes.position.array.every(Number.isFinite), name);
    assert.equal(flipped(g), 0, name);
  }
});

test('beams of light stand in front of the camera of their set', async () => {
  for (const [name, S] of Object.entries(SETS)) {
    if (!S.beam) continue;
    const m = await load(`sets/${name}.bin`), [a, b, ra, rb] = S.beam;
    const depth = p => p.reduce((s, x, i) => s + (x - m.cam[i]) * m.fwd[i], 0);
    assert.ok(depth(a) > 0.5 && depth(b) > -1 && ra > 0 && rb > 0, name);
    assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.05, `${name} beam is plumb`);
  }
});
