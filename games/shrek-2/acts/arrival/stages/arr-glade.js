// Honeymoon countryside in three connected places, south to north:
//   forge glade around (0,60), daisy meadow z 30..-30, mob grove around (0,-60) with the snare tree at (0,-68).
import { block, post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
import { fbm, smooth, rng } from '../../../core/math.js';
import { rectOut } from '../lib/geo.js';

export function terrain(x, z) {
  const o = Math.min(Math.hypot(x, z - 60) - 11, rectOut(x, z, -22, -30, 22, 30), Math.hypot(x, z + 60) - 13, rectOut(x, z, -5, -60, 5, 60));
  const roll = 0.8 * smooth((30 - Math.abs(z)) / 12) * (fbm(x / 20, z / 20, 2, 3) - 0.3);
  return Math.max(0, roll) + (o > 0 ? smooth(o / 30) * (3 + 12 * fbm(x / 45, z / 45, 3, 17)) : 0);
}
export const TREES = (() => {
  const r = rng(240), out = [[0, -70, 1.3]];
  for (let i = 0; i < 2000 && out.length < 110; i++) {
    const x = r.range(-60, 60), z = r.range(-100, 95), rad = r.range(0.4, 0.9);
    if (Math.hypot(x, z - 60) < 12 || rectOut(x, z, -30, -32, 30, 32) === 0 || Math.hypot(x, z + 60) < 14 || (Math.abs(x) < 7 && Math.abs(z) < 60)) continue;
    if (out.some(t => Math.hypot(t[0] - x, t[1] - z) < 6)) continue;
    out.push([+x.toFixed(1), +z.toFixed(1), +rad.toFixed(2)]);
  }
  return out;
})();
const m = (x, z, yaw) => [x, terrain(x, z), z, yaw];

export default { id: 'arr-glade',
  assets: ['assets/arrival/arr-glade.glb', 'assets/arrival/wilds.glb'], view: () => import('./arr-glade.view.js'),
  lighting: 'day', ambience: 'meadow', floor: 0, terrain, surface: 'grass', bounds: [-40, -5, -85, 40, 40, 80],
  surfaceAt: (x, z) => (Math.hypot(x, z - 60) < 8 ? 'dirt' : 'grass'),
  solids: [...TREES.filter(t => Math.abs(t[0]) < 42 && t[1] > -87 && t[1] < 82).map(([x, z, r]) => post(x, z, r, 10, { y: terrain(x, z) - 1, surface: 'wood', tag: 'tree' })),
    post(0, 55, 1.5, 2.5, { tag: 'forge' }), block(0, 59, 1.2, 0.9, 0.6, { surface: 'metal', cam: false, tag: 'anvil' }), block(7, 57, 1.6, 1, 1, { surface: 'wood', cam: false, tag: 'bench' })],
  marks: { start: m(0, 66, N), anvil: m(0, 60.2, N), smith: m(-1.4, 59, E), smith2: m(1.4, 59, W), smith3: m(-2.4, 56, E), smith4: m(2.4, 56, W), watch: m(3.5, 63, -2.4), bench: m(7, 58.4, N),
    meadow: m(0, 26, N), m1: m(-8, 12, N), m2: m(8, 0, N), m3: m(-6, -14, N), m4: m(0, -30, N),
    grove: m(0, -54, N), snare: m(0, -62, N), hang: [0, 3.2, -64, S], mob1: m(-9, -58, E), mob2: m(9, -58, W), mob3: m(-6, -68, 0.6), mob4: m(6, -68, -0.6), mob5: m(0, -48, N) },
  emitters: [{ fx: 'fire', pos: [0, 0.6, 56.5], size: 0.6 }, { fx: 'smoke', pos: [0, 3, 55] }, { fx: 'pollen', pos: [0, 2, 0], size: [40, 4, 50] }],
  env: { sun: { dir: [0.5, 0.7, 0.4] }, wind: [0.8, 0, 0.2], reverb: 'outdoor' } };
