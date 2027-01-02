// Worcestershire Academy. Approach road and drawbridge to the south, the courtyard in the middle,
// the great hall to the north and the jousting field through an arch to the east.
import { Layout, N, S, E, W, yaw, scatter } from './layout.js';

const L = new Layout();
// Flat grounds; only the moat dips.
export const ground = (x, z) => (z > 34.5 && z < 45.5 && x < 60 ? -5 : 0);
export const MOAT = [34, 46];          // z range of the moat
export const GATE = 30;                // z of the gatehouse centre
export const FIELD = [78, 0];          // centre of the lists; the tilt runs along Z
export const TILT = 26;                // half length of the tilt barrier

const B = (x0, z0, x1, z1, h = 12, o) => L.slab(x0, 0, z0, x1, h, z1, o);
// approach and bridge
L.slab(-3.4, -1, 33, 3.4, 0, 47, { mat: 'wood' }); L.slab(-4, 0, 46, 4, 6, 47, { id: 'bridgegate', off: true, clip: true });
L.slab(-9, -5, 46, -8, 10, 80, { clip: true }); L.slab(8, -5, 46, 9, 10, 80, { clip: true });
L.slab(-4, 0, 33, -3.2, 1.2, 47, { mat: 'wood', cam: false }); L.slab(3.2, 0, 33, 4, 1.2, 47, { mat: 'wood', cam: false });
// south wall and gatehouse
B(-40, 27, -3.2, 34); B(3.2, 27, 40, 34);
// west and north ranges
B(-44, -40, -30, 27); B(-44, -44, 40, -28);
// east range with a passage at z = -4..4
B(30, -28, 40, -4); B(30, 4, 40, 27);
// field bounds
L.slab(40, -5, -46, 120, 20, -45, { clip: true }); L.slab(40, -5, 45, 120, 20, 46, { clip: true }); L.slab(118, -5, -46, 119, 20, 46, { clip: true });
B(39, -46, 40, -28, 6); B(39, 27, 40, 46, 6);

// courtyard furniture
L.put('statue', 0, 2, 0, { w: 1.9, h: 4, d: 1.9 });
[['coach1', -24, 14, 1.4], ['coach2', -24, 9, 1.7], ['coach3', -24, 4, 1.5], ['coach1', -24, -1, 1.6]].forEach(([k, x, z, a]) => L.put(k, x, z, a, { w: 2.2, h: 2.2, d: 3.2, mat: 'wood' }));
L.put('gametable', 16, 12, 0.3, { r: 0.9, h: 0.8, mat: 'wood' });
for (const [x, z, a] of [[-10, -14, 0.4], [12, -16, -0.3], [-14, 20, 2.6], [22, 20, -2.4]]) L.put('bench', x, z, a, { w: 2, h: 0.5, d: 0.5, mat: 'wood' });
for (const [x, z] of [[-18, -18], [20, -20], [-8, 22], [24, 8]]) L.put('oak', x, z, x, { r: 0.5, h: 6, mat: 'wood', cam: false });
for (const [x, z] of [[-6, 24], [6, 24], [-6, -24], [6, -24], [27, -6], [27, 6]]) L.put('lamp', x, z, x > 0 ? -E : E, { r: 0.2, h: 3, cam: false });
L.put('board', 8, -25.5, 0, { w: 2.6, h: 2.4, d: 0.3, mat: 'wood', cam: false });
L.put('well', -20, -8, 0, { r: 1.6, h: 1 });
for (const [x, z, l, a] of [[-12, -22, 8, 0], [16, -23, 8, 0], [-26, -20, 6, E], [26, 14, 8, E]]) L.put('hedge', x, z, a, { w: l, h: 1, d: 0.9, mat: 'leaves' }, { l });
L.solid(0, -28, { w: 16, h: 10, d: 1.2 });

// jousting field
L.solid(FIELD[0], 0, { w: 0.4, h: 1.4, d: TILT * 2 }, { mat: 'wood', cam: false, id: 'tilt' });
for (let i = 0; i < 4; i++) L.put('bleacher', 96, -12 + i * 8, -E, null);
L.slab(95.5, 0, -15, 100, 3, 15, { mat: 'wood' });
for (const [x, z, c] of [[60, -36, '#9a2a24'], [70, -40, '#2a4a8a'], [100, -34, '#c89a2a'], [104, 32, '#9a2a24'], [62, 36, '#2a4a8a']]) L.put('tent', x, z, yaw(x, z, 78, 0), { r: 2.4, h: 3, mat: 'wood' }, { c });
L.put('rack', 46, 23, 1.6, { w: 1.8, h: 1.5, d: 0.5, mat: 'wood' }); L.put('rack', 90, -30, -0.5, { w: 1.8, h: 1.5, d: 0.5, mat: 'wood' });
for (const [x, z] of [[46, 28], [47, 29.5], [92, 30], [47, -30]]) L.put('hay', x, z, x, { w: 1.3, h: 0.7, d: 0.8, mat: 'grass' });
L.put('stand', 108, 0, -E, { w: 8, h: 8, d: 6 });
for (const z of [-40, 40]) L.put('archway', FIELD[0], z, 0, null);
for (const z of [-40, 40]) for (const s of [-1, 1]) L.solid(FIELD[0] + s * 5, z, { r: 0.5, h: 6 });

const M = (...a) => L.mark(...a);
M('start', 0, 62, N); M('road', 0, 54, N); M('bridge', 0, 40, N); M('gate', 0, 30, N); M('yard', 0, 20, N); M('center', 0, 12, N);
M('cheer', 12, 20, -1.2); M('lot', -17, 8, -E); M('gwen', -12, -12, 0.6); M('moatside', -6.5, 25, W);
M('gamers', 16, 14.5, N); M('hallDoor', 0, -25, N); M('passage', 28, 0, E); M('fieldGate', 44, 0, E);
M('lists', 66, 4, E); M('fallen', 70, 6, E); M('knights', 86, -20, -2.2); M('rideStart', FIELD[0] - 2.2, 34, N); M('rideEnd', FIELD[0] - 2.2, -34, N);
M('foeStart', FIELD[0] + 2.2, -34, S); M('stable', 52, 14, 2.8);
export const TREES = scatter(80, [44, -110, 200, 110], { seed: 3, gap: 8, ok: (x, z) => x > 122 || Math.abs(z) > 50, size: [1, 1.6] });
export const LAYOUT = L;

export default {
  id: 'q-academy', look: 'day', ambience: 'school', terrain: ground, water: -2.5, bounds: [-30, -10, -46, 119, 60, 78],
  floorMat: (x, z) => (z > 34 && z < 46 ? 'wood' : x > 40 ? (Math.abs(x - FIELD[0]) < 6 ? 'dirt' : 'grass') : Math.abs(x) < 5 || Math.abs(z) < 4 || z > 26 ? 'stone' : 'grass'),
  colliders: L.cols, marks: L.marks,
  props: { drawbridge: { kind: 'bridge', pos: [0, 0, 34], size: [6, 0.4, 12] } },
  assets: ['assets/quest/academy.glb'], env: { sun: { el: 34, az: 35 }, shadowRange: 30, fog: { density: 0.0014 } },
  emitters: [{ fx: 'birds', pos: [0, 30, 0], size: [60, 10, 60] }],
  shots: [[10, 6, 74, 0, 10, 32], [-20, 9, 24, 8, 4, -20], [10, 3, -10, -24, 2, 10], [50, 6, 30, 85, 2, -5], [24, 3, 2, 80, 4, 0]],
  view: () => import('./academy.view.js'),
};
