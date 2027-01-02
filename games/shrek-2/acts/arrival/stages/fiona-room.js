// SHARED STAGE. Other acts rely on these mark, prop and variant names and on this rough layout.
// Keep names and keep marks within about a metre (a few metres outdoors). North is -Z.
import { walls, block, post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
// Fiona's bedroom, x -6..6, z -5..5. Door in the west wall at z=2. Balcony doors in the north wall at x=0 open onto a balcony (z -8..-5).
// Canopy bed east, fireplace and mantel on the south wall, wardrobe north-west, vanity south-east.
export default { id: 'fiona-room', lighting: 'palace', ambience: 'palace', floor: 0, surface: 'carpet', bounds: [-8, -2, -10, 8, 7, 7],
  solids: [...walls(-6, -5, 6, 5, 5, { doors: [{ side: 'w', at: 2, w: 1.8 }, { side: 'n', at: 0, w: 2.6, h: 3.4 }] }), ...walls(-3, -8, 3, -5.3, 1.1, { skip: ['s'], ceiling: false }),
    block(4.3, -1.5, 3, 0.7, 2.6, { surface: 'fabric' }), block(-1, 4.6, 3, 1.4, 0.8), block(-4.5, -4.5, 2.4, 3, 0.9, { surface: 'wood' }), block(4, 4.5, 1.8, 0.9, 0.8, { surface: 'wood' })],
  marks: { start: [-5, 0, 2, E], door: [-5.2, 0, 2, E], center: [0, 0, 0, N], balcony: [0, 0, -6.8, N], balcony_in: [0, 0, -4, S], window: [0, 0, -4.4, N], bed: [2.4, 0, -1.5, E], bed_l: [4.3, 0.7, -2.1, W], bed_r: [4.3, 0.7, -0.9, W],
    mantel: [-1, 0, 3.6, S], wardrobe: [-4.5, 0, -3.5, N], vanity: [4, 0, 3.6, S], chest: [2, 0, -4, N], a: [-1.5, 0, 0.5, E], b: [1, 0, 0.5, W], hover: [0, 1, -2, S] },
  props: { door: { kind: 'door', pos: [-6.1, 0, 2], yaw: E, size: [1.8, 2.8, 0.1] }, balcony_doors: { kind: 'door', pos: [0, 0, -5.1], size: [2.6, 3.4, 0.1] }, diary: { kind: 'book', pos: [2, 0.8, -4.6], size: [0.3, 0.06, 0.22] } },
  env: { interior: true }, variants: { day: {}, evening: { lighting: 'palace_night', ambience: 'palace_night' }, night: { lighting: 'bedroom_night', ambience: 'palace_night' }, morning: { lighting: 'palace' } } };
