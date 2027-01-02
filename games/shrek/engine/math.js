// Vector and easing helpers. Points are [x, y, z] in metres. Yaw 0 faces +Z, positive yaw turns toward +X.
export const TAU = Math.PI * 2;
export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const follow = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
export const toward = (v, goal, step) => (v < goal ? Math.min(goal, v + step) : Math.max(goal, v - step));
export const angle = a => a - TAU * Math.round(a / TAU);
export const turn = (a, b, step) => a + clamp(angle(b - a), -step, step);
export const followAngle = (a, b, rate, dt) => a + angle(b - a) * (1 - Math.exp(-rate * dt));

export const EASE = {
  linear: t => t,
  smooth: t => t * t * (3 - 2 * t),
  in: t => t * t * t,
  out: t => 1 - (1 - t) ** 3,
  inOut: t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  back: t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
  bounce: t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; },
};
export const ease = e => (typeof e === 'function' ? e : EASE[e] || EASE.smooth);

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const along = (a, d, k) => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const length = a => Math.hypot(a[0], a[1], a[2]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
export const unit = a => { const l = length(a); return l > 1e-9 ? scale(a, 1 / l) : [0, 0, 1]; };
export const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const follow3 = (a, b, rate, dt) => mix3(a, b, 1 - Math.exp(-rate * dt));
export const ahead = yaw => [Math.sin(yaw), 0, Math.cos(yaw)];
export const heading = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]);
// Point offset from p in a frame facing `yaw`: right, up, forward.
export const offset = (p, yaw, right, up, fwd) => [p[0] - Math.cos(yaw) * right + Math.sin(yaw) * fwd, p[1] + up, p[2] + Math.sin(yaw) * right + Math.cos(yaw) * fwd];

// Catmull-Rom through points, t in 0..1.
export function spline(pts, t) {
  if (pts.length === 1) return [...pts[0]];
  const n = pts.length - 1, x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)), u = x - i;
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
  return [0, 1, 2].map(k => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * u * u * u));
}
export function pathLength(pts) { let l = 0; for (let i = 1; i < pts.length; i++) l += dist(pts[i - 1], pts[i]); return l; }
// Point at distance d along a polyline: { pos, yaw, done }.
export function alongPath(pts, d) {
  for (let i = 1; i < pts.length; i++) {
    const l = dist(pts[i - 1], pts[i]);
    if (d <= l || i === pts.length - 1) return { pos: mix3(pts[i - 1], pts[i], l ? clamp(d / l) : 1), yaw: heading(pts[i - 1], pts[i]), done: i === pts.length - 1 && d >= l };
    d -= l;
  }
  return { pos: [...pts[0]], yaw: 0, done: true };
}

export function random(seed = 1) {
  let s = seed >>> 0;
  const r = () => { s = (s + 0x9e3779b9) >>> 0; let t = Math.imul(s ^ (s >>> 16), 0x21f0aaad); t = Math.imul(t ^ (t >>> 15), 0x735a2d97); return ((t ^ (t >>> 15)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.pick = list => list[Math.floor(r() * list.length)];
  return r;
}
export function hash(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193); return h >>> 0; }

// Deterministic 2D value noise in -1..1.
export function noise(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const h = (i, j) => { let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seed, 1442695041); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1; };
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return mix(mix(h(xi, yi), h(xi + 1, yi), u), mix(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
}
export function fbm(x, y, seed = 0, octaves = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < octaves; i++) { s += a * noise(x * f, y * f, seed + i); a *= 0.5; f *= 2.03; } return s; }

// Distance in XZ from point to segment, with the parameter t.
export function toSegment(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[b.length - 1] - a[a.length - 1], az = a[a.length - 1];
  const t = clamp(((x - a[0]) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1));
  return { d: Math.hypot(x - a[0] - dx * t, z - az - dz * t), t };
}
