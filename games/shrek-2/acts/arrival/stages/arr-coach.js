// Inside the Fairy Godmother's carriage, built larger than life. Cabin x -2.2..2.2, z -2.6..2.6.
// The Godmother and Charming sit on the north bench facing south; Harold sits between two henchmen on the south bench.
// The serving window is in the east wall. In the `drive` variant the drive-through hatch stands outside it.
import { NORTH as N, SOUTH as S, WEST as W } from '../../../core/collide.js';

export default { id: 'arr-coach', lighting: 'palace_night', ambience: 'carriage', floor: 0, surface: 'carpet', bounds: [-5, -2, -5, 6, 5, 5],
  solids: [],
  marks: { start: [0, 0, 2, N], harold: [0, 0, 2, N], hench1: [-1.35, 0, 2, N], hench2: [1.35, 0, 2, N], godmother: [0.8, 0, -2, S], charming: [-0.8, 0, -2, S], hatch: [3.6, 0, 0, W], mid: [0, 0, 0, S] },
  env: { interior: true, reverb: 'carriage' },
  variants: { fly: {}, drive: {} } };
