// Inside the onion carriage, built a little larger than life. The bench faces south (+Z); the rear window is north.
import { SOUTH as S } from '../../../core/collide.js';

export default { id: 'arr-cabin',
  assets: ['assets/arrival/arr-cabin.glb', 'assets/arrival/kingdom.glb'], view: () => import('./arr-cabin.view.js'),
  lighting: 'day', ambience: 'carriage', floor: 0, surface: 'wood', bounds: [-3, -2, -3, 3, 5, 4],
  solids: [],
  // Looking from the south, Fiona sits screen left (-x), Shrek screen right (+x), Donkey between and behind.
  marks: { start: [0.95, 0, -0.9, S], shrek: [0.95, 0, -0.9, S], fiona: [-0.95, 0, -0.9, S], donkey: [0, 0, -1.9, S] },
  env: { interior: false, sun: { dir: [0.4, 0.7, 0.6], shadow: 0.5 }, ambient: { intensity: 0.65 }, fill: 0.4, reverb: 'carriage' } };
