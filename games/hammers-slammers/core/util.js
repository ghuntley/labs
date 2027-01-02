export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
export const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
export const turnTo = (a, b, d) => a + clamp(wrap(b - a), -d, d);
export const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Yaw 0 faces -Z; positive yaw turns left (counter-clockwise seen from above).
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
export const fwdX = yaw => -Math.sin(yaw), fwdZ = yaw => -Math.cos(yaw);

export function rng(seed) {
  let s = (typeof seed === 'string' ? hashStr(seed) : seed) >>> 0;
  const f = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + (b - a) * f();
  f.pick = a => a[Math.floor(f() * a.length)];
  f.int = (a, b) => a + Math.floor(f() * (b - a + 1));
  return f;
}
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// 2D value noise
export function makeNoise(seed) {
  const r = rng(seed), p = new Float32Array(512), perm = new Uint16Array(512);
  for (let i = 0; i < 256; i++) { p[i] = r(); perm[i] = i; }
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
  const n = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = p[perm[X] + Y & 255], b = p[perm[X + 1] + Y & 255], c = p[perm[X] + Y + 1 & 255], d = p[perm[X + 1] + Y + 1 & 255];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  n.fbm = (x, y, o = 4) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += n(x, y) * a; t += a; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; } return s / t; };
  n.ridge = (x, y, o = 4) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { const q = 1 - Math.abs(n(x, y) * 2 - 1); s += q * q * a; t += a; x = x * 2.1 + 3.1; y = y * 2.1 + 5.3; a *= 0.5; } return s / t; };
  return n;
}
