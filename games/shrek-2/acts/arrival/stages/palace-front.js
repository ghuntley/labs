// SHARED STAGE. Other acts rely on these mark, prop and variant names and on this rough layout.
// Keep names and keep marks within about a metre (a few metres outdoors). North is -Z.
import { walls, block, post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
// Front of the palace. The doors are north at (0,3,-30) atop wide steps (z -26..-18). Red carpet runs south to the carriage stop at z=20.
// Crowds stand either side of the carpet (|x|>5).
export default { id: 'palace-front', lighting: 'city', ambience: 'crowd', floor: 0, surface: 'stone', bounds: [-60, -5, -40, 60, 80, 60],
  solids: [{ min: [-60, 0, -40], max: [60, 30, -32] }, { min: [-14, 0, -32], max: [14, 3, -26] }, { ramp: [0, 0, -22, 16, 3, 8], yaw: N }],
  marks: { start: [0, 0, 24, N], carriage: [0, 0, 28, E], carpet: [0, 0, 18, N], meet: [0, 0, 0, N], meet_n: [0, 0, -2, S], steps: [0, 0, -16, N], landing: [0, 3, -28, S], doors: [0, 3, -31, S],
    king: [-0.8, 3, -28, S], queen: [0.8, 3, -28, S], guard1: [-5, 0, -17, S], guard2: [5, 0, -17, S], herald: [4, 3, -28, S], crowd_e: [8, 0, 5, W], crowd_w: [-8, 0, 5, E], side: [20, 0, 10, W], a: [-2, 0, 8, N], b: [2, 0, 8, N] },
  variants: { day: {}, quiet: { ambience: 'city' }, gala: { lighting: 'dusk', ambience: 'redcarpet' }, night: { lighting: 'city_night', ambience: 'city_night' }, storm: { lighting: 'storm', ambience: 'storm' } } };
