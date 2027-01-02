// SHARED STAGE. Other acts rely on these mark, prop and variant names and on this rough layout.
// Keep names and keep marks within about a metre (a few metres outdoors). North is -Z.
import { walls, block, post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
// The Poison Apple, x -9..9, z -7..7. Entrance in the south wall at x=0. Bar along the north side (z=-4). Piano west.
// A back room lies east (x 9.3..15, z -4..3) through a door at z=-1, with an outside window on its south wall.
export default { id: 'tavern', lighting: 'tavern', ambience: 'tavern', floor: 0, surface: 'wood', bounds: [-12, -2, -10, 20, 8, 14],
  solids: [...walls(-9, -7, 9, 7, 5, { surface: 'wood', doors: [{ side: 's', at: 0, w: 2 }, { side: 'e', at: -1, w: 1.6 }] }), ...walls(9.3, -4, 15, 3, 4, { surface: 'wood', skip: ['w'] }),
    block(0, -4, 10, 1.1, 0.9, { surface: 'wood' }), block(-7.8, 0, 1.4, 1.3, 2.4, { surface: 'wood' }), post(-4, 2.5, 0.8, 0.9, { surface: 'wood' }), post(4.5, 3, 0.8, 0.9, { surface: 'wood' }), post(5, -0.5, 0.7, 0.9, { surface: 'wood' }), block(12.5, -1, 1.6, 0.9, 1, { surface: 'wood' })],
  marks: { start: [0, 0, 6, N], door: [0, 0, 6.2, N], outside: [0, 0, 11, N], center: [0, 0, 1, N], bar1: [-2, 0, -3, N], bar2: [0, 0, -3, N], bar3: [2, 0, -3, N], bar4: [4, 0, -3, N], keeper: [0, 0, -5.3, S],
    piano: [-6.6, 0, 0, W], table1: [-4, 0, 3.8, N], table2: [4.5, 0, 4.3, N], table3: [5, 0, 0.7, N], table4: [-5.3, 0, 2.5, E], backdoor: [8.2, 0, -1, E],
    back1: [11, 0, -1, E], back2: [14, 0, -1.8, W], back3: [14, 0, 0, W], back_mid: [12, 0, 1, N], window_out: [12, 0, 4.2, N] },
  props: { backdoor: { kind: 'door', pos: [9.15, 0, -1], yaw: E, size: [1.6, 2.8, 0.1] } },
  env: { interior: true }, variants: { night: {}, day: {} } };
