// SHARED SET. Other acts rely on these anchor, prop and variant names and on this rough layout.
// Keep every anchor listed here within about a metre of its place, or update core consumers via the lead.
import { room, block, pillar, N, S, E, W } from '../../../core/kit.js';

// Hotel Lafayette, room 1313 (x -5..5, z -4..4). Tall curtained windows on the north wall (z = -4).
// Entry door on the south wall at x = -3. Side door to the operations room on the east wall at z = 1.
export default {
  id: 'lafayette', look: 'matrix-noir', ambience: 'storm', floor: 0, floorMat: 'wood', bounds: [-7, -2, -6, 7, 7, 6],
  colliders: room(-5, -4, 5, 4, 4.2, { gaps: [{ side: 's', at: -3, w: 1.3 }, { side: 'e', at: 1, w: 1.2 }] }).concat([{ min: [-4, 0, 4.3], max: [-2, 3, 4.5], clip: true }, { min: [5.3, 0, 0], max: [5.5, 3, 2], clip: true }]),
  anchors: { start: [-3, 0, 3.3, N], door: [-3, 0, 3.5, N], side_door: [4.4, 0, 1, W], window: [0, 0, -3.2, N], center: [0, 0, 0.5, N],
    chair_a: [-1.3, 0, -0.5, E], chair_b: [1.3, 0, -0.5, W], phone: [3.5, 0, -2.6, S], greet_a: [-1.5, 0, 1.5, 2.2], greet_b: [-0.8, 0, 0.8, -0.9],
    a: [-2, 0, 2, N], b: [0, 0, 2.5, N], c: [2, 0, 2, N], d: [3, 0, 0, W], e: [-3.5, 0, 0, E], f: [2.5, 0, -2.5, -0.8] },
  props: { chair_a: { kind: 'armchair', pos: [-1.3, 0, -0.5], yaw: E, size: [1, 1.1, 1] }, chair_b: { kind: 'armchair', pos: [1.3, 0, -0.5], yaw: W, size: [1, 1.1, 1] },
    sidetable: { kind: 'table', pos: [3.5, 0, -3.3], size: [0.7, 0.8, 0.5], solid: true }, phone: { kind: 'phone', pos: [3.5, 0.8, -3.3], size: [0.25, 0.15, 0.2] },
    curtains: { kind: 'curtains', pos: [0, 0, -3.9], size: [8, 4, 0.1] } },
  env: { interior: true },
  variants: { night: { look: 'matrix-noir', ambience: 'storm' }, day: { look: 'matrix-interior', ambience: 'room' }, bricked: { look: 'matrix-interior', ambience: 'room', env: { bricked: true } } },
};
