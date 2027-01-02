// The royal banquet hall, x -8..8, z -11..11. The table runs along Z (x -1.1..1.1, z -4..4, top 0.9).
// Great fireplace north behind Shrek. Tall windows south behind Harold. Entrance doors west, kitchen doors east.
import { walls, block, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
import { box } from '../lib/geo.js';

export const TOP = 0.9;
export default { id: 'arr-dining',
  assets: ['assets/arrival/arr-dining.glb'], view: () => import('./arr-dining.view.js'),
  lighting: 'palace_night', ambience: 'dining', floor: 0, surface: 'stone', bounds: [-12, -2, -12, 12, 12, 12],
  surfaceAt: (x, z) => (Math.abs(x) < 4 && Math.abs(z) < 7 ? 'carpet' : 'stone'),
  solids: [...walls(-8, -11, 8, 11, 10, { doors: [{ side: 'w', at: 0, w: 3.2, h: 4.5 }, { side: 'e', at: 0, w: 3.2, h: 4.5 }] }),
    ...walls(-12, -2.5, -8.3, 2.5, 5, { skip: ['e'] }), ...walls(8.3, -2.5, 12, 2.5, 5, { skip: ['w'] }),
    box(-1.1, 0, -4, 1.1, TOP, 4, { surface: 'wood', cam: false, tag: 'table' }),
    box(-3, 0, -11, 3, 4, -9.8, { tag: 'hearth' })],
  marks: { start: [0, 0, -4.55, S], shrek: [0, 0, -4.55, S], harold: [0, 0, 4.38, N], fiona: [-1.45, 0, -2, E], lillian: [1.42, 0, 2, W], donkey: [1.75, 0, 0, W],
    hall: [-11, 0, 0, E], door: [-7, 0, 0, E], kitchen: [11, 0, 0, W], kdoor: [7, 0, 0, W], top: [0, TOP, 0, S], waiter: [2.2, 0, -4.5, W], exit: [-4, 0, -1, W] },
  props: { doors: { kind: 'door', pos: [-8.15, 0, 0], yaw: E, size: [3.2, 4.5, 0.15] }, kdoors: { kind: 'door', pos: [8.15, 0, 0], yaw: W, size: [3.2, 4.5, 0.15] },
    feast: { kind: 'feast', pos: [0, TOP, 0], size: [2, 0.6, 7.5], visible: false } },
  emitters: [{ fx: 'fire', pos: [0, 0.3, -10.3], size: 1.4 }],
  env: { interior: true, reverb: 'hall', outside: 'dusk', sun: { dir: [0.3, 0.9, 0.3], intensity: 1.5, shadow: 0.5 }, ambient: { color: '#d8b090', intensity: 0.55 }, fog: { density: 0.004, max: 0.3 } } };
