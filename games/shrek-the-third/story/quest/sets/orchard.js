// Green woodland outside Far Far Away, with one great apple tree and a lane toward the distant castle.
import { Layout, route, curve, baked, scatter, lerp, smooth, fbm2, N } from './layout.js';

export const LANE = route(curve([[0, 0, 40], [3, 0, 20], [6, 0, 6], [4, 0.5, -12], [-6, 1.5, -30], [-4, 3, -50], [6, 4.5, -70], [4, 6, -95]], 5));
export const H = baked((x, z) => {
  let y = Math.max(0, -z - 5) * 0.07 + fbm2(x * 0.03, z * 0.03, 3, 21) * 5 + Math.max(0, Math.abs(x) - 25) * 0.25;
  const t = LANE.near(x, z); y = lerp(t.y, y, smooth((t.d - 2) / 10));
  return lerp(0, y, smooth((Math.hypot(x, z) - 10) / 12));
}, [-100, -130, 100, 70], 1);

const L = new Layout(H);
L.mark('start', 2, 6, N); L.mark('center', 3, 7, N); L.mark('land1', -1, 5, 0.5); L.mark('land2', 2.5, 5.5, -0.5); L.mark('land3', 4.5, 3.5, -1); L.mark('land4', -3, 4, 1);
[0.35, 0.5, 0.65, 0.8, 0.95].forEach((u, i) => { const p = LANE.at(u); L.mark('lane' + (i + 1), p[0], p[2], p[3]); });
L.solid(0, 0, { r: 1.1, h: 8 }, { y: 0, mat: 'wood', cam: false });
L.put('cart', 11, -8, 0.6, { w: 1.8, h: 1.4, d: 2.6, mat: 'wood' });
L.put('sign', 7.5, -14, -0.4, { r: 0.2, h: 2.5, cam: false });
L.put('well', -13, -24, 0, { r: 1.3, h: 1 });
for (let i = 0; i < 6; i++) { const p = LANE.at(0.42 + i * 0.035), s = i % 2 ? 1 : -1, x = p[0] + Math.cos(p[3]) * 4 * s, z = p[2] - Math.sin(p[3]) * 4 * s; L.put('fence', x, z, p[3] + Math.PI / 2, { w: 3, h: 1.1, d: 0.3, mat: 'wood' }); }
for (const [x, z] of [[-8, 8], [10, 12], [-12, -4], [12, -30], [-14, -52], [14, -62]]) L.put('hay', x, z, x, { w: 1.3, h: 0.7, d: 0.8, mat: 'grass' });
const ok = (x, z) => Math.hypot(x, z) > 13 && LANE.near(x, z).d > 6 && Math.hypot(x + 13, z + 24) > 4;
export const APPLES = scatter(26, [-30, -60, 30, 30], { seed: 4, gap: 8, ok, size: [0.9, 1.2] });
export const WOODS = scatter(170, [-95, -125, 95, 65], { seed: 5, gap: 6, ok: (x, z) => ok(x, z) && (Math.abs(x) > 26 || z < -55 || z > 25) && !(Math.abs(x - 4) < 14 && z < -80), size: [1, 1.6] });
for (const [x, z, , s] of [...APPLES, ...WOODS]) if (Math.abs(x) < 40) L.solid(x, z, { r: 0.4 * s, h: 5 }, { y: H(x, z) - 0.5, mat: 'wood', cam: false });
export const LAYOUT = L;

export default {
  id: 'q-orchard', look: 'golden', ambience: 'forest', terrain: H, floorMat: (x, z) => (LANE.near(x, z).d < 1.8 ? 'dirt' : 'grass'), bounds: [-36, -10, -100, 36, 60, 40],
  colliders: L.cols, marks: L.marks, env: { sun: { el: 26, az: 50 }, shadowRange: 24, fog: { density: 0.0025 }, moss: 0.3 },
  emitters: [{ fx: 'butterflies', pos: [0, 1.5, 4], size: [20, 2, 20] }, { fx: 'pollen', pos: [0, 3, -20], size: [40, 5, 60] }],
  shots: [[8, 2.5, 16, 0, 4, 0], [6, 3, -10, -4, 4, -50], [4, 9, -80, 0, 40, -560]],
  view: () => import('./orchard.view.js'),
};
