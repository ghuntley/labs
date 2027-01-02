// Set-building helpers for the wilds. Pure data, loaded eagerly.
import { set, clamp, mix, fbm, random } from '../swamp/kit/build.js';
import { toSegment, noise, spline } from '../../engine/math.js';
export * from '../swamp/kit/build.js';
export { noise };

export const sm = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const ss = (a, b, x) => sm((x - a) / (b - a));

// A wilds set: the shared view plus the extras in ./view.js, described by `wild`.
export const wild = (id, d) => set(id, { ...d, view: () => import('./view.js') });

// Nearest point on a 3D polyline: { d, y, s (metres along), side }.
export function along3(pts) {
  const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
  const f = (x, z) => {
    let d = 1e9, y = 0, s = 0, side = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], r = toSegment(x, z, a, b);
      if (r.d < d) { d = r.d; y = mix(a[1], b[1], r.t); s = mix(acc[i - 1], acc[i], r.t); side = Math.sign((b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0])); }
    }
    return { d, y, s, side };
  };
  f.len = acc.at(-1);
  // Point `s` metres along, `off` metres to the side (+ is the same hand as `side`).
  f.at = (s, off = 0) => {
    s = clamp(s, 0, f.len); let i = 1; while (i < pts.length - 1 && acc[i] < s) i++;
    const a = pts[i - 1], b = pts[i], l = acc[i] - acc[i - 1] || 1, t = (s - acc[i - 1]) / l, dx = (b[0] - a[0]) / l, dz = (b[2] - a[2]) / l;
    return [mix(a[0], b[0], t) - dz * off, mix(a[1], b[1], t), mix(a[2], b[2], t) + dx * off];
  };
  f.yaw = s => { const a = f.at(s - 1), b = f.at(s + 1); return Math.atan2(b[0] - a[0], b[2] - a[2]); };
  return f;
}
export const flat2 = pts => pts.map(p => [p[0], p[p.length - 1]]);
export const r2 = v => Math.round(v * 100) / 100;
// Smooth a control polyline.
export const smoothPath = (pts, n = 4) => Array.from({ length: (pts.length - 1) * n + 1 }, (_, i) => spline(pts.map(p => (p.length === 2 ? [p[0], 0, p[1]] : p)), i / ((pts.length - 1) * n)).map(r2));

// Invisible walls along both sides of a 3D path, tall enough for any climb.
export function rails(pts, half, o = {}) {
  const A = along3(pts), n = Math.max(2, Math.ceil(A.len / (o.step || 4))), out = [];
  const H = s => (typeof half === 'function' ? half(s) : half);
  for (const k of o.only ? [o.only] : [1, -1]) for (let i = 0; i < n; i++) {
    const s0 = A.len * i / n, s1 = A.len * (i + 1) / n, a = A.at(s0, H(s0) * k), b = A.at(s1, H(s1) * k);
    out.push(fenceSeg(a, b, o));
  }
  return out;
}
export function fenceSeg(a, b, o = {}) {
  const ax = a[0], az = a[a.length - 1], bx = b[0], bz = b[b.length - 1], y = a.length === 3 ? Math.min(a[1], b[1]) : o.y || 0;
  return { box: [r2((ax + bx) / 2), r2(y + 4), r2((az + bz) / 2), o.t || 0.8, o.h || 20, r2(Math.hypot(bx - ax, bz - az) + 0.6)], yaw: +Math.atan2(bx - ax, bz - az).toFixed(3), ghost: true, ...(o.id ? { id: o.id } : {}) };
}
export const fenceLine = (pts, o) => pts.slice(1).map((p, i) => fenceSeg(pts[i], p, o));

// Scattered points from a seeded generator: scatter(seed, n, r => [x, z] | null)
export function scatter(seed, n, f) { const r = random(seed), out = []; for (let i = 0; out.length < n && i < n * 30; i++) { const p = f(r, out.length); if (p) out.push(p.map(r2)); } return out; }
export const ridged = (x, z, seed = 1, o = 4) => 1 - Math.abs(fbm(x, z, seed, o)) * 2;
