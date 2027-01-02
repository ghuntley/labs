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

// Small vector helpers on plain {x,y,z}.
export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const vadd = (a, b, k = 1) => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
export const vsub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const vlen = a => Math.hypot(a.x, a.y, a.z);
export const vdist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const vnorm = a => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
export const vmix = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u });
export const vdot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const vcross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

// A Catmull-Rom path through points, sampled by distance.
export function spline(pts) {
  const P = pts.map(p => (Array.isArray(p) ? v3(p[0], p[1], p[2]) : p)), n = P.length, S = [], D = [0];
  const get = i => P[clamp(i, 0, n - 1)];
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < 16; k++) {
    const t = k / 16, a = get(i - 1), b = get(i), c = get(i + 1), d = get(i + 2), f = q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
    S.push(v3(f('x'), f('y'), f('z')));
  }
  S.push({ ...P[n - 1] });
  for (let i = 1; i < S.length; i++) D.push(D[i - 1] + vdist(S[i - 1], S[i]));
  const len = D[D.length - 1];
  const at = d => { d = clamp(d, 0, len); let lo = 0, hi = D.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (D[m] <= d) lo = m; else hi = m; } return vmix(S[lo], S[hi], (d - D[lo]) / ((D[hi] - D[lo]) || 1)); };
  // Frame at distance d: position, forward, right, up.
  const frame = d => { const p = at(d), f = vnorm(vsub(at(Math.min(len, d + 2)), at(Math.max(0, d - 2)))), r = vnorm(vcross(f, { x: 0, y: 1, z: 0 })); return { p, f, r, u: vcross(r, f) }; };
  return { len, at, frame };
}
