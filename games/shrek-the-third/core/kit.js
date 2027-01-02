// Helpers for describing set collision and layout. Metres. Yaws: N faces -Z, S +Z, E +X, W -X.
import { rng, lerp, smooth, clamp, fbm2 } from './math.js';
export const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;

// Walls around an interior. gaps: [{side:'n'|'s'|'e'|'w', at, w, h, sill}]
export function room(x0, z0, x1, z1, h = 4, o = {}) {
  const y = o.y || 0, t = o.t || 0.3, mat = o.mat || 'stone', out = [];
  const side = (s, a0, a1, fixed, alongX) => {
    const seg = (a, b, ya, yb) => { if (b - a < 0.01 || yb - ya < 0.01) return; out.push(alongX ? { min: [a, ya, fixed - t / 2], max: [b, yb, fixed + t / 2], mat } : { min: [fixed - t / 2, ya, a], max: [fixed + t / 2, yb, b], mat }); };
    let a = a0;
    for (const g of (o.gaps || []).filter(g => g.side === s).sort((p, q) => p.at - q.at)) { const w = (g.w || 1.6) / 2; seg(a, g.at - w, y, y + h); seg(g.at - w, g.at + w, y + (g.h || 2.8), y + h); if (g.sill) seg(g.at - w, g.at + w, y, y + g.sill); a = g.at + w; }
    seg(a, a1, y, y + h);
  };
  if (!o.skip?.includes('n')) side('n', x0, x1, z0 - t / 2, true);
  if (!o.skip?.includes('s')) side('s', x0, x1, z1 + t / 2, true);
  if (!o.skip?.includes('w')) side('w', z0, z1, x0 - t / 2, false);
  if (!o.skip?.includes('e')) side('e', z0, z1, x1 + t / 2, false);
  if (o.ceiling !== false) out.push({ min: [x0, y + h, z0], max: [x1, y + h + t, z1], mat, tag: 'ceiling' });
  return out;
}
export const block = (x, z, sx, sy, sz, o = {}) => ({ box: [x, (o.y || 0) + sy / 2, z, sx, sy, sz], ...o });
export const pillar = (x, z, r, h, o = {}) => ({ cyl: [x, o.y || 0, z, r, h], ...o });
// Invisible walls around a rectangle.
export const fence = (x0, z0, x1, z1, h = 20, y = -5) => [{ min: [x0 - 1, y, z0 - 1], max: [x1 + 1, y + h, z0], clip: true }, { min: [x0 - 1, y, z1], max: [x1 + 1, y + h, z1 + 1], clip: true }, { min: [x0 - 1, y, z0], max: [x0, y + h, z1], clip: true }, { min: [x1, y, z0], max: [x1 + 1, y + h, z1], clip: true }];
// Marks in a ring facing the centre (or outward).
export const ring = (cx, cz, r, n, o = {}) => Array.from({ length: n }, (_, i) => { const a = (o.from || 0) + (o.arc ?? Math.PI * 2) * (o.arc && n > 1 ? i / (n - 1) : i / n); return [cx + Math.sin(a) * r, o.y || 0, cz + Math.cos(a) * r, o.out ? a : a + Math.PI]; });
// Distance from (x,z) to a polyline of [x,z] or [x,y,z] points.
export function distToPath(x, z, pts) {
  let best = Infinity; const P = p => (p.length === 2 ? p : [p[0], p[2]]);
  for (let i = 1; i < pts.length; i++) { const [ax, az] = P(pts[i - 1]), [bx, bz] = P(pts[i]), dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, t = clamp(((x - ax) * dx + (z - az) * dz) / l); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t)); }
  return best;
}
// Rolling ground with flattened pads: hills({amp, scale, seed, base, flat:[{x,z,r,y,edge}], tilt:[dy per m x, dy per m z]})
export function hills(o = {}) {
  const amp = o.amp ?? 3, sc = 1 / (o.scale ?? 40), seed = o.seed ?? 1, base = o.base ?? 0;
  return (x, z) => {
    let y = base + fbm2(x * sc, z * sc, o.octaves ?? 3, seed) * amp * 2 + (o.tilt ? o.tilt[0] * x + o.tilt[1] * z : 0);
    for (const f of o.flat || []) { const d = Math.hypot(x - f.x, z - f.z); y = lerp(f.y ?? base, y, smooth((d - f.r) / (f.edge ?? f.r))); }
    return o.shape ? o.shape(x, z, y) : y;
  };
}
// Deterministic scatter of [x, z] points in a rectangle, avoiding circles and paths.
export function scatter(n, [x0, z0, x1, z1], o = {}) {
  const r = rng(o.seed || 1), out = [], gap = o.gap ?? 1;
  for (let i = 0; i < n * 20 && out.length < n; i++) {
    const x = r.range(x0, x1), z = r.range(z0, z1);
    if ((o.avoid || []).some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar)) continue;
    if ((o.paths || []).some(p => distToPath(x, z, p.pts) < (p.w || 3))) continue;
    if (out.some(p => Math.hypot(p[0] - x, p[1] - z) < gap)) continue;
    if (o.ok && !o.ok(x, z)) continue;
    out.push([x, z, r() * Math.PI * 2, r.range(...(o.size || [0.8, 1.25]))]);
  }
  return out; // [x, z, yaw, scale]
}
