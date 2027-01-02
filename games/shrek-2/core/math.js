// Pure helpers. Vectors are [x, y, z]. Y is up; yaw 0 faces +Z and grows toward +X.
export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const toward = (v, goal, step) => (v < goal ? Math.min(goal, v + step) : Math.max(goal, v - step));
export const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const easeOut = t => 1 - (1 - clamp(t)) ** 3;
export const easeIn = t => clamp(t) ** 3;
export const easeInOut = t => ((t = clamp(t)) < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const backOut = t => { t = clamp(t) - 1; return 1 + 2.7 * t * t * t + 1.7 * t * t; };
export const linear = t => t;
export const EASE = { smooth, in: easeIn, out: easeOut, inOut: easeInOut, back: backOut, linear };

export const angle = a => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
export const dampAngle = (a, b, rate, dt) => a + angle(b - a) * (1 - Math.exp(-rate * dt));
export const turnToward = (a, b, step) => a + clamp(angle(b - a), -step, step);

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const along = (a, d, s) => [a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s];
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const damp3 = (a, b, rate, dt) => mix(a, b, 1 - Math.exp(-rate * dt));
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = a => Math.hypot(a[0], a[1], a[2]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const flatDist = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
export const norm = a => { const l = length(a); return l > 1e-9 ? scale(a, 1 / l) : [0, 0, 0]; };

export const forward = yaw => [Math.sin(yaw), 0, Math.cos(yaw)];
export const rightward = yaw => [-Math.cos(yaw), 0, Math.sin(yaw)];
export const yawTo = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]);
// Point offset from p in a frame facing yaw: r right, u up, f forward.
export const offset = (p, yaw, r, u, f) => [p[0] - Math.cos(yaw) * r + Math.sin(yaw) * f, p[1] + u, p[2] + Math.sin(yaw) * r + Math.cos(yaw) * f];

export function spline(pts, u) {
  if (pts.length === 1) return [...pts[0]];
  const n = pts.length - 1, x = clamp(u) * n, i = Math.min(n - 1, Math.floor(x)), t = x - i;
  const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n, i + 2)];
  return [0, 1, 2].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * (b[k] - c[k]) + d[k] - a[k]) * t * t * t));
}

export function rng(seed = 1) {
  let s = seed >>> 0;
  const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  r.chance = p => r() < p;
  return r;
}
export function hash(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193); return h >>> 0; }
// Smooth value noise in 0..1, for terrain shared by simulation and view.
export function noise(x, y, seed = 0) {
  const h = (i, j) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1442695041); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j);
  return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v);
}
export function fbm(x, y, oct = 4, seed = 0) { let s = 0, a = 0.5, t = 0; for (let i = 0; i < oct; i++) { s += a * noise(x, y, seed + i); t += a; a *= 0.5; x *= 2.03; y *= 2.03; } return s / t; }
