// Shrek's swamp. The stump house stands north of a sandy clearing ringed by water.
// A mud slide winds down the eastern hill into a wallow beside the clearing.
// Variants: dream (the ship has run aground), night.
import { block, pillar, fence, N, S, E, W } from '../../../core/kit.js';
import { fbm2, smooth, spline, lerp } from '../../../core/math.js';

export const HOUSE = [0, 0, -17];
export const WATER = -0.6;
export const SHIP = [-3, 1.8, 40, Math.PI];
export const POOL = [17, 0, 12];
export const SLIDE = [[78, 22, -62], [62, 19, -58], [52, 16.5, -44], [60, 14, -28], [74, 11.5, -18], [76, 9, 0], [62, 6.8, 10], [58, 4.8, 26], [44, 3, 34], [32, 1.6, 26], [26, 0.6, 16], [19, 0, 12.5]];
const SAMP = Array.from({ length: 111 }, (_, i) => spline(SLIDE, i / 110));
export const SLIDE_PTS = SAMP;
// [distance, height] of the nearest point on the slide.
export function nearSlide(x, z) { let b = 1e9, y = 0; for (const p of SAMP) { const d = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (d < b) { b = d; y = p[1]; } } return [Math.sqrt(b), y]; }
// Signed distance outside the island (negative inside).
export function shoreD(x, z) {
  const a = Math.hypot(x / 21, (z - 2) / 27);
  const isl = (a - 1) * 22 + fbm2(x * 0.08, z * 0.08, 2, 4) * 3;
  const causeway = z > 15 ? Math.abs(x - (-8 - (z - 15) * 0.5)) - 3 : 99;
  const east = Math.max(26 - x, 0) + Math.max(0, z - 44, -z - 80) - 2;
  const pool = Math.hypot(x - POOL[0], z - POOL[2]) - 9;
  return Math.min(isl, causeway, east, pool);
}
export function height(x, z) {
  const d = shoreD(x, z);
  let y = d > -1 ? -2 * smooth((d + 1) / 5) : 0;
  // far banks
  const far = smooth((Math.hypot(x, z) - 55) / 25);
  if (x < 26) y = lerp(y, 1 + fbm2(x * 0.03, z * 0.03, 3, 6) * 6 + far * 6, far);
  if (x > 0) {
    const [sd, sy] = nearSlide(x, z);
    const hill = smooth((x - 26) / 55) * 20 * smooth((60 - z) / 30) * smooth((z + 130) / 40) * smooth((150 - x) / 40);
    const base = y + hill + fbm2(x * 0.05, z * 0.05, 3, 9) * 5 * smooth(hill / 6);
    const chan = sy - 0.15 + smooth((sd - 4.5) / 3) * 1.1 * smooth(sy / 2);
    y = lerp(chan, base, smooth((sd - 7.5) / 12));
    const pd = Math.hypot(x - POOL[0], z - POOL[2]);
    if (pd < 10) y = lerp(-0.12 * smooth((7 - pd) / 2), y, smooth((pd - 6) / 4));
  }
  return y;
}

export default {
  id: 'c-swamp', look: 'swamp', ambience: 'swamp', floor: 0, floorMat: 'dirt', bounds: [-40, -5, -80, 100, 50, 60],
  colliders: [...fence(-15, -12, 15, 24), pillar(HOUSE[0], HOUSE[2], 6.3, 14, { mat: 'wood' }),
    block(-5.2, -10.4, 2, 3, 2, { mat: 'wood', cam: false }), block(5.2, -10.4, 2, 3, 2, { mat: 'wood', cam: false }),
    block(12, -8, 2, 3, 2, { mat: 'wood', cam: false }), block(-11, -3, 2.4, 0.9, 1.2, { mat: 'wood', cam: false })],
  marks: { start: [-2, 0, 21, N], center: [0, 0, 6, N], door: [0, 0, -9.6, N], porch: [0, 0, -8, S], outhouse: [12, 0, -6, N], bench: [-11, 0, -1.6, N],
    pool: [13, 0, 12, E], slideTop: [...SLIDE[0], -1.8], secret: [-13.5, 0, -9, 0] },
  props: {},
  env: { sun: { dir: [-0.55, 0.62, 0.45] }, fog: { density: 0.005, color: '#8a9a80' }, volumetrics: 0.9, saturation: 1.15, shadowRange: 40, dress: { theme: 'swamp', density: 0.3, maxHeight: 1.2, keepOut: [[0, 6, 10], [0, -8, 4], [17, 12, 9]] } },
  emitters: [{ fx: 'chimney', pos: [-3.8, 11, -18.8] }, { fx: 'butterflies', pos: [-6, 1.5, 8], size: [14, 2, 14] }],
  assets: ['assets/crown/stumphouse.glb', 'assets/crown/outhouse.glb', 'assets/crown/swampcypress.glb'],
  cams: [[-4, 5, 30, 0, 5, -14], [6, 2.5, 4, 0, 4, -14], [30, 6, 30, 60, 8, 5], [-10, 3, -4, 5, 2, 20]],
  variants: {
    dream: { look: 'swamp', ambience: 'dream', env: { dream: 0.2, soft: 0.2, fog: { density: 0.007, color: '#9a9a88' } }, props: { ship: { kind: 'c-galleon', pos: SHIP.slice(0, 3), yaw: SHIP[3], size: [8, 20, 26], data: { furl: true } } },
      assets: ['assets/crown/stumphouse.glb', 'assets/crown/outhouse.glb', 'assets/crown/swampcypress.glb', 'assets/crown/galleon.glb'],
      marks: { bow: [SHIP[0] + 1.2, SHIP[1], SHIP[2] - 4, N] } },
    night: { look: 'swamp-night', ambience: 'swamp_night', env: { sun: { dir: [0.4, 0.7, 0.5] }, fog: { density: 0.012 } },
      emitters: [{ fx: 'fireflies', pos: [0, 2, 5], size: [36, 4, 36] }, { fx: 'chimney', pos: [-3.8, 11, -18.8] }] },
  },
};
