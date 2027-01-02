// Tests for the pedestrians around the downtown crossing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lanes, around, detour, inWedge, ground, BLOCKS, BOOTH, SPOT, FACE, KERB } from '../../../games/the-matrix/acts/finale/lib/city-crowd.js';
import { HERO_BOXES } from '../../../games/the-matrix/acts/finale/lib/city-plan.js';
import { T } from '../../../games/the-matrix/acts/finale/lib/tuning.js';

const indoors = (x, z) => HERO_BOXES.some(b => x > b[0] && x < b[3] && z > b[2] && z < b[5]);
// Sample walkers along every lane, as the view places them.
function* walkers(list, patches) {
  for (const L of list) {
    const dx = L.b[0] - L.a[0], dz = L.b[2] - L.a[2], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
    for (let i = 0; i < L.n; i++) for (const o of [-0.5, 0, 0.5]) {
      const s = ((i + 0.5) / L.n) * len, x = L.a[0] + ux * s - uz * o * L.w, z = L.a[2] + uz * s + ux * o * L.w;
      const [ox, oz] = L.still ? [0, 0] : around(x, z, ux, uz, patches);
      yield [x + ox, z + oz, L];
    }
  }
}

test('walkers go around a cleared patch and keep their order', () => {
  for (const r of [1.3, T.crowdCloseM, T.crowdSurveyM]) for (let a = -r * 3; a < r * 3; a += 0.1) {
    let prev = -1;
    for (let s = 0.01; s < r * 2.5; s += 0.05) {
      const side = s + detour(-s, a, 0, 1, r);
      assert.ok(Math.hypot(side, a) >= r - 1e-6); assert.ok(side >= prev); prev = side;
    }
  }
  assert.equal(detour(50, 0, 0, 1, 3), 0);
});

test('the crowd gathers at the booth and stays out of buildings', () => {
  const all = lanes().filter(l => !l.only), W = [...walkers(all, BLOCKS)];
  const near = W.filter(([x, z]) => Math.hypot(x - SPOT[0], z - SPOT[1]) < 15).length / 3;
  assert.ok(near > 90, `only ${near} people near the booth`);
  assert.ok(W.filter(([x, z]) => indoors(x, z)).length < W.length * 0.01);
  assert.ok(W.every(([x, z, L]) => L.still || Math.hypot(x - BOOTH[0], z - BOOTH[1]) > 1));
  assert.equal(ground(0, 12), 0.01); assert.equal(ground(14, 14), KERB);
});

test('staged crowds fill the background behind Neo', () => {
  const face = [...walkers(lanes().filter(l => l.only === 'face'), [...BLOCKS, [...SPOT, T.crowdCloseM]])];
  const f = [Math.sin(FACE), Math.cos(FACE)];
  const seen = face.filter(([x, z]) => { const dx = x - SPOT[0], dz = z - SPOT[1], d = dx * f[0] + dz * f[1]; return d > 2 && Math.abs(dx * f[1] - dz * f[0]) < (d + 1.2) * 0.5; });
  assert.ok(seen.length / 3 > 15, `${seen.length / 3} in frame`);
  assert.ok(face.filter(([x, z]) => indoors(x, z)).length < face.length * 0.02);
  const rise = lanes().filter(l => l.only === 'rise');
  assert.ok(rise.length > 50 && rise.every(l => !indoors(l.a[0], l.a[2])));
});

test('the line of sight from a camera can be kept open', () => {
  const W = [0, 0, 0, 6, 2];
  assert.ok(inWedge(W, 0.3, 3)); assert.ok(inWedge(W, 1.8, 5.9)); assert.ok(!inWedge(W, 1.8, 1)); assert.ok(!inWedge(W, 0, 8));
});

test('the city set stays within budget', () => {
  const b = readFileSync(new URL('../../../games/the-matrix/assets/finale/city.glb', import.meta.url)), J = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  const nodes = J.nodes.filter(n => n.mesh !== undefined), prims = n => J.meshes[n.mesh].primitives;
  const tris = n => prims(n).reduce((s, p) => s + J.accessors[p.indices].count / 3, 0);
  assert.ok(nodes.some(n => n.name === 'leaves'));
  assert.ok(nodes.reduce((s, n) => s + prims(n).length, 0) <= 30);
  assert.ok(nodes.filter(n => !n.extras?.shade).reduce((s, n) => s + tris(n), 0) < 90000);
});
