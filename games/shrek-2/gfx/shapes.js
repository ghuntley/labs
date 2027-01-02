// Ground shapes shared by terrain layers, scatter and water. Pure logic.
// A shape is any of:
//   (x, z, y, slope) => 0..1 | boolean
//   [x0, z0, x1, z1] rectangle, [x, z, r] circle
//   { rect:[x0,z0,x1,z1] } { circle:[x,z,r] } { ellipse:[x,z,rx,rz] } { path:[[x,z],...], width } { poly:[[x,z],...] }
//   { box:[cx,cz,sx,sz], yaw }   each with optional `soft` (metres of feathering) and `invert`
//   or a list of shapes (their union).
import { fbm } from '../core/math.js';

const sm = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const xz = p => (p.length >= 3 ? [p[0], p[2]] : p);

export function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
export function lineDist(x, z, L) { let d = Infinity; for (let i = 1; i < L.length; i++) d = Math.min(d, segDist(x, z, L[i - 1], L[i])); return L.length === 1 ? Math.hypot(x - L[0][0], z - L[0][1]) : d; }
function polyDist(x, z, P) {
  let d = Infinity, inside = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[j], b = P[i]; d = Math.min(d, segDist(x, z, a, b));
    if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside ? -d : d;
}

// Signed distance outside the shape in metres, or null when it has none.
export function sdf(s) {
  if (!s || typeof s === 'function') return null;
  if (Array.isArray(s)) {
    if (typeof s[0] === 'number') return s.length === 3 ? sdf({ circle: s }) : sdf({ rect: s });
    const fs = s.map(sdf); return fs.every(Boolean) ? (x, z) => Math.min(...fs.map(f => f(x, z))) : null;
  }
  if (s.rect) { const [a, b, c, d] = s.rect.length === 6 ? [s.rect[0], s.rect[2], s.rect[3], s.rect[5]] : s.rect; const x0 = Math.min(a, c), x1 = Math.max(a, c), z0 = Math.min(b, d), z1 = Math.max(b, d);
    return (x, z) => { const dx = Math.max(x0 - x, x - x1), dz = Math.max(z0 - z, z - z1); return dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : Math.max(dx, dz); }; }
  if (s.circle) { const [cx, cz, r] = s.circle.length === 4 ? [s.circle[0], s.circle[2], s.circle[3]] : s.circle; return (x, z) => Math.hypot(x - cx, z - cz) - r; }
  if (s.ellipse) { const [cx, cz, rx, rz] = s.ellipse; return (x, z) => (Math.hypot((x - cx) / rx, (z - cz) / rz) - 1) * Math.min(rx, rz); }
  if (s.path || s.line) { const L = (s.path || s.line).map(xz), w = (s.width ?? (s.r ? s.r * 2 : 2)) / 2; return (x, z) => lineDist(x, z, L) - w; }
  if (s.poly || s.polygon) { const P = (s.poly || s.polygon).map(xz); return (x, z) => polyDist(x, z, P); }
  if (s.box) { const B = s.box, [cx, cz, sx, sz] = B.length === 6 ? [B[0], B[2], B[3], B[5]] : B, c = Math.cos(s.yaw || 0), n = Math.sin(s.yaw || 0);
    return (x, z) => { const lx = (x - cx) * c - (z - cz) * n, lz = (x - cx) * n + (z - cz) * c, dx = Math.abs(lx) - sx / 2, dz = Math.abs(lz) - sz / 2; return dx > 0 || dz > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : Math.max(dx, dz); }; }
  if (s.cyl) return sdf({ circle: [s.cyl[0], s.cyl[2], s.cyl[3]] });
  if (s.min && s.max) return sdf({ rect: [s.min[0], s.min[2], s.max[0], s.max[2]] });
  if (s.hx !== undefined && s.x !== undefined) return sdf({ box: [s.x, s.z, s.hx * 2, s.hz * 2], yaw: s.yaw });
  if (s.r !== undefined && s.x !== undefined) return sdf({ circle: [s.x, s.z, s.r] });
  return null;
}

// -> (x, z, y, slope) => 0..1
export function mask(s, soft = 0.6) {
  if (s === undefined || s === null) return () => 0;
  if (typeof s === 'number') return () => s;
  if (typeof s === 'function') return (x, z, y, k) => { const v = +s(x, z, y, k); return v > 0 ? Math.min(1, v) : 0; };
  if (Array.isArray(s) && typeof s[0] !== 'number') { const fs = s.map(e => mask(e, soft)); return (x, z, y, k) => { let m = 0; for (const f of fs) { m = Math.max(m, f(x, z, y, k)); if (m >= 1) break; } return m; }; }
  if (s.noise !== undefined && !sdf(s)) { const n = typeof s.noise === 'object' ? s.noise : { scale: s.noise }; const sc = n.scale || 12, th = n.threshold ?? 0.5, w = n.soft ?? 0.08, seed = n.seed || 3; return (x, z) => sm((fbm(x / sc, z / sc, 3, seed) - th) / w + 0.5); }
  const f = sdf(s); if (!f) return () => 0;
  const w = Math.max(1e-3, s.soft ?? soft), wob = s.wobble ?? 0, pad = s.pad ?? 0;
  return (x, z) => { let d = f(x, z) - pad; if (wob) d += (fbm(x / 4, z / 4, 2, 9) - 0.5) * 2 * wob; const v = sm(0.5 - d / w); return s.invert ? 1 - v : v; };
}

// 0..1 inside [lo, hi] with feathered ends. A single number means "above".
export function band(r, soft) {
  if (r === undefined || r === null) return null;
  const [lo, hi] = Array.isArray(r) ? [r[0] ?? -Infinity, r[1] ?? Infinity] : [r, Infinity];
  return v => (lo === -Infinity || lo === null ? 1 : sm((v - lo) / soft + 0.5)) * (hi === Infinity ? 1 : sm((hi - v) / soft + 0.5));
}

// Rectangle around any shape, or null.
export function extent(s) {
  if (!s || typeof s !== 'object') return null;
  if (Array.isArray(s)) {
    if (typeof s[0] === 'number') return boundsOf(s);
    const all = s.map(extent); if (!all.length || !all.every(Boolean)) return null;
    return [Math.min(...all.map(b => b[0])), Math.min(...all.map(b => b[1])), Math.max(...all.map(b => b[2])), Math.max(...all.map(b => b[3]))];
  }
  if (s.invert) return null;
  if (s.rect) return boundsOf(s.rect);
  if (s.circle) { const c = s.circle; return c.length === 4 ? boundsOf([c[0], c[2], c[3]]) : boundsOf(c); }
  if (s.cyl) return boundsOf([s.cyl[0], s.cyl[2], s.cyl[3]]);
  if (s.ellipse) { const [x, z, a, b] = s.ellipse; return [x - a, z - b, x + a, z + b]; }
  if (s.min && s.max) return [s.min[0], s.min[2], s.max[0], s.max[2]];
  if (s.box) { const B = s.box, [x, z, w, d] = B.length === 6 ? [B[0], B[2], B[3], B[5]] : B, r = s.yaw ? Math.hypot(w, d) / 2 : 0; return r ? [x - r, z - r, x + r, z + r] : [x - w / 2, z - d / 2, x + w / 2, z + d / 2]; }
  const pts = s.poly || s.polygon || s.path || s.line;
  if (!pts?.length) return null;
  const w = s.path || s.line ? (s.width ?? (s.r ? s.r * 2 : 2)) / 2 + 0.5 : 0, P = pts.map(xz);
  return [Math.min(...P.map(p => p[0])) - w, Math.min(...P.map(p => p[1])) - w, Math.max(...P.map(p => p[0])) + w, Math.max(...P.map(p => p[1])) + w];
}

export function boundsOf(b, def) {
  b = b || def || [-50, -50, 50, 50];
  if (b.length === 6) return [b[0], b[2], b[3], b[5]];
  if (b.length === 3) return [b[0] - b[2], b[1] - b[2], b[0] + b[2], b[1] + b[2]];
  return [Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])];
}
