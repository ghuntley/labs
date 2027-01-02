// The Fairy Godmother's show-stopping dream stage: a round checkered floor in a starry void.
import { NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';

const ring = []; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; ring.push({ box: [Math.sin(a) * 11.5, 3, Math.cos(a) * 11.5, 3.4, 6, 1], yaw: a, hidden: true }); }
export default { id: 'arr-show',
  assets: ['assets/arrival/arr-show.glb'], view: () => import('./arr-show.view.js'),
  lighting: 'magic', ambience: 'magic', floor: 0, surface: 'tile', bounds: [-14, -5, -14, 14, 20, 14],
  solids: ring,
  marks: { start: [0, 0, 3, N], center: [0, 0, 0, S], hover: [0, 1.6, -4, S], mirror: [-6, 0, -3, 1.1], coach: [6, 0, -3, -1.1], kyle: [4, 0, -1, -1.2], a: [-4, 0, 2, E], b: [4, 0, 3, W], c: [0, 0, -6, S], d: [-3, 0, 6, N] },
  emitters: [{ fx: 'stage_lights', pos: [0, 10, 0], size: [16, 10, 16] }, { fx: 'sparkles', pos: [0, 3, 0], size: [18, 6, 18] }],
  env: { interior: true, reverb: 'magic', sky: false, fog: { color: '#2a1440', density: 0.006, max: 0.5 }, sun: { dir: [0.3, 0.9, 0.5], color: '#ffd8f0', intensity: 2.2, shadow: 0.8 } } };
