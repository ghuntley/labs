// Built-in stages for tests and look development.
import { block, post, NORTH, SOUTH, WEST } from './collide.js';
export default {
  empty: { id: 'empty', lighting: 'neutral', bounds: [-50, -10, -50, 50, 50, 50], floor: 0, surface: 'grass', marks: { start: [0, 0, 0, 0], center: [0, 0, 0, 0] } },
  meadow: { id: 'meadow', lighting: 'day', ambience: 'meadow', bounds: [-40, -5, -40, 40, 40, 40], floor: 0, surface: 'grass',
    solids: [block(8, 6, 2, 1.5, 2), block(-8, 8, 3, 1, 3, { surface: 'wood' }), post(0, 16, 0.8, 6, { surface: 'wood' })],
    marks: { start: [0, 0, -6, SOUTH], a: [4, 0, 5, NORTH], b: [-4, 0, 5, NORTH], c: [0, 0, 9, NORTH], d: [9, 0, -4, WEST], center: [0, 0, 0, SOUTH] } },
};
