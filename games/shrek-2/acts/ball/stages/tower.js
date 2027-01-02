// High rooms in the palace. The floor is y=0; the red carpet lies 22 m below to the north.
// King's study x -5..5, z 8..18. A gallery x -2..2, z -2..8. The window room x -5..5, z -10..-2
// with a tall arched window in its north wall (sill y=0.95).
import { B, inv, walls, block, post, N, S, E, W } from './geo.js';

export const TOWER = { drop: -22, sill: 0.95 };

export default {
  id: 'bal-tower', lighting: 'palace_night', ambience: 'palace_night', floor: 0, surface: 'stone', bounds: [-7, -2, -12, 7, 8, 20],
  surfaceAt: (x, z) => (z > 8 || (Math.abs(x) < 1 && z > -2) ? 'carpet' : 'wood'),
  solids: [
    ...walls(-5, 8, 5, 18, 5, { doors: [{ side: 'n', at: 0, w: 2, h: 3.2 }] }),
    ...walls(-2, -1.7, 2, 7.7, 4.5, { skip: ['n', 's'] }),
    ...walls(-5, -10, 5, -2, 5.5, { t: 0.3, skip: ['n'], doors: [{ side: 's', at: 0, w: 2, h: 3.2 }] }),
    B(-5.3, 0, -10.8, -1.5, 5.5, -10, { tag: 'wall' }), B(1.5, 0, -10.8, 5.3, 5.5, -10, { tag: 'wall' }),
    B(-1.5, 0, -10.8, 1.5, TOWER.sill, -10, { tag: 'sill' }), B(-1.5, 4.2, -10.8, 1.5, 5.5, -10, { tag: 'wall' }), inv(-1.5, 0, -11, 1.5, 5, -10.8),
    // study furniture
    block(0, 14.5, 3, 0.85, 1.4, { surface: 'wood', tag: 'desk', cam: false }), B(-5, 0, 11, -4.2, 3.5, 15, { tag: 'hearth' }), B(4.4, 0, 10, 5, 3.6, 16, { surface: 'wood', tag: 'books' }),
    // gallery plinths and window-room pieces
    post(-1.6, 3, 0.3, 1.1, { tag: 'plinth', cam: false }), post(1.6, 5.5, 0.3, 1.1, { tag: 'plinth', cam: false }),
    block(3.8, -8.6, 1.6, 0.6, 1.2, { surface: 'wood', tag: 'chest', cam: false }), block(-4, -4, 1.2, 0.9, 2, { surface: 'wood', tag: 'settle', cam: false }),
  ],
  marks: {
    start: [0, 0, 16, N], desk: [0, 0, 16, N], desk_top: [0, 0.85, 14.6, N], study_door: [0, 0, 9, N], hearth: [-3.4, 0, 13, W], portrait: [1.2, 0, 1, E],
    gallery: [0, 0, 3, N], door: [0, 0, -1, N], room: [0, 0, -4, N], window: [0.5, 0, -9.2, N], beside: [-0.8, 0, -9, N], sill: [-0.9, TOWER.sill, -10.3, S],
    below: [0, TOWER.drop, -40, S],
  },
  props: { door: { kind: 'door', pos: [0, 0, -1.85], size: [2, 3.2, 0.12], state: 0 } },
  emitters: [{ fx: 'fire', pos: [-4.5, 0.3, 13], size: 0.9 }, { fx: 'dust_motes', pos: [0, 2.5, -6], size: [8, 3, 6] }],
  env: { interior: true, reverb: 'room' },
  view: () => import('../view/tower.js'),
};
