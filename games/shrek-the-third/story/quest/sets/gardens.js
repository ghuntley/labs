// The grounds of Far Far Away castle at sundown. From south to north: woodland, the guarded outer gate,
// the formal gardens with the royal zoo to the east, and the castle terrace with a walkable roof.
// A cypress avenue runs down the west side toward the castle.
import { Layout, fence, scatter, N, S, E, W, smooth, fbm2 } from './layout.js';

export const WALLZ = 20;          // outer wall
export const GATEX = 0;
export const AVE = -48;           // x of the cypress avenue
export const ZOO = [34, -8];
export const ROOF = { y: 9, x0: -30, x1: 30, z0: -62, z1: -50 };
export const KEEP = -62;

export const ground = (x, z) => {
  const edge = Math.max(Math.abs(x + 10) - 62, z - 80, -z - 70);
  const wood = smooth((z - 30) / 15) * smooth((Math.abs(x) - 8) / 10) * smooth((Math.abs(x - AVE) - 6) / 8);
  return fbm2(x * 0.05, z * 0.05, 2, 7) * 2.2 * wood + Math.min(60, Math.max(0, edge)) * 0.3 + (edge > 0 ? fbm2(x * 0.02, z * 0.02, 2, 2) * 10 * smooth(edge / 30) : 0);
};
const L = new Layout(ground);
L.cols.push(...fence(-64, -64, 50, 84, 40));

// outer wall with the main gate and an opening for the avenue
const wallX = (x0, x1, z, h = 6) => L.slab(x0, -2, z - 1, x1, h, z + 1);
wallX(-70, AVE - 4, WALLZ); wallX(AVE + 4, GATEX - 3.5, WALLZ); wallX(GATEX + 3.5, 60, WALLZ);
L.slab(GATEX - 3.5, 0, WALLZ - 0.2, GATEX + 3.5, 6, WALLZ + 0.2, { id: 'gate', mat: 'metal', cam: false, hit: false });
for (const s of [-1, 1]) { L.solid(GATEX + s * 4.3, WALLZ, { w: 1.8, h: 8, d: 2.4 }); L.solid(AVE + s * 4.8, WALLZ, { w: 1.8, h: 8, d: 2.4 }); }
// low garden walls flanking the approach
for (const s of [-1, 1]) { L.put('lowwall', s * 9, 30, s * 0.5, { w: 10, h: 1.1, d: 0.6 }); }

// hiding log
L.put('log', -6, 52, 0.2, { w: 6, h: 1.1, d: 1.2, mat: 'wood' });

// formal garden
L.put('fountain', 0, -12, 0, { r: 3.6, h: 0.8 }); L.solid(0, -12, { r: 0.8, h: 4 });
for (const s of [-1, 1]) {
  for (const [x, z, l, a] of [[12, 8, 10, 0], [12, -2, 8, E], [22, -2, 8, E], [14, -26, 12, 0], [24, -24, 8, E], [8, -32, 6, E]]) L.put('hedge', s * x, z, a, { w: l, h: 1.3, d: 1.1, mat: 'leaves' }, { l });
  for (const [x, z] of [[6, 12], [6, 0], [6, -24], [17, 0], [10, -40], [20, -38]]) L.put('topiary', s * x, z, 0, { r: 0.7, h: 3, mat: 'leaves', cam: false });
  L.put('statue', s * 17, -14, -s * 1.2, { w: 1.6, h: 3.5, d: 1.6 });
  L.put('bench', s * 9, -12, -s * E, { w: 2.2, h: 0.5, d: 0.6 });
  for (const z of [14, -36]) L.put('lamp', s * 4, z, -s * E, { r: 0.2, h: 3, cam: false });
}
// inner gate
wallX(-30, -3.5, -40, 3); wallX(3.5, 30, -40, 3);
L.slab(-3.5, 0, -40.2, 3.5, 4, -39.8, { id: 'gate2', mat: 'metal', cam: false, hit: false });
L.slab(-31, 0, -50, -29, 3, -40); L.slab(29, 0, -50, 31, 3, -40);

// zoo enclosure
L.put('cage', ZOO[0] + 6, ZOO[1], W, { w: 7, h: 5, d: 6, mat: 'metal', cam: false, id: 'cage' });
L.put('cage2', ZOO[0] + 6, ZOO[1] - 12, W, { w: 6, h: 4, d: 5, mat: 'metal', cam: false });
L.put('cage2', ZOO[0] + 6, ZOO[1] + 12, W, { w: 6, h: 4, d: 5, mat: 'metal', cam: false });
for (const s of [-1, 1]) L.solid(ZOO[0] - 6, ZOO[1] + s * 3.5, { r: 0.5, h: 5 });

// terrace, canopy and roof
L.slab(ROOF.x0, 0, ROOF.z0, ROOF.x1, ROOF.y, ROOF.z1);
L.slab(-60, 0, -90, 60, 60, KEEP);
for (const s of [-1, 1]) L.slab(s * 30, 0, -64, s * 60, 30, -48);
L.put('canopy', -20, -47.5, 0, null);
L.slab(-22, 0, -49, -18, 3.2, -46, { mat: 'wood', cam: false, id: 'canopy' });
// parapets
L.slab(ROOF.x0, ROOF.y, ROOF.z1 - 0.4, ROOF.x1, ROOF.y + 3, ROOF.z1, { clip: true });
for (const s of [-1, 1]) L.slab(s * 30, ROOF.y, ROOF.z0, s * 30.5, ROOF.y + 4, ROOF.z1, { clip: true });
// chimneys and buttresses to weave between
export const STACKS = [[-12, -58, 2.5, 4], [-4, -53, 2.5, 3], [4, -59, 3, 4], [12, -54, 2.5, 5], [18, -60, 3, 3]];
for (const [x, z, w, d] of STACKS) L.put('stack', x, z, 0, { w, h: 5, d }, { y: ROOF.y, w, d });

// cypress avenue
export const CYPRESSES = [];
for (let z = 80; z > -44; z -= 7) if (Math.abs(z - WALLZ) > 4) for (const s of [-1, 1]) { CYPRESSES.push([AVE + s * 6, z + (s > 0 ? 2 : 0)]); L.solid(AVE + s * 6, z + (s > 0 ? 2 : 0), { r: 0.5, h: 6 }, { mat: 'wood', cam: false }); }
L.put('bush', AVE + 9, 2, 0, null, { s: 2 }); L.put('bush', AVE + 10, -1, 1, null, { s: 2.2 }); L.put('bush', AVE + 9.5, 5, 2, null, { s: 1.8 });

// woodland
export const TREES = scatter(80, [-90, 26, 80, 110], { seed: 11, gap: 7, size: [0.9, 1.5], ok: (x, z) => Math.abs(x) > 11 && Math.abs(x - AVE) > 10 && Math.hypot(x + 6, z - 54) > 9 && !(Math.abs(x) < 20 && z < 50) });
for (const [x, z] of TREES) if (x > -64 && x < 50 && z < 84) L.solid(x, z, { r: 0.5, h: 6 }, { mat: 'wood', cam: false });
export const GROVE = [[-30, -30], [-34, 8], [30, 12], [-36, -14], [28, -32], [42, -32], [-28, 12]];
for (const [x, z] of GROVE) L.solid(x, z, { r: 0.5, h: 6 }, { mat: 'wood', cam: false });

const M = (...a) => L.mark(...a);
M('start', -6, 56, N); M('hide', -6, 54.5, N); M('glade', 0, 36, N); M('gate', 0, 26, N); M('ed', -2.5, 23, 0.2); M('steve', 2.5, 23, -0.2);
M('center', 0, 4, N); M('garden', 0, 10, N); M('fountain', 0, -5, N); M('inner', 0, -35, N); M('court', 0, -45, N); M('canopy', -20, -44, N);
M('zoo', ZOO[0] - 10, ZOO[1], E); M('zooIn', ZOO[0] - 1, ZOO[1], E); M('cage', ZOO[0] + 6, ZOO[1], W); M('cageDoor', ZOO[0] + 1.5, ZOO[1], E);
M('roof', -26, -56, E, ROOF.y); M('roofMid', 2, -55, E, ROOF.y); M('corner', 10, -58.5, E, ROOF.y); M('guards', 22, -56, W, ROOF.y); M('roofEnd', 26, -60, N, ROOF.y);
M('ave', AVE, 60, N); M('aveMid', AVE, 30, N); M('aveGate', AVE, 14, N); M('bushes', AVE + 13, 2, W); M('meet', AVE, -8, S); M('aveEnd', AVE, -40, N);
export const LAYOUT = L;

export default {
  id: 'q-gardens', look: 'golden', ambience: 'garden', terrain: ground, bounds: [-66, -10, -66, 52, 80, 86],
  floorMat: (x, z) => (z < -40 || Math.abs(x - AVE) < 3.5 || (z < WALLZ && (Math.abs(x) < 3.5 || Math.abs(z + 12) < 2.5 || Math.hypot(x, z + 12) < 8)) ? 'stone' : z > WALLZ && Math.abs(x) < 3 ? 'dirt' : 'grass'),
  colliders: L.cols, marks: L.marks,
  props: {
    gate: { kind: 'gate', pos: [GATEX, 0, WALLZ], size: [7, 5, 0.2], mat: 'metal' },
    gate2: { kind: 'gate', pos: [0, 0, -40], size: [7, 3.5, 0.2], mat: 'metal' },
    cagedoor: { kind: 'bars', pos: [ZOO[0] + 3, 0, ZOO[1] - 1.5], yaw: W, size: [3, 3.5, 0.1], mat: 'metal' },
  },
  env: { sun: { el: 16, az: -55 }, shadowRange: 30, fog: { density: 0.0022 } },
  variants: { dusk: { look: 'dusk', ambience: 'garden', env: { sun: { el: 6, az: -80 } } } },
  emitters: [{ fx: 'birds', pos: [0, 25, 30], size: [60, 10, 60] }],
  shots: [[4, 5, 60, 0, 8, 10], [10, 8, 14, -4, 3, -30], [22, 4, 0, 40, 2, -8], [-28, 13, -52, 10, 10, -58], [AVE + 1, 3, 70, AVE, 6, 0]],
  view: () => import('./gardens.view.js'),
};
