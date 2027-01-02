// An upstairs chamber of the palace where Shrek is cornered. Room x -6..6, z -6..6 at y=0.
// Door south. A tall leaded window in the north wall looks down across a court to a balcony 7 m below.
import { B, block, walls, N, S, E, W } from './util.js';

export const ROOM = { x: 6, z: 6, h: 5.5 };
export const WINDOW = { x: 0, w: 3, y0: 0.6, y1: 4.2 };
// The distant balcony seen through the window.
export const FAR = { x: 6, y: -7, z: -24 };

export default {
  id: 'pot-chamber', lighting: 'palace', ambience: 'palace', floor: 0, surface: 'wood', bounds: [-8, -2, -8, 8, 8, 10],
  surfaceAt: (x, z) => (Math.abs(x) < 3.5 && Math.abs(z) < 3.5 ? 'carpet' : 'wood'),
  solids: [
    ...walls(-6, -6, 6, 6, ROOM.h, { doors: [{ side: 's', at: -3, w: 2, h: 3.2 }, { side: 'n', at: WINDOW.x, w: WINDOW.w, h: WINDOW.y1 }] }),
    // The glazing stops bodies and the follow camera but lets shots see through.
    B(WINDOW.x - WINDOW.w / 2, 0, -6.3, WINDOW.x + WINDOW.w / 2, WINDOW.y0, -6, { tag: 'wall' }),
    B(WINDOW.x - WINDOW.w / 2, WINDOW.y0, -6.3, WINDOW.x + WINDOW.w / 2, WINDOW.y1, -6, { tag: 'window', surface: 'glass', shot: false }),
    ...walls(-4.4, 6.3, -1.6, 9, 3.6, { skip: ['n'] }),
    block(4.6, -3.6, 2.6, 0.7, 3.2, { surface: 'fabric', tag: 'bed', cam: false }),
    block(-5.5, -2, 0.8, 1, 2.2, { surface: 'wood', tag: 'vanity', cam: false }),
  ],
  marks: {
    start: [-3, 0, 5, N], outside: [-3, 0, 8.2, N], door: [-3, 0, 4.8, S], center: [0, 0, 0.5, N],
    window: [0.375, 0, -5.2, N], figure: [0.3, 0, -4.8, N], hover: [-1.8, 0.7, -3.6, 1.2],
    f1: [5, 0, 2.5, W], f2: [-5, 0, 1.5, E], f3: [2.5, 0, 5, N], f4: [-3.5, 0, -5, S],
    far1: [FAR.x + 0.6, FAR.y, FAR.z, W], far2: [FAR.x - 0.6, FAR.y, FAR.z, E], far3: [FAR.x - 2.4, FAR.y, FAR.z - 1, E], far4: [FAR.x - 3.2, FAR.y, FAR.z - 0.2, E],
  },
  props: { door: { kind: 'door', pos: [-3, 0, 6.15], yaw: N, size: [2, 3.2, 0.1], state: 1 } },
  emitters: [{ fx: 'dust_motes', pos: [0, 2.5, -2], size: 6 }],
  env: { interior: true, reverb: 'room', sun: { dir: [0.3, 0.6, -0.75], intensity: 3.2, shadow: 1, color: '#fff0dc' }, ambient: { color: '#c8c8e0', intensity: 0.6 }, fog: { color: '#8a90a8', density: 0.002 }, vol: 1.2, lamps: 1 },
  assets: ['assets/potion/chamber.glb', 'assets/potion/nature.glb'],
  view: () => import('../view/chamber.js'),
};
