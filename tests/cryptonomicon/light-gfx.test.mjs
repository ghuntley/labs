import test from 'node:test';
import assert from 'node:assert/strict';
import { Voxels, bake, spread } from '../../games/cryptonomicon/js/gfx/light/bake.js';

const quad = (V, a, b, c, d, col = [0.5, 0.5, 0.5]) => { V.tri([...a, ...b, ...c], ...col); V.tri([...a, ...c, ...d], ...col); };
// a closed box seen from inside
function room(V, s = 6, h = 3) {
  quad(V, [0, 0, 0], [0, 0, s], [s, 0, s], [s, 0, 0]); quad(V, [0, h, 0], [s, h, 0], [s, h, s], [0, h, s]);
  quad(V, [0, 0, 0], [s, 0, 0], [s, h, 0], [0, h, 0]); quad(V, [0, 0, s], [0, h, s], [s, h, s], [s, 0, s]);
  quad(V, [0, 0, 0], [0, h, 0], [0, h, s], [0, 0, s]); quad(V, [s, 0, 0], [s, 0, s], [s, h, s], [s, h, 0]);
}
const at = (F, x, y, z) => { const g = (v, i, n) => Math.min(n - 1, Math.floor((v - F.lo[i]) / F.size[i] * n)); return (g(z, 2, F.nz) * F.ny + g(y, 1, F.ny)) * F.nx + g(x, 0, F.nx); };
const env = o => ({ sun: [0, 1, 0], sunC: [0, 0, 0], sky: (x, y, z, out) => { out[0] = out[1] = out[2] = 1; }, rays: 48, step: 3, ...o });

test('a closed room keeps the sky out and open ground sees it', () => {
  const V = new Voxels([-0.5, -0.5, -0.5], [6.5, 3.5, 6.5], 0.25); room(V);
  const F = bake(V, env({ indoor: true }));
  assert.ok(F.L0[at(F, 3, 1.5, 3) * 3] < 0.05);
  const O = new Voxels([0, -1, 0], [12, 6, 12], 0.5); O.ground(() => 0, 0.2, 0.2, 0.2);
  const G = bake(O, env({ sky: (x, y, z, out) => { out[0] = out[1] = out[2] = y > 0 ? 1 : 0; } }));
  const p = at(G, 6, 1.5, 6);
  assert.ok(G.vis[p] > 0.9 && G.D[p * 3 + 1] > 0.6, 'light comes from above');
});

test('a wall shadows a lamp and a lit wall colours the light it returns', () => {
  const V = new Voxels([-0.5, -0.5, -0.5], [6.5, 3.5, 6.5], 0.25); room(V);
  quad(V, [3, 0, 0], [3, 0, 6], [3, 3, 6], [3, 3, 0], [0.8, 0.1, 0.1]); quad(V, [3.3, 0, 0], [3.3, 3, 0], [3.3, 3, 6], [3.3, 0, 6]);
  const lamp = { x: 1.5, y: 2, z: 3, c: [20, 20, 20], range: 12 };
  const F = bake(V, env({ indoor: true, lamps: [lamp], seen: [lamp], spare: [lamp] }));
  const a = at(F, 1.5, 1, 3), b = at(F, 4.8, 1, 3);
  assert.ok(F.seen[a * 8] > 0.8 && F.seen[b * 8] < 0.2);
  assert.ok(F.extra[a * 3] > 0.1 && F.extra[b * 3] < F.extra[a * 3] * 0.1);
  assert.ok(F.L0[a * 3] > F.L0[a * 3 + 1] * 1.05 && F.L0[b * 3] < F.L0[a * 3] * 0.2);
});

test('fittings throw more light down than up', () => {
  assert.equal(spread(-1, 0), 1); assert.ok(spread(1, 1) > 1.2 && spread(-1, 1) < 0.3);
});
