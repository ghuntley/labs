export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const sat = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const inv = (a, b, v) => sat((v - a) / (b - a));
export const smooth = t => { t = sat(t); return t * t * (3 - 2 * t); };
export const sstep = (a, b, v) => smooth((v - a) / (b - a));
export const damp = (k, dt) => 1 - Math.exp(-k * dt);
export const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
export const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const turn = (a, b, d) => a + clamp(wrap(b - a), -d, d);
export const outCubic = t => 1 - (1 - sat(t)) ** 3;
export const inCubic = t => sat(t) ** 3;
export const outBack = (t, s = 1.70158) => { t = sat(t) - 1; return 1 + (s + 1) * t * t * t + s * t * t; };
export const outElastic = t => { t = sat(t); return t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1; };
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

export function rng(seed = 1) {
  let s = (seed >>> 0) || 0x9e3779b9;
  const r = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  r.chance = p => r() < p;
  r.sign = () => (r() < 0.5 ? -1 : 1);
  r.weighted = (arr, w) => {
    let tot = 0; for (const x of arr) tot += Math.max(0, w(x));
    let v = r() * tot;
    for (const x of arr) { v -= Math.max(0, w(x)); if (v <= 0) return x; }
    return arr[arr.length - 1];
  };
  return r;
}

function hash(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export const hash2 = hash;
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise(x, y); n += a; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; }
  return s / n;
}

// Critically-ish damped spring on a plain {x, v} holder.
export function spring(s, target, k, c, dt) {
  const n = dt > 0.02 ? Math.ceil(dt / 0.016) : 1, h = dt / n;
  for (let i = 0; i < n; i++) { s.v += ((target - s.x) * k - s.v * c) * h; s.x += s.v * h; }
  return s.x;
}

export const fmt = n => Math.round(n).toLocaleString('en-US');
