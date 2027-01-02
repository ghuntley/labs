// Small helpers shared by act 2 stage files. Pure data and maths.
import { clamp } from '../../../core/math.js';
export { walls, block, post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';

// Axis-aligned solid from corners.
export const B = (x0, y0, z0, x1, y1, z1, o = {}) => ({ min: [x0, y0, z0], max: [x1, y1, z1], ...o });
export const invisible = (x0, y0, z0, x1, y1, z1) => B(x0, y0, z0, x1, y1, z1, { hidden: true });

export function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
export const lineDist = (x, z, L) => { let d = 1e9; for (let i = 1; i < L.length; i++) d = Math.min(d, segDist(x, z, L[i - 1], L[i])); return d; };
// Distance outside a rectangle (0 inside).
export const rectDist = (x, z, [x0, z0, x1, z1]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));

// Ring of wall segments around (cx, cz). gap: [angle, halfWidth] left open. Angle 0 is +Z.
export function ring(cx, cz, r, h, n = 20, o = {}) {
  const out = [], seg = (2 * Math.PI * r) / n;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    if (o.gap && Math.abs(Math.atan2(Math.sin(a - o.gap[0]), Math.cos(a - o.gap[0]))) < o.gap[1]) continue;
    const y = o.y || 0;
    out.push({ box: [cx + Math.sin(a) * (r + 0.25), y + h / 2, cz + Math.cos(a) * (r + 0.25), seg * 1.15, h, 0.5], yaw: a, tag: o.tag || 'wall', surface: o.surface || 'stone' });
  }
  return out;
}
