// Small maths shared by every simulation.
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const wrap = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
export const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
export const turnTo = (a, b, d) => a + clamp(wrap(b - a), -d, d);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** Heading convention: yaw 0 faces +z, forward = (sin(yaw), cos(yaw)). */
export const yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

export function rng(seed = 1) {
  let s = (seed >>> 0) || 0x9e3779b9;
  const f = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + f() * (b - a);
  f.int = (a, b) => a + Math.floor(f() * (b - a + 1));
  f.pick = a => a[Math.floor(f() * a.length)];
  f.sign = () => (f() < .5 ? -1 : 1);
  f.sym = a => (f() * 2 - 1) * a;
  return f;
}
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }

function h2(x, y, s) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function noise(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(h2(xi, yi, s), h2(xi + 1, yi, s), u), lerp(h2(xi, yi + 1, s), h2(xi + 1, yi + 1, s), u), v);
}
export function fbm(x, y, o = 4, s = 0) { let a = .5, t = 0, n = 0; for (let i = 0; i < o; i++) { t += a * noise(x, y, s + i); n += a; a *= .5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return t / n; }
export function ridged(x, y, o = 4, s = 0) { let a = .5, t = 0, n = 0; for (let i = 0; i < o; i++) { const r = 1 - Math.abs(noise(x, y, s + i) * 2 - 1); t += a * r * r; n += a; a *= .5; x = x * 2.1 + 3.3; y = y * 2.1 + 7.9; } return t / n; }

export const fmtTime = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
