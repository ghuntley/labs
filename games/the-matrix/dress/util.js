// Small pure helpers. Vectors are plain [x, y, z] arrays.

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const madd = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
export const norm = (a, d = [0, 1, 0]) => { const l = len(a); return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : d; };
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// Accepts [x,y,z], [x,z] and {x,y,z}.
export function vec(v, d = null) {
  if (!v) return d;
  if (Array.isArray(v) || ArrayBuffer.isView(v)) {
    if (v.length === 2) return [+v[0], 0, +v[1]];
    return v.length >= 3 && Number.isFinite(+v[0] + +v[1] + +v[2]) ? [+v[0], +v[1], +v[2]] : d;
  }
  if (typeof v === 'object' && Number.isFinite(v.x + v.y + v.z)) return [v.x, v.y, v.z];
  return d;
}

export function hash(s) {
  if (typeof s === 'number' && Number.isFinite(s)) return (Math.imul(s | 0, 2654435761) ^ Math.floor((s % 1) * 1e6)) >>> 0;
  s = String(s); let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// Seeded generator with the usual conveniences.
export function rng(seed = 1) {
  let s = hash(seed) || 1;
  const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.pick = a => a[Math.floor(r() * a.length)];
  r.chance = p => r() < p;
  r.sign = () => (r() < 0.5 ? -1 : 1);
  r.jit = k => (r() * 2 - 1) * k;
  r.gauss = () => (r() + r() + r() - 1.5) / 1.5;
  // Stochastic rounding, so that 0.3 expected items appear three times in ten.
  r.count = x => { const f = Math.floor(x); return f + (r() < x - f ? 1 : 0); };
  r.shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  r.weighted = (list, w = e => e.w ?? 1) => {
    let t = 0; for (const e of list) t += Math.max(0, w(e));
    if (t <= 0) return list[0];
    let x = r() * t; for (const e of list) { x -= Math.max(0, w(e)); if (x <= 0) return e; }
    return list[list.length - 1];
  };
  r.fork = k => rng(hash(k) ^ Math.floor(r() * 4294967296));
  return r;
}

// Smooth value noise in 0..1, for clumping.
export function noise2(x, y, seed = 0) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const h = (a, b) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 1442695041); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v);
}

// Colours as sRGB triples in 0..1.
export function srgb(c, d = [1, 1, 1]) {
  if (c == null) return d;
  if (typeof c === 'number') return [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
  if (typeof c === 'string') {
    let s = c.trim().replace(/^#|^0x/, '');
    if (s.length === 3) s = s.replace(/./g, '$&$&');
    const n = parseInt(s, 16);
    return /^[0-9a-f]{6}$/i.test(s) ? srgb(n) : d;
  }
  if (Array.isArray(c)) return c.some(v => v > 1) ? c.slice(0, 3).map(v => v / 255) : c.slice(0, 3);
  if (c.isColor) return [c.r, c.g, c.b].map(toSrgb);
  return d;
}
export const toLin = v => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
export const toSrgb = v => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
export const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

// Column-major 4x4 helpers for placement, without three.js.
export function trs(p, yaw = 0, s = 1, pitch = 0, roll = 0) {
  const [sx, sy, sz] = Array.isArray(s) ? s : [s, s, s];
  const cy = Math.cos(yaw), ny = Math.sin(yaw), cx = Math.cos(pitch), nx = Math.sin(pitch), cz = Math.cos(roll), nz = Math.sin(roll);
  // R = Ry * Rx * Rz
  const m00 = cy * cz + ny * nx * nz, m01 = -cy * nz + ny * nx * cz, m02 = ny * cx;
  const m10 = cx * nz, m11 = cx * cz, m12 = -nx;
  const m20 = -ny * cz + cy * nx * nz, m21 = ny * nz + cy * nx * cz, m22 = cy * cx;
  return [m00 * sx, m10 * sx, m20 * sx, 0, m01 * sy, m11 * sy, m21 * sy, 0, m02 * sz, m12 * sz, m22 * sz, 0, p[0], p[1], p[2], 1];
}
export function basisM(p, X, Y, Z, s = 1) {
  const [sx, sy, sz] = Array.isArray(s) ? s : [s, s, s];
  return [X[0] * sx, X[1] * sx, X[2] * sx, 0, Y[0] * sy, Y[1] * sy, Y[2] * sy, 0, Z[0] * sz, Z[1] * sz, Z[2] * sz, 0, p[0], p[1], p[2], 1];
}
export const xform = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
// World bounds of a local box under m.
export function xbox(m, b) {
  const o = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < 8; i++) {
    const p = xform(m, [b[i & 1 ? 3 : 0], b[i & 2 ? 4 : 1], b[i & 4 ? 5 : 2]]);
    for (let k = 0; k < 3; k++) { if (p[k] < o[k]) o[k] = p[k]; if (p[k] > o[k + 3]) o[k + 3] = p[k]; }
  }
  return o;
}

// Distance from point p to segment ab, and the parameter along it.
export function segDist(p, a, b) {
  const d = sub(b, a), l2 = dot(d, d), t = l2 > 1e-12 ? clamp(dot(sub(p, a), d) / l2) : 0;
  return { d: dist(p, madd(a, d, t)), t };
}
// Does segment ab pass through box b grown by r?
export function segBox(a, b, B, r = 0) {
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 3; i++) {
    const d = b[i] - a[i], lo = B[i] - r, hi = B[i + 3] + r;
    if (Math.abs(d) < 1e-9) { if (a[i] < lo || a[i] > hi) return false; continue; }
    let u = (lo - a[i]) / d, v = (hi - a[i]) / d; if (u > v) { const t = u; u = v; v = t; }
    if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) return false;
  }
  return true;
}
export const boxHit = (a, b, r = 0) => a[0] - r < b[3] && a[3] + r > b[0] && a[1] - r < b[4] && a[4] + r > b[1] && a[2] - r < b[5] && a[5] + r > b[2];
export const inBox = (p, b, r = 0) => p[0] >= b[0] - r && p[0] <= b[3] + r && p[1] >= b[1] - r && p[1] <= b[4] + r && p[2] >= b[2] - r && p[2] <= b[5] + r;
export function boxDist(p, b) {
  const dx = Math.max(b[0] - p[0], 0, p[0] - b[3]), dy = Math.max(b[1] - p[1], 0, p[1] - b[4]), dz = Math.max(b[2] - p[2], 0, p[2] - b[5]);
  return Math.hypot(dx, dy, dz);
}

// Normalise the many ways an area can be written into [x0,y0,z0,x1,y1,z1].
export function areaBox(a) {
  if (!a) return null;
  const fix = b => [Math.min(b[0], b[3]), Math.min(b[1], b[4]), Math.min(b[2], b[5]), Math.max(b[0], b[3]), Math.max(b[1], b[4]), Math.max(b[2], b[5])];
  if (Array.isArray(a)) {
    if (a.length === 6 && a.every(Number.isFinite)) return fix(a);
    if (a.length === 4 && a.every(Number.isFinite)) return fix([a[0], -1e4, a[1], a[2], 1e4, a[3]]);
    if (a.length === 2 && vec(a[0]) && vec(a[1])) return fix([...vec(a[0]), ...vec(a[1])]);
    return null;
  }
  if (a.box || a.area) return areaBox(a.box || a.area);
  if (a.min && a.max) { const p = vec(a.min), q = vec(a.max); return p && q ? fix([...p, ...q]) : null; }
  const p = vec(a.pos || a.at || a.center);
  if (p && a.size) { const s = typeof a.size === 'number' ? [a.size, a.size, a.size] : vec(a.size); return [p[0] - s[0] / 2, p[1] - s[1] / 2, p[2] - s[2] / 2, p[0] + s[0] / 2, p[1] + s[1] / 2, p[2] + s[2] / 2]; }
  if (p) { const r = a.r ?? a.radius ?? 1, h = a.h ?? a.height ?? 2.5; return [p[0] - r, p[1] - 0.5, p[2] - r, p[0] + r, p[1] + h, p[2] + r]; }
  return null;
}

// World bounds of a simulation prop ({pos, size, rot}).
export function propBox(p) {
  const s = p.size || [0.5, 0.5, 0.5], a = p.rot?.[1] ?? p.yaw ?? 0, c = Math.abs(Math.cos(a)), n = Math.abs(Math.sin(a));
  const ex = (c * s[0] + n * s[2]) / 2, ez = (n * s[0] + c * s[2]) / 2;
  return [p.pos[0] - ex, p.pos[1], p.pos[2] - ez, p.pos[0] + ex, p.pos[1] + s[1], p.pos[2] + ez];
}
// Things that fly through a scene for a moment. Clearing their whole path would empty the set.
export const roamer = p => /sentinel|squid|swarm|marker|debris|spark|bullet|fx/.test(`${p.kind || ''} ${p.model || ''}`);
