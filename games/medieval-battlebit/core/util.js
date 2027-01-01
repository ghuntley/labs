// Small deterministic helpers shared by the browser and the hub.
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (k, dt) => 1 - Math.exp(-k * dt);
export const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
// Yaw 0 looks toward -z; positive yaw turns left.
export const fx = yaw => -Math.sin(yaw);
export const fz = yaw => -Math.cos(yaw);
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
export const dist2 = (ax, az, bx, bz) => (ax - bx) ** 2 + (az - bz) ** 2;
export const turnTo = (a, b, d) => a + clamp(wrap(b - a), -d, d);

export function rng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  const r = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (a, b) => a + (b - a) * r();
  r.int = n => Math.floor(r() * n);
  r.pick = a => a[Math.floor(r() * a.length)];
  return r;
}

export function hash2(x, y, s = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function noise2(x, y, s = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), u = x - ix, v = y - iy;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const p = hash2(ix, iy, s), q = hash2(ix + 1, iy, s), r = hash2(ix, iy + 1, s), t = hash2(ix + 1, iy + 1, s);
  return p + (q - p) * a + (r - p) * b + (p - q - r + t) * a * b;
}

// Launch velocity to land a lob at distance d and height dy with speed v (or the least speed needed).
export function lob(d, dy, v, g, high = false) {
  const need = Math.sqrt(g * (dy + Math.hypot(d, dy))) * 1.08;
  if (v < need) v = need;
  const v2 = v * v, root = Math.sqrt(Math.max(0, v2 * v2 - g * (g * d * d + 2 * dy * v2)));
  const a = Math.atan2(v2 + (high ? root : -root), g * Math.max(d, 0.01));
  return { h: Math.cos(a) * v, v: Math.sin(a) * v, t: d / Math.max(0.01, Math.cos(a) * v) };
}
// Launch velocity for a lob that lands after exactly t seconds.
export function lobTimed(d, dy, t, g) { return { h: d / t, v: (dy + 0.5 * g * t * t) / t, t }; }
export const lobTime = (W, d) => W.thrown ? clamp(0.5 + d / 28, 0.6, 1.5) : clamp(1.3 + d / 55, 1.6, 3.6);
