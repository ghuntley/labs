// SHARED SET. Other acts rely on these anchor, prop and variant names and on this rough layout.
// Keep every anchor listed here within about a metre of its place, or update core consumers via the lead.
import { room, block, pillar, N, S, E, W } from '../../../core/kit.js';

// Hotel Lafayette, room 1313 (x -5..5, z -4..4, ceiling 4.2). Tall curtained windows on the north wall (z = -4).
// Entry door on the south wall at x = -3. Side door to the operations room on the east wall at z = 1.
// chair_a (west, facing east) is Morpheus's chair in act 1; chair_b is Neo's.
//
// Variants:
//   '' and 'night'  storm outside, doors open onto the corridor (south) and the operations room (east).
//   'day', 'bricked'  room 1313 only. Both doorways stay open but are blocked just outside, as in the original layout.
//
// Prop state: `curtains` 0 = drawn back, 1 = closed. `door` and `sidedoor` 0 = shut, 1 = open.
// `mirror` 0 = cracked, 1 = healed. `table1313` is the small pedestal table between the chairs.

const H = 4.2;
const main = [
  ...room(-5, -4, 5, 4, H, { gaps: [{ side: 's', at: -3, w: 1.3, h: 2.7 }, { side: 'e', at: 1, w: 1.2, h: 2.6 }] }),
  block(-4.7, -0.5, 0.6, 1.5, 2.4, { mat: 'stone', id: 'fireplace' }),
  pillar(0, -1.05, 0.28, 0.7, { mat: 'wood', cam: false }),
  block(1.6, 3.7, 1.8, 0.9, 0.5, { mat: 'wood', cam: false }),
];
const closed = [{ min: [-4, 0, 4.3], max: [-2, 3, 4.5], clip: true }, { min: [5.3, 0, 0], max: [5.5, 3, 2], clip: true }];

// Corridor x -9..7, z 4.2..6.8. Stairwell landing x -13..-9, z 3..8. Operations room x 5.2..13.2, z -4..4.
const wings = [
  ...room(-9, 4.2, 7, 6.8, 3.4, { skip: 'nw' }),
  { min: [-9, 0, 4], max: [-5, 3.4, 4.2], mat: 'plaster' }, { min: [5, 0, 4], max: [7, 3.4, 4.2], mat: 'plaster' },
  ...room(-13, 3, -9, 8, 6, { skip: 'e' }),
  { min: [-9.1, 0, 3], max: [-8.9, 6, 4.2], mat: 'plaster' }, { min: [-9.1, 0, 6.8], max: [-8.9, 6, 8], mat: 'plaster' },
  { min: [-9.1, 3.4, 4.2], max: [-8.9, 6, 6.8], mat: 'plaster' },
  { min: [-13, 0, 3], max: [-10.6, 3, 8], clip: true }, { min: [-10.6, 0, 3], max: [-9, 3, 4.2], clip: true }, { min: [-10.6, 0, 6.8], max: [-9, 3, 8], clip: true },
  ...room(5.2, -4, 13.2, 4, H, { skip: 'w' }),
  block(8.2, -3.4, 3.6, 0.8, 0.9, { mat: 'wood', tag: 'cover' }),
  block(12.6, -1.6, 0.9, 0.8, 3, { mat: 'wood', tag: 'cover' }),
  block(8.6, 3.4, 3.2, 0.8, 0.9, { mat: 'wood', tag: 'cover' }),
  block(11.6, 3.5, 1.2, 1.6, 0.7, { mat: 'metal' }),
];

const anchors = { start: [-3, 0, 3.3, N], door: [-3, 0, 3.5, N], side_door: [4.4, 0, 1, W], window: [0, 0, -3.2, N], center: [0, 0, 0.5, N],
  chair_a: [-1.3, 0, -0.5, E], chair_b: [1.3, 0, -0.5, W], phone: [3.5, 0, -2.6, S], greet_a: [-1.5, 0, 1.5, 2.2], greet_b: [-0.8, 0, 0.8, -0.9],
  a: [-2, 0, 2, N], b: [0, 0, 2.5, N], c: [2, 0, 2, N], d: [3, 0, 0, W], e: [-3.5, 0, 0, E], f: [2.5, 0, -2.5, -0.8],
  fireplace: [-3.8, 0, -0.5, W], sideboard: [1.6, 0, 3, S],
  stairs: [-9.8, 0, 5.5, E], hall: [-6, 0, 5.5, E], hall_door: [-3.4, 0, 5.4, N], hall_door2: [-2.3, 0, 5.1, -2.2], hall_end: [6, 0, 5.5, W],
  ops_in: [6.1, 0, 1, E], ops_chair: [9.6, 0, 0.4, W], ops_beside: [9.7, 0, -0.6, S], ops_beside2: [9.5, 0, 1.5, N], ops_front: [7.6, 0, 0.2, E],
  ops_apoc: [7.6, 0, -2.5, N], ops_cypher: [9.2, 0, -2.5, N], ops_switch: [11.7, 0, -1.6, E], ops_vitals: [8.6, 0, 2.5, S], ops_mirror: [11.2, 0, 1.7, W],
};
const props = { chair_a: { kind: 'armchair', pos: [-1.3, 0, -0.5], yaw: E, size: [1, 1.1, 1] }, chair_b: { kind: 'armchair', pos: [1.3, 0, -0.5], yaw: W, size: [1, 1.1, 1] },
  sidetable: { kind: 'table', pos: [3.5, 0, -3.3], size: [0.7, 0.8, 0.5], solid: true }, phone: { kind: 'phone', pos: [3.5, 0.8, -3.3], size: [0.25, 0.15, 0.2] },
  curtains: { kind: 'curtains', pos: [0, 0, -3.9], size: [8, 4, 0.1] },
  table1313: { kind: 'table', pos: [0, 0, -1.05], size: [0.56, 0.7, 0.56] },
  water: { kind: 'glass', pos: [0.08, 0.7, -0.98], size: [0.07, 0.12, 0.07], mat: 'glass' },
  door: { kind: 'door', pos: [-3, 0, 4.1], yaw: N, size: [1.3, 2.7, 0.08], state: 1 },
  sidedoor: { kind: 'door', pos: [5.1, 0, 1], yaw: W, size: [1.2, 2.6, 0.08], state: 1 },
  opschair: { kind: 'chair', pos: [9.6, 0, 0.4], yaw: W, size: [0.7, 1.1, 0.8] },
  mirror: { kind: 'mirror', pos: [11.7, 0, 1.7], yaw: -1.95, size: [1.1, 2.2, 0.1], mat: 'glass' },
};

export default {
  id: 'lafayette', look: 'matrix-noir', ambience: 'storm', floor: 0, floorMat: 'wood', bounds: [-14, -2, -6, 15, 8, 10],
  colliders: [...main, ...wings], anchors, props,
  emitters: [{ fx: 'dust_motes', pos: [0, 2, -1], size: [8, 3, 5] }],
  env: { interior: true, reverb: 'room' },
  variants: {
    night: { look: 'matrix-noir', ambience: 'storm' },
    day: { look: 'matrix-interior', ambience: 'room', bounds: [-7, -2, -6, 7, 7, 6], colliders: closed },
    bricked: { look: 'matrix-interior', ambience: 'room', bounds: [-7, -2, -6, 7, 7, 6], colliders: closed, env: { bricked: true } },
  },
};
