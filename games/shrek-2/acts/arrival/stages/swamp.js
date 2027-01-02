// SHARED STAGE. Other acts rely on these mark, prop and variant names and on this rough layout.
// Keep names and keep marks within about a metre (a few metres outdoors). North is -Z.
import { block, post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
import { fbm, rng, smooth } from '../../../core/math.js';
import { lineDist, rectOut } from '../lib/geo.js';

// Shrek's swamp. The house (a hollow stump) stands north, its door at (0,0,-8) facing south.
// The path in comes from the south. Mud pool to the east, outhouse to the west.
// Ground is flat (y=0) over x -16..15, z -10..26 and along the path south to z=60.
// A shallow pond (water at y=-0.25) lies east around (24,-8); the mud bath sits at (19.5,-6.5).
// A cart track leaves the clearing to the south-east through (10,8) and (22,30).

export const PATH = [[-6, 70], [-3, 50], [1.5, 34], [0, 20], [0, 12], [0, 0], [0, -8]];
export const TRACK = [[4, 3], [10, 8], [16, 16], [22, 30], [30, 48], [36, 70]];
export const POND = [26, -10, 11, 13]; // centre x, z, radii
export const BATH = [19.6, -6.6, 2.3];
export const WATER = -0.25;

const pondK = (x, z) => Math.hypot((x - POND[0]) / POND[2], (z - POND[1]) / POND[3]);
export function terrain(x, z) {
  const out = Math.min(rectOut(x, z, -16, -22, 17, 26), lineDist(x, z, PATH) - 6, lineDist(x, z, TRACK) - 6);
  let y = 0;
  if (out > 0) y = smooth(out / 26) * (1.5 + 6 * fbm(x / 30 + 3, z / 30 + 9, 3, 21)) + smooth(out / 5) * 0.35 * fbm(x / 6, z / 6, 2, 4);
  const k = pondK(x, z);
  if (k < 1.6) { const w = smooth((x - 16.5) / 3); y *= 1 - w * smooth((1.6 - k) / 0.5); y -= 1.3 * smooth((1.05 - k) / 0.45) * w; }
  const b = Math.hypot(x - BATH[0], z - BATH[1]);
  if (b < BATH[2] + 1.2) { y = Math.min(y, 0.3 - smooth((BATH[2] + 1.2 - b) / 2)); y += (-0.7 - y) * smooth((BATH[2] + 0.6 - b) / 1.2); }
  return y;
}
export const trackDist = (x, z) => Math.min(lineDist(x, z, PATH), lineDist(x, z, TRACK));

// [x, z, radius, kind] kind 0 cypress, 1 willow, 2 mossy oak
export const TREES = (() => {
  const r = rng(290), out = [[-11, -17, 1.6, 0], [11, -19, 1.8, 0], [-19, 4, 1.3, 1], [-13, 27, 1.1, 2], [11, 27, 1.2, 0], [-21, -14, 1.7, 0], [17, -24, 1.5, 1], [-4, -27, 1.8, 0], [25, 8, 1.2, 1]];
  for (let i = 0; i < 1500 && out.length < 70; i++) {
    const x = r.range(-60, 60), z = r.range(-55, 75), rad = r.range(0.7, 1.7);
    if (rectOut(x, z, -17, -22, 18, 27) < 1 + rad || trackDist(x, z) < 7 + rad || (z > 20 && Math.abs(x) < 12) || pondK(x, z) < 1.05) continue;
    if (out.some(t => Math.hypot(t[0] - x, t[1] - z) < 8)) continue;
    const q = r(); out.push([+x.toFixed(1), +z.toFixed(1), +rad.toFixed(2), q < 0.6 ? 0 : q < 0.8 ? 1 : 2]);
  }
  return out;
})();
export const ROCKS = [[-7.5, 9, 0.7], [13, -1, 0.9], [-14, 14, 1.1], [6.5, -9.5, 0.8], [-6, 30, 1]];

export default { id: 'swamp',
  assets: ['assets/arrival/swamp.glb'], view: () => import('./swamp.view.js'),
  lighting: 'swamp', ambience: 'swamp', floor: 0, terrain, water: WATER, surface: 'mud', bounds: [-40, -5, -40, 40, 40, 60],
  surfaceAt: (x, z) => (terrain(x, z) < WATER ? 'water' : trackDist(x, z) < 4 || rectOut(x, z, -9, -8, 10, 14) === 0 ? 'mud' : 'grass'),
  solids: [post(0, -14, 6, 8, { surface: 'wood' }), block(-12, -6, 2, 3, 2, { surface: 'wood' }),
    ...TREES.filter(t => Math.abs(t[0]) < 42 && t[1] > -42 && t[1] < 62).map(t => post(t[0], t[1], t[2], 12, { y: terrain(t[0], t[1]) - 1, surface: 'wood', tag: 'tree' })),
    ...ROCKS.map(([x, z, r]) => post(x, z, r, r * 1.1, { tag: 'rock' }))],
  marks: { start: [0, 0, 20, N], path: [0, 0, 12, N], door: [0, 0, -7, S], yard: [0, 0, 0, S], sign: [4, 0, 14, S], herald: [0, 0, 4, N], band1: [-3, 0, 7, N], band2: [3, 0, 7, N], band3: [-1, 0, 8, N], band4: [1, 0, 8, N],
    carriage: [10, 0, 8, -2.4], mudpool: [16, 0, -6, W], outhouse: [-12, 0, -4, S], a: [-4, 0, 2, E], b: [4, 0, 2, W],
    far: [1.5, 0, 34, N], trail: [-3, 0, 50, N], bath: [BATH[0], -0.7, BATH[1], W], window: [-4.6, 0, -8.6, 0.7], woodpile: [8, 0, -5, W], track: [22, 0, 30, 0.4], exit: [30, 0, 48, 0.35], grove: [-14, 0, 6, E] },
  props: { door: { kind: 'door', pos: [0, 0, -8], size: [1.8, 2.8, 0.2] }, sign: { kind: 'sign', pos: [4, 0, 15], size: [1.5, 2, 0.2] } },
  emitters: [{ fx: 'chimney', pos: [4.2, 9.6, -15] }, { fx: 'pollen', pos: [0, 2, 4], size: [24, 4, 24] }],
  env: { sun: { dir: [-0.6, 0.45, 0.35] }, wind: [0.6, 0, 0.3], reverb: 'forest' },
  variants: { day: {}, night: { lighting: 'moonlit', ambience: 'swamp_night', emitters: [{ fx: 'fireflies', pos: [8, 1.5, 0], size: [30, 3, 30] }, { fx: 'fog', pos: [24, 0, -8], size: [20, 1, 20] }] } } };
