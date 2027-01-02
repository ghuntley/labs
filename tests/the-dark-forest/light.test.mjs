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

const { AIR, airOf, balance, placeSun } = await import('../../games/the-dark-forest/js/gfx/daylight.js');
const THREE = await import('../../games/the-dark-forest/js/gfx/three.js');
const { Sun, installCascades } = await import('../../games/the-dark-forest/js/gfx/cascades.js');

test('sun and sky are rebalanced without losing the overall light', () => {
  const b = balance(3, 2, 0.7, AIR.clear);
  assert.ok(Math.abs(3 * b.sun / (2 * b.sky) - AIR.clear.ratio) < 0.01);
  assert.equal(airOf({ sky: 'space' }), null); assert.equal(airOf({ sky: 'grad', noSky: true }), null); assert.equal(airOf({ sky: 'day' }).kind, 'clear');
  // a wall to the east: the sun moves west
  const s = placeSun(0, 0.6, 1.57, AIR.clear, x => (x < 0 ? 1 : 0)); assert.ok(Math.cos(s.az) < 0);
});

test('each shadow cascade holds its centre inside its own tile', () => {
  for (const n of [1, 2, 3]) {
    installCascades(5, n); assert.match(THREE.ShaderChunk.shadowmap_pars_fragment, new RegExp(`SUN_LIGHT_CASCADES ${n}`));
    const sun = new Sun(0xffffff, 1), S = sun.shadow; sun.position.set(0.3, 0.8, 0.2).normalize(); sun.updateMatrixWorld(); S.setCount(n);
    for (let i = 0; i < n; i++) { S.boxes[i].c.set(10, 2, -5); S.boxes[i].r = 5 * 3 ** i; }
    S.updateMatrices(sun);
    for (let i = 0; i < n; i++) {
      const p = S.boxes[i].c.clone().applyMatrix4(S.getMatrix(i)), C = S._cascadeData[i];
      assert.ok(Math.abs((p.x - C.z) / C.w - 0.5) < 0.01 && Math.abs(p.y - 0.5) < 0.01 && p.z > 0 && p.z < 1);
      assert.ok(S.getFrustum(i).containsPoint(S.boxes[i].c));
    }
  }
});

test('light on a face is held in range', async () => {
  const { expose } = await import('../../games/the-dark-forest/js/gfx/rig.js');
  const [d, a] = expose(3, 8, 1.5); assert.ok(d < 0.6 && a < 0.6);
  const [d2, a2] = expose(0.2, 0.1, 1); assert.ok(d2 > 1 && a2 > 1 && a2 <= 1.8);
  assert.deepEqual(expose(1, 1, 1), [1, 1]);
});

test('temporal antialiasing jitters within a pixel and follows moving bodies', async () => {
  const { JITTER, Movers } = await import('../../games/the-dark-forest/js/gfx/taa.js');
  assert.ok(JITTER.every(([x, y]) => Math.abs(x) <= 0.5 && Math.abs(y) <= 0.5));
  const M = new Movers((x, y, z) => new THREE.Vector3(x, y, z)), k = {};
  M.begin(); M.add(k, 0, 0, 0, 1); assert.equal(M.list.length, 0);
  M.begin(); M.add(k, 0.1, 0, 0, 1); assert.ok(Math.abs(M.list[0].d.x - 0.1) < 1e-9);
});
