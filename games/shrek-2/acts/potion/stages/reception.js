// Waiting room inside the cottage. Front door south, Jerome's round desk north, staff door east.
import { walls, block, post, B, N, S, E, W } from './util.js';

export const ROOM = { x: 5, z: 4.5, h: 3.6 };
export const DESK = [0, -1.7, 2.6, 1.1, 0.9]; // x, z, width, depth, height

export default {
  id: 'pot-reception', lighting: 'cottage', ambience: 'cottage', floor: 0, surface: 'tile', bounds: [-8, -2, -7, 10, 6, 8],
  solids: [
    ...walls(-5, -4.5, 5, 4.5, ROOM.h, { doors: [{ side: 's', at: 0, w: 1.8, h: 2.6 }, { side: 'e', at: -1, w: 1.8, h: 2.6 }] }),
    ...walls(-1.5, 4.8, 1.5, 7, 3, { skip: ['n'] }), ...walls(5.3, -2.2, 8, 0.2, 3, { skip: ['w'] }),
    block(DESK[0], DESK[1], DESK[2], DESK[4], DESK[3], { surface: 'wood', tag: 'desk', cam: false }),
    B(-2.6, 0, -4.5, 2.6, 1.1, -4.0, { surface: 'wood', tag: 'cabinet' }),
    B(-5, 0, -2.5, -4.2, 0.9, 2.5, { surface: 'wood', tag: 'chairs', cam: false }),
    B(4.2, 0, 1, 5, 0.9, 3.8, { surface: 'wood', tag: 'chairs', cam: false }),
    post(-4.3, -3.8, 0.45, 1.6, { surface: 'grass', tag: 'plant', cam: false }),
    block(-2.8, 1.2, 1, 0.5, 0.7, { surface: 'wood', tag: 'lowtable', cam: false }),
  ],
  marks: {
    start: [0, 0, 3.4, N], outside: [0, 0, 6.2, N], desk: [0, 0, -0.4, N], jerome: [0, 0, -2.9, S],
    donkey: [-2.1, 0, -0.6, 2.3], puss: [1.9, 0, -0.8, -2.3], side: [4.2, 0, -1, E], beyond: [7.2, 0, -1, E],
    magazines: [-2.8, 0, 2.3, N], portrait: [-3.6, 0, -1.5, W],
  },
  props: {
    front: { kind: 'door', pos: [0, 0, 4.65], yaw: N, size: [1.8, 2.6, 0.1], state: 0 },
    staff: { kind: 'door', pos: [5.15, 0, -1], yaw: W, size: [1.8, 2.6, 0.1], state: 0 },
    intercom: { kind: 'intercom', pos: [0.8, 0.9, -1.8], yaw: 2.6, size: [0.3, 0.4, 0.3], state: 0 },
  },
  emitters: [{ fx: 'dust_motes', pos: [0, 2, 0], size: 6 }],
  env: { interior: true, reverb: 'cottage', hdri: 'room', sun: { dir: [-0.4, 0.8, 0.5], color: '#fff0f0', intensity: 1.4, shadow: 0.6 }, ambient: { color: '#d8d0e8', intensity: 0.42, ground: '#806878' }, grade: { target: 60 }, fog: { color: '#504858', density: 0.004 }, rim: { color: '#ffd8f0', intensity: 0.4 }, vol: 0.2 },
  assets: ['assets/potion/reception.glb'],
  view: () => import('../view/reception.js'),
};
