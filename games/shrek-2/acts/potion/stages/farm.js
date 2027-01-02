// Countryside beyond the factory. A sunny glade at the origin with a fallen log and flat boulders;
// a dirt track winds north through oaks to an old half-timbered barn at z=-62.
import { B, block, post, lineDist, N, S, E, W } from './util.js';
import { fbm, smooth, rng } from '../../../core/math.js';

export const TRACK = [[-6, 30], [-2, 14], [0, 4], [3, -10], [8, -22], [5, -34], [0, -44], [0, -56]];
export const BARN = { x: 0, z: -63, w: 12, d: 14, h: 6 };
export const LOG = [-5.5, -1.5, 5, 0.4]; // x, z, length, radius (lies along yaw 0.5)
export const LOG_YAW = 1.2;
export const SLAB = [3.2, -2.5, 2.2, 0.35]; // flat boulder x z r h
export const ROCKS = [[-9, -8, 1.6, 1.3], [10, 4, 1.3, 1], [-8, 9, 1.1, 0.8], [12, -14, 1.8, 1.4], [-3, -24, 1.5, 1.2], [14, -30, 1.6, 1.3], [-10, -44, 1.4, 1.1], [11, -48, 1.2, 1], [7, 13, 1.5, 1.1], [-14, 0, 2, 1.6]];
export const MUSHROOM = [1.6, 3.4];

export function terrain(x, z) {
  const d = Math.min(Math.hypot(x, z) - 14, lineDist(x, z, TRACK) - 7, Math.hypot(x - BARN.x, z - BARN.z + 4) - 18);
  return d > 0 ? smooth(d / 26) * (2 + 9 * fbm(x / 40 + 9, z / 40, 3, 31)) + smooth(d / 5) * 0.3 * fbm(x / 6, z / 6, 2, 4) : 0;
}

export const TREES = (() => {
  const r = rng(2886), out = [[-12, -16, 0.8, 0], [15, -6, 0.9, 1], [-16, 12, 0.8, 2], [13, -58, 1, 0], [-13, -66, 1.1, 1], [14, -40, 0.8, 2], [-6, -36, 0.8, 0]];
  for (let i = 0; i < 1500 && out.length < 90; i++) {
    const x = r.range(-60, 60), z = r.range(-100, 50), rad = r.range(0.5, 1);
    if (Math.hypot(x, z) < 17 || lineDist(x, z, TRACK) < 7 || Math.hypot(x - BARN.x, z - BARN.z + 6) < 17) continue;
    if (out.some(t => Math.hypot(t[0] - x, t[1] - z) < 8)) continue;
    out.push([+x.toFixed(1), +z.toFixed(1), +rad.toFixed(2), r.int(0, 2)]);
  }
  return out;
})();

// Damp ground without mirror-like puddles.
export const STORM = { wet: 0.55, fog: { density: 0.008 } };

const front = BARN.z + BARN.d / 2;
export default {
  id: 'pot-farm', lighting: 'day', ambience: 'meadow', floor: 0, terrain, surface: 'grass',
  surfaceAt: (x, z) => (lineDist(x, z, TRACK) < 1.5 ? 'dirt' : 'grass'),
  bounds: [-40, -5, -80, 40, 50, 36],
  solids: [
    block(BARN.x, BARN.z, BARN.w, 9, BARN.d, { surface: 'wood', tag: 'barn' }),
    block(LOG[0], LOG[1], LOG[3] * 2, LOG[3] * 2, LOG[2], { yaw: LOG_YAW, surface: 'wood', tag: 'log', cam: false }),
    post(SLAB[0], SLAB[1], SLAB[2], SLAB[3], { tag: 'slab', cam: false }),
    ...ROCKS.map(([x, z, r, h]) => post(x, z, r * 0.85, h, { tag: 'rock', cam: false })),
    ...TREES.filter(t => Math.abs(t[0]) < 42 && t[1] > -82 && t[1] < 38).map(([x, z, r]) => post(x, z, r, 10, { surface: 'wood', tag: 'tree', y: terrain(x, z) - 0.5 })),
  ],
  marks: {
    start: [-1.5, 0, 12, N], shrek: [1.2, 0, 0.6, -0.5], donkey: [-1.2, 0, 3.2, 2.4], puss: [-2.6, 0, 1.6, 1.9],
    center: [0, 0, 1, S], away: [4, 0, -8, N],
    track1: [8, 0, -22, N], track2: [5, 0, -34, N], yard: [0, 0, -46, N], door: [0, 0, front + 1.2, N],
    stump: [-11.5, 0, 5, E],
  },
  props: {
    barn_door: { kind: 'door', pos: [0, 0, front + 0.05], yaw: S, size: [3.6, 4, 0.15], state: 0 },
    mushroom: { kind: 'mushroom', pos: [MUSHROOM[0], 0, MUSHROOM[1]], size: [0.3, 0.35, 0.3], state: 0 },
  },
  emitters: [{ fx: 'pollen', pos: [0, 2, 0], size: 20 }],
  env: { sun: { dir: [-0.7, 0.55, 0.45] }, wind: [0.7, 0, 0.3], gaps: 0.5, reverb: 'outdoor' },
  variants: {
    day: {},
    storm: { lighting: 'storm', ambience: 'storm', emitters: [{ fx: 'rain' }], env: { wind: [3, 0, 1.2], ...STORM } },
    morning: { lighting: 'morning' },
  },
  assets: ['assets/potion/farm.glb', 'assets/potion/nature.glb'],
  view: () => import('../view/farm.js'),
};
