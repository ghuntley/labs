// Inside the old barn, x -6..6, z -8..8. The great arched doorway is south and opens onto a farmyard (z 8..34)
// so the stallion can be framed through it.
import { B, block, post, walls, invisible, N, S, E, W } from './util.js';

export const BARN = { x: 6, z: 8, h: 5.5, door: 3.8, doorH: 4.2 };
export const HAY = [[-4.6, -6.4, 2.6, 2.2, 3], [-4.8, -3.6, 2.2, 1.1, 2.4], [4.6, -6.6, 2.6, 1.6, 2.6], [5, 3.5, 1.8, 1.1, 2.6], [-5, 4.5, 1.8, 1.2, 2]]; // x z sx sy sz
export const POSTS = [[-3.4, -4], [3.4, -4], [-3.4, 1.5], [3.4, 1.5]];
export const LOFT = { y: 3.4, z: -5 };

export default {
  id: 'pot-barn', lighting: 'barn', ambience: 'barn', floor: 0, surface: 'dirt', bounds: [-22, -3, -10, 22, 20, 36],
  surfaceAt: (x, z) => (z > 8 && Math.hypot(x * 1.2, z - 15) > 9 ? 'grass' : 'dirt'),
  solids: [
    ...walls(-6, -8, 6, 8, 9, { t: 0.6, doors: [{ side: 's', at: 0, w: BARN.door, h: BARN.doorH }] }),
    ...HAY.map(([x, z, sx, sy, sz]) => block(x, z, sx, sy, sz, { surface: 'grass', tag: 'hay', cam: false })),
    ...POSTS.map(([x, z]) => block(x, z, 0.4, 6, 0.4, { surface: 'wood', tag: 'post', cam: false })),
    B(-6, LOFT.y - 0.3, -8, 6, LOFT.y, LOFT.z, { surface: 'wood', tag: 'loft' }),
    block(5.2, -1.5, 1.2, 0.8, 2.6, { surface: 'wood', tag: 'trough', cam: false }),
    post(-5.2, 0.5, 0.5, 1.1, { surface: 'wood', tag: 'barrel', cam: false }), post(-5.2, 1.6, 0.5, 1.1, { surface: 'wood', tag: 'barrel', cam: false }),
    // Yard fence.
    invisible(-20, 0, 34, 20, 4, 35), invisible(-21, 0, 8, -20, 4, 35), invisible(20, 0, 8, 21, 4, 35), invisible(-21, 0, 8, -6.6, 4, 8.6), invisible(6.6, 0, 8, 21, 4, 8.6),
    block(12, 24, 2.4, 1.2, 1.4, { surface: 'grass', tag: 'hay', cam: false }), block(-13, 27, 2.6, 1.4, 1.6, { surface: 'grass', tag: 'hay', cam: false }),
    post(-14, 14, 0.8, 8, { surface: 'wood', tag: 'tree' }),
  ],
  marks: {
    start: [0, 0, 6.5, N], door: [0.9, 0, 7.2, S], inside: [0, 0, 4.5, N],
    bed: [-1.2, 0, -1.5, 0.4], donkey: [1.4, 0, 2.6, -2.6], puss: [2.2, 0, 0.8, -1.8],
    center: [0, 0, 0.5, S], m1: [0.2, 0, 1.6, N], m2: [-1.3, 0, 1.2, 2.4], m3: [1.5, 0, 1.0, -2.3],
    threshold: [0, 0, 11.5, E], yard: [0, 0, 20, S], y1: [9, 0, 16, S], y2: [6, 0, 29, W], y3: [-8, 0, 28, N], y4: [-9, 0, 17, E],
    nook: [0, 0, -6.8, N],
  },
  props: { doors: { kind: 'door', pos: [0, 0, 8.3], yaw: S, size: [BARN.door, BARN.doorH, 0.15], state: 1 } },
  emitters: [{ fx: 'dust_motes', pos: [0, 2.5, 2], size: 8 }, { fx: 'god_rays', pos: [0, 4, 5], size: 3 }],
  env: { interior: true, reverb: 'barn', outside: 'day', sun: { dir: [0.7, 0.57, 0.45], color: '#ffe0b0', intensity: 3.6, shadow: 0.9 }, ambient: { color: '#c0b4a4', intensity: 0.4 }, fog: { color: '#b8c8d0', density: 0.002, max: 0.6, sun: 0.2 }, vol: 0.8, rays: 0.2, grade: { warmth: -0.3 } },
  variants: {
    morning: {},
    storm: { lighting: 'storm', ambience: 'rain', env: { sun: { dir: [0.3, 0.6, 0.75], color: '#88c0d8' }, ambient: { color: '#68a0b8', ground: '#2c3c44' }, fog: { color: '#2e4a5a', density: 0.0035, max: 0.85 }, wet: 0.5, grade: { tint: [0.95, 1.02, 1.08] } }, emitters: [{ fx: 'rain', pos: [0, 0, 18], size: 20 }, { fx: 'drip', pos: [-2, 5, -2], size: 2 }] },
  },
  assets: ['assets/potion/barn.glb', 'assets/potion/nature.glb'],
  view: () => import('../view/barn.js'),
};
