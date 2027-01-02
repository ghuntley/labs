// The dark forest road to the Poisoned Apple. The road winds north from z = 120 to the inn at z = -20.
import { block, pillar, fence, N, S, E, W } from '../../../core/kit.js';
import { fbm2, smooth } from '../../../core/math.js';
export const roadX = z => (z < 0 ? 3.5 : 3.5 + Math.sin(z * 0.045) * 14 * smooth(z / 30));
export const ROAD = Array.from({ length: 15 }, (_, i) => { const z = 130 - i * 10; return [roadX(z), 0, z]; });
export const height = (x, z) => { const d = Math.abs(x - roadX(z)), near = Math.hypot(x, z + 20); const k = smooth((d - 6) / 20) * smooth((near - 14) / 16); return k * (3 + fbm2(x * 0.03, z * 0.03, 3, 8) * 8) + (z < -40 ? (-40 - z) * 0.4 : 0); };
export default {
  id: 'c-woods', look: 'forest-night', ambience: 'forest_night', floor: 0, floorMat: 'dirt', bounds: [-40, -5, -30, 40, 40, 140],
  colliders: [...fence(-30, -18, 30, 135), block(-3, -21, 10, 6, 7), pillar(3.5, -20, 3.5, 8)],
  marks: { start: [roadX(125), 0, 125, N], center: [3.5, 0, 0, N], door: [3.5, 0, -14.5, N], hitch: [10, 0, -10, W], secret: [-12, 0, -8, 0] },
  env: { sun: { dir: [-0.4, 0.6, 0.5], intensity: 1.7 }, fog: { density: 0.01 }, exposure: 1.8, rim: 1.2, dress: { theme: 'tavern', density: 0.15, bounds: [-16, -18, 18, 0], maxHeight: 1.3, decals: ['dirt', 'puddle', 'ruts'], wallDecals: false, keepOut: [[0, -15, 7, 0]] } },
  emitters: [{ fx: 'fireflies', pos: [0, 2, -5], size: [30, 4, 20] }, { fx: 'chimney', pos: [-5.3, 12, -23] }],
  assets: ['assets/crown/appleinn.glb'],
  cams: [[12, 5, 8, 0, 5, -20], [roadX(100), 4, 100, roadX(70), 3, 70], [3.5, 2.5, -4, 3.5, 3, -18]],
};
