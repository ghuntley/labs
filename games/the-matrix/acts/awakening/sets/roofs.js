import { block, pillar, room, N, S, E, W } from '../../../core/kit.js';
import { rng } from '../../../core/util.js';

// Night rooftops. Each roof: [x0, z0, x1, z1, y]. The chase starts in the west, runs +X, then turns to +Z.
// Gaps grow from 3.5 to 8 m, then the 18 m chasm, then 11 m to the lit stairwell window.
export const ROOFS = [
  [-12, 0, 12, 26, 0],        // 0 corner roof
  [-10, 30, 10, 52, -1],      // 1
  [-4, 57.5, 16, 82, 0.5],    // 2
  [-2, 89, 18, 112, -0.5],    // 3
  [-6, 120, 14, 150, 0],      // 4 run-up
  [-10, 168, 14, 196, -3],    // 5 far roof with the hiding wall
  [-8, 207, 12, 222, 4],      // 6 stairwell building (not walkable)
  [-96, 2, -70, 22, 1],       // 7 hotel roof
  [-66.5, 0, -44, 20, 0.5],   // 8
  [-40, 4, -16, 24, 0],       // 9
];
export const GROUND = -34;
// Obstacles: [x, z, sx, sy, sz, kind]. Low ones (sy <= 1.3) can be vaulted.
export const OBST = [
  [-88, 6, 3.5, 2.8, 3, 'hut'], [-80, 12, 0.8, 1.0, 5, 'duct'], [-75, 18, 1.2, 1.1, 1.6, 'ac'],
  [-60, 5, 2.4, 0.9, 3, 'sky'], [-55, 11, 0.8, 1.0, 5, 'duct'], [-49, 16, 1.2, 1.1, 1.6, 'ac'],
  [-33, 19, 3.5, 2.8, 3, 'hut'], [-30, 11, 0.8, 1.0, 5, 'duct'], [-22, 17, 2.4, 0.9, 3, 'sky'],
  [8, 5, 3, 2.8, 3.5, 'hut'], [3, 15, 4, 1.0, 0.8, 'duct'], [-5, 20, 1.6, 1.1, 1.2, 'ac'], [7, 21, 1.6, 1.1, 1.2, 'ac'],
  [-5, 37, 3, 0.9, 2.4, 'sky'], [3, 41, 5, 1.0, 0.8, 'duct'], [6, 47, 1.6, 1.1, 1.2, 'ac'], [-6, 47, 1.6, 1.1, 1.2, 'ac'],
  [1, 64, 1.6, 1.1, 1.2, 'ac'], [10, 66, 3, 2.8, 3.5, 'hut'], [4, 72, 5, 1.0, 0.8, 'duct'], [11, 76, 3, 0.9, 2.4, 'sky'],
  [8, 95, 5, 1.0, 0.8, 'duct'], [2, 101, 3, 0.9, 2.4, 'sky'], [13, 102, 3, 2.8, 3.5, 'hut'], [7, 106, 1.6, 1.1, 1.2, 'ac'],
  [-2, 127, 1.6, 1.1, 1.2, 'ac'], [10, 130, 3, 0.9, 2.4, 'sky'],
  [-1, 139, 1.6, 1.1, 1.2, 'ac'], [9, 136, 2.4, 0.9, 3, 'sky'],
  [2, 184, 6, 3.2, 0.6, 'wall'], [5.3, 182.5, 0.6, 3.2, 3.6, 'wall'], [-6, 176, 1.6, 1.1, 1.2, 'ac'], [10, 176, 3, 0.9, 2.4, 'sky'],
];
export const TANKS = [[-84, 19], [-47, 3.5], [-36, 7.5], [-9, 3], [-7, 33], [13, 61], [1, 108], [11, 142], [-7, 190]];
export const roofAt = (x, z) => ROOFS.findIndex(r => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]);
const yAt = (x, z) => ROOFS[roofAt(x, z)][4];

// Stairwell interior inside roof 6: x -2..6, z 207.3..217, landing floor y = -6. Window at (2, -0.5..1.5, 207).
export const STAIR = { x0: -2, x1: 6, z0: 207.4, z1: 217, floor: -6, top: 4, win: [2, 0.6, 207.2] };
// Fire escape on the west face of roof 7. Landing at y = -8. `out` is how far the ladder stands off the wall;
// lamps and sign are [along the wall from z = 12, height].
export const ESCAPE = { x: -97.2, y: -8, z: 12, out: 0.5, lamps: [[1.1, -5.0], [-1.1, -1.4], [-3, -28], [5.6, -14], [-18, -10]], sign: [-12, -7] };
// The street canyon under the great leap. blocks: [x0, x1, side (-1 north, 1 south), height above the street].
export const CANYON = { z0: 150, z1: 168, x0: -150, x1: 130, walk: 3.2, cross: 24, lampH: 6.5, period: 130, tx: -85,
  blocks: [[-30, -6, -1, 32], [-52, -30, -1, 40], [-76, -52, -1, 30], [-104, -76, -1, 40], [-140, -104, -1, 30],
    [-34, -10, 1, 29], [-56, -34, 1, 36], [-80, -56, 1, 30], [-110, -80, 1, 36], [-140, -110, 1, 28],
    [32, 58, -1, 30], [58, 90, -1, 40], [90, 125, -1, 30], [32, 60, 1, 26], [60, 92, 1, 36], [92, 125, 1, 32]],
  // lamps: [x, side]. The view's lighting assumes this spacing of 16 m, staggered by 8.
  lamps: Array.from({ length: 16 }, (_, i) => [[-120 + i * 16, -1], [-112 + i * 16, 1]]).flat().filter(([x]) => Math.abs(x - 24) > 8) };

export const ROUTE = [[-94, 1, 12], [-72, 1, 12], [-64.5, 0.5, 11], [-46, 0.5, 11], [-38, 0, 11.5], [-18, 0, 12], [-10, 0, 12], [0, 0, 14], [1, 0, 24], [0, -1, 32], [-1, -1, 50], [3, 0.5, 59.5], [7, 0.5, 80], [5, -0.5, 91], [5, -0.5, 110], [4, 0, 122], [4, 0, 148.5], [3, -3, 171], [2, -3, 180]];
// Paths that stay clear of clutter.
const CLEAR = [ROUTE, [[2, -3, 180], [-3, -3, 182], [-3, -3, 196]], [[-3, -3, 186], [3, -3, 186]], [[-96, 1, 12], [-94, 1, 12]]];
const KEEP = [[-91, 15, 2.5], [6, 176, 3], [8, 149, 3], [4, 147, 5], [-80, 20, 3], [-78, 19, 3], [1.5, 186, 3], [4, 182, 3]];
function segDist(x, z, a, b) { const dx = b[0] - a[0], dz = b[2] - a[2], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz))); return Math.hypot(a[0] + dx * u - x, a[2] + dz * u - z); }
export const offRoute = (x, z) => { let d = 1e9; for (const L of CLEAR) for (let i = 1; i < L.length; i++) d = Math.min(d, segDist(x, z, L[i - 1], L[i])); return d; };

// Rooftop clutter flanking the route: [x, z, sx, sy, sz, kind].
export const CLUTTER = (() => {
  const r = rng(77), out = [];
  const K = { shed: [2.6, 2.6, 4], bill: [0.8, 5, 6], chim: [1.1, 2.4, 1.1], fan: [1.4, 1.2, 1.4], crates: [1.6, 1.0, 1.2], pipes: [0.7, 0.8, 4], vents: [1.2, 1.1, 1.2], mast: [1, 6, 1], fan2: [2.2, 1.2, 1.3] };
  const ORDER = ['shed', 'bill', 'shed', 'chim', 'mast', 'fan', 'pipes', 'crates', 'vents', 'fan2', 'chim', 'vents', 'crates'];
  const taken = [...OBST.map(o => [o[0], o[1], o[2] / 2, o[4] / 2]), ...TANKS.map(t => [t[0], t[1], 2.1, 2.1]), ...KEEP.map(k => [k[0], k[1], k[2], k[2]])];
  ROOFS.forEach(([x0, z0, x1, z1], i) => {
    if (i === 6) return; const alongX = i >= 7; let n = 0;
    for (let t = 0; t < ORDER.length * 24 && n < 10; t++) {
      const k = ORDER[Math.floor(t / 24)]; if (k === 'bill' && i % 2) continue; if (k === 'mast' && !(i % 2)) continue;
      let [sx, sy, sz] = K[k]; if (alongX) [sx, sz] = [sz, sx];
      // Keep the open ends free for take-off and landing.
      const mA = 3.5, mS = 0.6, ax = alongX || i === 0 ? mA : mS, az = alongX ? mS : mA;
      if (x1 - x0 < sx + 2 * ax || z1 - z0 < sz + 2 * az) continue;
      const x = +(x0 + ax + sx / 2 + r() * (x1 - x0 - sx - 2 * ax)).toFixed(2), z = +(z0 + az + sz / 2 + r() * (z1 - z0 - sz - 2 * az)).toFixed(2);
      let d = 1e9;
      for (const [u, v] of [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]]) d = Math.min(d, offRoute(x + u * sx / 2, z + v * sz / 2));
      if (d < (sy > 1.5 ? 3.2 : 2.4)) continue;
      if (taken.some(([a, b, c, e]) => Math.abs(a - x) < c + sx / 2 + 0.8 && Math.abs(b - z) < e + sz / 2 + 0.8)) continue;
      taken.push([x, z, sx / 2, sz / 2]); out.push([x, z, sx, sy, sz, k === 'fan2' ? 'fan' : k]); n++; t = (Math.floor(t / 24) + 1) * 24 - 1;
    }
  });
  return out;
})();

const cols = [];
ROOFS.forEach(([x0, z0, x1, z1, y], i) => {
  if (i === 6) {
    cols.push({ min: [x0, GROUND, z0], max: [x1, STAIR.floor, z1], mat: 'brick' });
    cols.push(...room(STAIR.x0, STAIR.z0, STAIR.x1, STAIR.z1, 10, { y: STAIR.floor, mat: 'wood', gaps: [{ side: 'n', at: 2, w: 2, sill: 5.6, h: 7.6 }] }));
    return;
  }
  cols.push({ min: [x0, GROUND, z0], max: [x1, y, z1], mat: 'concrete', tag: 'roof' });
  // Invisible side walls keep the runner on the route; the ends are open for leaping.
  const W_ = { min: [x0 - 0.3, y, z0], max: [x0, y + 3, z1], clip: true }, E_ = { min: [x1, y, z0], max: [x1 + 0.3, y + 3, z1], clip: true };
  const N_ = { min: [x0, y, z0 - 0.3], max: [x1, y + 3, z0], clip: true }, S_ = { min: [x0, y, z1], max: [x1, y + 3, z1 + 0.3], clip: true };
  if (i >= 7) cols.push(N_, S_, ...(i === 7 ? [W_] : [])); else if (i === 0) cols.push(N_, E_); else cols.push(W_, E_);
});
for (const [x, z, sx, sy, sz, k] of [...OBST, ...CLUTTER]) cols.push(block(x, z, sx, sy, sz, { y: yAt(x, z), mat: k === 'wall' || k === 'hut' || k === 'chim' ? 'brick' : 'metal', tag: sy <= 1.3 ? 'vault' : 'cover', cam: sy > 1.3 }));
for (const [x, z] of TANKS) cols.push(pillar(x, z, 1.8, 7, { y: yAt(x, z), mat: 'wood' }));
cols.push({ min: [-98.4, ESCAPE.y - 0.2, 9.5], max: [-96, ESCAPE.y, 14.5], mat: 'metal' });


export default {
  id: 'awk-roofs', look: 'matrix-night', ambience: 'wind_high', floor: null, killY: -60, bounds: [-130, -60, -20, 60, 60, 240],
  colliders: cols,
  anchors: { start: [-94, 1, 12, E], escape: [ESCAPE.x, ESCAPE.y, 12, E], alley: [-103, GROUND, 13.5, E],
    r1: [0, -1, 32, S], r2: [3, 0.5, 59.5, S], r3: [5, -0.5, 91, S], r4: [4, 0, 122, S], edge: [4, 0, 149, S], land: [3, -3, 172, S],
    hide: [2.5, -3, 185.2, S], dive: [-3, -3, 195, S], stair: [2, -6, 213.5, N], stair_exit: [2, -6, 216.4, S],
    cop1: [2, 0, 149, S], cop2: [6, 0, 149.2, S], cop3: [4.5, 0, 147.5, S] },
  props: { glass: { kind: 'pane', pos: [2, -0.4, 207.3], size: [2, 2, 0.05], mat: 'glass', breakable: true } },
  emitters: [{ fx: 'steam', pos: [-75, 2.2, 18] }, { fx: 'steam', pos: [6, 0.2, 47] }, { fx: 'steam', pos: [1, 1.7, 64] }, { fx: 'steam', pos: [-5, 1.2, 20] }, { fx: 'steam', pos: [-49, 1.7, 16] }, { fx: 'steam', pos: [7, 0.7, 106] }, { fx: 'steam', pos: [-2, 1.2, 127] }],
  env: { interior: false, sky: { type: 'night', zenith: '#030807', horizon: '#1c3029', glow: '#7a6440', gain: 0.6 }, fog: { density: 0.0035, color: '#12201b', falloff: 0.01, height: -30 }, wind: [1, 0, 0.4], wet: 0.75,
    sun: { dir: [0.5, 0.5, 0.6], color: '#78c8b8', intensity: 1.0, soft: 1.2 }, ambient: { sky: '#407068', ground: '#2a2018', intensity: 0.45 },
    grade: { contrast: 1.12, sat: 1.05, teal: 0.9, balance: [0.9, 1.05, 1.02] }, bloom: 0.11,
    vol: { density: 0.004, lights: 0.7, ambient: 0.06 }, autoExposure: [-0.3, 1.4], key: 0.085, windows: 0.12, windowGlow: 1.2, finish: { imperfect: 1, weather: 1.25, wear: 1.2, damp: 0.8, dust: 0.6 }, hdri: { id: 'night', match: 0.95, contrast: 0.7 }, grounding: 1.1, far: 2400 },
  layout: { roofs: ROOFS, obst: OBST, clutter: CLUTTER, route: ROUTE, tanks: TANKS, ground: GROUND, stair: STAIR, escape: ESCAPE, canyon: CANYON },
};
