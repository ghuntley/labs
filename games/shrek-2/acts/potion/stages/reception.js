// Waiting room inside the cottage. Front door south, Jerome's round desk north, staff door east.
import { walls, block, post, B, N, S, E, W } from './util.js';

export const ROOM = { x: 5.5, z0: -5, z1: 6, h: 5 };
export const DESK = [0, -1.7, 2.8, 1.1, 0.9]; // x, z, width, depth, height
export const STEP = 0.28; // Jerome's hidden step behind the desk
const { x: X, z0, z1 } = ROOM;

export default {
  id: 'pot-reception', lighting: 'cottage', ambience: 'cottage', floor: 0, surface: 'tile', bounds: [-8, -2, -7, 10, 7, 10],
  solids: [
    ...walls(-X, z0, X, z1, ROOM.h, { doors: [{ side: 's', at: 0, w: 1.8, h: 2.6 }, { side: 'e', at: -1, w: 1.8, h: 2.6 }] }),
    ...walls(-1.5, z1 + 0.3, 1.5, z1 + 2.5, 3, { skip: ['n'] }), ...walls(X + 0.3, -2.2, X + 3, 0.2, 3, { skip: ['w'] }),
    block(DESK[0], DESK[1], DESK[2], DESK[4], DESK[3], { surface: 'wood', tag: 'desk', cam: false }),
    B(-0.85, 0, -2.95, 0.85, STEP, -2.2, { surface: 'wood', tag: 'step', cam: false }),
    ...[-1, 1].map(s => block(s * 1.07, -2.6, 0.45, 0.9, 0.8, { surface: 'wood', tag: 'desk', cam: false })),
    B(-2.6, 0, z0, 2.6, 1.0, z0 + 0.5, { surface: 'wood', tag: 'cabinet' }),
    B(-X, 0, -3, -X + 0.8, 1.0, 3.6, { surface: 'wood', tag: 'chairs', cam: false }),
    B(X - 0.8, 0, 1, X, 1.0, 4.6, { surface: 'wood', tag: 'chairs', cam: false }),
    B(-4.4, 0, z1 - 0.8, -1.8, 1.0, z1, { surface: 'wood', tag: 'chairs', cam: false }),
    B(1.8, 0, z1 - 0.8, 4.4, 1.0, z1, { surface: 'wood', tag: 'chairs', cam: false }),
    post(-X + 0.7, z0 + 0.7, 0.45, 1.6, { surface: 'grass', tag: 'plant', cam: false }),
    post(X - 0.7, z0 + 0.7, 0.45, 1.6, { surface: 'grass', tag: 'plant', cam: false }),
    block(-2.9, 1.6, 1.1, 0.5, 0.7, { surface: 'wood', tag: 'lowtable', cam: false }),
  ],
  marks: {
    start: [0, 0, 4.4, N], outside: [0, 0, z1 + 1.7, N], desk: [0, 0, -0.4, N], jerome: [0, STEP, -2.9, S],
    donkey: [-2.1, 0, -0.6, 2.3], puss: [1.9, 0, -0.8, -2.3], side: [X - 0.8, 0, -1, E], beyond: [X + 2.2, 0, -1, E],
    magazines: [-2.9, 0, 2.7, N], portrait: [-X + 1.4, 0, -1.5, W],
  },
  props: {
    front: { kind: 'door', pos: [0, 0, z1 + 0.15], yaw: N, size: [1.8, 2.6, 0.1], state: 0 },
    staff: { kind: 'door', pos: [X + 0.15, 0, -1], yaw: W, size: [1.8, 2.6, 0.1], state: 0 },
    intercom: { kind: 'intercom', pos: [-0.58, 0.9, -1.98], yaw: 0.9, size: [0.3, 0.4, 0.3], state: 0 },
  },
  emitters: [{ fx: 'dust_motes', pos: [0, 2.4, 0], size: 6 }],
  env: {
    interior: true, reverb: 'cottage', hdri: 'room', outside: 'day',
    sun: { dir: [-0.4, 0.85, 0.45], color: '#ffe4c4', intensity: 2.2, shadow: 0.75, soft: 2.4 }, ambient: { color: '#c4c0d4', intensity: 0.4, ground: '#7a6058' },
    grade: { target: 80, contrast: 1.14, vignette: 0.42 }, fog: { color: '#4a4448', density: 0.004 }, rim: { color: '#ffd8c0', intensity: 0.5 }, fill: { color: '#fff0e4', intensity: 0.26 }, vol: 0.15, haze: 0.4,
  },
  assets: ['assets/potion/reception.glb'],
  view: () => import('../view/reception.js'),
};
