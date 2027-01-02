// Helpers for writing set definitions.
export const NORTH = Math.PI, SOUTH = 0, EAST = Math.PI / 2, WEST = -Math.PI / 2;   // facings: -Z, +Z, +X, -X
export const block = (x, z, sx, sy, sz, o = {}) => ({ box: [x, (o.y || 0) + sy / 2, z, sx, sy, sz], ...o });
export const post = (x, z, r, h, o = {}) => ({ cyl: [x, o.y || 0, z, r, h], ...o });
export const mark = (x, z, yaw = 0, up = 0) => ({ at: [x, z], yaw, up });

// Four walls around x0..x1, z0..z1. doors: [{ side: 'n'|'s'|'e'|'w', at, w, h }]
export function walls(x0, z0, x1, z1, h = 3.5, o = {}) {
  const t = o.t || 0.3, y = o.y || 0, out = [], surface = o.surface || 'wood';
  for (const [side, a0, a1, f, alongX] of [['n', x0, x1, z0 - t / 2, 1], ['s', x0, x1, z1 + t / 2, 1], ['w', z0, z1, x0 - t / 2, 0], ['e', z0, z1, x1 + t / 2, 0]]) {
    const seg = (a, b, lo, hi) => { if (b - a > 0.01 && hi > lo) out.push({ ...(alongX ? { min: [a, lo, f - t / 2], max: [b, hi, f + t / 2] } : { min: [f - t / 2, lo, a], max: [f + t / 2, hi, b] }), surface }); };
    let a = a0;
    for (const d of (o.doors || []).filter(d => d.side === side).sort((p, q) => p.at - q.at)) { const hw = (d.w || 1.6) / 2; seg(a, d.at - hw, y, y + h); seg(d.at - hw, d.at + hw, y + (d.h || 2.8), y + h); a = d.at + hw; }
    seg(a, a1, y, y + h);
  }
  if (o.ceiling !== false) out.push({ min: [x0, y + h, z0], max: [x1, y + h + t, z1], surface, tag: 'ceiling' });
  return out;
}
// Ring of invisible wall segments around a play area.
export function fence(cx, cz, r, n = 24, h = 20) {
  return Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return { box: [cx + Math.sin(a) * r, h / 2 - 5, cz + Math.cos(a) * r, 2 * Math.PI * r / n + 0.5, h + 10, 1], yaw: a, ghost: true }; });
}
export function pen(x0, z0, x1, z1) { return walls(x0, z0, x1, z1, 60, { y: -20, t: 1, ceiling: false }).map(c => ({ ...c, ghost: true })); }
