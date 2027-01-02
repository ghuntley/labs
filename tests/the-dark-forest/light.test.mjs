// The light gathered through a place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Voxels, solve, clean, STRIDE, SOLID, falloff } from '../../games/the-dark-forest/js/gfx/voxels.js';

const quad = (V, a, b, c, d, col = [0.5, 0.5, 0.5]) => { V.tri(...a, ...b, ...c, col, SOLID); V.tri(...a, ...c, ...d, col, SOLID); };
const E = (g, p, n) => { const d = g.data, a = p * STRIDE; return Math.max(0, d[a] + d[a + 3] * n[0] + d[a + 6] * n[1] + d[a + 9] * n[2]); };
const sky = (x, y, z, o) => { o[0] = o[1] = o[2] = 1; return o; };

test('open sky gives the irradiance of a uniform dome', () => {
  const V = new Voxels([-5, -5, -5], [5, 5, 5], 0.5).finish();
  const g = solve(V, { n: [4, 4, 4], lo: [-4, -4, -4], hi: [4, 4, 4] }, { sky, rays: 64 });
  assert.ok(Math.abs(E(g, 21, [0, 1, 0]) - Math.PI) < 0.05); assert.ok(Math.abs(E(g, 21, [1, 0, 0]) - Math.PI) < 0.1);
});

test('a roof keeps the sky out and a lamp lights only its own side of a wall', () => {
  const V = new Voxels([-6, -1, -6], [6, 6, 6], 0.25);
  quad(V, [-6, 0, -6], [6, 0, -6], [6, 0, 6], [-6, 0, 6]);
  quad(V, [-6, 3, -6], [0, 3, -6], [0, 3, 6], [-6, 3, 6]);
  quad(V, [0, 0, -6], [0, 0, 6], [0, 3, 6], [0, 3, -6]);
  V.finish();
  const n = [12, 3, 4], at = (i, j, k) => i + j * 12 + k * 36;
  const g = solve(V, { n, lo: [-6, 0, -4], hi: [6, 3, 4] }, { sky, rays: 64, sun: { d: [0, 1, 0], c: [3, 3, 3] }, lamps: [{ p: [3, 1.5, 0], c: [20, 20, 20], range: 12, direct: 1 }] });
  const under = at(2, 1, 2), open = at(9, 1, 2);
  assert.ok(E(g, under, [0, 1, 0]) < E(g, open, [0, 1, 0]) * 0.6);
  assert.equal(g.data[under * STRIDE + 12], 0); assert.equal(g.data[open * STRIDE + 12], 1);
  assert.ok(g.lampE[open * 12] > 0.1 && g.lampE[under * 12] === 0);
  clean(g); assert.ok(g.data.every(Number.isFinite));
  assert.ok(falloff(2, 10) > falloff(5, 10) && falloff(10, 10) === 0);
});
