// SHARED STAGE. Other acts rely on these mark, prop and variant names and on this rough layout.
// Keep names and keep marks within about a metre (a few metres outdoors). North is -Z.
import { block, post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
import { fbm, rng, smooth, clamp } from '../../../core/math.js';

// Deep redwood forest. A dirt path winds north from z=50 to z=-50 around x=0.
// A mossy clearing of radius 12 at the origin, with a great oak to the north-east (trunk at 9,-9).
// The ground is flat (y=0) within 18 m of the path and across the clearing; banks rise beyond.
// Extra areas:
//   loop   a side trail leaving the path at z=34, circling west through (-22,22) and rejoining at z=12.
//   brook  a shallow stream east of the clearing (x 16..20), crossed by stepping stones at z=2.
//   road   a 7 m wide carriage road running north-south around x=34, z 90..-90, flat at y=0, for riding and chases.
//          A spur joins it to the clearing along z=2.

export const PATH = [[0, 62], [0, 45], [3, 28], [-2, 14], [0, 0], [-1, -12], [2, -25], [0, -45], [1, -62]];
export const LOOP = [[2, 34], [-8, 36], [-18, 31], [-22, 22], [-18, 14], [-9, 12], [-1.5, 12]];
export const SPUR = [[8, 2], [18, 2], [34, 2]];
export const roadX = z => 34 + 4 * Math.sin(z / 22);
export const brookX = z => 18 + 1.5 * Math.sin(z / 9);

function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
const lineDist = (x, z, L) => { let d = 1e9; for (let i = 1; i < L.length; i++) d = Math.min(d, segDist(x, z, L[i - 1], L[i])); return d; };
// Distance to the nearest trail centre line.
export const trailDist = (x, z) => Math.min(lineDist(x, z, PATH), lineDist(x, z, LOOP), lineDist(x, z, SPUR));
export const roadDist = (x, z) => Math.abs(x - roadX(z));

export function terrain(x, z) {
  const core = Math.min(Math.hypot(x, z) - 15, Math.abs(x) - 16 + Math.max(0, Math.abs(z) - 52), lineDist(x, z, LOOP) - 5, lineDist(x, z, SPUR) - 5, roadDist(x, z) - 8 + Math.max(0, Math.abs(z) - 95));
  let y = 0;
  if (core > 0) {
    const k = smooth(core / 22);
    y = k * (1.2 + 7 * fbm(x / 38 + 7, z / 38 + 3, 3, 11)) + smooth(core / 6) * 0.5 * (fbm(x / 7, z / 7, 2, 5) - 0.4);
    y = Math.max(0, y);
  }
  // The brook bed dips only where the ground is low.
  const b = Math.abs(x - brookX(z));
  if (b < 2.6 && Math.abs(z) < 40 && Math.abs(z - 2) > 2.2) y -= 0.35 * smooth(1 - b / 2.6) * smooth((40 - Math.abs(z)) / 8) * smooth((Math.abs(z - 2) - 2.2) / 2);
  return y;
}

// Landmarks shared by collision and view: [x, z, radius, height]
export const OAK = [9, -9, 1.8];
export const BOULDERS = [[-11, 24, 2.2, 2.4], [10, 22, 1.8, 1.8], [12.5, 9, 1.6, 1.7], [-13.5, -9, 2.4, 2.6], [-6, -19, 1.7, 1.6], [9, -30, 2.3, 2.5], [8, 40, 1.6, 1.5], [-27, 24, 2, 2.2], [24, -10, 2, 2]];
export const LOG = [6.6, 6, 4.2, 0.45]; // x, z, length along z, radius
export const SEAT = [-6, 4.3];
// Dead trees, stumps and stones off the trodden ground: [kind, x, z, scale]
export const LANDMARKS = [['snag', 12.5, -15, 1.1], ['snag', -17, -3, 1], ['snag', 5.5, -36, 1], ['stump', 5.5, -14.5, 1], ['stump', -5, 25.5, 1.1], ['stump', 7.5, 31, 0.9],
  ['stump', -15, -13.5, 1.2], ['stump', 12.5, -20, 1], ['stump', 5.5, -42, 1], ['oldstump', -12, 6, 1], ['oldstump', -4, -24, 1.1],
  ['rock', -5, 44, 1.2], ['rock', -14, 21, 1.3], ['rock', 11, 13, 1], ['rock', -4, -32, 1.2], ['rock', 11, -2.5, 0.8]];
const MARK_R = { snag: [0.6, 8], stump: [0.6, 1.5], oldstump: [0.7, 1.2], rock: [1.1, 1.6] };

export const TREES = (() => {
  const r = rng(1959), out = [];
  for (let i = 0; i < 2600 && out.length < 230; i++) {
    const x = r.range(-70, 75), z = r.range(-105, 105), rad = r.range(0.55, 1.5);
    if (Math.hypot(x, z) < 15 + rad || trailDist(x, z) < 4.2 + rad || roadDist(x, z) < 7.5 + rad || Math.abs(x - brookX(z)) < 3.5 + rad) continue;
    if (Math.hypot(x + 14, z - 10) < 4 || Math.hypot(x - OAK[0], z - OAK[1]) < 9 || BOULDERS.some(b => Math.hypot(x - b[0], z - b[1]) < b[2] + rad + 1)) continue;
    if (out.some(t => Math.hypot(t[0] - x, t[1] - z) < 6.5)) continue;
    out.push([+x.toFixed(2), +z.toFixed(2), +rad.toFixed(2), r.int(0, 2)]);
  }
  // Hand-placed framing trunks around the clearing.
  out.push([-15.5, 3, 1.3, 0], [-9, -16, 1.1, 1], [8, -18, 1.4, 0], [-17, 8, 1.2, 2], [7, 17, 1.0, 1], [-8, 19, 1.2, 0], [14.5, -3, 1.1, 2]);
  return out;
})();

const solids = [
  post(OAK[0], OAK[1], OAK[2], 16, { surface: 'wood', tag: 'oak' }),
  block(SEAT[0], SEAT[1], 1.8, 0.55, 1.1, { tag: 'seat' }),
  block(LOG[0], LOG[1], 0.8, 0.8, LOG[2], { surface: 'wood', tag: 'log' }),
  post(-12.2, -4, 1.1, 2.4, { surface: 'grass', tag: 'bush', cam: false }),
  ...LANDMARKS.map(([k, x, z, s]) => post(x, z, MARK_R[k][0] * s, MARK_R[k][1] * s, { y: terrain(x, z) - 0.3, surface: k === 'rock' ? 'stone' : 'wood', tag: 'landmark', cam: false })),
  ...BOULDERS.map(([x, z, r, h]) => post(x, z, r * 0.85, h, { tag: 'boulder' })),
  ...TREES.filter(t => Math.abs(t[0]) < 52 && Math.abs(t[1]) < 100).map(([x, z, r]) => post(x, z, r, 14, { surface: 'wood', tag: 'tree', y: terrain(x, z) - 0.5 })),
];

const road = (z, yaw = N) => [+roadX(z).toFixed(2), 0, z, yaw];
export default {
  id: 'forest', lighting: 'forest', ambience: 'forest', floor: 0, terrain, surface: 'grass',
  surfaceAt: (x, z) => (Math.abs(x - brookX(z)) < 1.6 && Math.abs(z) < 36 && Math.abs(z - 2) > 3 ? 'water' : trailDist(x, z) < 1.8 || roadDist(x, z) < 3.5 ? 'dirt' : 'grass'),
  bounds: [-50, -5, -95, 50, 50, 95],
  solids,
  marks: {
    start: [0, 0, 45, N], path1: [3, 0, 28, N], path2: [-2, 0, 14, N], center: [0, 0, 0, N], oak: [7, 0, -6.5, N], perch: [7.5, 6, -7.5, -0.8],
    rock: [-6, 0, 5.4, S], bush: [-10, 0, -4, E], log: [5, 0, 6, W],
    exit: [0, 0, -45, N], path3: [2, 0, -25, N], a: [-3, 0, -3, S], b: [3, 0, -3, S], c: [0, 0, 5, N], hide: [-14, 0, 10, E],
    // additions
    seat: [-6, 0, 4.75, S], log_hide: [8, 0, 6, W], drop: [4.5, 0, -4.5, -0.8],
    loop1: [-8, 0, 36, W], loop2: [-22, 0, 22, N], loop3: [-18, 0, 14, E], brook: [15, 0, 2, E], crossing: [18, 0, 2, E],
    road_s: road(85), road1: road(50), road2: road(15), road3: road(-20), road4: road(-55), road_n: road(-85),
    road_hide: [roadX(-20) - 6.5, 0, -20, E],
  },
  props: {},
  emitters: [{ fx: 'pollen', pos: [0, 2, 0], size: 20 }],
  env: { sun: { dir: [-0.55, 0.62, -0.45] }, wind: [0.6, 0, 0.3], reverb: 'forest' },
  variants: {
    day: {},
    dark: { lighting: 'forest_dark', ambience: 'forest_dark', emitters: [{ fx: 'fog', pos: [0, 0.5, 0], size: 30 }] },
    golden: { lighting: 'golden', env: { sun: { dir: [-0.8, 0.3, -0.4] } } },
    storm: { lighting: 'storm', ambience: 'storm', emitters: [{ fx: 'rain' }], env: { wind: [2.5, 0, 1], wet: 0.55 } },
    night: { lighting: 'night', ambience: 'forest_dark', emitters: [{ fx: 'fireflies', pos: [0, 1.5, 0], size: 20 }] },
  },
  assets: ['assets/potion/forest.glb', 'assets/potion/nature.glb'],
  view: () => import('../view/forest.js'),
};
