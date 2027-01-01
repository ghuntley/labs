// The Cradle: a hand-shaped plateau. Variants mirror it so each run reads a little differently.
import { I } from './data.js';
import { R } from './tuning.js';

export const N = R.mapSize;
export const CORE = { x: 29, y: 29, size: 6 };
export const VARIANTS = 4;

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hash2(x, y, s = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// [ore, cx, cy, rx, ry]
const FIELDS = [
  // inner ring: everything for the first era within reach of the Core
  ['iron', 20, 30, 3, 4.2],
  ['copper', 25, 19, 3.8, 2.8],
  ['carbon', 40, 43, 3, 2.8],
  ['quartz', 44, 27, 3, 3.4],
  ['iron', 41, 16, 3.6, 2.8],
  ['copper', 24, 45, 3.6, 2.8],
  // outer ring
  ['iron', 13, 45, 3.4, 4],
  ['copper', 51, 40, 3, 3.8],
  ['quartz', 34, 53, 4, 2.8],
  ['carbon', 12, 17, 3, 3.2],
  ['iron', 50, 51, 3.8, 3],
  ['quartz', 11, 33, 2.6, 3.4],
  ['copper', 33, 10, 3.6, 2.4],
  ['carbon', 53, 17, 2.8, 3],
  ['iron', 17, 54, 3, 2.4],
  ['star', 52, 31, 1.8, 2.4],
  ['star', 17, 10, 2.4, 1.8],
  ['star', 43, 55, 2.2, 1.8],
];
// Rock spires that block building: [cx, cy, r]
const ROCKS = [[15, 23, 1.2], [47, 35, 1.1], [33, 46, 1.2], [34, 15.5, 1], [19, 39, 1.1], [55, 46, 1.2], [9, 40, 1.2], [46, 10, 1.2]];

export const VOID = 0, GROUND = 1, ROCK = 2;

const cache = new Map();
export function makeMap(variant = 0) {
  variant = ((variant % VARIANTS) + VARIANTS) % VARIANTS;
  if (cache.has(variant)) return cache.get(variant);
  const ground = new Uint8Array(N * N), ore = new Int8Array(N * N).fill(-1);
  const fx = variant & 1, fy = variant & 2;
  const tx = x => (fx ? N - x : x), ty = y => (fy ? N - y : y);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    // sample in unmirrored space
    const sx = (fx ? N - 1 - x : x) + 0.5, sy = (fy ? N - 1 - y : y) + 0.5;
    const dx = sx - 32, dy = sy - 32;
    // squarish superellipse with a ragged rim
    const d = Math.pow(Math.pow(Math.abs(dx), 3) + Math.pow(Math.abs(dy), 3), 1 / 3);
    const rim = 28.2 + (noise(sx / 7, sy / 7, 3) - 0.5) * 5 + (noise(sx / 2.5, sy / 2.5, 4) - 0.5) * 1.6;
    let g = d < rim ? GROUND : VOID;
    const i = y * N + x;
    if (g) {
      for (const [k, cx, cy, rx, ry] of FIELDS) {
        const e = ((sx - cx) / rx) ** 2 + ((sy - cy) / ry) ** 2 + (noise(sx / 2, sy / 2, 9) - 0.5) * 0.5;
        if (e < 1) { ore[i] = I[k]; break; }
      }
      if (ore[i] < 0) for (const [cx, cy, r] of ROCKS) if (Math.hypot(sx - cx, sy - cy) < r + 0.3) g = ROCK;
    }
    ground[i] = g;
  }
  // keep every deposit on solid ground with a margin
  for (const [, cx, cy, rx, ry] of FIELDS) {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const sx = (fx ? N - 1 - x : x) + 0.5, sy = (fy ? N - 1 - y : y) + 0.5;
      if (((sx - cx) / (rx + 2.5)) ** 2 + ((sy - cy) / (ry + 2.5)) ** 2 < 1 && x > 1 && y > 1 && x < N - 2 && y < N - 2) {
        if (ground[y * N + x] === VOID) ground[y * N + x] = GROUND;
      }
    }
  }
  const map = {
    variant, ground, ore,
    fields: FIELDS.map(([k, cx, cy, rx, ry]) => ({ ore: I[k], x: tx(cx), y: ty(cy), rx, ry })),
    rocks: ROCKS.map(([cx, cy, r]) => ({ x: tx(cx), y: ty(cy), r })),
  };
  cache.set(variant, map);
  return map;
}
