// Behind Charming's theatre: a cluttered prop store (south), a corridor, the star's dressing room (north)
// and, off to the east, the machinery space beneath the stage.
import { Layout, room, N, S, E, W, yaw } from './layout.js';
const L = new Layout();
export const STORE = [-13, 14, 13, 52];
export const HALL = [-2.5, 0, 2.5, 14];
export const ROOM = [-8, -14, 8, 0];
export const UNDER = [40, -8, 60, 8];
export const LIFT = [50, 0];

L.cols.push(...room(...STORE, 7, { gaps: [{ side: 'n', at: 0, w: 5, h: 4.5 }] }));
L.cols.push(...room(...HALL, 5, { skip: 'ns' }));
L.cols.push(...room(...ROOM, 6, { gaps: [{ side: 's', at: 0, w: 3, h: 3.6 }] }));
L.slab(-1.5, 0, -0.2, 1.5, 3.6, 0.2, { id: 'door', mat: 'wood', off: true });
L.cols.push(...room(...UNDER, 5));

// cover in the prop store
const cover = (kind, x, z, a, w, h, d, o = {}) => L.put(kind, x, z, a, { w, h, d, mat: 'wood' }, o);
cover('crates', -6, 44, 0.2, 3, 2.6, 2); cover('costrack', 5, 42, 0.1, 2.6, 2, 1); cover('crates', 8, 33, -0.3, 3, 2.6, 2);
cover('flats', -7, 34, 0.4, 4, 3.5, 1); cover('crates', 0, 30, 0, 3.4, 2.6, 2.2); cover('costrack', -8, 24, 1.4, 2.6, 2, 1);
cover('flats', 7, 22, -0.3, 4, 3.5, 1); cover('crates', -2, 20, 0.1, 2.4, 2.6, 1.8);
for (const [x, z] of [[-11.5, 48], [11.5, 47], [11.5, 38], [-11.8, 29], [-11.5, 16.5], [11.5, 16.5]]) L.put('clutter', x, z, x + z, { r: 1.1, h: 1.2, mat: 'wood' });
for (const [x, z] of [[11.8, 27], [-12, 39], [3, 50.5]]) L.put('mannequin', x, z, yaw(x, z, 0, 33), { r: 0.4, h: 1.8, mat: 'wood', cam: false });
L.put('bench', 11.5, 22, W, { w: 3, h: 0.9, d: 1, mat: 'wood' });
for (const [x, z] of [[-4, 39], [4, 27], [4, 37], [-4, 26]]) L.put('pillar', x, z, 0, { r: 0.35, h: 7, mat: 'wood' });
L.put('serpent', -11.5, 20, 1.57, { w: 3.6, h: 2, d: 1, mat: 'wood' });
cover('shelf', 12.5, 30, W, 4, 3, 0.8); cover('shelf', -12.5, 44, E, 4, 3, 0.8); cover('shelf', -7, 14.6, 0, 4, 3, 0.8); cover('shelf', 7, 14.6, 0, 4, 3, 0.8);

// dressing room
export const VK = 1.35; // the vanity is built to a star's ego
L.put('vanity', 0, -13.2, 0, { w: 5, h: 4, d: 1.3, mat: 'wood' });
L.put('throne', 0, -11.4, N, { r: 0.45, h: 1.8, mat: 'wood', cam: false });
L.put('chaise', -6.6, -7, E, { w: 2.4, h: 1, d: 1, mat: 'wood' });
L.put('costrack', 7.2, -9, W, { w: 2.4, h: 1.9, d: 0.8, mat: 'wood' });
L.put('wardrobe', -6, -13.4, 0, { w: 2.4, h: 3, d: 1, mat: 'wood' });
L.put('flowers', 6.8, -13, 0, { r: 0.6, h: 1.5, cam: false }); L.put('flowers', -7, -2, 0, { r: 0.6, h: 1.5, cam: false });
L.put('screen', 6.5, -3, -0.8, { w: 2.4, h: 2.2, d: 0.4, mat: 'wood' });
L.put('gifts', 4.4, -13.2, 0.3, { w: 1.2, h: 1, d: 1, mat: 'wood' });

// under the stage
L.slab(LIFT[0] - 1.6, 0, LIFT[1] - 1.6, LIFT[0] + 1.6, 0.4, LIFT[1] + 1.6, { mat: 'wood' });
for (const x of [43, 47, 53, 57]) for (const z of [-5.5, 5.5]) L.put('post', x, z, 0, { r: 0.25, h: 5, mat: 'wood', cam: false });
L.put('capstan', 44.5, 0, 0, { r: 0.7, h: 1.2, mat: 'wood' });
L.put('clutter', 58.5, -6.5, 1, { r: 1.1, h: 1.2, mat: 'wood' }); L.put('clutter', 41.5, 6.5, 2, { r: 1.1, h: 1.2, mat: 'wood' });

const M = (...a) => L.mark(...a);
M('start', 0, 50, N); M('store', 0, 36, N); M('storeEnd', 0, 16, N); M('hall', 0, 8, N); M('door', 0, 2.5, N);
M('center', 0, -7, N); M('in', 0, -2.5, N); M('seat', 0, -11.4, N); M('vanity', 1.6, -11.2, S); M('chaise', -6.4, -7, E);
M('lift', LIFT[0], LIFT[1], S, 0.4); M('under', 52.5, 1.5, -2); M('underDark', 58, -3, W); M('underIn', 42, 2, E);
export const LAYOUT = L;
export const HIDES = [[-6, 46, 1.8], [5, 43.6, 1.8], [-7, 35.6, 2], [8, 35, 1.8], [0, 32.2, 2], [-9.6, 24, 1.8], [7, 23.6, 2], [-2, 21.8, 1.8]];

export default {
  id: 'q-backstage', look: 'theatre', ambience: 'backstage', floor: 0, floorMat: (x, z) => (z < 0 && x < 20 ? 'carpet' : 'wood'), bounds: [-14, -5, -15, 61, 12, 53],
  colliders: L.cols, marks: L.marks,
  props: { door: { kind: 'door_grand', pos: [0, 0, 0], size: [3, 3.6, 0.2], state: 1 } },
  assets: ['assets/quest/stage.glb'], env: { interior: true, shadowRange: 16 },
  shots: [[0, 3, 51, 0, 2, 20], [5, 2.6, -2, -1, 1.6, -12], [-3, 2.4, -11, 2, 1.8, -1], [56, 2.5, 6, 50, 1.5, 0]],
  view: () => import('./backstage.view.js'),
};
