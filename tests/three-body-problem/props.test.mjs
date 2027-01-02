// Remodelled props keep the contract that sets and gameplay rely on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { headlessView } from './headless.mjs';

const J = '../../games/three-body-problem/js/';
const json = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const ready = headlessView('high').then(async h => {
  const M = await import(J + 'gfx/models.js'); await M.loadModels(Object.keys(M.GROUPS)); return { ...h, ...M };
});

// Height of the highest surface under (x, z) that lies below `ceil`.
function heightAt(g, x, z, ceil = Infinity) {
  const P = g.attributes.position.array, I = g.index.array; let best = -Infinity;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const d = (P[b + 2] - P[c + 2]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 2] - P[c + 2]);
    if (Math.abs(d) < 1e-12) continue;
    const u = ((P[b + 2] - P[c + 2]) * (x - P[c]) + (P[c] - P[b]) * (z - P[c + 2])) / d, v = ((P[c + 2] - P[a + 2]) * (x - P[c]) + (P[a] - P[c]) * (z - P[c + 2])) / d, w = 1 - u - v;
    if (u < 0 || v < 0 || w < 0) continue;
    const y = u * P[a + 1] + v * P[b + 1] + w * P[c + 1]; if (y < ceil && y > best) best = y;
  }
  return best;
}

test('props keep their bounds, moving parts and marks', async () => {
  const { MODELS } = await ready, { BOUNDS } = await import(J + 'gfx/modelindex.js');
  for (const [n, b] of Object.entries(json('./art/bounds.json'))) {
    assert.deepEqual(BOUNDS[n], b, n);
    const d = MODELS[n], size = Math.max(...d.size), slack = Math.max(0.06, size * 0.12);
    for (let k = 0; k < 6; k++) assert.ok(Math.abs([...d.lo, ...d.hi][k] - b[k]) < slack, `${n}: footprint drifted on side ${k} (${[...d.lo, ...d.hi][k]} vs ${b[k]})`);
  }
  for (const [n, c] of Object.entries(json('./art/contract.json'))) {
    for (const [p, piv] of Object.entries(c.parts)) assert.deepEqual(MODELS[n].parts[p]?.piv, piv, `${n}.${p}`);
    assert.deepEqual(MODELS[n].marks, c.marks, n);
  }
});

test('tables and seats keep their heights', async () => {
  const { MODELS } = await ready;
  const tops = { desk: [-0.3, 0.1, 0.76], table: [0.13, 0.07, 0.76], longtable: [0.1, 0.3, 0.775], woodtable: [0.1, 0.01, 0.775], wooddesk: [-0.2, 0.1, 0.785], pooltable: [0.3, 0.1, 0.8],
    drawers: [0.1, 0.05, 0.9], roundtable: [0.1, 0.05, 0.76], lowtable: [0.1, 0.05, 0.43], stool: [0.03, 0.02, 0.46], trestle: [0.1, 0.05, 0.755], stump: [0.05, 0.03, 0.62], woodchair: [0.03, 0.02, 0.47] };
  for (const [n, [x, z, y]] of Object.entries(tops)) assert.ok(Math.abs(heightAt(MODELS[n].g, x, z) - y) < 0.012, `${n} top is ${heightAt(MODELS[n].g, x, z)}`);
  const seats = { sofa: [0, 0.15, 0.52], armchair: [0, 0.15, 0.56], officechair: [0.02, 0.05, 0.5], chair: [0.02, 0.05, 0.485] };
  for (const [n, [x, z, y]] of Object.entries(seats)) assert.ok(Math.abs(heightAt(MODELS[n].g, x, z, 0.8) - y) < 0.05, `${n} seat is ${heightAt(MODELS[n].g, x, z, 0.8)}`);
});

test('heavily repeated props stay light and every prop is sound', async () => {
  const { MODELS } = await ready;
  for (const [n, max] of Object.entries({ wheat: 400, soldier: 120, flagman: 120, person: 400, cheerer: 450, hewn: 300, stump: 1500, midish: 6000 })) assert.ok(MODELS[n].g.index.count / 3 <= max, `${n} has ${MODELS[n].g.index.count / 3} triangles`);
  for (const [n, d] of Object.entries(MODELS)) {
    const A = d.g.attributes;
    for (const k of ['position', 'normal', 'aCol', 'aSurf', 'aFin', 'aAux']) for (const v of A[k].array) if (!Number.isFinite(v)) assert.fail(`${n}: broken ${k}`);
  }
  for (const f of ['atlas', 'atlas_n', 'grain_n', 'grain_a']) assert.ok(existsSync(new URL(`../../games/three-body-problem/assets/props/${f}.webp`, import.meta.url)), f);
});

test('small fittings drop out on the cheapest settings', async () => {
  const { Fleet, MODELS } = await ready, { LOOK } = await import(J + 'gfx/relief.js');
  const was = LOOK.tier;
  try {
    LOOK.tier = 3; const hi = new Fleet('desk', 1); assert.equal(hi.mesh.geometry.drawRange.count, Infinity);
    LOOK.tier = 1; const lo = new Fleet('desk', 1); assert.ok(lo.mesh.geometry.drawRange.count < MODELS.desk.g.index.count && lo.mesh.geometry.drawRange.count > 0);
  } finally { LOOK.tier = was; }
});

test('small props seen close up carry painted surfaces', async () => {
  const { MODELS } = await ready;
  for (const n of ['mug', 'teapot', 'thermos', 'papers', 'folder', 'book', 'birchbook', 'scroll', 'rotary', 'camera', 'oilamp']) {
    const F = MODELS[n].g.attributes.aFin.array; let painted = 0;
    for (let i = 0; i < F.length; i += 4) if (F[i] >= 128) painted++;
    assert.ok(painted > 0, `${n} has no painted surface`);
  }
});
