// The ground: a widened strongpoint in the fire trench and the cratered
// field before it. x runs along the line (east +), -z runs out toward the
// far wire, y is up, and the lip of the trench is y = 0.
import { rng, clamp, smooth, lerp } from './rng.js';

export const L = {
  floorY: -1.9,
  stepY: -1.3,
  frontZ: -1.5,     // face of the front wall
  backZ: 0.9,       // face of the rear wall along the arms
  pitZ: 2.6,        // rear of the widened centre
  pitHalf: 2.3,
  armLen: 13,
  parapetY: 0.38,
  wireZ: -10,
  farZ: -50,
  enemyZ: -100,
};

// Centre line of each arm bends back toward the support line at its end.
export const armShift = x => { const a = Math.abs(x); return a < 9 ? 0 : (a - 9) * (a - 9) * 0.09; };

// Facings, clockwise from the front. yaw 0 looks toward -z.
export const FACINGS = ['front', 'right', 'dugout', 'left'];
export const FACING_YAW = { front: 0, right: -Math.PI / 2, dugout: Math.PI, left: Math.PI / 2 };

// Where people and things are.
export const SPOTS = {
  player: { x: 0, z: 0.2 },
  step: { x: 0, z: -1.05 },
  pike: { x: -4.4, z: -1.12 },
  pump: { x: -3.3, z: 0.5 },
  finch: { x: 4.6, z: -1.12 },
  stores: { x: 3.1, z: 0.5 },
  gong: { x: 2.9, z: -1.25 },
  officer: { x: -0.5, z: 3.55 },
  lantern: { x: 0.75, y: -0.52, z: 3.95 },
};

export const CRATERS = (() => {
  const r = rng(1917);
  const list = [
    { x: -9, z: -27, r: 3.8, d: 1.15, call: 0 },
    { x: 2.5, z: -31, r: 4.0, d: 1.2, call: 1 },
    { x: 11, z: -26, r: 3.7, d: 1.1, call: 2 },
    { x: -4.5, z: -17, r: 2.4, d: 0.85 },
    { x: 4.5, z: -18.5, r: 2.5, d: 0.9 },
    { x: -12, z: -18, r: 2.8, d: 0.95 },
    { x: 12.5, z: -16.5, r: 2.4, d: 0.85 },
    { x: -2.5, z: -24, r: 2.0, d: 0.7 },
  ];
  let guard = 0;
  while (list.length < 80 && guard++ < 4000) {
    const z = -r.range(14, 120), spread = 20 + (-z) * 0.8;
    const x = r.range(-spread, spread), rad = r.range(1.5, 4.4) * (z < -50 ? 1.35 : 1);
    if (list.some(c => Math.hypot(c.x - x, c.z - z) < (c.r + rad) * 1.0)) continue;
    list.push({ x, z, r: rad, d: rad * r.range(0.28, 0.38) });
  }
  return list;
})();
export const CALL_SPOTS = CRATERS.filter(c => c.call !== undefined);

export const TREES = [
  { x: -17, z: -24, h: 6, lean: 0.08, s: 1 },
  { x: 19, z: -36, h: 7.5, lean: -0.1, s: 2 },
  { x: -6, z: -48, h: 7, lean: 0.05, s: 3 },
  { x: -32, z: -44, h: 8.5, lean: -0.04, s: 4 },
  { x: 36, z: -55, h: 8, lean: 0.12, s: 5 },
  { x: 10, z: -64, h: 6.5, lean: -0.07, s: 6 },
  { x: -48, z: -70, h: 9, lean: 0.03, s: 7 },
  { x: 52, z: -78, h: 8, lean: -0.1, s: 8 },
  { x: -22, z: -78, h: 7.5, lean: 0.1, s: 9 },
  { x: 27, z: -22, h: 4.5, lean: 0.14, s: 10 },
];
// Stumps and posts that stand about the height of a man.
export const STUMPS = [
  { x: -13, z: -36, h: 1.5 }, { x: -3, z: -40, h: 1.7 }, { x: 8, z: -41, h: 1.45 },
  { x: -22, z: -33, h: 1.6 }, { x: 21, z: -28, h: 1.5 }, { x: 1, z: -54, h: 1.8 },
  { x: 16, z: -48, h: 1.6 }, { x: -26, z: -52, h: 1.7 }, { x: 6.5, z: -23.5, h: 1.1 },
];

function h2(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x, y); n += a; x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; a *= 0.5; }
  return s / n;
}

const CELL = 12, grid = new Map();
for (const c of CRATERS) {
  const R = c.r * 1.7;
  for (let i = Math.floor((c.x - R) / CELL); i <= Math.floor((c.x + R) / CELL); i++)
    for (let j = Math.floor((c.z - R) / CELL); j <= Math.floor((c.z + R) / CELL); j++) {
      const k = i * 1000 + j;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(c);
    }
}
const near = (x, z) => grid.get(Math.floor(x / CELL) * 1000 + Math.floor(z / CELL));

export function baseHeight(x, z) {
  const far = smooth(-4, -40, z);
  let h = (fbm(x * 0.045 + 3, z * 0.045, 3) - 0.5) * (0.4 + far * 2.4);
  h += (fbm(x * 0.35, z * 0.35, 2) - 0.5) * 0.3;
  h += (fbm(x * 0.16 + 40, z * 0.16, 3) - 0.5) * 1.1; // churned swells
  h += smooth(-8, -130, z) * 7; // the far side holds the higher ground
  return h * smooth(-2.5, -9, z);
}
export function craterDepth(x, z) {
  const list = near(x, z);
  if (!list) return 0;
  let h = 0;
  for (const c of list) {
    const dx = x - c.x, dz = z - c.z;
    let q = Math.hypot(dx, dz) / c.r;
    if (q > 1.7) continue;
    // No shell hole is round.
    const a = Math.atan2(dz, dx), ph = c.x * 1.7 + c.z;
    q *= 1 + 0.09 * Math.sin(a * 2 + ph) + 0.06 * Math.sin(a * 3 + ph * 2.3) + 0.03 * Math.sin(a * 7 + ph);
    if (q < 1) h -= c.d * (1 - q * q) * (1 - q * q * 0.3);
    h += c.d * 0.36 * (0.75 + 0.35 * Math.sin(a * 3 + ph * 1.3) + 0.15 * Math.sin(a * 8 + ph)) * Math.exp(-((q - 1.08) ** 2) / 0.07) * smooth(1.7, 1.4, q);
  }
  return h;
}
export const groundY = (x, z) => baseHeight(x, z) + craterDepth(x, z);
// Level of the standing water in the shell hole here, or -99.
export function poolY(x, z) {
  const list = near(x, z);
  if (!list) return -99;
  let best = null, bq = 1.25;
  for (const c of list) { const q = Math.hypot(x - c.x, z - c.z) / c.r; if (q < bq) { bq = q; best = c; } }
  if (!best) return -99;
  if (best.pool === undefined) {
    let rim = 1e9;
    for (let i = 0; i < 12; i++) rim = Math.min(rim, groundY(best.x + Math.cos(i * 0.5236) * best.r * 1.05, best.z + Math.sin(i * 0.5236) * best.r * 1.05));
    const fill = best.call !== undefined ? 0.16 : 0.2 + ((Math.abs(best.x * 7.31 + best.z * 3.7)) % 1) * 0.3;
    best.pool = Math.min(rim - 0.25, groundY(best.x, best.z) + best.d * fill);
  }
  return best.pool;
}
export function craterAt(x, z, k = 0.8) {
  const list = near(x, z);
  if (!list) return null;
  for (const c of list) if (Math.hypot(x - c.x, z - c.z) < c.r * k) return c;
  return null;
}
export const fieldHalf = z => clamp(10 + (-z) * 0.5, 10, 40);

// The crawl out to a calling place bends through the nearest shell hole.
export function routeTo(i) {
  const c = CALL_SPOTS[i];
  const mids = [CRATERS[3], CRATERS[4], CRATERS[4]];
  const m = i === 2 ? CRATERS[6] : mids[i];
  const a = { x: c.x * 0.25, z: -3.2 };
  // He lies against the far wall of the hole, out of the water and facing
  // home. The crawl comes round the side and ends a couple of paces off.
  const dl = Math.hypot(m.x - c.x, m.z - c.z), ux = (m.x - c.x) / dl, uz = (m.z - c.z) / dl;
  const man = { x: c.x - ux * c.r * 0.5, z: c.z - uz * c.r * 0.5 };
  const sd = ux > 0 ? 1 : -1;
  const end = { x: man.x + ux * 1.9 + uz * 1.7 * sd, z: man.z + uz * 1.9 - ux * 1.7 * sd };
  const pts = [a, { x: lerp(a.x, m.x, 0.5), z: L.wireZ }, { x: m.x, z: m.z }, end];
  let len = 0;
  const seg = [];
  for (let k = 0; k < pts.length - 1; k++) { const d = Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].z - pts[k].z); seg.push(d); len += d; }
  return { pts, seg, len, man, mid: (seg[0] + seg[1]) / len };
}
export function alongRoute(route, s) {
  let d = clamp(s) * route.len;
  for (let k = 0; k < route.seg.length; k++) {
    if (d <= route.seg[k] || k === route.seg.length - 1) {
      const t = clamp(d / route.seg[k]), a = route.pts[k], b = route.pts[k + 1];
      return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), dx: (b.x - a.x) / route.seg[k], dz: (b.z - a.z) / route.seg[k] };
    }
    d -= route.seg[k];
  }
}
