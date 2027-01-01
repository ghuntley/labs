// Procedural geometry: a tiny mesh builder, primitives and island sculpting.
import { rng } from './gl.js';
import { shapeDist } from './physics.js';

export const LAYOUT = [[0, 3], [1, 3], [2, 4], [3, 2]]; // pos, normal, rgba(a=emissive), uv/material

// material ids understood by the lit shader
export const MAT = { plain: 0, turf: 1, rock: 2, glow: 3, metal: 4, cloth: 5, planet: 6, crystal: 7, foliage: 8 };

export class Builder {
  constructor() { this.v = []; this.i = []; this.n = 0; this.m = null; this.stack = []; }
  // transform stack: column-major 3x4 as function-free arrays [a b c d e f g h i tx ty tz] row-major 3x3
  vert(x, y, z, nx, ny, nz, c, e = 0, mat = 0, w = 0) {
    const m = this.m;
    if (m) {
      const X = m[0] * x + m[1] * y + m[2] * z + m[9], Y = m[3] * x + m[4] * y + m[5] * z + m[10], Z = m[6] * x + m[7] * y + m[8] * z + m[11];
      let A = m[0] * nx + m[1] * ny + m[2] * nz, B = m[3] * nx + m[4] * ny + m[5] * nz, C = m[6] * nx + m[7] * ny + m[8] * nz;
      const l = Math.hypot(A, B, C) || 1;
      x = X; y = Y; z = Z; nx = A / l; ny = B / l; nz = C / l;
    }
    this.v.push(x, y, z, nx, ny, nz, c[0], c[1], c[2], e, mat, w);
    return this.n++;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  flat(p, q, r, c, e = 0, mat = 0) {
    const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.tri(this.vert(p[0], p[1], p[2], nx, ny, nz, c, e, mat), this.vert(q[0], q[1], q[2], nx, ny, nz, c, e, mat), this.vert(r[0], r[1], r[2], nx, ny, nz, c, e, mat));
  }
  push(t) {
    this.stack.push(this.m);
    const m = this.m;
    if (!m) { this.m = t; return this; }
    const o = new Array(12);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) o[r * 3 + c] = m[r * 3] * t[c] + m[r * 3 + 1] * t[3 + c] + m[r * 3 + 2] * t[6 + c];
      o[9 + r] = m[r * 3] * t[9] + m[r * 3 + 1] * t[10] + m[r * 3 + 2] * t[11] + m[9 + r];
    }
    this.m = o; return this;
  }
  pop() { this.m = this.stack.pop(); return this; }
  at(x, y, z, rz = 0, s = 1, rx = 0, ry = 0) { return this.push(xf(x, y, z, rz, s, rx, ry)); }
  build() { return { data: new Float32Array(this.v), index: new Uint32Array(this.i) }; }
}

export function xf(x, y, z, rz = 0, s = 1, rx = 0, ry = 0) {
  const [sx, sy, sz] = Array.isArray(s) ? s : [s, s, s];
  const cz = Math.cos(rz), sz_ = Math.sin(rz), cx = Math.cos(rx), sx_ = Math.sin(rx), cy = Math.cos(ry), sy_ = Math.sin(ry);
  // R = Rz * Ry * Rx
  const r00 = cz * cy, r01 = cz * sy_ * sx_ - sz_ * cx, r02 = cz * sy_ * cx + sz_ * sx_;
  const r10 = sz_ * cy, r11 = sz_ * sy_ * sx_ + cz * cx, r12 = sz_ * sy_ * cx - cz * sx_;
  const r20 = -sy_, r21 = cy * sx_, r22 = cy * cx;
  return [r00 * sx, r01 * sy, r02 * sz, r10 * sx, r11 * sy, r12 * sz, r20 * sx, r21 * sy, r22 * sz, x, y, z];
}

// ---- primitives ----
export function sphere(b, r, c, { seg = 12, rings = 8, e = 0, mat = 0, z0 = -1, z1 = 1, bump = null, flatShade = false } = {}) {
  const pts = [];
  for (let j = 0; j <= rings; j++) {
    const v = z0 + ((z1 - z0) * j) / rings;
    const th = Math.asin(Math.max(-1, Math.min(1, v)));
    const row = [];
    for (let i = 0; i <= seg; i++) {
      const ph = (i / seg) * Math.PI * 2;
      const nx = Math.cos(th) * Math.cos(ph), ny = Math.cos(th) * Math.sin(ph), nz = Math.sin(th);
      const k = bump ? bump(nx, ny, nz) : 1;
      row.push([nx * r * k, ny * r * k, nz * r * k, nx, ny, nz]);
    }
    pts.push(row);
  }
  if (flatShade) {
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const col = typeof c === 'function' ? c(i, j) : c;
      const a = pts[j][i], bb = pts[j][i + 1], cc = pts[j + 1][i + 1], d = pts[j + 1][i];
      if (j > 0 || z0 > -1) b.flat(a, bb, cc, col, e, mat);
      if (j < rings - 1 || z1 < 1) b.flat(a, cc, d, col, e, mat);
    }
    return;
  }
  const base = b.n;
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) {
    const p = pts[j][i];
    b.vert(p[0], p[1], p[2], p[3], p[4], p[5], typeof c === 'function' ? c(i / seg, j / rings, p) : c, e, mat);
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const a = base + j * (seg + 1) + i;
    b.quad(a, a + 1, a + seg + 2, a + seg + 1);
  }
}

// Lathe around z. profile: [[r, z], ...] bottom to top.
export function lathe(b, profile, c, { seg = 12, e = 0, mat = 0, smooth = true, phase = 0 } = {}) {
  for (let k = 0; k < profile.length - 1; k++) {
    const [r0, z0] = profile[k], [r1, z1] = profile[k + 1];
    const col = Array.isArray(c[0]) ? c[Math.min(k, c.length - 1)] : c;
    const em = Array.isArray(e) ? e[Math.min(k, e.length - 1)] : e;
    const dr = r1 - r0, dz = z1 - z0, l = Math.hypot(dr, dz) || 1;
    const nr = dz / l, nz = -dr / l;
    if (smooth) {
      const base = b.n;
      for (let i = 0; i <= seg; i++) {
        const a = phase + (i / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        b.vert(ca * r0, sa * r0, z0, ca * nr, sa * nr, nz, col, em, mat);
        b.vert(ca * r1, sa * r1, z1, ca * nr, sa * nr, nz, col, em, mat);
      }
      for (let i = 0; i < seg; i++) { const a = base + i * 2; b.quad(a, a + 2, a + 3, a + 1); }
    } else {
      for (let i = 0; i < seg; i++) {
        const a0 = phase + (i / seg) * Math.PI * 2, a1 = phase + ((i + 1) / seg) * Math.PI * 2;
        const p = [Math.cos(a0) * r0, Math.sin(a0) * r0, z0], q = [Math.cos(a1) * r0, Math.sin(a1) * r0, z0];
        const s = [Math.cos(a1) * r1, Math.sin(a1) * r1, z1], t = [Math.cos(a0) * r1, Math.sin(a0) * r1, z1];
        if (r0 > 0) b.flat(p, q, s, col, em, mat);
        if (r1 > 0) b.flat(p, s, t, col, em, mat);
      }
    }
  }
}
export const cyl = (b, r0, r1, h, c, o = {}) => lathe(b, o.open ? [[r0, 0], [r1, h]] : [[0, 0], [r0, 0], [r1, h], [0, h]], c, o);

export function box(b, sx, sy, sz, c, e = 0, mat = 0) {
  const x = sx / 2, y = sy / 2, z = sz / 2;
  const f = (n, a, bb, cc, d) => {
    const i = b.vert(...a, ...n, c, e, mat); b.vert(...bb, ...n, c, e, mat); b.vert(...cc, ...n, c, e, mat); b.vert(...d, ...n, c, e, mat);
    b.quad(i, i + 1, i + 2, i + 3);
  };
  f([0, 0, 1], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]);
  f([0, 0, -1], [-x, y, -z], [x, y, -z], [x, -y, -z], [-x, -y, -z]);
  f([1, 0, 0], [x, -y, -z], [x, y, -z], [x, y, z], [x, -y, z]);
  f([-1, 0, 0], [-x, y, -z], [-x, -y, -z], [-x, -y, z], [-x, y, z]);
  f([0, 1, 0], [x, y, -z], [-x, y, -z], [-x, y, z], [x, y, z]);
  f([0, -1, 0], [-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]);
}

export function torus(b, R, r, c, { seg = 32, tube = 8, e = 0, mat = 0, arc = Math.PI * 2 } = {}) {
  const base = b.n;
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * arc, ca = Math.cos(a), sa = Math.sin(a);
    for (let j = 0; j <= tube; j++) {
      const t = (j / tube) * Math.PI * 2, ct = Math.cos(t), st = Math.sin(t);
      b.vert(ca * (R + ct * r), sa * (R + ct * r), st * r, ca * ct, sa * ct, st, c, e, mat, i / seg);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < tube; j++) {
    const a = base + i * (tube + 1) + j;
    b.quad(a, a + tube + 1, a + tube + 2, a + 1);
  }
}

// Tube along a polyline of [x,y,z].
export function tube(b, pts, r, c, { seg = 6, e = 0, mat = 0, closed = false } = {}) {
  const n = pts.length, base = b.n;
  const count = closed ? n + 1 : n;
  for (let i = 0; i < count; i++) {
    const p = pts[i % n];
    const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], q = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    let tx = q[0] - a[0], ty = q[1] - a[1], tz = q[2] - a[2];
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    let ux = 0, uy = 0, uz = 1;
    if (Math.abs(tz) > 0.9) { ux = 1; uz = 0; }
    let sx = ty * uz - tz * uy, sy = tz * ux - tx * uz, sz = tx * uy - ty * ux;
    const sl = Math.hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
    const vx = sy * tz - sz * ty, vy = sz * tx - sx * tz, vz = sx * ty - sy * tx;
    const rr = typeof r === 'function' ? r(i / (count - 1)) : r;
    for (let j = 0; j <= seg; j++) {
      const t = (j / seg) * Math.PI * 2, ct = Math.cos(t), st = Math.sin(t);
      const nx = sx * ct + vx * st, ny = sy * ct + vy * st, nz = sz * ct + vz * st;
      b.vert(p[0] + nx * rr, p[1] + ny * rr, p[2] + nz * rr, nx, ny, nz, c, e, mat, i / (count - 1));
    }
  }
  for (let i = 0; i < count - 1; i++) for (let j = 0; j < seg; j++) {
    const a = base + i * (seg + 1) + j;
    b.quad(a, a + seg + 1, a + seg + 2, a + 1);
  }
}

// ---- noise for sculpting ----
export function noise3(seed) {
  const r = rng(seed), P = new Float32Array(512);
  for (let i = 0; i < 512; i++) P[i] = r() * 2 - 1;
  const h = (x, y, z) => P[(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & 511];
  return (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    let u = x - xi, v = y - yi, w = z - zi;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
      l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w);
  };
}

// ---- iso-contours by marching squares; returns closed loops (counter-clockwise outside on the right... ) ----
export function contours(field, x0, y0, x1, y1, cell) {
  const nx = Math.ceil((x1 - x0) / cell) + 2, ny = Math.ceil((y1 - y0) / cell) + 2;
  const ox = x0 - cell, oy = y0 - cell;
  const W = nx + 1, H = ny + 1;
  const f = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    f[j * W + i] = i === 0 || j === 0 || i === W - 1 || j === H - 1 ? Math.max(cell, field(ox + i * cell, oy + j * cell)) : field(ox + i * cell, oy + j * cell) || 1e-4;
  }
  const pt = new Map(), next = new Map();
  const edge = (i, j, dir) => {
    const key = (j * W + i) * 2 + dir;
    if (!pt.has(key)) {
      const a = f[j * W + i], b = dir ? f[(j + 1) * W + i] : f[j * W + i + 1];
      const t = a / (a - b);
      pt.set(key, dir ? [ox + i * cell, oy + (j + t) * cell] : [ox + (i + t) * cell, oy + j * cell]);
    }
    return key;
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = f[j * W + i] < 0, b = f[j * W + i + 1] < 0, c = f[(j + 1) * W + i + 1] < 0, d = f[(j + 1) * W + i] < 0;
    const code = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
    if (code === 0 || code === 15) continue;
    const B = () => edge(i, j, 0), R = () => edge(i + 1, j, 1), T = () => edge(i, j + 1, 0), L = () => edge(i, j, 1);
    // segments oriented with inside on the left (CCW outer loops)
    const S = (p, q) => next.set(p, q);
    switch (code) {
      case 1: S(B(), L()); break;
      case 2: S(R(), B()); break;
      case 3: S(R(), L()); break;
      case 4: S(T(), R()); break;
      case 5: S(B(), L()); S(T(), R()); break;
      case 6: S(T(), B()); break;
      case 7: S(T(), L()); break;
      case 8: S(L(), T()); break;
      case 9: S(B(), T()); break;
      case 10: S(R(), B()); S(L(), T()); break;
      case 11: S(R(), T()); break;
      case 12: S(L(), R()); break;
      case 13: S(B(), R()); break;
      case 14: S(L(), B()); break;
    }
  }
  const loops = [];
  while (next.size) {
    const start = next.keys().next().value;
    const loop = [];
    let k = start;
    while (next.has(k)) { loop.push(pt.get(k)); const n = next.get(k); next.delete(k); k = n; }
    if (loop.length > 4) loops.push(loop);
  }
  return loops;
}

export function resample(loop, spacing) {
  let total = 0;
  const n = loop.length, acc = [0];
  for (let i = 0; i < n; i++) { const a = loop[i], b = loop[(i + 1) % n]; total += Math.hypot(b[0] - a[0], b[1] - a[1]); acc.push(total); }
  const m = Math.max(8, Math.round(total / spacing));
  const out = [];
  let k = 0;
  for (let i = 0; i < m; i++) {
    const s = (i / m) * total;
    while (acc[k + 1] < s) k++;
    const a = loop[k], b = loop[(k + 1) % n], t = (s - acc[k]) / (acc[k + 1] - acc[k] || 1);
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

export { shapeDist };
