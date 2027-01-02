// Inside Merlin's hill: a cluttered, crystal-lit burrow of three chambers running north.
import { Layout, N, S, E, W, rng, fbm2, smooth } from './layout.js';

export const ROOMS = [[0, 6, 7], [-3, -8, 8], [4, -23, 7.5]]; // x, z, r
// Signed distance inside the cave (positive inside).
export function inside(x, z) {
  let d = -1e9;
  for (const [cx, cz, r] of ROOMS) d = Math.max(d, r - Math.hypot(x - cx, z - cz));
  for (let i = 1; i < ROOMS.length; i++) { const [ax, az] = ROOMS[i - 1], [bx, bz] = ROOMS[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); d = Math.max(d, 2.6 - Math.hypot(x - ax - dx * t, z - az - dz * t)); }
  return d;
}
export const H = (x, z) => { const d = inside(x, z); return d > 1.2 ? fbm2(x * 0.3, z * 0.3, 2, 1) * 0.08 : (1.2 - d) ** 1.5 * 1.8; };
const L = new Layout(() => 0);
// collision ring
const r = rng(3);
for (let x = -14; x <= 14; x += 1.5) for (let z = -33; z <= 15; z += 1.5) { const d = inside(x, z); if (d < 0.6 && d > -1.6) L.solid(x, z, { r: 1.1, h: 8 }, { y: -1 }); }

L.mark('start', 0, 10.5, N); L.mark('center', 0, 6, N); L.mark('exit', 0, 11.5, S);
L.mark('mid', -3, -8, N); L.mark('deep', 4, -21, N); L.mark('altar', 4, -26.5, N);
L.put('altar', 4, -28, 0, { r: 0.9, h: 1.2 });
L.put('bed', -4.5, 6, E, { w: 1.4, h: 0.7, d: 2.4, mat: 'wood' });
L.put('shelf', 5.3, 5, -E, { w: 2.4, h: 2.6, d: 0.6, mat: 'wood' }); L.put('shelf', 4.6, 8.4, -2.2, { w: 2.4, h: 2.6, d: 0.6, mat: 'wood' });
L.put('table', -3.5, 2.5, 0.6, { w: 1.8, h: 0.9, d: 0.9, mat: 'wood' });
L.put('cauldron', -3, -8, 0, { r: 1, h: 1.3, mat: 'metal' });
L.put('shelf', -9.3, -8, E, { w: 2.4, h: 2.6, d: 0.6, mat: 'wood' }); L.put('shelf', -8, -12.5, 0.8, { w: 2.4, h: 2.6, d: 0.6, mat: 'wood' });
L.put('pool', 2.5, -9, 0, { r: 1.6, h: 0.5 });
L.put('hammock', 0, -26, 0.8);
L.put('chest', 9, -23, -E, { w: 1.2, h: 0.8, d: 0.8, mat: 'wood' });
for (let i = 0; i < 40; i++) { const x = r.range(-12, 12), z = r.range(-31, 13), d = inside(x, z); if (d > 0.8 && d < 1.8 && Math.hypot(x, z - 11) > 3 && Math.hypot(x - 4, z + 28) > 2.5) L.put(i % 3 ? 'crystal' : 'shroom', x, z, r() * 6, null, { s: r.range(0.8, 2), c: i % 4 }); }
[[-5, -4], [1, -12.5], [-6.5, -10.5], [1, -20], [8, -26], [7.5, -19.5], [3.5, 9.5]].forEach(([x, z], i) => L.mark('spot' + (i + 1), x, z));
L.mark('rune1', -6.5, -6, E); L.mark('rune2', 0.5, -5, W); L.mark('rune3', -2, -13, S);
export const LAYOUT = L;

export default {
  id: 'q-cave', look: 'catacomb', ambience: 'cave', floor: 0, floorMat: 'dirt', bounds: [-14, -5, -33, 14, 12, 15],
  colliders: L.cols, marks: L.marks, assets: ['assets/quest/wilds.glb'],
  env: { interior: true, sun: { intensity: 0.5, color: '#a090ff' }, ambient: { intensity: 1.1, color: '#8070b0', ground: '#40304a' }, fog: { color: '#1a1430', density: 0.02 }, moss: 0.4 },
  shots: [[1, 2.6, 11.5, -1, 1.2, 2], [1, 3, -3, -4, 1, -10], [3, 2.5, -18, 4, 1.5, -28]],
  view: () => import('./cave.view.js'),
};
