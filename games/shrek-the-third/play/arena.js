// The tournament glade used by the live modes and extra challenges.
import { scatter, fence, ring } from '../core/kit.js';
import { kitCollider, kitProp } from '../world/sizes.js';

export const TREES = scatter(70, [-70, -70, 70, 70], { seed: 11, gap: 5, avoid: [[0, 0, 27]] });
export const BUSHES = scatter(50, [-40, -40, 40, 40], { seed: 5, gap: 3, avoid: [[0, 0, 21]] });
export const POSTS = ring(0, 0, 22.5, 16);
export const TENTS = [[-27, 14, 2], [27, 14, -2], [-28, -12, 1.2], [28, -12, -1.2]];
export const COVER = [[7, 6, 'haybale'], [-8, 5, 'cart'], [-6, -8, 'haybale'], [8, -7, 'rocks']];
const spots = Object.fromEntries(ring(0, 0, 13, 8).map((m, i) => ['s' + i, m]));
export default {
  id: 'p-glade', look: 'golden', ambience: 'garden', bounds: [-30, -5, -30, 30, 40, 30], floor: 0, floorMat: 'grass',
  colliders: [...fence(-21, -21, 21, 21), ...COVER.map(([x, z, k]) => kitCollider(k, [x, 0, z])).filter(Boolean)],
  marks: { start: [0, 0, -6, 0], center: [0, 0, 0, 0], ...spots },
  props: Object.fromEntries([[11, 0], [-11, 1], [0, 11], [3, -11], [10, -3]].map(([x, z], i) => ['c' + i, kitProp(i % 2 ? 'barrel' : 'crate', [x, 0, z], { solid: true, breakable: true, coins: 3 })])),
  emitters: [{ fx: 'pollen', pos: [0, 2, 0], size: [40, 5, 40] }, { fx: 'butterflies', pos: [0, 1.5, 0], size: [30, 3, 30] }],
  env: { sun: { dir: [0.6, 0.55, 0.4] } }, kit: ['oak', 'pine', 'birch', 'bush', 'flowers', 'tent', 'banner', 'fence', 'haybale', 'cart', 'rocks', 'castle_far', 'torch_wall', 'brazier'],
  variants: { dusk: { look: 'dusk', ambience: 'crowd' }, day: { look: 'day' }, night: { look: 'night', ambience: 'night' } },
  view: () => import('./arena.view.js'),
};
