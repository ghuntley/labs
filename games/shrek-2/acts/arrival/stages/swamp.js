// SHARED STAGE. Other acts rely on these mark, prop and variant names and on this rough layout.
// Keep names and keep marks within about a metre (a few metres outdoors). North is -Z.
import { walls, block, post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
// Shrek's swamp. The house (a hollow stump) stands north, its door at (0,0,-8) facing south.
// The path in comes from the south. Mud pool to the east, outhouse to the west.
export default { id: 'swamp', lighting: 'swamp', ambience: 'swamp', floor: 0, surface: 'mud', bounds: [-40, -5, -40, 40, 40, 40],
  solids: [post(0, -14, 6, 8, { surface: 'wood' }), block(-12, -6, 2, 3, 2, { surface: 'wood' })],
  marks: { start: [0, 0, 20, N], path: [0, 0, 12, N], door: [0, 0, -7, S], yard: [0, 0, 0, S], sign: [4, 0, 14, S], herald: [0, 0, 4, N], band1: [-3, 0, 7, N], band2: [3, 0, 7, N], band3: [-1, 0, 8, N], band4: [1, 0, 8, N],
    carriage: [10, 0, 8, -2.4], mudpool: [16, 0, -6, W], outhouse: [-12, 0, -4, S], a: [-4, 0, 2, E], b: [4, 0, 2, W] },
  props: { door: { kind: 'door', pos: [0, 0, -8], size: [1.8, 2.8, 0.2] }, sign: { kind: 'sign', pos: [4, 0, 15], size: [1.5, 2, 0.2] } },
  variants: { day: {}, night: { lighting: 'moonlit', ambience: 'swamp_night' } } };
