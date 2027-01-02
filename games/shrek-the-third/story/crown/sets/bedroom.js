// The royal bedchamber. Bed against the north wall, balcony doors west, entrance east.
// Variants: (morning), night, king (Harold's sickroom).
import { block, pillar, room, N, S, E, W } from '../../../core/kit.js';

const shell = [
  ...room(-8, -7, 8, 7, 6.5, { gaps: [{ side: 'e', at: 2, w: 3, h: 4 }] }),
  // corridor stub outside the door
  ...room(8.3, 0, 14, 4, 5, { skip: 'w' }),
  { min: [13, 0, 0], max: [14, 5, 4], clip: true },
];
const furn = [
  block(0, -4.6, 3.5, 0.8, 3.7, { mat: 'carpet', cam: false }),
  block(-2.7, -6.4, 0.9, 0.8, 0.7, { mat: 'wood', cam: false }), block(2.7, -6.4, 0.9, 0.8, 0.7, { mat: 'wood', cam: false }),
  block(7.4, -3.5, 1, 1.2, 2, { mat: 'wood', cam: false }),
  block(-4.5, 6.4, 2.4, 3, 1, { mat: 'wood' }),
  block(4.5, 6.3, 3.4, 2.4, 1.2),
  pillar(3.6, 3.6, 0.6, 1, { cam: false }),
];
const kingFurn = [
  block(0, -3, 5, 0.3, 4.4, { mat: 'wood' }),
  block(0, -3.4, 2.3, 1.0, 1.7, { y: 0.3, mat: 'wood', cam: false }),
  block(7.4, -3.5, 1, 1.2, 2, { mat: 'wood', cam: false }),
  block(4.5, 6.3, 3.4, 2.4, 1.2),
];

export default {
  id: 'c-bedroom', look: 'palace', ambience: 'palace', floor: 0, floorMat: 'wood', bounds: [-9, -2, -8, 15, 10, 8],
  colliders: [...shell, ...furn],
  marks: {
    start: [0, 0, -1.5, S], center: [0, 0, 1.5, N],
    bedL: [-0.7, 0, -4.9, S], bedR: [0.7, 0, -4.9, S], bedFoot: [0, 0, -3.6, N], bedside: [-2.6, 0, -4.2, E], bedsideR: [2.6, 0, -4.2, W],
    door: [6.8, 0, 2, W], outside: [11.5, 0, 2, W], window: [-6.6, 0, -1, W], ledge: [-9.3, 0, -1, E],
    dresser: [6, 0, -3.5, E], wardrobe: [-4.5, 0, 5, S], hearth: [4.5, 0, 4.8, S], secret: [-7, 0, 6, 0],
  },
  props: { doors: { kind: 'c-none', pos: [8.1, 0, 2], yaw: W, size: [3, 4, 0.2] } },
  env: { interior: true, reverb: 0.25, sun: { dir: [-0.8, 0.45, 0.2], color: '#ffd8a0', intensity: 2.2 }, dress: { theme: 'palace', density: 0.3, skip: ['gifts'], keepOut: [[0, 1, 5]] } },
  assets: ['assets/crown/royalbed.glb', 'assets/crown/bombe.glb'],
  cams: [[5, 3, 5, -1, 1.5, -4], [-6, 2.5, -2, 6, 1.5, 2], [3, 2.2, 0, 0, 1.2, -4.5]],
  variants: {
    night: { look: 'candlelit', ambience: 'room', env: { sun: { dir: [-0.8, 0.5, 0.2], color: '#8098ff', intensity: 0.4 }, ambient: 0.65, exposure: 1.25 } },
    king: { look: 'candlelit', ambience: 'room', replaceColliders: true, colliders: [...shell, ...kingFurn], env: { sun: { dir: [-0.8, 0.5, 0.2], color: '#8098ff', intensity: 0.25 }, ambient: { intensity: 0.55, color: '#6070a0' }, exposure: 1.25 },
      marks: { start: [6.5, 0, 2, W], center: [0, 0, 1, N], harold: [0, 1.08, -3.35, S], kneel: [0, 0.3, -1.9, N], queen: [-1.9, 0.3, -3.2, 1.3], fiona: [1.9, 0.3, -2.6, -1.9], donkey: [3.6, 0, -0.6, -2.2], puss: [3.0, 0, 1.2, -2.6], secret: [-7, 0, -6, 0] },
      cams: [[4, 2.6, 3, 0, 1.2, -3.4], [0.6, 1.7, -1.6, 0, 1.3, -3.4], [10, 2, 2, 0, 1.5, -2]] },
  },
};
