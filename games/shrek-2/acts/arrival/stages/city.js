// SHARED STAGE. Other acts rely on these mark, prop and variant names and on this rough layout.
// Keep names and keep marks within about a metre (a few metres outdoors). North is -Z.
import { walls, block, post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
// The boulevard of Far Far Away runs north along Z (road x -7..7). City gate at z=120, palace approach at z=-120.
// Shops line both sides at |x|>12. A cross street at z=20.
export default { id: 'city', lighting: 'city', ambience: 'city', floor: 0, surface: 'stone', bounds: [-60, -5, -140, 60, 80, 140],
  solids: [block(-22, -55, 20, 14, 130), block(22, -55, 20, 14, 130), block(-22, 75, 20, 14, 90), block(22, 75, 20, 14, 90)],
  marks: { start: [0, 0, 115, N], gate: [0, 0, 120, N], mid: [0, 0, 40, N], crossing: [0, 0, 20, N], side_e: [40, 0, 20, W], side_w: [-40, 0, 20, E], upper: [0, 0, -50, N], end: [0, 0, -115, N],
    walk_e: [9.5, 0, 0, W], walk_w: [-9.5, 0, 0, E], cafe: [10, 0, -30, W], shop: [-10, 0, 50, E], a: [-4, 0, -10, S], b: [4, 0, -10, S] },
  variants: { day: {}, evening: { lighting: 'sunset' }, night: { lighting: 'city_night', ambience: 'city_night' } } };
