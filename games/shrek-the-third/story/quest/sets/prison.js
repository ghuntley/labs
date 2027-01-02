// The princesses' cell. A barred window looks north, the door is south, and two breakable walls
// lead east through a forgotten passage to the outside. Shrek's own cell lies apart to the west.
import { Layout, room, N, S, E, W } from './layout.js';
const L = new Layout();
export const CELL = [-7, -6, 7, 6];
export const PASS = [7.6, -3, 15, 3];
export const YARD = [15.6, -8, 30, 8];
export const CORR = [-3, 6.6, 3, 16];
export const OGRE = [-40, -5, -30, 5];
export const HOLE = { w: 3.4, h: 3.2 };

const wall = (x0, z0, x1, z1, o) => L.slab(x0, 0, z0, x1, 6, z1, o);
// cell
wall(-7.6, -6.6, 7.6, -6); wall(-7.6, -6, -7, 6);
wall(-7.6, 6, -1.3, 6.6); wall(1.3, 6, 7.6, 6.6); wall(-1.3, 6.2, 1.3, 6.4, { id: 'celldoor', mat: 'metal', cam: false, hit: false });
wall(7, -6, 7.6, -HOLE.w / 2); wall(7, HOLE.w / 2, 7.6, 6); wall(7, -HOLE.w / 2, 7.6, HOLE.w / 2, { id: 'wall1' });
L.slab(-8, 5, -7, 16, 5.5, 7, { tag: 'ceiling' });
// passage
wall(7.6, -3.6, 15, -3); wall(7.6, 3, 15, 3.6);
wall(15, -8, 15.6, -HOLE.w / 2); wall(15, HOLE.w / 2, 15.6, 8); wall(15, -HOLE.w / 2, 15.6, HOLE.w / 2, { id: 'wall2' });
// outside ledge
L.slab(30, 0, -8, 31, 6, 8, { clip: true }); L.slab(15, 0, -9, 31, 6, -8, { clip: true }); L.slab(15, 0, 8, 31, 6, 9, { clip: true });
// corridor
L.cols.push(...room(...CORR, 4, { skip: 'n' }));
L.cols.push(...room(...OGRE, 5));

// furniture
L.put('bunk', -6.3, -3, E, { w: 2.2, h: 2, d: 1.1, mat: 'wood' }); L.put('bunk', -6.3, 2.5, E, { w: 2.2, h: 2, d: 1.1, mat: 'wood' });
L.put('slab', 4.5, -5.3, 0, { w: 2.6, h: 0.7, d: 1.1 });
L.put('stool', -3.5, 4.8, 0, { r: 0.25, h: 0.47, mat: 'wood' });
L.put('bucket', 6.2, 5.2, 0); L.put('straw', 5.5, 4, 0); L.put('straw', -4.5, -4.8, 1);
L.put('rubble', 11, -2.4, 0, { r: 0.6, h: 0.6 }); L.put('crate', 13.5, 2.3, 0.3, { w: 0.9, h: 0.9, d: 0.9, mat: 'wood' });
L.put('bunk', -39.3, 2, E, { w: 2.2, h: 2, d: 1.1, mat: 'wood' });

const M = (...a) => L.mark(...a);
M('start', 0, -4.6, N); M('window', 0, -4.8, N); M('center', 0, 0, S); M('door', 0, 4.5, N); M('outside', 0, 10, N);
M('snow', -3, -1.5, 1.2); M('cindy', 2.5, 1.5, -1.8); M('beauty', 4.5, -5.2, 0, 0.7); M('lillian', -4.5, 1.5, 1.6); M('doris', -2.5, 3.5, 2.6);
M('wall1', 5.6, 0, E); M('pass', 11, 0, E); M('wall2', 13.6, 0, E); M('yard', 21, 0, E);
M('ogre', -35, -2, N); M('ogreWin', -35, -3.8, N);
export const LAYOUT = L;

export default {
  id: 'q-prison', look: 'dungeon', ambience: 'dungeon', floor: 0, floorMat: (x) => (x > 15.6 ? 'grass' : 'stone'), bounds: [-41, -5, -9, 31, 10, 17],
  colliders: L.cols, marks: L.marks,
  props: {
    celldoor: { kind: 'bars', pos: [-1.3, 0, 6.3], size: [2.6, 3, 0.1], mat: 'metal' },
    wall1: { kind: 'wall', pos: [7.3, 0, 0], yaw: W, size: [HOLE.w, HOLE.h, 0.6], mat: 'stone' },
    wall2: { kind: 'wall', pos: [15.3, 0, 0], yaw: W, size: [HOLE.w, HOLE.h, 0.6], mat: 'stone' },
  },
  env: { interior: true, shadowRange: 14, sun: { el: 25, az: 170, color: '#ffb890', intensity: 1.3 }, sky: { zenith: '#3c4a8c', horizon: '#e8a088', glow: '#ff9060', glowK: 1, clouds: 0.4, cloudLit: '#ffa890', cloudDark: '#5c5088', intensity: 1 }, fog: { color: '#8a7890', density: 0.0015, max: 0.5 } },
  shots: [[5, 3, 5, -2, 1.5, -4], [-5, 2.5, -4, 6, 1.5, 2], [9, 2.2, 2, 16, 1.5, 0], [-32, 2.5, 3, -35, 1.8, -4]],
  view: () => import('./prison.view.js'),
};
