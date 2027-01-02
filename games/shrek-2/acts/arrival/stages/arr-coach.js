// Inside the Fairy Godmother's carriage, built larger than life. Cabin x -2.4..2.4, z -2.9..2.9.
// The Godmother and Charming sit on the north bench facing south; Harold sits between two henchmen on the south bench.
// The serving window is in the east wall. In the `drive` variant the drive-through hatch stands outside it.
import { NORTH as N, SOUTH as S, WEST as W } from '../../../core/collide.js';

// Centres of the three menu panels behind the hatch.
export const MENU = [-1, 0, 1].map(i => [6.2, 2.3, i * 1.0]);
export const HATCH = [3.4, 0, 0];

export default { id: 'arr-coach',
  assets: ['assets/arrival/arr-coach.glb', 'assets/arrival/arr-sky.glb'], view: () => import('./arr-coach.view.js'),
  lighting: 'palace_night', ambience: 'carriage', floor: 0, surface: 'carpet', bounds: [-5, -2, -5, 8, 5, 5],
  solids: [],
  marks: { start: [0, 0, 2, N], harold: [0, 0, 2, N], hench1: [-1.3, 0, 2, N], hench2: [1.3, 0, 2, N], godmother: [0.8, 0, -2, S], charming: [-0.8, 0, -2, S], hatch: [4.1, 0, 0, W], mid: [0, 0, 0, S] },
  env: { interior: true, reverb: 'carriage', outside: 'moonlit', hdri: 'room', sun: { dir: [0.4, 0.8, 0.3], color: '#ffc8a8', intensity: 1.3, shadow: 0.4 },
    ambient: { color: '#c8a0b0', intensity: 0.45, ground: '#5a3a48' }, rim: { color: '#ffb0a0', intensity: 0.7 }, fill: { color: '#ffd8c8', intensity: 0.4 },
    fog: { color: '#2a2038', density: 0.002, max: 0.4 }, sky: { moonDir: [0.9, 0.2, -0.35], moonSize: 6, sun: false }, vol: 0.3 },
  variants: { fly: {}, drive: {} } };
