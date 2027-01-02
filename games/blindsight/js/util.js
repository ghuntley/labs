export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const easeOut = t => 1 - (1 - clamp(t, 0, 1)) ** 3;
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const turn = (a, b, k, dt) => a + wrap(b - a) * (1 - Math.exp(-k * dt));
export const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function rng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  const f = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + (b - a) * f();
  f.int = (a, b) => a + Math.floor(f() * (b - a + 1));
  f.pick = a => a[Math.floor(f() * a.length)];
  return f;
}
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// Smooth value noise shared by simulation and scenery.
function h2(x, y, s) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = h2(xi, yi, s), b = h2(xi + 1, yi, s), c = h2(xi, yi + 1, s), d = h2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, s = 0, oct = 4) {
  let a = 0.5, t = 0, n = 0;
  for (let i = 0; i < oct; i++) { t += a * noise(x, y, s + i); n += a; a *= 0.5; const nx = x * 1.6 + y * 1.2; y = y * 1.6 - x * 1.2; x = nx; }
  return t / n;
}
// Sharp crests for mountains.
export function ridge(x, y, s = 0, oct = 5) {
  let a = 0.5, t = 0, n = 0, w = 1;
  for (let i = 0; i < oct; i++) { let v = 1 - Math.abs(noise(x, y, s + i) * 2 - 1); v *= v; t += v * a * w; n += a; w = clamp(v * 1.8, 0.2, 1); a *= 0.5; const nx = x * 1.6 + y * 1.2; y = y * 1.6 - x * 1.2; x = nx; }
  return t / n;
}

// The centre line of a flight, d metres along.
export const FLIGHT_M = 2000;
export function course(name, d) {
  const k = { comet: 1, ben: 0.8, storm: 1.3, thorns: 1.2, escape: 1 }[name] ?? 1, s = Math.min(1, Math.max(0, d / 200));
  return { x: Math.sin(d * 0.004) * 30 * k * s, y: Math.sin(d * 0.0055 + 1) * 12 * k * s - (name === 'thorns' || name === 'ben' ? d * 0.08 : 0), z: -d };
}
