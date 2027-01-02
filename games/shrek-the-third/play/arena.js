// The tournament glade used by the live modes and extra challenges.
import { scatter, ring, pillar } from '../core/kit.js';
import { smooth, fbm2, wrap } from '../core/math.js';
import { kitCollider, kitProp } from '../world/sizes.js';

export const EDGE = 22.5;   // radius of the barrier
export const MODEL = 'assets/play/glade.glb', MODEL_LO = 'assets/play/glade-lo.glb';
// A gap in the woods to the north frames the castle.
export const vista = (x, z) => z < 0 && Math.abs(x) < 10 - z * 0.35;
const lanes = [[[0, -20], [0, -90]], [[0, 20], [0, 90]], [[-20, 0], [-90, 0]], [[20, 0], [90, 0]]].map(pts => ({ pts, w: 4 }));
export const LANES = lanes.map(l => l.pts);
export const ground = (x, z) => {
  const d = Math.hypot(x, z); if (d < 40) return 0;
  const open = 0.35 + 0.65 * (z > 0 ? 1 : smooth((Math.abs(x) - (10 - z * 0.35)) / 25 + 0.3));
  return smooth((d - 40) / 70) * (16 + 18 * fbm2(x * 0.012, z * 0.012, 3, 4)) * open + smooth((d - 40) / 12) * 1.2 * (0.5 + fbm2(x * 0.08, z * 0.08, 2, 9));
};
export const TREES = scatter(200, [-130, -130, 130, 130], { seed: 11, gap: 5, avoid: [[0, 0, 39]], paths: lanes, ok: (x, z) => !vista(x, z) && Math.hypot(x, z) < 135, size: [0.9, 1.5] });
export const BUSHES = scatter(110, [-52, -52, 52, 52], { seed: 5, gap: 2.5, avoid: [[0, 0, 35]], paths: lanes, ok: (x, z) => Math.hypot(x, z) < 54 });

// Grandstands, as built by tests/shrek-the-third/play/build.py.
export const STANDS = [0, 1, 2, 3].map(i => {
  const royal = i === 2;
  return { a: Math.PI / 4 + i * Math.PI / 2, royal, r: 26, rows: royal ? 3 : 5, step: royal ? 1.5 : 1.05, rise: royal ? 0.45 : 0.5, base: royal ? 1.8 : 0.9, half: royal ? 0.288 : 0.36 };
});
export const inStand = (x, z, pad = 0) => { const d = Math.hypot(x, z), a = Math.atan2(x, z); return STANDS.some(s => d > s.r - 0.6 - pad && d < s.r + s.rows * s.step + 0.4 + pad && Math.abs(wrap(a - s.a)) < s.half + (s.royal ? 0.14 : 0.03) + pad / d); };
// Places on the benches: [x, y, z, yaw].
export function seats(s, gap = 0.95) {
  const out = [];
  for (let r = 0; r < s.rows; r++) {
    const d = s.r + (r + 0.5) * s.step + 0.05, n = Math.floor(2 * s.half * d / gap);
    for (let i = 0; i < n; i++) { const a = s.a - s.half + (i + 0.5 + (r % 2) * 0.3) / (n + 0.3) * 2 * s.half; out.push([Math.sin(a) * d, s.base + r * s.rise, Math.cos(a) * d, a + Math.PI]); }
  }
  return out;
}

export const COVER = [[7, 6, 'haybale', 'round'], [-8, 5, 'cart', 'hay'], [-6, -8, 'haybale', 'square'], [8, -7, 'boulder', 'mossy']];
const spots = Object.fromEntries(ring(0, 0, 13, 8).map((m, i) => ['s' + i, m]));
// Invisible wall just inside the barrier, and a stop that keeps the camera out of the stands.
const wall = Array.from({ length: 40 }, (_, i) => { const a = i / 40 * Math.PI * 2; return pillar(Math.sin(a) * 23.2, Math.cos(a) * 23.2, 2.2, 12, { clip: true }); });
const stop = STANDS.flatMap(s => Array.from({ length: 7 }, (_, i) => { const a = s.a - s.half + i / 6 * 2 * s.half, d = s.r + 1.6; return pillar(Math.sin(a) * d, Math.cos(a) * d, 2.2, 14, { walk: false, hit: false }); }));

const clear = { fog: { density: 0.0013, sun: 0.7 }, ambient: 0.95, volumetrics: 0.6, grade: { contrast: 1.08, saturation: 1.12, vignette: 0.3 } };
export default {
  id: 'p-glade', look: 'golden', ambience: 'crowd', bounds: [-30, -5, -30, 30, 40, 30], floor: 0, floorMat: 'dirt',
  colliders: [...wall, ...stop, ...COVER.map(([x, z, k]) => kitCollider(k, [x, 0, z], k === 'boulder' ? { scale: 0.7, mat: 'stone' } : {})).filter(Boolean)],
  marks: { start: [0, 0, -6, 0], center: [0, 0, 0, 0], ...spots },
  props: Object.fromEntries([[11, 0], [-11, 1], [0, 11], [3, -11], [10, -3]].map(([x, z], i) => ['c' + i, kitProp(i % 2 ? 'barrel' : 'crate', [x, 0, z], { solid: true, breakable: true, coins: 3 })])),
  emitters: [{ fx: 'dust_motes', pos: [0, 2, 0], size: [36, 5, 36], rate: 0.6 }, { fx: 'birds', pos: [0, 30, -60], size: [80, 10, 40] }],
  env: { ...clear, sun: { el: 36, az: 100, intensity: 3.8 } },
  kit: ['oak', 'pine', 'birch', 'apple_tree', 'bush', 'flowers', 'fern', 'tent', 'haybale', 'cart', 'boulder', 'rocks', 'castle_far', 'brazier', 'stall', 'weapon_rack', 'dummy', 'target', 'wagon', 'throne', 'c_crates', 'c_kegs', 'c_sacks', 'c_straw', 'c_produce', 'crate', 'barrel', 'log', 'stump', 'mushrooms', 'signpost', 'house', 'c_pebbles', 'c_weeds'],
  variants: {
    title: { look: 'golden', ambience: 'garden', floorMat: 'grass', emitters: [{ fx: 'pollen', pos: [0, 2, -6], size: [24, 4, 12] }, { fx: 'butterflies', pos: [2, 1.2, -8], size: [14, 2, 8], rate: 0.4 }, { fx: 'birds', pos: [10, 28, -90], size: [60, 8, 30] }],
      env: { sun: { el: 22, az: 68, intensity: 4 }, fog: { density: 0.0016, sun: 0.9 }, volumetrics: 0.8, grade: { contrast: 1.06, saturation: 1.12, vignette: 0.3, exposure: 1.15 } } },
    dusk: { look: 'dusk', emitters: [{ fx: 'embers', pos: [0, 2, 0], size: [40, 5, 40], rate: 0.5 }], env: { sun: { el: 24, az: -110, intensity: 3.2 }, fog: { density: 0.0018 }, ambient: 1.25, lamps: 1.4, lampGlow: 1.4, grade: { contrast: 1.06, exposure: 1.35, vignette: 0.35 } } },
    day: { look: 'day', env: { sun: { el: 38, az: 40, intensity: 3.6 }, fog: { density: 0.001 } } },
    night: { look: 'night', ambience: 'night', emitters: [{ fx: 'fireflies', pos: [0, 1.5, 0], size: [40, 3, 40] }] },
  },
  view: () => import('./arena.view.js'),
};
