// Pure helpers for describing set layouts shared by collision and view.
import { clamp, lerp, smooth, fbm2, rng } from '../../../core/math.js';
export { N, S, E, W, room, block, pillar, fence, ring, distToPath, scatter } from '../../../core/kit.js';
export { clamp, lerp, smooth, fbm2, rng };

// A polyline of [x, y, z] with nearest-point queries: {d, y, u}.
export function route(pts) {
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
  const len = L[L.length - 1];
  return {
    pts, len,
    near(x, z) {
      let bd = 1e9, by = 0, bu = 0;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dz = b[2] - a[2], l2 = dx * dx + dz * dz || 1, t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / l2);
        const d = Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t);
        if (d < bd) { bd = d; by = lerp(a[1], b[1], t); bu = L[i - 1] + (L[i] - L[i - 1]) * t; }
      }
      return { d: bd, y: by, u: bu / len };
    },
    at(u) {
      const s = clamp(u) * len; let i = 1; while (i < pts.length - 1 && L[i] < s) i++;
      const a = pts[i - 1], b = pts[i], t = (s - L[i - 1]) / ((L[i] - L[i - 1]) || 1);
      return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), Math.atan2(b[0] - a[0], b[2] - a[2])];
    },
  };
}
// Smooth a polyline into more points.
export function curve(pts, n = 4) {
  const out = [], g = i => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < n; k++) {
    const t = k / n, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2);
    out.push([0, 1, 2].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)));
  }
  out.push([...pts[pts.length - 1]]); return out;
}
// Bake an expensive height function into a bilinear grid.
export function baked(fn, [x0, z0, x1, z1], step = 1) {
  const nx = Math.ceil((x1 - x0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1; let G = null;
  const f = (x, z) => {
    if (!G) { G = new Float32Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) G[j * nx + i] = fn(x0 + i * step, z0 + j * step); }
    const fx = (x - x0) / step, fz = (z - z0) / step;
    if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return fn(x, z);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * nx + i;
    return (G[k] * (1 - u) + G[k + 1] * u) * (1 - v) + (G[k + nx] * (1 - u) + G[k + nx + 1] * u) * v;
  };
  return f;
}
// Collects colliders and placed items so the view draws exactly what collides.
export class Layout {
  constructor(H = () => 0) { this.H = H; this.cols = []; this.items = []; this.marks = {}; this.props = {}; }
  at(x, z, yaw = 0, dy = 0) { return [x, this.H(x, z) + dy, z, yaw]; }
  mark(name, x, z, yaw = 0, y) { this.marks[name] = [x, y ?? this.H(x, z), z, yaw]; return this.marks[name]; }
  // Place an item. c: {r, h} cylinder or {w, d, h} box; o.y overrides height.
  put(kind, x, z, yaw = 0, c = null, o = {}) {
    const y = o.y ?? this.H(x, z); this.items.push({ kind, x, y, z, yaw, ...o });
    if (c) this.solid(x, z, c, { yaw, y: y + (c.dy || 0), ...c });
    return this;
  }
  solid(x, z, c, o = c) {
    const y = o.y ?? this.H(x, z), f = { mat: o.mat || 'stone' }; if (o.cam === false || (c.h <= 1.3 && o.cam !== true)) f.cam = false; if (o.id) f.id = o.id; if (o.off) f.off = true; if (o.clip) f.clip = true; if (o.tag) f.tag = o.tag;
    this.cols.push(c.r ? { cyl: [x, y, z, c.r, c.h], ...f } : { box: [x, y + c.h / 2, z, c.w, c.h, c.d], yaw: o.yaw || 0, ...f });
    return this;
  }
  // Wall segment between two points.
  wall(x0, z0, x1, z1, h = 4, o = {}) { const L = Math.hypot(x1 - x0, z1 - z0), x = (x0 + x1) / 2, z = (z0 + z1) / 2; return this.solid(x, z, { w: o.t || 0.6, h, d: L + (o.t || 0.6) * 0.5 }, { ...o, yaw: Math.atan2(x1 - x0, z1 - z0), y: o.y ?? this.H(x, z) - 1 }); }
  // Axis-aligned slab from corners.
  slab(x0, y0, z0, x1, y1, z1, o = {}) { this.cols.push({ min: [Math.min(x0, x1), y0, Math.min(z0, z1)], max: [Math.max(x0, x1), y1, Math.max(z0, z1)], mat: 'stone', ...o }); return this; }
  ramp(x, z, w, rise, d, yaw = 0, y = 0, o = {}) { this.cols.push({ ramp: [x, y, z, w, rise, d], yaw, mat: 'stone', ...o }); return this; }
  of(kind) { return this.items.filter(i => i.kind === kind); }
}
export const yaw = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);
