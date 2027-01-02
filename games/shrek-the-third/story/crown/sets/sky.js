// The sky over the forest on the approach to Far Far Away. Flight runs north toward the castle at z = -700.
import { N } from '../../../core/kit.js';
import { fbm2, smooth } from '../../../core/math.js';
export const FLIGHT = [[0, 70, 300], [30, 62, 180], [-20, 55, 60], [25, 50, -60], [-15, 48, -180], [10, 45, -300], [0, 40, -400]];
export const height = (x, z) => { const town = smooth((Math.hypot(x, z + 560) - 150) / 120); return town * (8 + fbm2(x * 0.006, z * 0.006, 4, 3) * 30 + Math.max(0, Math.abs(x) - 120) * 0.5); };
export default {
  id: 'c-sky', look: 'day', ambience: 'wind', floor: 0, floorMat: 'grass', bounds: [-200, -10, -800, 200, 200, 400],
  colliders: [], marks: { start: [...FLIGHT[0], N], center: [...FLIGHT[3], N] },
  env: { sun: { dir: [0.5, 0.6, 0.4] }, fog: { density: 0.0016 }, shadowRange: 60, far: 2500 },
  assets: ['assets/crown/castle.glb'],
  cams: [[0, 75, 320, 0, 50, 100], [40, 60, -200, 0, 40, -600]],
};
