// Geometry builder. 24-byte vertices: position, normal, colour, material.
export const MAT = { plain: 0, stone: 1, facade: 2, wet: 3, carpet: 4, paper: 5, snow: 6, concrete: 7, wood: 8, glow: 9, water: 10, metal: 11, glass: 12, roof: 13, cloth: 14, foliage: 15, marble: 16, dream: 17, skin: 18, cobble: 19, tower: 20, ice: 21, actor: 22, far: 23 };

const hexCache = new Map();
export function rgb(c) {
  if (Array.isArray(c)) return c;
  let v = hexCache.get(c);
  if (!v) { const n = parseInt(c.length === 4 ? c.slice(1).replace(/./g, '$&$&') : c.slice(1), 16); v = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; hexCache.set(c, v); }
  return v;
}
export const mixc = (a, b, t) => { a = rgb(a); b = rgb(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
export const scalec = (a, s) => { a = rgb(a); return [Math.min(255, a[0] * s), Math.min(255, a[1] * s), Math.min(255, a[2] * s)]; };

export class Mesh {
  constructor(cap = 4096) { this.alloc(cap); this.n = 0; this.idx = []; this.stack = []; this.m = null; this.col = [255, 255, 255]; this.mat = 0; this.em = 0; this.aux = 0; this.bone = 0; this.ao = 1; this.aoFn = null; }
  alloc(cap) {
    const buf = new ArrayBuffer(cap * 24);
    if (this.buf) new Uint8Array(buf).set(new Uint8Array(this.buf));
    this.buf = buf; this.cap = cap; this.f = new Float32Array(buf); this.i8 = new Int8Array(buf); this.u8 = new Uint8Array(buf);
  }
  set(col, mat = 0, em = 0, aux = 0) { this.col = rgb(col); this.mat = mat; this.em = em; this.aux = aux; return this; }
  // transforms: 3x4 row-major [r00 r01 r02 tx, ...]
  push(m) { this.stack.push(this.m); this.m = this.m ? mul34(this.m, m) : m; return this; }
  pop() { this.m = this.stack.pop(); return this; }
  at(x, y, z, ry = 0, s = 1, rz = 0, rx = 0) { return this.push(xf(x, y, z, ry, rz, rx, s)); }

  v(x, y, z, nx, ny, nz, shade = 1) {
    if (this.n >= this.cap) this.alloc(this.cap * 2);
    const m = this.m;
    if (m) {
      const X = m[0] * x + m[1] * y + m[2] * z + m[3], Y = m[4] * x + m[5] * y + m[6] * z + m[7], Z = m[8] * x + m[9] * y + m[10] * z + m[11];
      let A = m[0] * nx + m[1] * ny + m[2] * nz, B = m[4] * nx + m[5] * ny + m[6] * nz, C = m[8] * nx + m[9] * ny + m[10] * nz;
      const l = Math.hypot(A, B, C) || 1; nx = A / l; ny = B / l; nz = C / l; x = X; y = Y; z = Z;
    }
    const i = this.n, f = i * 6, o = i * 24;
    this.f[f] = x; this.f[f + 1] = y; this.f[f + 2] = z;
    this.i8[o + 12] = nx * 127; this.i8[o + 13] = ny * 127; this.i8[o + 14] = nz * 127; this.i8[o + 15] = 0;
    const c = this.col;
    this.u8[o + 16] = c[0]; this.u8[o + 17] = c[1]; this.u8[o + 18] = c[2];
    let ao = this.ao * shade; if (this.aoFn) ao *= this.aoFn(x, y, z, nx, ny, nz);
    this.u8[o + 19] = Math.max(0, Math.min(255, ao * 255));
    this.u8[o + 20] = this.mat; this.u8[o + 21] = Math.min(255, this.em * 50); this.u8[o + 22] = this.aux; this.u8[o + 23] = this.bone;
    return this.n++;
  }
  // quad a b c d counter-clockwise seen from the front
  quad(a, b, c, d, n, sh) {
    if (!n) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l]; }
    const i = this.v(a[0], a[1], a[2], n[0], n[1], n[2], sh ? sh[0] : 1);
    this.v(b[0], b[1], b[2], n[0], n[1], n[2], sh ? sh[1] : 1); this.v(c[0], c[1], c[2], n[0], n[1], n[2], sh ? sh[2] : 1); this.v(d[0], d[1], d[2], n[0], n[1], n[2], sh ? sh[3] : 1);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  tri(a, b, c, n) {
    if (!n) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l]; }
    const i = this.v(a[0], a[1], a[2], n[0], n[1], n[2]); this.v(b[0], b[1], b[2], n[0], n[1], n[2]); this.v(c[0], c[1], c[2], n[0], n[1], n[2]);
    this.idx.push(i, i + 1, i + 2);
  }
  // axis box. skip: string of faces to omit (f b l r t d). lo = shade at the bottom edge.
  box(x0, y0, z0, x1, y1, z1, skip = '', lo = 1) {
    const s = lo === 1 ? null : [lo, lo, 1, 1];
    if (!skip.includes('f')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], s);
    if (!skip.includes('b')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], s);
    if (!skip.includes('r')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], s);
    if (!skip.includes('l')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], s);
    if (!skip.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
    if (!skip.includes('d')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], lo === 1 ? null : [lo, lo, lo, lo]);
    return this;
  }
  // centred box
  cbox(x, y, z, w, h, d, skip) { return this.box(x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, skip); }
  // front-facing rectangle
  rect(x0, y0, x1, y1, z, sh) { this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0, 1], sh); return this; }
  top(x0, z0, x1, z1, y, sh) { this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], sh); return this; }
  // subdivided front rect so baked AO has somewhere to live
  grid(x0, y0, x1, y1, z, step = 2) {
    const nx = Math.max(1, Math.ceil((x1 - x0) / step)), ny = Math.max(1, Math.ceil((y1 - y0) / step)), base = this.n;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) this.v(x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny, z, 0, 0, 1);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = base + j * (nx + 1) + i; this.idx.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1); }
    return this;
  }
  // vertical (y-axis) tapered cylinder / prism
  cyl(x, y0, z, r0, r1, h, seg = 8, caps = true, flat = false, sz = 1) {
    const sl = (r0 - r1) / h;
    if (flat) {
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
        const p = (t, r, y) => [x + Math.cos(t) * r, y, z - Math.sin(t) * r * sz];
        if (r1 > 0) this.quad(p(a, r0, y0), p(b, r0, y0), p(b, r1, y0 + h), p(a, r1, y0 + h)); else this.tri(p(a, r0, y0), p(b, r0, y0), [x, y0 + h, z]);
      }
    } else {
      const base = this.n, l = Math.hypot(1, sl);
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = -Math.sin(a);
        this.v(x + c * r0, y0, z + s * r0 * sz, c / l, sl / l, s / l); this.v(x + c * r1, y0 + h, z + s * r1 * sz, c / l, sl / l, s / l);
      }
      for (let i = 0; i < seg; i++) { const k = base + i * 2; this.idx.push(k, k + 2, k + 3, k, k + 3, k + 1); }
    }
    if (caps) {
      if (r1 > 0) { const c = this.v(x, y0 + h, z, 0, 1, 0); for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; this.v(x + Math.cos(a) * r1, y0 + h, z - Math.sin(a) * r1 * sz, 0, 1, 0); } for (let i = 0; i < seg; i++) this.idx.push(c, c + 1 + i, c + 2 + i); }
      if (caps === 2 && r0 > 0) { const c = this.v(x, y0, z, 0, -1, 0); for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; this.v(x + Math.cos(a) * r0, y0, z - Math.sin(a) * r0 * sz, 0, -1, 0); } for (let i = 0; i < seg; i++) this.idx.push(c, c + 2 + i, c + 1 + i); }
    }
    return this;
  }
  ball(x, y, z, rx, ry = rx, rz = rx, seg = 8, rings = 6, flat = false) {
    const P = (i, j) => { const a = (i / seg) * Math.PI * 2, b = (j / rings) * Math.PI - Math.PI / 2; return [Math.cos(b) * Math.cos(a), Math.sin(b), -Math.cos(b) * Math.sin(a)]; };
    if (flat) {
      for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
        const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)].map(p => [x + p[0] * rx, y + p[1] * ry, z + p[2] * rz]);
        if (j === 0) this.tri(q[0], q[2], q[3]); else if (j === rings - 1) this.tri(q[0], q[1], q[2]); else this.quad(...q);
      }
      return this;
    }
    const base = this.n;
    for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) { const p = P(i, j); this.v(x + p[0] * rx, y + p[1] * ry, z + p[2] * rz, p[0], p[1], p[2]); }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i; this.idx.push(a, a + 1, a + seg + 2, a, a + seg + 2, a + seg + 1); }
    return this;
  }
  // extrude a convex-ish CCW polygon in xy from z0 to z1
  prism(pts, z0, z1, caps = true) {
    const n = pts.length;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; this.quad([a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1]); }
    if (caps) for (let i = 1; i < n - 1; i++) {
      this.tri([pts[0][0], pts[0][1], z1], [pts[i][0], pts[i][1], z1], [pts[i + 1][0], pts[i + 1][1], z1], [0, 0, 1]);
      if (caps !== 'f') this.tri([pts[0][0], pts[0][1], z0], [pts[i + 1][0], pts[i + 1][1], z0], [pts[i][0], pts[i][1], z0], [0, 0, -1]);
    }
    return this;
  }
  // a beam between two points with square section
  beam(a, b, w, d = w) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1;
    const y = [dx / L, dy / L, dz / L];
    let r = Math.abs(y[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    let x = [y[1] * r[2] - y[2] * r[1], y[2] * r[0] - y[0] * r[2], y[0] * r[1] - y[1] * r[0]]; const xl = Math.hypot(...x); x = x.map(v => v / xl);
    const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    this.push([x[0], y[0], z[0], a[0], x[1], y[1], z[1], a[1], x[2], y[2], z[2], a[2]]);
    this.box(-w / 2, 0, -d / 2, w / 2, L, d / 2);
    return this.pop();
  }
  // lathe around y: profile [[r, y], ...] bottom to top
  lathe(x, y, z, prof, seg = 10, sz = 1) {
    for (let k = 0; k < prof.length - 1; k++) {
      const [r0, y0] = prof[k], [r1, y1] = prof[k + 1];
      const base = this.n;
      const nrm = j => { const a = prof[Math.max(0, j - 1)], b = prof[Math.min(prof.length - 1, j + 1)]; const dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; };
      const n0 = nrm(k), n1 = nrm(k + 1);
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = -Math.sin(a);
        this.v(x + c * r0, y + y0, z + s * r0 * sz, c * n0[0], n0[1], s * n0[0]);
        this.v(x + c * r1, y + y1, z + s * r1 * sz, c * n1[0], n1[1], s * n1[0]);
      }
      for (let i = 0; i < seg; i++) { const q = base + i * 2; this.idx.push(q, q + 2, q + 3, q, q + 3, q + 1); }
    }
    return this;
  }
}

export function xf(x, y, z, ry = 0, rz = 0, rx = 0, s = 1, sy = s, sz = s) {
  // R = Ry * Rz * Rx
  const cy = Math.cos(ry), sy_ = Math.sin(ry), cz = Math.cos(rz), sz_ = Math.sin(rz), cx = Math.cos(rx), sx = Math.sin(rx);
  // Rz*Rx
  const a = [cz, -sz_ * cx, sz_ * sx, sz_, cz * cx, -cz * sx, 0, sx, cx];
  const r = [cy * a[0] + sy_ * a[6], cy * a[1] + sy_ * a[7], cy * a[2] + sy_ * a[8], a[3], a[4], a[5], -sy_ * a[0] + cy * a[6], -sy_ * a[1] + cy * a[7], -sy_ * a[2] + cy * a[8]];
  return [r[0] * s, r[1] * sy, r[2] * sz, x, r[3] * s, r[4] * sy, r[5] * sz, y, r[6] * s, r[7] * sy, r[8] * sz, z];
}
export function mul34(a, b, o = new Array(12)) {
  for (let i = 0; i < 12; i += 4) {
    o[i] = a[i] * b[0] + a[i + 1] * b[4] + a[i + 2] * b[8];
    o[i + 1] = a[i] * b[1] + a[i + 1] * b[5] + a[i + 2] * b[9];
    o[i + 2] = a[i] * b[2] + a[i + 1] * b[6] + a[i + 2] * b[10];
    o[i + 3] = a[i] * b[3] + a[i + 1] * b[7] + a[i + 2] * b[11] + a[i + 3];
  }
  return o;
}
