// Gingy's life, one diorama per memory, built four times life size (a cookie stands 1.2 m).
// Each memory has its own patch of ground; the view shows only the one the camera is in.
// Use `at(name, x, y, z, yaw)` for positions inside a memory. MEM[name].look is passed to g.look.
import { block, pillar, room, fence, N, S, E, W } from '../../../core/kit.js';
import { fbm2, smooth, clamp } from '../../../core/math.js';

export const K = 4;
const warm = { soft: 0.3, sepia: 0.08, bloom: 0.12, vignette: 0.4 };
export const MEM = {
  bakery: { x: 0, z: 0, look: ['cottage', { ...warm, sun: { dir: [0.3, 0.6, 0.7], color: '#ffc070', intensity: 1.6 }, ambient: { intensity: 1.1, color: '#e0b080' }, fog: { color: '#4a3018', density: 0.012 }, exposure: 1.3 }] },
  school: { x: 60, z: 0, look: ['school', { ...warm, sun: { dir: [-0.6, 0.6, 0.5], intensity: 2 }, exposure: 1.25, ambient: 1.15 }] },
  cinema: { x: 120, z: 0, look: ['theatre', { ...warm, sun: { dir: [0, 0.5, -0.8], color: '#c8d0e8', intensity: 0.7 }, ambient: { intensity: 0.9, color: '#908898' }, exposure: 1.5, grain: 0.05 }] },
  chapel: { x: 180, z: 0, look: ['school', { ...warm, sun: { dir: [0.4, 0.7, 0.5], color: '#ffc890', intensity: 1.8 }, ambient: { intensity: 1.1, color: '#d8b090' }, exposure: 1.3 }] },
  jail: { x: 240, z: 0, look: ['dungeon', { ...warm, sepia: 0, exposure: 1.6, ambient: 1.2 }] },
  gym: { x: 300, z: 0, look: ['candlelit', { ...warm, sun: { dir: [0.5, 0.7, 0.5], color: '#ffc080', intensity: 1.8 }, ambient: { intensity: 1.1, color: '#b09080' }, exposure: 1.4 }] },
  road: { x: 600, z: 0, far: true, look: ['memory', { sky: { zenith: '#3a84d8', horizon: '#cfe4f4', clouds: 0.35 }, fog: { color: '#d8e8f0', density: 0.004 }, sun: { el: 40, az: 40 } }] },
  field: { x: 1000, z: 0, far: true, look: ['memory', { sky: { zenith: '#2a78d0', horizon: '#b8d8f0', clouds: 0.4 }, fog: { color: '#c8dcf0', density: 0.005 }, sun: { el: 38, az: -35 }, sepia: 0.04 }] },
};
export const at = (m, x = 0, y = 0, z = 0, yaw) => (yaw === undefined ? [MEM[m].x + x, y, MEM[m].z + z] : [MEM[m].x + x, y, MEM[m].z + z, yaw]);

// The pink road winds north over rolling hills.
export const roadX = z => Math.sin(z * 0.035) * 10 + Math.sin(z * 0.013 + 1) * 8;
export const roadY = z => Math.sin(z * 0.04) * 1.6 + Math.sin(z * 0.017) * 2.5;
export const ROAD = Array.from({ length: 23 }, (_, i) => { const z = 20 - i * 10; return at('road', roadX(z), roadY(z), z); });
export function roadH(x, z) { const d = Math.abs(x - roadX(z)), k = smooth((d - 5) / 25); return roadY(z) + k * (fbm2(x * 0.02, z * 0.02, 3, 4) * 16 + 2) - smooth((d - 6) / 10) * 0.6; }
// The meadow, with a wheat hill to the north.
export function fieldH(x, z) {
  const d = Math.hypot(x, z), hill = 9 * Math.exp(-((x * x) / 900 + ((z + 48) ** 2) / 500));
  return smooth((d - 16) / 25) * (fbm2(x * 0.04, z * 0.04, 3, 7) * 6 + 1) + hill;
}
export const SLAB_Y = 1.6; // top of the interrogation table in the jail
export const CHAPEL_Y = 1.8; // top of the chapel steps (z < -6); steps run down to z = 0
export const stepY = z => CHAPEL_Y * clamp(-z / 6);

const box = (m, x0, z0, x1, z1, h) => room(MEM[m].x + x0, z0, MEM[m].x + x1, z1, h);
export default {
  id: 'c-memories', look: 'memory', ambience: 'dream', floor: 0, floorMat: (x) => (x > 450 ? 'grass' : 'wood'), bounds: [-30, -20, -260, 1100, 60, 100],
  terrain: (x, z) => (x > 800 ? fieldH(x - 1000, z) : x > 450 ? roadH(x - 600, z) : 0),
  colliders: [
    ...box('bakery', -9, -6, 9, 7, 14),
    ...box('school', -8, -8, 8, 8, 7),
    ...box('cinema', -8, -10, 8, 8, 9),
    ...box('chapel', -8, -12, 8, 14, 11), block(180, -9, 16, CHAPEL_Y, 6, { mat: 'wood' }), { ramp: [180, 0, -3, 16, CHAPEL_Y, 6], yaw: N, mat: 'wood' },
    ...box('jail', -8, -8, 8, 8, 10),
    ...box('gym', -8, -6, 8, 8, 8),
    ...fence(978, -26, 1022, 20), pillar(1000 - 14, -14, 1.2, 6, { cam: false }),
  ],
  marks: { start: at('bakery', 0, 0, 1, S), center: at('bakery', 0, 0, 0, S), school: at('school', 0, 0, 0, N), cinema: at('cinema', -0.6, 0, 2, N), chapel: at('chapel', 0.6, CHAPEL_Y, -8, S),
    jail: at('jail', 0, 0, -3, S), gym: at('gym', 0, 0.36, 0, E), road: [...ROAD[0], N], field: at('field', 0, 0, 12, N), secret: at('field', -17, 0, -17, 0) },
  env: { reverb: 0.2 },
  assets: ['assets/crown/roadster.glb', 'assets/crown/treadmill.glb', 'assets/crown/oven.glb', 'assets/crown/bighand.glb'],
  cams: [[3, 3, 6, 0, 2, -5], [63, 3.5, 7, 60, 1.5, -6], [122, 3, 7, 120, 3, -9], [182, 3, 10, 180, 3, -8], [243, 3, 6, 240, 2, -5], [303, 2.5, 5, 300, 1.2, 0],
    [600 + roadX(25), roadY(25) + 4, 25, 600 + roadX(-10), roadY(-10) + 1, -10], [1004, 3, 18, 1000, 2, -20]],
};
