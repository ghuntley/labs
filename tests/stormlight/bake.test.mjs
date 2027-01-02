import test from 'node:test';
import assert from 'node:assert/strict';
import { voxels, addMesh, fillBox, settle, march, through, trace, sample, meanOf, level } from '../../games/stormlight/core/bake.js';

// A closed room 8 m square and 4 m high with a red floor.
function room() {
  const c = 0.5, G = voxels([-4.5, -0.5, -4.5], [4.5, 4.5, 4.5], c), w = [0.5, 0.5, 0.5];
  addMesh(G, new Float32Array([-4, 0, -4, -4, 0, 4, 4, 0, 4, 4, 0, -4]), [0, 1, 2, 0, 2, 3], { tint: [0.8, 0.1, 0.1] });
  fillBox(G, [-4.5, 4.1, -4.5], [4.4, 4.4, 4.4], w, [0, -1, 0]);
  fillBox(G, [-4.5, 0, -4.5], [-4.1, 3.9, 4.4], w, [1, 0, 0]); fillBox(G, [4.1, 0, -4.5], [4.4, 3.9, 4.4], w, [-1, 0, 0]);
  fillBox(G, [-4, 0, -4.5], [3.9, 3.9, -4.1], w, [0, 0, 1]); fillBox(G, [-4, 0, 4.1], [3.9, 3.9, 4.4], w, [0, 0, -1]);
  return G;
}
const grid = { probes: [6, 3, 6], lo: [-4, 0, -4], hi: [4, 4, 4], rays: 48 };

test('rays stop at walls and escape into the open', () => {
  const G = settle(room());
  assert.ok(march(G, 9, 4, 9, 1, 0, 0) >= 0); assert.ok(march(G, 9, 4, 9, 0, -1, 0) >= 0);
  assert.equal(march(G, 9, 4, 9, 1, 0, 0, 3), -1);
});

test('sunlight enters only through openings', () => {
  const S = { axis: 0, at: 4, dir: [Math.SQRT1_2, Math.SQRT1_2, 0], holes: [[0, 2, 0.5, 0.5]], leak: 0.1 };
  assert.equal(through(S, 2, 0, 0), 1); assert.equal(through(S, 2, 0, 2), 0.1); assert.equal(through(null, 0, 0, 0), 1);
});

test('light bounces off a coloured floor and comes from the side of its source', () => {
  const G = settle(room()), dir = [Math.SQRT1_2, Math.SQRT1_2, 0];
  const P = trace(G, { ...grid, sun: { dir, c: [6, 6, 6] }, mask: { axis: 0, at: 4, dir, holes: [[0, 2.5, 1.5, 1]], leak: 0 } });
  const down = sample(P, 1.5, 1.5, 0, 0, -1, 0), up = sample(P, 1.5, 1.5, 0, 0, 1, 0);
  assert.ok(down[0] > down[1] * 1.5, 'the floor tints what faces it'); assert.ok(down[0] > up[0]);
  const Q = trace(G, { ...grid, lamps: [{ x: 3, y: 2, z: 0, c: [20, 20, 20], d: 12 }], direct: 1 });
  assert.ok(sample(Q, 0, 2, 0, 1, 0, 0)[0] > sample(Q, 0, 2, 0, -1, 0, 0)[0] * 1.5);
  assert.ok(sample(Q, 2.5, 2, 0, 0, 0, 0)[0] > sample(Q, -3, 2, 0, 0, 0, 0)[0]);
});

test('a wall between lamp and probe keeps the far side darker', () => {
  const G = room(); fillBox(G, [-0.2, 0, -4], [0.2, 3.9, 4], [0.5, 0.5, 0.5]); settle(G);
  const P = trace(G, { ...grid, lamps: [{ x: 2.5, y: 2, z: 0, c: [20, 20, 20], d: 12 }], direct: 1 });
  assert.ok(sample(P, -3, 2, 0, 0, 0, 0)[0] < sample(P, 3, 2, 0, 0, 0, 0)[0] * 0.3);
});

test('levelling brings a field to its target and leaves no bad values', () => {
  const P = trace(settle(room()), { ...grid, lamps: [{ x: 0, y: 3, z: 0, c: [10, 8, 6], d: 12 }] });
  level(P, { target: 1, contrast: 1 }); assert.ok(Math.abs(meanOf(P, 0, 4) - 1) < 0.05);
  const dark = level(trace(settle(room()), grid), { target: 1, floor: [0.1, 0.1, 0.1] });
  assert.ok(dark.sh.every(Number.isFinite)); assert.ok(Math.abs(meanOf(dark) - 0.1) < 1e-3);
});

test('open ground sees the whole sky and ground beside a wall sees less', async () => {
  const { openField, evalField, skyOver } = await import('../../games/stormlight/core/bake.js');
  const sky = (x, y, z, o) => { o[0] = o[1] = o[2] = y > 0 ? 1 : 0; };
  const ref = openField(sky); assert.ok(Math.abs(evalField(ref, 0, 1, 0)[0] - Math.PI) < 0.3);
  const G = voxels([-10, -1, -10], [10, 12, 10], 1);
  fillBox(G, [-10, -1, -10], [9.9, -0.1, 9.9], [0.5, 0.5, 0.5], [0, 1, 0]); fillBox(G, [5, 0, -10], [6.9, 9.9, 9.9], [0.5, 0.5, 0.5], [-1, 0, 0]); settle(G);
  const P = trace(G, { sky, probes: [10, 2, 4], lo: [-10, 0, -10], hi: [10, 4, 10], rays: 48 });
  const open = sample(P, -8, 1, 0, 0, 1, 0)[0], near = sample(P, 4, 1, 0, 0, 1, 0)[0];
  assert.ok(open > 2.6 && near < open * 0.85, `${open} ${near}`);
  const again = trace(G, { sky, probes: [10, 2, 4], lo: [-10, 0, -10], hi: [10, 4, 10], rays: 48, hits: P.hits });
  assert.deepEqual(again.sh, P.sh);
  const { n, v } = skyOver(G, () => 0); assert.ok(v[10 * n[0] + 14] < v[10 * n[0] + 2] * 0.8);
});
