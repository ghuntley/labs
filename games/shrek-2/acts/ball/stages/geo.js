// Layout helpers for act 3 stages. Pure data and maths.
import { clamp } from '../../../core/math.js';
export { walls, block, post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';

export const B = (x0, y0, z0, x1, y1, z1, o = {}) => ({ min: [Math.min(x0, x1), y0, Math.min(z0, z1)], max: [Math.max(x0, x1), y1, Math.max(z0, z1)], ...o });
export const inv = (x0, y0, z0, x1, y1, z1, o = {}) => B(x0, y0, z0, x1, y1, z1, { hidden: true, ...o });
// Invisible fence around a rectangle.
export const fence = (x0, z0, x1, z1, h = 8, y = -2) => [inv(x0 - 1, y, z0 - 1, x1 + 1, y + h, z0), inv(x0 - 1, y, z1, x1 + 1, y + h, z1 + 1), inv(x0 - 1, y, z0, x0, y + h, z1), inv(x1, y, z0, x1 + 1, y + h, z1)];

export function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
export const lineDist = (x, z, L) => { let d = 1e9; for (let i = 1; i < L.length; i++) d = Math.min(d, segDist(x, z, L[i - 1], L[i])); return d; };
export const rectOut = (x, z, x0, z0, x1, z1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));

// Ring of wall segments. gaps: [[angle, halfWidthRad]]. Angle 0 is +Z.
export function ring(cx, cz, r, h, n = 24, o = {}) {
  const out = [], seg = (2 * Math.PI * r) / n, y = o.y || 0, t = o.t || 0.6;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    if ((o.gaps || []).some(([g, w]) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < w)) continue;
    out.push({ box: [cx + Math.sin(a) * (r + t / 2), y + h / 2, cz + Math.cos(a) * (r + t / 2), seg * 1.2, h, t], yaw: a, tag: o.tag || 'wall', surface: o.surface || 'stone', ...(o.extra || {}) });
  }
  return out;
}
