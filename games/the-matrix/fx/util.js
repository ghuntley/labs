// Small helpers shared across fx. No DOM, no three.js.
import { SURFACES } from '../core/vocab.js';

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeOut = t => 1 - (1 - clamp(t)) ** 3;
export const easeOut5 = t => 1 - (1 - clamp(t)) ** 5;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const TAU = Math.PI * 2;

export function makeRng(seed = 1) {
  let s = (seed >>> 0) || 0x9e3779b9;
  const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.seed = v => { s = (v >>> 0) || 0x9e3779b9; };
  r.range = (a, b) => a + (b - a) * r();
  r.sym = (a = 1) => (r() * 2 - 1) * a;
  r.int = n => Math.floor(r() * n);
  r.pick = a => a[Math.floor(r() * a.length)];
  // Stochastic rounding keeps sparse effects alive on low tiers.
  r.count = n => { const f = Math.floor(n); return f + (r() < n - f ? 1 : 0); };
  r.dir = (out = [0, 0, 0]) => { const z = r() * 2 - 1, a = r() * TAU, q = Math.sqrt(1 - z * z); out[0] = q * Math.cos(a); out[1] = z; out[2] = q * Math.sin(a); return out; };
  // Direction inside a cone around unit vector d. spread 0..1 (1 ≈ hemisphere).
  r.cone = (d, spread, out = [0, 0, 0]) => {
    const [tx, ty, tz, bx, by, bz] = basis(d);
    const c = 1 - r() * spread, s2 = Math.sqrt(Math.max(0, 1 - c * c)), a = r() * TAU, u = Math.cos(a) * s2, v = Math.sin(a) * s2;
    const x = d[0] * c + tx * u + bx * v, y = d[1] * c + ty * u + by * v, z = d[2] * c + tz * u + bz * v;
    out[0] = x; out[1] = y; out[2] = z; return out;
  };
  return r;
}
export function hash1(n) { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n ^= n >>> 16; return (n >>> 0) / 4294967296; }
export function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; }
// Smooth 1D value noise in -1..1.
export function noise1(x, seed = 0) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash1(i * 7919 + seed * 104729), hash1((i + 1) * 7919 + seed * 104729), u) * 2 - 1; }

const _b = [0, 0, 0, 0, 0, 0];
export function basis(d, out = _b) {
  const [x, y, z] = d; let ax = 0, ay = 1, az = 0; if (Math.abs(y) > 0.9) { ax = 1; ay = 0; }
  let tx = ay * z - az * y, ty = az * x - ax * z, tz = ax * y - ay * x; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
  out[0] = tx; out[1] = ty; out[2] = tz; out[3] = y * tz - z * ty; out[4] = z * tx - x * tz; out[5] = x * ty - y * tx; return out;
}
// Accepts [x,y,z], {x,y,z}, an Object3D, an actor or {pos}. Returns a fresh array or null.
export function vec(v, fb = null) {
  if (v == null) return fb;
  if (Array.isArray(v) || ArrayBuffer.isView(v)) return v.length === 2 ? [v[0], 0, v[1]] : [+v[0] || 0, +v[1] || 0, +v[2] || 0];
  if (v.isObject3D) { v.updateWorldMatrix?.(true, false); const e = v.matrixWorld.elements; return [e[12], e[13], e[14]]; }
  if (typeof v.x === 'number') return [v.x, v.y, v.z];
  if (v.pos) return vec(v.pos, fb);
  if (v.root) return vec(v.root, fb);
  if (typeof v === 'function') return vec(v(), fb);
  return fb;
}
export function unit(v, fb = [0, 1, 0]) { const a = vec(v); if (!a) return fb; const l = Math.hypot(a[0], a[1], a[2]); return l > 1e-6 ? [a[0] / l, a[1] / l, a[2] / l] : fb; }
export const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// Colour -> linear [r,g,b]. Arrays are taken as linear already; hex and css go through sRGB decode.
const NAMED = { white: 0xffffff, black: 0, red: 0xff2010, green: 0x30ff60, blue: 0x3060ff, orange: 0xff8020, yellow: 0xffd040, cyan: 0x40e0ff, grey: 0x808080, gray: 0x808080, purple: 0xa040ff };
const s2l = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export function hex(h) { return [s2l(((h >> 16) & 255) / 255), s2l(((h >> 8) & 255) / 255), s2l((h & 255) / 255)]; }
export function color(c, fb = [1, 1, 1]) {
  if (c == null) return fb;
  if (typeof c === 'number') return hex(c);
  if (Array.isArray(c)) return c.some(v => v > 8) ? c.map(v => s2l(v / 255)) : [c[0], c[1], c[2]];
  if (typeof c.r === 'number') return [c.r, c.g, c.b];
  if (typeof c === 'string') {
    if (NAMED[c] !== undefined) return hex(NAMED[c]);
    let m = /^#?([0-9a-f]{6})$/i.exec(c); if (m) return hex(parseInt(m[1], 16));
    m = /^#([0-9a-f]{3})$/i.exec(c); if (m) return hex(parseInt(m[1].replace(/./g, '$&$&'), 16));
  }
  return fb;
}
export const toHex = c => { const f = v => { v = clamp(v); return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); }; return (f(c[0]) << 16) | (f(c[1]) << 8) | f(c[2]); };

// Map a SURFACES id, a MATERIALS id or a loose name to a surface class.
const SURF_RULES = [
  [/paper_screen|cardboard/, 'paper'], [/carpet/, 'carpet'],
  [/glass|mirror|screen|window|crystal/, 'glass'], [/water|puddle|liquid|goo/, 'water'],
  [/marble|granite|stone|terrazzo|rock/, 'stone'], [/brick/, 'brick'], [/plaster|wallpaper|ceiling|drywall|stucco/, 'plaster'],
  [/tile|ceramic|porcelain|vase/, 'tile'], [/wood|plank|crate|table|chair|door|desk/, 'wood'],
  [/metal|chrome|brass|copper|corrugated|steel|iron|car|grate/, 'metal'], [/carpet|rug|tatami/, 'carpet'],
  [/dirt|soil|mud|gravel|sand|grass|foliage|ground/, 'dirt'], [/flesh|skin|body|organic|blood/, 'flesh'],
  [/paper|cardboard|book/, 'paper'], [/fabric|curtain|cloth|leather|cushion|sofa/, 'fabric'], [/concrete|asphalt|pavement|cement/, 'concrete'],
];
const surfCache = new Map();
export function surfaceOf(s, fb = 'concrete') {
  if (!s || typeof s !== 'string') return fb;
  if (SURFACES.includes(s)) return s;
  let r = surfCache.get(s);
  if (r === undefined) { const l = s.toLowerCase(); r = (SURF_RULES.find(([re]) => re.test(l)) || [0, null])[1]; surfCache.set(s, r); }
  return r || fb;
}
// Look of each surface: chip colour, dust colour, dust amount, sparks, chips.
export const SURF = {
  concrete: { chip: hex(0x8a8a84), dust: hex(0xa8a8a0), dusty: 1, spark: 0.15, chips: 1, hole: 'hole_concrete', hard: 1 },
  stone: { chip: hex(0x9a9c98), dust: hex(0xc4c8c4), dusty: 1.3, spark: 0.2, chips: 1.5, hole: 'hole_stone', hard: 1 },
  brick: { chip: hex(0x8a4a38), dust: hex(0xa08070), dusty: 1, spark: 0.1, chips: 1.1, hole: 'hole_concrete', hard: 1 },
  plaster: { chip: hex(0xcfc8b8), dust: hex(0xd8d2c4), dusty: 1.6, spark: 0, chips: 1.3, hole: 'hole_plaster', hard: 0.5 },
  wood: { chip: hex(0x9a7048), dust: hex(0x8a7458), dusty: 0.5, spark: 0, chips: 1.2, hole: 'hole_wood', hard: 0.5 },
  metal: { chip: hex(0x55585c), dust: hex(0x707070), dusty: 0.25, spark: 1.4, chips: 0.2, hole: 'hole_metal', hard: 1 },
  glass: { chip: hex(0xb8d0d0), dust: hex(0xc0d0d0), dusty: 0.1, spark: 0.1, chips: 1, hole: 'hole_glass', hard: 0.6 },
  tile: { chip: hex(0xd0d4cc), dust: hex(0xc8c8c0), dusty: 0.7, spark: 0.2, chips: 1.2, hole: 'hole_tile', hard: 1 },
  carpet: { chip: hex(0x5a4a44), dust: hex(0x8a8078), dusty: 0.6, spark: 0, chips: 0.3, hole: 'hole_soft', hard: 0 },
  dirt: { chip: hex(0x5a4a3a), dust: hex(0x8a7860), dusty: 1.5, spark: 0, chips: 1, hole: 'hole_dirt', hard: 0.2 },
  water: { chip: hex(0x8098a0), dust: hex(0xc0d0d8), dusty: 0.5, spark: 0, chips: 0, hole: null, hard: 0 },
  flesh: { chip: hex(0x600808), dust: hex(0x600808), dusty: 0, spark: 0, chips: 0, hole: null, hard: 0 },
  paper: { chip: hex(0xd8d4c8), dust: hex(0xc8c4b8), dusty: 0.3, spark: 0, chips: 0.8, hole: 'hole_soft', hard: 0 },
  fabric: { chip: hex(0x6a645c), dust: hex(0x9a948a), dusty: 0.5, spark: 0, chips: 0.4, hole: 'hole_soft', hard: 0 },
};
