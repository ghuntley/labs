// Pure layout helpers shared by stage data, scenes and views.
import { clamp, smooth, spline } from '../../../core/math.js';

export function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l);
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
export const lineDist = (x, z, L) => { let d = 1e9; for (let i = 1; i < L.length; i++) d = Math.min(d, segDist(x, z, L[i - 1], L[i])); return d; };
// Signed distance outside an axis-aligned rectangle (0 inside).
export const rectOut = (x, z, x0, z0, x1, z1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
export const ramp01 = (v, a, b) => smooth((v - a) / (b - a));
export const box = (x0, y0, z0, x1, y1, z1, o = {}) => ({ min: [Math.min(x0, x1), y0, Math.min(z0, z1)], max: [Math.max(x0, x1), y1, Math.max(z0, z1)], ...o });
export const inv = (x0, z0, x1, z1, h = 6, y = 0) => box(x0, y, z0, x1, y + h, z1, { hidden: true });

// A route resampled at even spacing. pts: [[x,y,z],...]
export function route(pts, step = 2) {
  const raw = [], n = Math.max(8, pts.length * 24);
  for (let i = 0; i <= n; i++) raw.push(spline(pts, i / n));
  const acc = [0]; for (let i = 1; i < raw.length; i++) acc.push(acc[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][2] - raw[i - 1][2]));
  const len = acc.at(-1), m = Math.max(2, Math.ceil(len / step)), P = []; let j = 0;
  for (let i = 0; i <= m; i++) {
    const d = (i / m) * len; while (j < acc.length - 2 && acc[j + 1] < d) j++;
    const t = clamp((d - acc[j]) / (acc[j + 1] - acc[j] || 1)); P.push([0, 1, 2].map(k => raw[j][k] + (raw[j + 1][k] - raw[j][k]) * t));
  }
  const seg = len / m;
  const R = {
    pts: P, len, seg,
    at(d) { const f = clamp(d / seg, 0, m - 1e-6), i = Math.floor(f), t = f - i, a = P[i], b = P[i + 1]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; },
    yaw(d) { const a = R.at(clamp(d - 1.5, 0, len - 3)), b = R.at(clamp(d - 1.5, 0, len - 3) + 3); return Math.atan2(b[0] - a[0], b[2] - a[2]); },
    // Point `side` metres to the right of the route.
    side(d, side, up = 0) { const p = R.at(d), y = R.yaw(d); return [p[0] - Math.cos(y) * side, p[1] + up, p[2] + Math.sin(y) * side]; },
    // Nearest point: { d, off (signed, + right), y }
    near(x, z, hint) {
      let i0 = 0, i1 = m - 1; if (hint !== undefined) { const c = Math.round(hint / seg); i0 = Math.max(0, c - 12); i1 = Math.min(m - 1, c + 12); }
      let best = 1e18, bi = i0, bt = 0;
      for (let i = i0; i <= i1; i++) {
        const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1));
        const ex = x - a[0] - dx * t, ez = z - a[2] - dz * t, e = ex * ex + ez * ez; if (e < best) { best = e; bi = i; bt = t; }
      }
      const a = P[bi], b = P[bi + 1], dx = b[0] - a[0], dz = b[2] - a[2], cr = (x - a[0]) * dz - (z - a[2]) * dx;
      return { d: (bi + bt) * seg, off: (cr > 0 ? -1 : 1) * Math.sqrt(best), y: a[1] + (b[1] - a[1]) * bt };
    },
  };
  return R;
}
