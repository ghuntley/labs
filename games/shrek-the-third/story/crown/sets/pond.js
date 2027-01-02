// The royal garden pond where King Harold is laid to rest. Pond to the north, path in from the south.
import { block, pillar, fence, N, S, E, W } from '../../../core/kit.js';
export const WATER = -0.35;
// Shoreline: water lies north of this z.
export const shore = x => -5 + (Math.abs(x) > 13 ? (Math.abs(x) - 13) * 0.6 + Math.sin(x * 0.4) * 0.6 : 0);
export const BLUFF = [34, 16, 30];
const edge = []; for (let x = -24; x < 24; x += 3) edge.push({ min: [x, -2, -40], max: [x + 3, 6, Math.max(shore(x), shore(x + 3)) - 0.3], clip: true });
export default {
  id: 'c-pond', look: 'overcast', ambience: 'pond', floor: 0, floorMat: 'stone', bounds: [-24, -5, -30, 24, 30, 40],
  colliders: [...fence(-20, -20, 20, 36), ...edge,
    pillar(-10, -1.5, 2.7, 6), block(14, 14, 1, 1.2, 16, { cam: false }), block(-14, 16, 1, 1.2, 14, { cam: false }),
    block(8, 22, 2, 0.9, 0.6, { cam: false }), block(-8, 26, 2, 0.9, 0.6, { cam: false })],
  marks: { start: [0, 0, 32, N], center: [0, 0, 12, N], shore: [0, 0, -3.8, N], fiona: [1.6, 0, -3.6, N], queen: [-1.5, 0, -3.9, N], statue: [-9, 0, 2.2, N],
    m1: [-5, 0, 20, E], m2: [5, 0, 13, W], m3: [-4, 0, 6, E], launch: [0, WATER, -6.2, N], choir: [6, WATER, -16, -0.3], secret: [-17, 0, 22, 0] },
  props: { bier: { kind: 'c-bier', pos: [0, WATER, -6.2], yaw: N, size: [1.2, 0.4, 1.2] } },
  env: { sun: { dir: [0.3, 0.8, -0.4] }, fog: { density: 0.006 }, dress: { theme: 'garden', density: 0.15, maxHeight: 1, skip: ['gnome', 'bucket', 'wateringcan', 'tools'], keepOut: [[-13, -5, 13, 9], [-3.5, 8, 3.5, 40]] } },
  emitters: [{ fx: 'falling_leaves', pos: [0, 6, 12], size: [30, 4, 30] }],
  assets: ['assets/crown/frogstatue.glb', 'assets/crown/fountain.glb', 'assets/crown/castle.glb'],
  cams: [[0, 3, 34, 0, 2, 0], [4, 2.5, 6, -6, 3, -6], [0, 8, -22, 0, 1, 2], [30, 19, 34, 0, 0, -5]],
};
