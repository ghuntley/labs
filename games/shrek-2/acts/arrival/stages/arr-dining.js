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
    box(-3.2, 0, -11, 3.2, 4, -9.8, { tag: 'hearth' }),
    ...[-1, 1].flatMap(s => [box(s * 5.6 - 0.55, 0, -10.65, s * 5.6 + 0.55, 2.5, -9.55, { cam: false }), box(s * 3.15 - 0.9, 0, 10.2, s * 3.15 + 0.9, 6, 11, { cam: false }), box(s * 3.15 - 0.4, 0, 9.3, s * 3.15 + 0.4, 2, 10.2, { cam: false }), box(Math.min(s * 7, s * 8), 0, -9, Math.max(s * 7, s * 8), 2.5, -3.2, { cam: false }), box(Math.min(s * 7, s * 8), 0, 3.2, Math.max(s * 7, s * 8), 2.5, 9, { cam: false })])],
  marks: { start: [0, 0, -4.55, S], shrek: [0, 0, -4.55, S], harold: [0, 0, 4.38, N], fiona: [-1.45, 0, -2, E], lillian: [1.42, 0, 2, W], donkey: [1.75, 0, 0, W],
    hall: [-11, 0, 0, E], door: [-7, 0, 0, E], kitchen: [11, 0, 0, W], kdoor: [7, 0, 0, W], top: [0, TOP, 0, S], waiter: [2.2, 0, -4.5, W], exit: [-4, 0, -1, W] },
  props: { doors: { kind: 'door', pos: [-8.15, 0, 0], yaw: E, size: [3.2, 4.5, 0.15] }, kdoors: { kind: 'door', pos: [8.15, 0, 0], yaw: W, size: [3.2, 4.5, 0.15] },
    feast: { kind: 'feast', pos: [0, TOP, 0], size: [2, 0.6, 7.5], visible: false } },
  emitters: [{ fx: 'fire', pos: [0, 0.3, -10.4], size: 1.2 }],
  env: { interior: true, reverb: 'hall', outside: 'night', sky: { top: '#0c1638', mid: '#1c2c60', horizon: '#4a5a98', clouds: 0.2, stars: 0.6, moon: 0 },
    sun: { dir: [0.35, 0.85, 0.4], color: '#ffd0a8', intensity: 1.7, shadow: 0.6 }, ambient: { color: '#b8a4a8', intensity: 0.4, ground: '#5e4034' },
    rim: { color: '#ffc090', intensity: 0.7 }, fill: { color: '#ffe0c8', intensity: 0.26 }, fog: { density: 0.004, max: 0.3 }, vol: 0.3,
    grade: { target: 54, chroma: 0.68, shade: [1.03, 0.99, 0.99], high: [1.07, 1.0, 0.93] } } };
