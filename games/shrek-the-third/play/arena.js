// The tournament glade used by the live modes and extra challenges.
import { scatter, ring, pillar } from '../core/kit.js';
import { smooth, fbm2 } from '../core/math.js';
import { kitCollider, kitProp } from '../world/sizes.js';

export const EDGE = 22.5;   // radius of the fence
// A gap in the woods to the north frames the castle.
const vista = (x, z) => z < 0 && Math.abs(x) < 10 - z * 0.35;
const lanes = [[[0, -20], [0, -90]], [[0, 20], [0, 90]], [[-20, 0], [-90, 0]], [[20, 0], [90, 0]]].map(pts => ({ pts, w: 4 }));
export const LANES = lanes.map(l => l.pts);
export const ground = (x, z) => {
  const d = Math.hypot(x, z); if (d < 38) return 0;
  const open = vista(x, z) ? 0.35 : 1;
  return smooth((d - 38) / 70) * (14 + 16 * fbm2(x * 0.012, z * 0.012, 3, 4)) * open;
};
export const TREES = scatter(150, [-110, -110, 110, 110], { seed: 11, gap: 6, avoid: [[0, 0, 36]], paths: lanes, ok: (x, z) => !vista(x, z) && Math.hypot(x, z) < 115, size: [0.9, 1.5] });
export const BUSHES = scatter(70, [-45, -45, 45, 45], { seed: 5, gap: 3, avoid: [[0, 0, 27]], paths: lanes });
export const POSTS = ring(0, 0, EDGE, 16, { from: Math.PI / 16 });
const around = (a, r) => [Math.sin(a) * r, Math.cos(a) * r, a + Math.PI];
export const TENTS = [0.5, 1.1, 2.05, 2.65, 3.65, 4.2, 5.2, 5.8].map(a => around(a, 31));
export const COVER = [[7, 6, 'haybale', 'round'], [-8, 5, 'cart', 'hay'], [-6, -8, 'haybale', 'square'], [8, -7, 'boulder', 'mossy']];
const spots = Object.fromEntries(ring(0, 0, 13, 8).map((m, i) => ['s' + i, m]));
// Invisible wall just inside the fence.
const wall = Array.from({ length: 40 }, (_, i) => { const a = i / 40 * Math.PI * 2; return pillar(Math.sin(a) * 23.2, Math.cos(a) * 23.2, 2.2, 12, { clip: true }); });

export default {
  id: 'p-glade', look: 'golden', ambience: 'garden', bounds: [-30, -5, -30, 30, 40, 30], floor: 0, floorMat: 'grass',
  colliders: [...wall, ...COVER.map(([x, z, k]) => kitCollider(k, [x, 0, z], k === 'boulder' ? { scale: 0.7, mat: 'stone' } : {})).filter(Boolean)],
  marks: { start: [0, 0, -6, 0], center: [0, 0, 0, 0], ...spots },
  props: Object.fromEntries([[11, 0], [-11, 1], [0, 11], [3, -11], [10, -3]].map(([x, z], i) => ['c' + i, kitProp(i % 2 ? 'barrel' : 'crate', [x, 0, z], { solid: true, breakable: true, coins: 3 })])),
  emitters: [{ fx: 'pollen', pos: [0, 2, 0], size: [40, 5, 40] }, { fx: 'butterflies', pos: [0, 1.5, 0], size: [30, 3, 30] }],
  env: { sun: { el: 24, az: 50 } },
  kit: ['oak', 'pine', 'birch', 'apple_tree', 'bush', 'flowers', 'fern', 'tent', 'banner', 'flag', 'fence', 'haybale', 'cart', 'boulder', 'rocks', 'castle_far', 'brazier', 'stall', 'weapon_rack', 'dummy', 'target', 'bench', 'wagon', 'c_crates', 'c_kegs', 'c_sacks', 'c_straw', 'c_produce', 'balloons', 'crate', 'barrel'],
  variants: { title: { look: 'golden', emitters: [{ fx: 'pollen', pos: [0, 2, -8], size: [30, 4, 10] }], env: { sun: { el: 20, az: 55 } } }, dusk: { look: 'dusk', ambience: 'crowd', env: { sun: { el: 12, az: -70 } } }, day: { look: 'day', env: { sun: { el: 40, az: 40 } } }, night: { look: 'night', ambience: 'night' } },
  view: () => import('./arena.view.js'),
};
