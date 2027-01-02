// The Fairy Godmother's study. Door south, brewing alcove behind curtains north, gothic bookshelves west,
// a writing desk in the middle and tall windows east.
import { B, block, post, walls, N, S, E, W } from './util.js';

export const ROOM = { x: 8, z: 8, h: 8 };
export const ALCOVE = { x: 4.5, z0: -14, z1: -8 };
export const CAULDRON = [0, -11.2, 1.3];
export const DESK = [-3, -1.5, 1.2, 2.6]; // x, z, depth (x), length (z)

export default {
  id: 'pot-study', lighting: 'magic', ambience: 'magic', floor: 0, surface: 'tile', bounds: [-10, -2, -16, 10, 10, 12],
  solids: [
    ...walls(-8, -8, 8, 8, ROOM.h, { doors: [{ side: 's', at: 3, w: 2.2, h: 3.2 }, { side: 'n', at: 0, w: 9, h: 6.5 }] }),
    ...walls(-4.5, -14, 4.5, -8.3, 7, { skip: ['s'] }),
    ...walls(1.6, 8.3, 4.4, 11, 3.6, { skip: ['n'] }),
    B(-8, 0, -8, -7.2, 7, 8, { surface: 'wood', tag: 'shelf' }),
    B(-4.5, 0, -14, 4.5, 6, -13.3, { surface: 'wood', tag: 'shelf' }),
    B(-4.5, 0, -13.3, -3.9, 6, -9, { surface: 'wood', tag: 'shelf' }), B(3.9, 0, -13.3, 4.5, 6, -9, { surface: 'wood', tag: 'shelf' }),
    post(CAULDRON[0], CAULDRON[1], CAULDRON[2], 1.3, { surface: 'metal', tag: 'cauldron', cam: false }),
    block(DESK[0], DESK[1], DESK[2], 0.95, DESK[3], { surface: 'wood', tag: 'desk', cam: false }),
    block(7.0, -4.2, 1, 1, 2.8, { surface: 'fabric', tag: 'sofa', cam: false }),
    ...[[-1.5, 7.2], [-0.2, 6.6], [-5.4, 6.2], [5.4, -6.2]].map(([x, z]) => post(x, z, 0.5, 1.2, { surface: 'fabric', tag: 'chair', cam: false })),
    block(7.1, 3.0, 0.7, 1, 1.2, { surface: 'metal', tag: 'cabinet', cam: false }),
    B(-7.4, 0, 7.4, -1.6, 1.6, 8, { surface: 'wood', tag: 'cabinet', cam: false }),
    ...[-1, 1].map(s => block(s * 6.6, -7.6, 1.6, 1, 0.6, { surface: 'wood', tag: 'cabinet', cam: false })),
    post(DESK[0] - 1.25, DESK[1], 0.4, 1.2, { surface: 'fabric', tag: 'chair', cam: false }),
  ],
  marks: {
    start: [3, 0, 6.8, N], outside: [3, 0, 10, N], door: [3, 0, 6.5, S],
    peek: [1.2, 0, -5.5, N], brewer: [0, 1.0, -9.2, N], hover: [0.5, 1.1, -6.6, S],
    guest: [0.5, 0, -3.2, N], guest_d: [2.4, 0, -2.4, N], guest_p: [-0.8, 0, -2.6, N],
    shelves: [-6.2, 2.6, -2, E], shelves2: [-6.2, 3.6, 3, E], shelves3: [-6.2, 1.8, -5.5, E],
    reader: [-1.6, 0, -1.5, W], center: [2, 0, 1.5, N], face: [-3.6, 0.5, 2.2, 0.5], face_s: [-2.5, 0, 4.1, N + 0.5],
    waiter: [3, 0, 5.6, N],
  },
  props: {
    door: { kind: 'door', pos: [3, 0, 8.15], yaw: N, size: [2.2, 3.2, 0.1], state: 0 },
    curtains: { kind: 'curtains', pos: [0, 0, -8.1], yaw: S, size: [9, 6.5, 0.3], state: 1 },
    brew: { kind: 'brew', pos: [0, 1.54, -11.2], size: [2.4, 0.1, 2.4], state: 0 },
  },
  emitters: [{ fx: 'cauldron', pos: [0, 1.56, -11.2], size: 0.8, color: '#ff50c8', light: false }, { fx: 'sparkles', pos: [0, 3, -11], size: 4, color: '#ff90e0' }],
  env: {
    interior: true, reverb: 'magic', hdri: 'palace', outside: 'day',
    sun: { dir: [0.75, 0.7, 0.25], color: '#ffe0cc', intensity: 2.0, shadow: 0.7, soft: 2.6 }, ambient: { color: '#c8b0b8', intensity: 0.36, ground: '#6a4c50' },
    fog: { color: '#4a3438', density: 0.006, start: 6 }, rim: { color: '#ffc8c0', intensity: 0.55 }, fill: { color: '#ffe8e0', intensity: 0.26 }, bounce: { color: '#c89890', intensity: 0.22 },
    grade: { target: 74, contrast: 1.12, vignette: 0.4, bloom: 0.08, threshold: 1.1, chroma: 0.45 }, vol: 0.5, haze: 0.5, glow: 1,
  },
  assets: ['assets/potion/study.glb'],
  view: () => import('../view/study.js'),
};
