// The island prison at night. North is -Z.
// A causeway runs north from the shore (z 60) over the water to the island yard (x -16..16, z -6..26).
// The great tower rises behind the yard. A guard hut stands west; a scaffold of crates and ledges
// climbs the tower's east flank to the roof hatch at y=9.
import { B, inv, post, block, N, S, E, W } from './geo.js';
import { fbm, smooth } from '../../../core/math.js';
import { rectOut } from './geo.js';

export const ISLE = { water: -4, tower: [0, -16, 9], roof: 9 };
export const CRATES = [[-6, 18, 1.6], [5, 14, 1.8], [-3, 8, 1.6], [7, 4, 1.5], [-9, 12, 1.4], [1, 21, 1.3]];
// Climbing ledges up the flank: [x, top, z, sx, sz]
export const LEDGES = [[12, 1.2, 2, 3, 3], [12.5, 2.6, -1.5, 3, 3], [12.5, 4.2, -5, 3, 3], [12, 6, -8.5, 3.5, 3], [11, 7.6, -12, 4, 3]];

export function terrain(x, z) {
  const isle = rectOut(x, z, -17, -30, 17, 27), shore = rectOut(x, z, -60, 58, 60, 120), way = rectOut(x, z, -2.5, 20, 2.5, 62);
  const d = Math.min(isle, shore);
  let y = d <= 0 ? 0 : -8 * smooth(d / 7) + (d > 0 ? (fbm(x / 6, z / 6, 2, 3) - 0.5) * 1.5 * smooth(d / 3) : 0);
  if (way <= 0) y = 0;
  return y;
}

export default {
  id: 'bal-isle', lighting: 'moonlit', ambience: 'wind', floor: 0, terrain, water: ISLE.water, fallY: -6, surface: 'stone', bounds: [-30, -12, -34, 30, 80, 80],
  surfaceAt: (x, z) => (z > 58 ? 'dirt' : 'stone'),
  solids: [
    post(0, -17, 9, 60, { tag: 'tower' }),
    // causeway rails and island edge
    B(-3, 0, 27, -2.5, 1, 58, { tag: 'rail', cam: false }), B(2.5, 0, 27, 3, 1, 58, { tag: 'rail', cam: false }),
    inv(-18, -2, 27, -2.5, 6, 28), inv(2.5, -2, 27, 18, 6, 28), inv(-18, -2, -31, -17, 6, 28), inv(17, -2, -31, 18, 6, 28), inv(-18, -2, -31, 18, 6, -30),
    inv(-30, -2, 78, 30, 8, 79), inv(-30, -2, 57, -2.5, 6, 58), inv(2.5, -2, 57, 30, 6, 58),
    // gate posts
    block(-4, 26, 2, 6, 2, { tag: 'gatepost' }), block(4, 26, 2, 6, 2, { tag: 'gatepost' }),
    // guard hut
    B(-16, 0, -4, -10, 4, 3, { tag: 'hut', surface: 'wood' }),
    ...CRATES.map(([x, z, s]) => block(x, z, s, s, s, { tag: 'crate', surface: 'wood' })),
    ...LEDGES.map(([x, y, z, sx, sz]) => block(x, z, sx, y, sz, { tag: 'ledge', climb: true })),
    // roof terrace with the hatch
    B(4, 0, -24, 14, ISLE.roof, -13.5, { tag: 'roof', climb: true }),
    post(-13, 20, 1, 2.5, { tag: 'well' }),
  ],
  marks: {
    start: [0, 0, 66, N], shore: [3, 0, 62, N], way: [0, 0, 42, N], gate: [0, 0, 24, N], yard: [0, 0, 12, N],
    hut: [-9, 0, -0.5, W], stash: [-12, 0, 4.2, N], foot: [12, 0, 5, N], roof: [10, ISLE.roof, -17, N], hatch: [11.5, ISLE.roof, -19.5, W],
    p1: [-8, 0, 16, E], p2: [8, 0, 18, W], p3: [2, 0, 4, S], p4: [-6, 0, 2, E], hide: [14, 0, 22, W],
  },
  props: { hatch: { kind: 'grate', pos: [11.5, ISLE.roof, -21], size: [2.4, 0.2, 2.4] } },
  emitters: [{ fx: 'torch', pos: [-4, 4, 27.2] }, { fx: 'torch', pos: [4, 4, 27.2] }, { fx: 'fog', pos: [0, -3, 40], size: [80, 4, 40] }],
  env: { reverb: 'outdoor', sun: { dir: [0.5, 0.5, -0.6] }, wind: [1.5, 0, 0.5] },
  view: () => import('../view/isle.js'),
};
