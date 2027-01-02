// The Muffin Man's bakery on Drury Lane. North is -Z.
// Lane and front garden z 6..34. Shop x -6..6, z -4..6 with the front door at (0,6).
// Behind it the great bakehouse x -14..14, z -30..-4.3, 16 m tall: mixing vat in the middle,
// the giant oven in the north wall, stores along both sides.
import { B, inv, walls, post, block, N, S, E, W } from './geo.js';

export const BAKE = { vat: [0, -15, 3.2, 1.6], oven: [0, -30], tray: [0, -23] };

export default {
  id: 'bal-bakery', lighting: 'night', ambience: 'bakery', floor: 0, surface: 'wood', bounds: [-16, -2, -32, 16, 30, 36],
  surfaceAt: (x, z) => (z > 6 ? (Math.abs(x) < 1.5 ? 'dirt' : 'grass') : z < -4 ? 'stone' : 'wood'),
  solids: [
    ...walls(-6, -4, 6, 6, 4.5, { surface: 'wood', doors: [{ side: 's', at: 0, w: 2.2, h: 3 }, { side: 'n', at: 0, w: 3.4, h: 3.6 }] }),
    ...walls(-14, -30, 14, -4.3, 16, { t: 0.5, doors: [{ side: 's', at: 0, w: 3.4, h: 3.6 }] }),
    // shop counter and shelves
    block(-3.6, 0.5, 1, 1, 5, { surface: 'wood', tag: 'counter', cam: false }), B(5.3, 0, -3.5, 6, 3, 5, { surface: 'wood', tag: 'shelf' }), B(-6, 0, -3.5, -5.4, 3, 5, { surface: 'wood', tag: 'shelf' }),
    // bakehouse
    post(0, -15, 3.2, 1.6, { surface: 'wood', tag: 'vat', cam: false }),
    B(-9, 0, -30, 9, 12, -27, { tag: 'oven' }),
    B(-14, 0, -24, -12.6, 5, -8, { surface: 'wood', tag: 'racks' }), B(12.6, 0, -24, 14, 5, -8, { surface: 'wood', tag: 'racks' }),
    block(8, -9, 4, 1, 1.6, { surface: 'wood', tag: 'bench', cam: false }), block(-8, -9, 4, 1, 1.6, { surface: 'wood', tag: 'bench', cam: false }),
    post(10.5, -25.5, 1, 1.6, { surface: 'metal', tag: 'bellows', cam: false }),
    // garden
    inv(-12, -1, 6, -11, 6, 36), inv(11, -1, 6, 12, 6, 36), inv(-12, -1, 34, 12, 6, 35), inv(-12, -1, 5.5, -6, 6, 6.3), inv(6, -1, 5.5, 12, 6, 6.3),
    post(-3, 20, 0.15, 3, { tag: 'signpost', cam: false }),
  ],
  marks: {
    start: [0, 0, 28, N], lane: [0, 0, 20, N], step: [0, 0, 7.6, N], doorway: [0, 0, 5, S], shop: [0, 0, 1, N], counter: [-3.6, 1, 0.5, E],
    hall: [0, 0, -7, N], vat: [0, 0, -10.8, N], vat_e: [4.2, 0, -15, W], vat_w: [-4.2, 0, -15, E], perch: [-7, 1, -9, E],
    flour: [-11.5, 0, -12, W], butter: [-11.5, 0, -20, W], spice: [11.5, 0, -13, E], sugar: [11.5, 0, -20, E], sweets: [8, 0, -10.6, S],
    tray: [0, 0, -21.5, N], oven: [0, 0, -25.5, N], bellows: [10.5, 0, -23.6, N],
  },
  props: {
    door: { kind: 'door', pos: [0, 0, 6.15], size: [2.2, 3, 0.12], state: 0 },
    dough: { kind: 'dough', pos: [0, 1.3, -15], size: [5.6, 0.6, 5.6], state: 0 },
    spoon: { kind: 'bigspoon', pos: [0, 1.2, -15], size: [0.4, 6, 0.4], state: 0 },
    tray: { kind: 'tray', pos: [0, 0, -24], size: [10, 0.4, 5], state: 0 },
    oven: { kind: 'ovendoor', pos: [0, 0, -26.9], size: [12, 8, 0.4], state: 0 },
  },
  emitters: [{ fx: 'fireflies', pos: [0, 1.5, 20], size: 16 }, { fx: 'heat_haze', pos: [0, 4, -26], size: 8 }, { fx: 'dust_motes', pos: [0, 5, -16], size: [20, 8, 20] }],
  env: { interior: false, reverb: 'hall' },
  view: () => import('../view/bakery.js'),
};
