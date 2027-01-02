// Harold and Lillian's bedchamber, x -7..7, z -6..6. The bed stands on a dais to the east.
// Balcony doors in the north wall at x=-2 open onto a balcony (x -6..2, z -10..-6). Fireplace on the west wall.
import { walls, block, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
import { box } from '../lib/geo.js';

export default { id: 'arr-royal',
  assets: ['assets/arrival/arr-royal.glb'], view: () => import('./arr-royal.view.js'),
  lighting: 'palace_night', ambience: 'palace_night', floor: 0, surface: 'carpet', bounds: [-8, -2, -11, 8, 8, 7],
  surfaceAt: (x, z) => (z < -6.2 ? 'stone' : 'carpet'),
  solids: [...walls(-7, -6, 7, 6, 5.5, { doors: [{ side: 'n', at: -2, w: 3, h: 3.8 }] }), ...walls(-6, -10, 2, -6.3, 1.1, { skip: ['s'], ceiling: false }),
    box(2.5, 0, -3.5, 7, 0.3, 3.5, { surface: 'carpet' }), block(5.2, 0, 3.2, 0.7, 3, { y: 0.3, surface: 'fabric', cam: false }),
    block(-6.5, 0, 1, 1.5, 3.4), block(-3, 5.5, 2.4, 2.6, 0.9, { surface: 'wood' }), block(1.5, 5.5, 1.4, 1, 0.8, { surface: 'wood', cam: false })],
  marks: { start: [-2, 0, -4.5, S], pace1: [-3, 0, 1.5, E], pace2: [1, 0, -1.5, W], bedside: [1.8, 0, 0.5, E], lillian: [5.6, 1, 0.6, W], fire: [-5, 0, 0, W], trophy: [1.5, 0, 4.5, S],
    doors: [-2, 0, -5.2, N], balcony: [-2, 0, -8, S], rail: [-2, 0, -9.3, N], air: [-2, 0.5, -13, S], hover: [-2, 1.2, -11.5, S] },
  props: { doors: { kind: 'door', pos: [-2, 0, -6.15], size: [3, 3.8, 0.12], state: 1 } },
  emitters: [{ fx: 'fire', pos: [-6.2, 0.3, 0], size: 0.9 }],
  // No `interior` override: the last scene switches to moonlight on the balcony.
  env: { reverb: 'room', outside: 'moonlit', sky: { moonDir: [-0.3, 0.38, -0.88], moonSize: 8, sunDir: [0, -1, 0.01] }, fog: { density: 0.003, max: 0.5 } } };
