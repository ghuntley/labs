// SHARED STAGE. Other acts rely on these mark, prop and variant names and on this rough layout.
// Keep names and keep marks within about a metre (a few metres outdoors). North is -Z.
import { walls, block, post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
// Inside Shrek's house. Door in the south wall. Fireplace north, armchair, table east, bed west.
export default { id: 'swamp-house', lighting: 'cottage', ambience: 'cottage', floor: 0, surface: 'wood', bounds: [-7, -2, -6, 7, 6, 7],
  solids: [...walls(-6, -5, 6, 5, 4, { surface: 'wood', doors: [{ side: 's', at: 0, w: 2 }] }), block(0, -4.6, 3, 2, 0.8), block(3.5, 0, 1.6, 0.9, 2.4, { surface: 'wood' }), block(-4.5, -3, 2.4, 0.6, 2.8, { surface: 'wood' })],
  marks: { start: [0, 0, 4, N], door: [0, 0, 4.2, N], center: [0, 0, 0.5, N], armchair: [-1.8, 0, -2.6, 0.5], fire: [0, 0, -3.4, N], table: [2.2, 0, 0, E], fishbowl: [2.2, 0, 1.6, E], mail: [4.5, 0, 3, W], bed: [-3, 0, -2.5, W], couch: [-3.5, 0, 2, E], mirror: [0.5, 0, 2, W], a: [1.2, 0, 1.5, W], b: [-1.2, 0, 1.5, E] },
  props: { armchair: { kind: 'armchair', pos: [-1.8, 0, -2.6], yaw: 0.5, size: [1.2, 1.2, 1] }, fishbowl: { kind: 'fishbowl', pos: [3.2, 0.9, 0.8], size: [0.4, 0.4, 0.4] }, couch: { kind: 'couch', pos: [-3.5, 0, 2], yaw: E, size: [2.6, 1, 1] } },
  env: { interior: true }, variants: { day: {}, party: {}, night: { lighting: 'tavern' } } };
