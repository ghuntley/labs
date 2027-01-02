// Charming's open-air theatre in the castle courtyard. The stage floor is y = 0 and faces +Z;
// the audience sits 1.6 m below. Wings run off both sides and a catwalk crosses above the apron.
import { Layout, N, S, E, W } from './layout.js';

export const GROUND = -1.6;
export const STAGE = [-14, -11, 14, 8];      // playing area x0 z0 x1 z1
export const WING = 24;                      // outer edge of the wings
export const TOWER = [-9, -6.5, 0.45];       // x, z, yaw
export const HOUSE = [9.5, -7, -0.5];
export const BIG = 1.3;                      // scale of the stump house
export const TK = 1.15;                      // scale of the tower
export const FALL = 1.25;                    // the way the tower topples in the finale
export const TRAP = [1.5, -2.5];
export const CLAM = [5, 0];
export const CLAMK = 1.25;                   // scale of the clamshell
export const CATWALK = { y: 9, x: -15.5, z0: -9, z1: 5 };   // fly gallery along the left wing
export const SEATS = { z0: 15, rows: 12, gap: 1.5, rise: 0.22, x0: 2.2, x1: 17 };
export const seatY = row => GROUND + row * SEATS.rise;

const L = new Layout(() => GROUND);
const off = ([x, z, a], f, r = 0) => [x + Math.sin(a) * f - Math.cos(a) * r, z + Math.cos(a) * f + Math.sin(a) * r];

// stage deck and wings
L.slab(-WING, GROUND, -12, WING, 0, 8, { mat: 'wood' });
L.slab(-WING, 0, -13, WING, 20, -12, { mat: 'wood' });
for (const s of [-1, 1]) {
  L.slab(s * WING, 0, -13, s * (WING + 1), 20, 9, { mat: 'wood' });
  L.slab(s * 14, 0, 7, s * WING, 20, 8.5, { mat: 'wood' });           // proscenium piers
  L.ramp(s * 12, 10, 3, 1.6, 4, N, GROUND, { mat: 'wood' });          // stairs up from the house
}
L.slab(-10.5, 0, 8, 10.5, 4, 8.4, { id: 'apron', clip: true, off: true });
// Keeps brawls on the stage when switched on.
for (const s of [-1, 1]) { L.slab(s * 12, 0, -12, s * 14.4, 6, 8, { id: 'arena', clip: true, off: true }); L.slab(s * 10, 0, 7.6, s * 14.4, 6, 8.4, { id: 'arena', clip: true, off: true }); }
L.slab(-10.5, 0, 8, 10.5, 6, 8.4, { id: 'arena', clip: true, off: true });
// scenery
L.solid(TOWER[0], TOWER[1], { r: 2.2 * TK, h: 12 }, { y: 0, id: 'tower' });
L.solid(TOWER[0] + Math.sin(FALL) * 7.5, TOWER[1] + Math.cos(FALL) * 7.5, { w: 3.6, h: 3.5, d: 11 }, { y: 0, yaw: FALL, id: 'fallen', off: true });
L.solid(HOUSE[0], HOUSE[1], { r: 2.5 * BIG, h: 7 }, { y: 0, mat: 'wood', id: 'house' });
// catwalk
{ const { x, y, z0, z1 } = CATWALK; L.slab(x - 1.2, y - 0.2, z0, x + 1.2, y, z1, { mat: 'wood', cam: false });
  for (const s of [-1, 1]) L.slab(x + s * 1.2, y, z0, x + s * 1.4, y + 3, z1, { clip: true });
  L.slab(x - 1.2, y, z0 - 0.2, x + 1.2, y + 3, z0, { clip: true }); L.slab(x - 1.2, y, z1, x + 1.2, y + 3, z1 + 0.2, { clip: true }); }
// wing furniture
L.put('capstan', -20, -6, 0, { r: 0.7, h: 1.2, mat: 'wood' }, { y: 0 });
L.put('bellows', -20.5, 1, E, { w: 1.2, h: 1.4, d: 1.8, mat: 'wood' }, { y: 0 });
L.put('costrack', 22.5, -6, W, { w: 2.4, h: 1.9, d: 0.8, mat: 'wood' }, { y: 0 });
L.put('costrack', 22.5, 1, W, { w: 2.4, h: 1.9, d: 0.8, mat: 'wood' }, { y: 0 });
L.put('clutter', -22.5, -10.5, 0.3, { r: 1, h: 1, mat: 'wood' }, { y: 0 }); L.put('clutter', 21, -10.5, 2, { r: 1, h: 1, mat: 'wood' }, { y: 0 });
L.put('desk', 19.5, 5.5, W, { w: 1.6, h: 0.9, d: 0.8, mat: 'wood' }, { y: 0 });

// orchestra pit and seating
L.slab(-8, GROUND, 10, 8, GROUND + 1, 13.5, { mat: 'wood', cam: false });
for (const s of [-1, 1]) {
  for (let i = 0; i < SEATS.rows; i++) { const z = SEATS.z0 + i * SEATS.gap; L.slab(s * SEATS.x0, GROUND, z - 0.75, s * SEATS.x1, seatY(i) + 0.9, z + 0.75, { mat: 'wood', cam: false }); }
}
// courtyard walls
L.slab(-34, GROUND, -30, -33, 20, 46); L.slab(33, GROUND, -30, 34, 20, 46); L.slab(-34, GROUND, 45, 34, 20, 46); L.slab(-34, GROUND, -30, 34, 20, -29);
L.slab(-34, GROUND, -30, 34, 0, -12.5);

const M = (n, x, z, a = 0, y = 0) => L.mark(n, x, z, a, y);
M('start', 0, 4, N); M('center', 0, 1, S); M('front', 0, 6, S); M('back', 0, -8, S);
M('left', -6, 2, 0.5); M('right', 6, 2, -0.5); M('trap', TRAP[0], TRAP[1], S); M('clam', CLAM[0], CLAM[1], -0.3);
M('clamIn', CLAM[0] - 0.1, CLAM[1] + 0.4, -1.0, 1.1 * CLAMK);
{ const [x, z] = off(TOWER, 1.35 * TK); M('window', x, z, TOWER[2], 5.23 * TK - 0.75); }
{ const [x, z] = off(TOWER, 5); M('towerFoot', x, z, TOWER[2]); }
{ const [x, z] = off(HOUSE, 1.6 * BIG); M('houseIn', x, z, HOUSE[2]); }
{ const [x, z] = off(HOUSE, 5.2); M('houseOut', x, z, HOUSE[2]); }
M('wingL', -19, -1.5, E); M('wingR', 19, -1.5, W); M('wingL2', -19, 4.5, E); M('wingR2', 19, 3, W);
M('capstan', -18.2, -6, W); M('bellows', -20.5, -0.8, S); M('desk', 18.3, 5.5, E);
M('catwalk', CATWALK.x, CATWALK.z0 + 1.5, S, CATWALK.y); M('catwalkEnd', CATWALK.x, CATWALK.z1 - 1.5, E, CATWALK.y);
M('pit', 0, 12.8, N, GROUND); M('aisle', 0, 22, N, GROUND); M('aisleBack', 0, 36, N, GROUND); M('houseFront', -10, 12, 0.6, GROUND);
M('seat', 2.8, SEATS.z0 + SEATS.gap, N, seatY(1)); M('seat2', -2.8, SEATS.z0 + SEATS.gap * 2, N, seatY(2)); M('seat3', 3.6, SEATS.z0 + SEATS.gap, N, seatY(1));
M('side', -21, 20, E, GROUND);
export const LAYOUT = L;
export const RESERVED = ['seat', 'seat2', 'seat3'].map(k => L.marks[k]);

// The key light of the night show: a warm bank of lamps high on the house's left.
export const KEY = { el: 36, az: -40, intensity: 2.7, ambient: 0.95 };

export default {
  id: 'q-theatre', look: 'stage-night', ambience: 'theatre', floor: GROUND, floorMat: 'stone', bounds: [-34, -10, -30, 34, 60, 46],
  colliders: L.cols, marks: L.marks,
  props: {
    tower: { pos: [TOWER[0], 0, TOWER[1]], yaw: TOWER[2], size: [5, 12, 5] },
    swampdoor: { pos: [off(HOUSE, 2.3 * BIG)[0], 0, off(HOUSE, 2.3 * BIG)[1]], yaw: HOUSE[2], size: [2.6, 3.5, 0.2] },
    curtain: { pos: [0, 0, 7.2], size: [28, 14, 0.3], state: 1 },
    trap: { pos: [TRAP[0], 0, TRAP[1]], size: [3, 0.1, 3] },
    clam: { pos: [CLAM[0], 0, CLAM[1]], yaw: -0.3, size: [6, 3, 5], visible: false },
  },
  assets: ['assets/quest/stage.glb', 'assets/quest/art/stage-sky.webp', 'assets/quest/art/stage-flats.webp', 'assets/quest/hero/stageprops.glb'],
  env: {
    sun: { el: KEY.el, az: KEY.az, intensity: KEY.intensity, color: '#ffc890', disc: 0 }, shadowRange: 24, groundY: 0,
    sky: { zenith: '#0c1430', horizon: '#2a3658', ground: '#10121c', clouds: 0.25, cloudLit: '#46527a', cloudDark: '#141a30', stars: 1, glowK: 0, intensity: 1.1 },
    fog: { color: '#1e2640', density: 0.005, falloff: 0.03, max: 0.55, sun: 0, start: 14 },
    ambient: { intensity: KEY.ambient, color: '#7c84a4', ground: '#6e5034' },
    rim: { intensity: 0.7, color: '#a8b8e8' }, fill: 0.45, bounce: 0.6, volumetrics: 0.5, lampGlow: 0.7, wind: 0.5,
    grade: { exposure: 1.25, bloom: 0.09, saturation: 1.0, contrast: 1.04, vignette: 0.36, shadows: [0.99, 1.0, 1.03], highlights: [1.04, 1.01, 0.94], lift: [0.006, 0.006, 0.008] },
    shotLight: { from: 'sun', color: '#ffd0a0', rimColor: '#b0c0f0', fill: 0.28 },
  },
  variants: {
    rehearsal: { look: 'golden', ambience: 'construction', env: {
      shotLight: 'auto',
      sun: { el: 24, az: -48, intensity: 3.6, color: '#ffc080' }, sky: { zenith: '#5a6cae', horizon: '#f0c098', clouds: 0.4, cloudLit: '#ffd0a0', cloudDark: '#8a8098', glow: '#ffb060', glowK: 1 }, fog: { color: '#d0b090', density: 0.002, sun: 0.8 },
      ambient: { intensity: 1.15, color: '#b0aca8', ground: '#8a6a44' }, rim: { intensity: 0.8, color: '#ffc888' }, fill: 0.4, bounce: 0.8, volumetrics: 0.7, lampGlow: 1, wind: 0.8,
      grade: { exposure: 1.05, contrast: 1.08, saturation: 1.05, vignette: 0.3, shadows: [1.0, 1.0, 0.98], highlights: [1.05, 1.01, 0.92] } } },
    premiere: { look: 'golden', ambience: 'audience', env: {
      shotLight: 'auto',
      sun: { el: 20, az: -42, intensity: 3.8, color: '#ffb468' }, sky: { zenith: '#6a6ca8', horizon: '#f4b080', clouds: 0.45, cloudLit: '#ffc090', cloudDark: '#8a7088', glow: '#ffa050', glowK: 1.1 }, fog: { color: '#d8a880', density: 0.002, sun: 0.8 },
      ambient: { intensity: 1.15, color: '#b0a4a4', ground: '#8a6440' }, rim: { intensity: 0.9, color: '#ffc080' }, fill: 0.4, bounce: 0.8, volumetrics: 0.7, lampGlow: 1, wind: 0.8,
      grade: { exposure: 1.02, contrast: 1.08, saturation: 1.12, vignette: 0.3, shadows: [1.0, 1.0, 0.98], highlights: [1.05, 1.01, 0.92] } } },
  },
  shots: [[0, 6, 36, 0, 5, 0], [8, 2.5, 6, -8, 4, -6], [0, 3, -4, 0, 1, 25], [-17, 2.5, 5, -21, 1.2, -6], [-16, 11, 4, 0, 0, -3]],
  view: () => import('./theatre.view.js'),
};
