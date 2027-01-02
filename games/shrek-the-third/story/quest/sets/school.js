// Inside Worcestershire Academy: a vaulted corridor of lockers leading north into the gymnasium.
import { Layout, room, N, S, E, W } from './layout.js';
const L = new Layout();
export const HALL = [-3.5, 20, 3.5, 64];     // corridor x0 z0 x1 z1
export const GYM = [-16, -22, 16, 20];
export const HOOP = [0, -19.5];              // post; rim hangs 1.3 m in front at y 3.45
export const RIM = [0, 3.45, -18.2];

L.cols.push(...room(...HALL, 6, { ceiling: true, skip: 'n' }));
L.cols.push(...room(...GYM, 12, { gaps: [{ side: 's', at: 0, w: 5, h: 5 }] }));
L.slab(-2.5, 0, 19.8, 2.5, 5, 20.2, { id: 'gymdoor', mat: 'wood' });

// lockers along the west wall
for (let i = 0; i < 16; i++) { const z = 28 + i * 1.3; if (i === 8) continue; L.put('locker', -3, z, E); }
L.slab(-3.5, 0, 27.3, -2.5, 2.5, 37.7, { mat: 'wood' }); L.slab(-3.5, 0, 39.1, -2.5, 2.5, 48.2, { mat: 'wood' });
L.mark('locker', -3, 38.4, E); L.mark('lockerAt', -1.2, 38.4, W);
L.put('trophies', 3.1, 34, W, { w: 3, h: 2.4, d: 0.7, mat: 'wood' });
L.put('board', 3.4, 44, W); L.put('bench', 3, 52, W, { w: 2, h: 0.5, d: 0.5, mat: 'wood' }); L.put('armour', 2.9, 58, W, { r: 0.4, h: 2 }); L.put('armour', -2.9, 58, E, { r: 0.4, h: 2 });
L.put('armour', -2.9, 24, E, { r: 0.4, h: 2 }); L.put('armour', 2.9, 24, W, { r: 0.4, h: 2 });

// gym
for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) L.put('bleacher', s * 10.5, -13 + i * 6, -s * E); L.slab(s * 9.8, 0, -16, s * 16, 3, 14, { mat: 'wood' }); }
L.solid(HOOP[0], HOOP[1], { r: 0.3, h: 5 }, { mat: 'wood', cam: false });
L.put('podium', 4.5, -12, -0.4, { r: 0.45, h: 1.1, mat: 'wood' });
for (const [x, z] of [[-8, 17.5], [8, 17.5], [-13, -19.5]]) L.put('barrels', x, z, x, { r: 1, h: 1.1, mat: 'wood' });
L.put('rack', 13, -20.5, 0, { w: 1.8, h: 1.5, d: 0.5, mat: 'wood' });

const M = (...a) => L.mark(...a);
M('start', 0, 60, N); M('hallMid', 0, 46, N); M('door', 0, 22.5, N); M('monitor', 0.8, 21.3, S);
M('gymIn', 0, 16, N); M('center', 0, 0, N); M('floor', 0, -6, S); M('principal', 4.8, -12.7, -0.4);
M('under', 0, -16.8, S); M('front', 0, -14, N); M('jocks', 10.5, -6, W); M('jocks2', 10.5, -4.8, W); M('nerds', -10.5, -4, E); M('nerds2', -10.5, -2.8, E);
M('gwen', -10.5, 4, E); M('tiff', -10.5, 5.1, E); M('band', -6, -18, 0.5); M('speech', 0, -4, S);
export const LAYOUT = L;
// Front-row seats kept free for named students.
export const RESERVED = ['jocks', 'jocks2', 'nerds', 'nerds2', 'gwen', 'tiff'].map(k => L.marks[k]);

export default {
  id: 'q-school', look: 'school', ambience: 'school', floor: 0, floorMat: (x, z) => (z < 20 ? 'wood' : 'stone'), bounds: [-16, -5, -22, 16, 20, 64],
  colliders: L.cols, marks: L.marks,
  props: { lockerdoor: { kind: 'door', pos: [-2.5, 0, 38.97], yaw: E, size: [1.1, 2.3, 0.1] }, gymdoor: { kind: 'door_grand', pos: [0, 0, 20], size: [5, 5, 0.3] } },
  assets: ['assets/quest/academy.glb'], env: { interior: true, sun: { el: 40, az: 70, intensity: 1.6 }, shadowRange: 22, grade: { exposure: 1.0, vignette: 0.5 } },
  shots: [[1.5, 2.4, 60, -1, 2, 30], [0, 5, 17, 0, 3, -15], [6, 2.5, -4, -2, 2.5, -18], [-6, 3, -14, 8, 3, 8]],
  view: () => import('./school.view.js'),
};
