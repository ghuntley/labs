// Hand-shaped, rotationally symmetric battlefields.
// Side 0 starts in the south-west; side 1 is the same layout turned 180°.
import { R } from './rules.js';

export const N = R.mapSize;
export const DEEP = 0, FLAT = 1, LAND = 2, ROCK = 3;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(x, y, s) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Shapes: ['c', x, z, r] circle, ['l', x1, z1, x2, z2, r] capsule. Only side 0's half is authored.
export const MAPS = [
  {
    key: 'shoals', name: 'Sunken Shoals', theme: 0, blurb: 'Twin tidal fords flank a broken causeway.',
    home: [20, 76],
    land: [['c', 21, 75, 17], ['c', 16, 44, 9.5], ['c', 48, 48, 11], ['l', 26, 68, 42, 54, 4.2], ['l', 18, 62, 16, 50, 4], ['c', 50, 82, 8.5], ['l', 34, 79, 44, 81, 3.6]],
    flats: [['l', 22, 42, 40, 46, 4.5], ['l', 33, 33, 43, 43, 3.5], ['l', 52, 78, 62, 70, 4], ['c', 30, 30, 7], ['l', 20, 38, 27, 32, 4], ['c', 36, 62, 7]],
    rocks: [['c', 30, 70, 1.8], ['c', 12, 62, 1.6], ['c', 41, 47, 1.6], ['c', 24, 47, 1.5]],
    lodes: [[11, 85], [10, 42], [52, 88]],
    spires: [[48, 48], [30, 30]],
    caches: [[33, 62, 100], [40, 36, 150]],
  },
  {
    key: 'atoll', name: 'Ember Atoll', theme: 1, blurb: 'A ring around a drowned heart. Raise land to cut across.',
    home: [19, 77],
    land: [['c', 20, 76, 16], ['c', 14, 48, 9], ['l', 17, 64, 14, 54, 5], ['c', 48, 83, 9], ['l', 32, 80, 42, 83, 5],
      ['c', 24, 26, 8], ['l', 15, 42, 21, 31, 3.8], ['c', 48, 48, 7.5]],
    flats: [['l', 55, 82, 68, 76, 4.5], ['l', 29, 31, 43, 44, 3.6], ['l', 29, 67, 43, 53, 3.2], ['c', 36, 60, 5]],
    rocks: [['c', 27, 68, 1.7], ['c', 10, 64, 2], ['l', 44, 76, 47, 76, 1.3]],
    lodes: [[10, 86], [8, 49], [48, 89]],
    spires: [[48, 48], [24, 26]],
    caches: [[36, 60, 100], [62, 79, 150]],
  },
  {
    key: 'rime', name: 'Rimefjord', theme: 2, blurb: 'Frozen shelves split by a channel only the tide, or you, can bridge.',
    home: [22, 78],
    land: [['c', 22, 77, 16], ['l', 22, 77, 60, 80, 10], ['c', 66, 78, 10], ['c', 14, 56, 8], ['l', 18, 66, 15, 60, 5], ['c', 48, 48, 9],
      ['l', 66, 72, 56, 54, 3.6], ['c', 40, 64, 5]],
    flats: [['l', 40, 70, 40, 66, 4], ['l', 42, 60, 45, 55, 3.5], ['l', 14, 50, 16, 40, 4], ['c', 17, 36, 7.5], ['l', 23, 38, 40, 45, 3.4], ['c', 30, 52, 4], ['l', 30, 52, 38, 62, 2.5]],
    rocks: [['c', 38, 82, 1.8], ['c', 52, 74, 2], ['c', 28, 66, 1.5]],
    lodes: [[12, 86], [9, 55], [70, 84]],
    spires: [[48, 48], [17, 36]],
    caches: [[40, 64, 100], [30, 52, 150]],
  },
];

const rot = (x, z) => [N - x, N - z];
function rotShape(s) {
  return s[0] === 'c' ? ['c', N - s[1], N - s[2], s[3]] : ['l', N - s[1], N - s[2], N - s[3], N - s[4], s[5]];
}
export function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  let t = l ? ((px - ax) * dx + (pz - az) * dz) / l : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = px - ax - dx * t, ez = pz - az - dz * t;
  return Math.sqrt(ex * ex + ez * ez);
}
function sdf(shapes, x, z) {
  let d = 1e9;
  for (const s of shapes) {
    const v = s[0] === 'c' ? Math.hypot(x - s[1], z - s[2]) - s[3] : segDist(x, z, s[1], s[2], s[3], s[4]) - s[5];
    // smooth union
    const k = 2.5, h = Math.max(k - Math.abs(d - v), 0) / k;
    d = Math.min(d, v) - h * h * k * 0.25;
  }
  return d;
}
const both = list => [...list, ...list.map(rotShape)];
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const cache = new Map();
export function getMap(index) {
  index = ((index | 0) % MAPS.length + MAPS.length) % MAPS.length;
  if (cache.has(index)) return cache.get(index);
  const def = MAPS[index];
  const land = both(def.land), flats = both(def.flats), rocks = both(def.rocks);
  const height = new Float32Array(N * N), kind = new Uint8Array(N * N);
  const mirror = list => [...list, ...list.map(p => [...rot(p[0], p[1]), ...p.slice(2)])];
  const sp = def.spires.map((p, i) => ({ x: p[0], z: p[1] }));
  for (let i = 1; i < def.spires.length; i++) { const [x, z] = rot(...def.spires[i]); sp.push({ x, z }); }
  const homes = [{ x: def.home[0], z: def.home[1] }, { x: N - def.home[0], z: N - def.home[1] }];
  const lodes = mirror(def.lodes).map((p, i) => ({ x: p[0], z: p[1], home: i % def.lodes.length === 0 }));
  // Outposts sit on a fixed pad between lode and the approach.
  for (const l of lodes) {
    let tx = N / 2, tz = N / 2;
    const near = homes.reduce((a, h) => Math.hypot(h.x - l.x, h.z - l.z) < Math.hypot(a.x - l.x, a.z - l.z) ? h : a);
    if (l.home) { tx = near.x; tz = near.z; }
    else {
      // aim at the centre of the island the lode sits on
      let best = null, bd = 1e9;
      for (const s of land) if (s[0] === 'c') { const d = Math.hypot(s[1] - l.x, s[2] - l.z); if (d < bd) { bd = d; best = s; } }
      tx = best[1] + (N / 2 - best[1]) * 0.05; tz = best[2] + (N / 2 - best[2]) * 0.05;
    }
    const d = Math.hypot(tx - l.x, tz - l.z) || 1;
    l.px = Math.round(l.x + (tx - l.x) / d * 6); l.pz = Math.round(l.z + (tz - l.z) / d * 6);
  }
  const keep = [...homes.map(h => [h.x, h.z, 9]), ...lodes.map(l => [l.x, l.z, 4]), ...lodes.map(l => [l.px, l.pz, 5]), ...sp.map(s => [s.x, s.z, 5])];

  for (let z = 0; z < N / 2; z++) for (let x = 0; x < N; x++) {
    const cx = x + 0.5, cz = z + 0.5;
    const wob = (noise(cx * 0.18, cz * 0.18, index + 3) - 0.5) * 3.2 + (noise(cx * 0.5, cz * 0.5, index + 9) - 0.5) * 1.0;
    let dl = sdf(land, cx, cz) + wob;
    let df = Math.min(sdf(flats, cx, cz) + wob, dl - 1.6);
    for (const [kx, kz, kr] of keep) {
      const d = Math.hypot(cx - kx, cz - kz) - kr;
      dl = Math.min(dl, d);
    }
    df = Math.min(df, dl);
    const edge = Math.min(cx, cz, N - cx, N - cz);
    const push = Math.max(0, 5 - edge) * 3;
    dl += push; df += push;
    // deep -> flat -> land profile
    let h = -3.0 + 3.0 * sstep(4, -0.5, df);
    h = h * (1 - sstep(1.5, -1.5, dl)) + 1.25 * sstep(1.5, -1.5, dl);
    if (dl < -1.5) h = 1.25 + Math.min(0.5, (-dl - 1.5) * 0.04) * noise(cx * 0.12, cz * 0.12, 77);
    let k = dl < 0 ? LAND : df < 0 ? FLAT : DEEP;
    if (k !== DEEP && sdf(rocks, cx, cz) + wob * 0.3 < 0) k = ROCK;
    const i = z * N + x, j = (N - 1 - z) * N + (N - 1 - x);
    height[i] = height[j] = h; kind[i] = kind[j] = k;
  }
  const map = {
    index, def, name: def.name, theme: def.theme, height, kind, homes, lodes, spires: sp,
    caches: mirror(def.caches).map(p => ({ x: p[0], z: p[1], gold: p[2] })),
  };
  cache.set(index, map);
  return map;
}

// Tide level over time: hold low, rise, hold high, fall.
export function tideAt(t) {
  const p = R.tidePeriodSec, u = (((t % p) + p) % p) / p;
  // 0-.35 low, .35-.5 rising, .5-.85 high, .85-1 falling
  let k;
  if (u < 0.35) k = 0; else if (u < 0.5) k = sstep(0.35, 0.5, u); else if (u < 0.85) k = 1; else k = 1 - sstep(0.85, 1, u);
  return R.tideLow + (R.tideHigh - R.tideLow) * k;
}
// Seconds until the flats next change between dry and flooded.
export function tideInfo(t) {
  const p = R.tidePeriodSec, u = (((t % p) + p) % p) / p;
  const flipUp = 0.425, flipDown = 0.925;
  const high = u >= flipUp && u < flipDown;
  const next = high ? flipDown : u < flipUp ? flipUp : 1 + flipUp;
  return { high, next: (next - u) * p, level: tideAt(t), phase: u };
}
