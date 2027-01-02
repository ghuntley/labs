// A sandy cove. The sea lies north; the shoreline is near z=-8, water at y=-0.6.
import { post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
import { fbm, smooth } from '../../../core/math.js';

export const SEA = -0.6;
export const shore = x => -8 + 2.5 * Math.sin(x / 14);
export function terrain(x, z) {
  const d = z - shore(x);
  let y = d < 8 ? SEA + d * 0.075 : 0;
  if (d < 0) y = Math.max(-6, SEA + d * 0.12);
  const o = Math.max(0, Math.abs(x) - 26, z - 22);
  if (o > 0) y += smooth(o / 20) * (4 + 8 * fbm(x / 25, z / 25, 3, 6)) * smooth((d + 30) / 30);
  return y;
}
export const ROCKS = [[-14, -6, 2.2], [-17, -2, 1.6], [15, -9, 2.6], [18, -4, 1.8], [-10, 12, 1.4], [12, 10, 1.7], [-22, -14, 4], [24, -16, 5]];

export default { id: 'arr-beach',
  assets: ['assets/arrival/arr-beach.glb'], view: () => import('./arr-beach.view.js'),
  lighting: 'beach', ambience: 'beach', floor: 0, terrain, water: SEA, surface: 'sand', bounds: [-28, -10, -16, 28, 40, 24],
  surfaceAt: (x, z) => (terrain(x, z) < SEA ? 'water' : 'sand'),
  solids: ROCKS.map(([x, z, r]) => post(x, z, r, r * 1.2 + 3, { y: terrain(x, z) - 3, tag: 'rock' })),
  marks: { start: [0, 0, 10, N], blanket: [0, terrain(0, -1), -1, N], a: [-1, terrain(-1, -1), -1, E], b: [1, terrain(1, -1), -1, W], surf: [0, terrain(0, -6), -6, N],
    throw: [3, terrain(3, -5), -5, N], air: [6, SEA, -40, S], dune: [-8, 0, 8, E] },
  emitters: [{ fx: 'sea_spray', pos: [0, 0, -10], size: [40, 2, 4] }],
  env: { sun: { dir: [0.4, 0.8, 0.3] }, wind: [0.8, 0, 0.5], reverb: 'outdoor' },
  variants: { day: {}, moon: { lighting: 'moonlit', ambience: 'beach', emitters: [{ fx: 'fireflies', pos: [0, 2, 4], size: [20, 3, 12] }], env: { sun: { dir: [0, 0.3, -1] }, sky: { moonDir: [0, 0.16, -1], moonSize: 11 }, fog: { density: 0.002 } } } } };
