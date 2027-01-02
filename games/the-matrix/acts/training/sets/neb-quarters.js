// SHARED SET. Other acts rely on these anchor, prop and variant names and on this layout.
// Every placeholder anchor, prop and variant keeps its name and position. See ../README.md.
import { room, N, S, E, W } from '../../../core/kit.js';
import { ship } from './ship.js';
import { DRESS } from './dress.js';

// Neo's bunk room (x -2..2, z -2..2) opening south onto a corridor running along X (z 2.2..4.2).
// Prop 'door': state 0 = open (default), 1 = closed. Non-solid.
export default {
  id: 'neb-quarters', look: 'real-world', ambience: 'ship', floor: 0, floorMat: 'metal', bounds: [-12, -2, -4, 12, 5, 6],
  colliders: [...room(-2, -2, 2, 2, 2.6, { mat: 'metal', gaps: [{ side: 's', at: 0.8, w: 1.1 }] }), ...room(-10, 2.2, 10, 4.2, 2.6, { mat: 'metal', gaps: [{ side: 'n', at: 0.8, w: 1.1 }] })],
  anchors: { start: [0.8, 0, 1, N], bed: [-1.3, 0, -0.5, S], bedside: [-0.3, 0, -0.3, W], chair: [1.3, 0, -1.3, -0.6], door: [0.8, 0, 1.6, N], outside: [0.8, 0, 3.2, N], hall_w: [-8, 0, 3.2, E], hall_e: [8, 0, 3.2, W], lurk: [3, 0, 3.4, W],
    bed_edge: [-0.95, 0, -0.4, E], shelf: [0.3, 0, -1.4, N], hall_mid: [-3, 0, 3.2, E] },
  props: { bed: { kind: 'bunk', pos: [-1.3, 0, -0.5], size: [1, 0.5, 2.1] }, door: { kind: 'door', pos: [0.8, 0, 2.1], size: [1.1, 2.2, 0.1], mat: 'metal' } },
  env: ship({ dress: DRESS['neb-quarters'], finish: { weather: 1.2, wear: 1.2, damp: 0.4 }, key: 0.068, ev: [-1.5, 2], ambient: { sky: '#68a0a8', ground: '#3a3832' }, grade: { balance: [0.94, 1.0, 1.08], warm: 0, teal: 0.5 } }), variants: { night: { env: { dim: 0.55, key: 0.058, fill: { key: 0.8, rim: 1.2, color: '#f4eae4', rimColor: '#98c4d8' } } } },
  assets: ['assets/training/neb-quarters.glb'], view: () => import('../view/neb-quarters.js'),
};
