export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };
export const dampAngle = (a, b, k, dt) => a + wrap(b - a) * (1 - Math.exp(-k * dt));
export const approach = (a, b, d) => (a < b ? Math.min(b, a + d) : Math.max(b, a - d));
export const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function rng(seed = 1) {
  let s = (seed >>> 0) || 1;
  const f = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + (b - a) * f();
  f.int = (a, b) => a + Math.floor(f() * (b - a + 1));
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  return f;
}
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }

// Seeded 2D value noise shared by simulation and rendering.
export function makeNoise(seed) {
  const r = rng(seed), P = new Float32Array(256 * 256);
  for (let i = 0; i < P.length; i++) P[i] = r();
  const n = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const x0 = ix & 255, x1 = (ix + 1) & 255, y0 = (iy & 255) << 8, y1 = ((iy + 1) & 255) << 8;
    const a = P[y0 | x0], b = P[y0 | x1], c = P[y1 | x0], d = P[y1 | x1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  n.fbm = (x, y, o = 4) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += a * n(x, y); t += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / t; };
  n.ridge = (x, y, o = 4) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { const v = 1 - Math.abs(n(x, y) * 2 - 1); s += a * v * v; t += a; a *= 0.5; x = x * 2.1 + 3.3; y = y * 2.1 + 7.9; } return s / t; };
  return n;
}

// Vertical field of view that keeps enough width in view on a tall screen.
export const fitFov = (fov, aspect, k = 0.6) => (aspect >= 1.2 ? fov : Math.min(100, fov * (1 + (1.2 - aspect) * k)));
