// Flat-shaded low-poly mesh builder.
import { M4 } from './math.js';
import { TEX } from './textures.js';

// x y z | nx ny nz | u v | r g b emit | layer extra
export const STRIDE = 14;
const tmpC = new Map();
export function rgb(c) {
  if (Array.isArray(c)) return c;
  let v = tmpC.get(c);
  if (!v) { const n = typeof c === 'string' ? parseInt(c.slice(1), 16) : c; v = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; tmpC.set(c, v); }
  return v;
}

export class Mesh {
  constructor() { this.v = []; this.m = M4.create(); this.stack = []; this.col = [1, 1, 1]; this.emit = 0; this.layer = 0; this.extra = 0; this.uvs = 0.5; this.jit = 0; this.seed = 1; }
  get count() { return this.v.length / STRIDE; }
  set(col, tex = 'white', emit = 0) { this.col = rgb(col); this.layer = typeof tex === 'number' ? tex : TEX[tex] ?? 0; this.emit = emit; return this; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    this.stack.push(this.m);
    this.m = M4.mul(M4.create(), this.m, M4.trs(M4.create(), x, y, z, ry, rx, rz, sx, sy, sz));
    return this;
  }
  pop() { this.m = this.stack.pop(); return this; }
  vert(p, n, u, v, c = this.col) {
    const m = this.m;
    const X = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], Y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], Z = m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14];
    let a = m[0] * n[0] + m[4] * n[1] + m[8] * n[2], b = m[1] * n[0] + m[5] * n[1] + m[9] * n[2], d = m[2] * n[0] + m[6] * n[1] + m[10] * n[2];
    const l = Math.hypot(a, b, d) || 1;
    this.v.push(X, Y, Z, a / l, b / l, d / l, u, v, c[0], c[1], c[2], this.emit, this.layer, this.extra);
  }
  shade() {
    if (!this.jit) return this.col;
    this.seed = (this.seed * 16807) % 2147483647;
    const k = 1 + ((this.seed / 2147483647) - 0.5) * this.jit;
    return [this.col[0] * k, this.col[1] * k, this.col[2] * k];
  }
  tri(a, b, c, ua = [0, 0], ub = [1, 0], uc = [0, 1], col) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    if (n[0] === 0 && n[1] === 0 && n[2] === 0) return;
    col ||= this.shade();
    this.vert(a, n, ua[0], ua[1], col); this.vert(b, n, ub[0], ub[1], col); this.vert(c, n, uc[0], uc[1], col);
  }
  // a b c d counter-clockwise seen from the front; a=bottom-left
  quad(a, b, c, d, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
    const col = this.shade();
    this.tri(a, b, c, [u0, v1], [u1, v1], [u1, v0], col);
    this.tri(a, c, d, [u0, v1], [u1, v0], [u0, v0], col);
  }
  // box centred on x,z with its base at y. top scale tx,tz and shift ox,oz taper it.
  box(x, y, z, w, h, d, o = {}) {
    const { tx = 1, tz = 1, ox = 0, oz = 0, fit = true, bottom = false, skip } = o;
    const hw = w / 2, hd = d / 2, tw = hw * tx, td = hd * tz;
    const b0 = [x - hw, y, z + hd], b1 = [x + hw, y, z + hd], b2 = [x + hw, y, z - hd], b3 = [x - hw, y, z - hd];
    const t0 = [x - tw + ox, y + h, z + td + oz], t1 = [x + tw + ox, y + h, z + td + oz], t2 = [x + tw + ox, y + h, z - td + oz], t3 = [x - tw + ox, y + h, z - td + oz];
    const s = this.uvs, U = fit ? 1 : w * s, V = fit ? 1 : h * s, D = fit ? 1 : d * s;
    const top = o.top;
    if (skip !== 'f') this.quad(b0, b1, t1, t0, 0, 0, U, V);
    this.quad(b1, b2, t2, t1, 0, 0, D, V);
    this.quad(b2, b3, t3, t2, 0, 0, U, V);
    this.quad(b3, b0, t0, t3, 0, 0, D, V);
    if (top) { const L = this.layer, C = this.col, E = this.emit; this.set(top[0], top[1] || 'white', top[2] || 0); this.quad(t0, t1, t2, t3, 0, 0, U, D); this.layer = L; this.col = C; this.emit = E; }
    else if (tw > 0 || td > 0) this.quad(t0, t1, t2, t3, 0, 0, U, D);
    if (bottom) this.quad(b3, b2, b1, b0, 0, 0, U, D);
    return this;
  }
  // centred box
  cbox(x, y, z, w, h, d, o) { return this.box(x, y - h / 2, z, w, h, d, { bottom: true, ...o }); }
  // n-sided prism / cone frustum, base at y
  cyl(x, y, z, r0, r1, h, n = 8, o = {}) {
    const { caps = true, rot = 0, sz = 1, u = 1, bottom = false } = o;
    const P = (i, r, yy) => { const a = rot + (i / n) * Math.PI * 2; return [x + Math.cos(a) * r, yy, z + Math.sin(a) * r * sz]; };
    for (let i = 0; i < n; i++) {
      const i0 = h < 0 ? i + 1 : i, i1 = h < 0 ? i : i + 1;
      const a = P(i1, r0, y), b = P(i0, r0, y), c = P(i0, r1, y + h), d = P(i1, r1, y + h);
      if (r1 <= 0.0001) this.tri(a, b, c, [0, 1], [1 / n, 1], [0.5 / n, 0]);
      else this.quad(a, b, c, d, (i / n) * u, 0, ((i + 1) / n) * u, o.v ?? 1);
      if (caps && r1 > 0.0001) this.tri([x, y + h, z], d, c, [0.5, 0.5], [0.5 + (d[0] - x) / r1 / 2, 0.5 + (d[2] - z) / r1 / 2], [0.5 + (c[0] - x) / r1 / 2, 0.5 + (c[2] - z) / r1 / 2]);
      if (bottom && r0 > 0) this.tri([x, y, z], b, a);
    }
    return this;
  }
  // low-poly ellipsoid
  ball(x, y, z, rx, ry = rx, rz = rx, n = 7, rows = 5, bump = 0) {
    const P = (i, j) => {
      const th = (j / rows) * Math.PI, ph = ((i % n) / n) * Math.PI * 2 + (j % 2) * 0.3;
      let k = 1;
      if (bump && j > 0 && j < rows) { const h = Math.sin((i % n) * 12.9898 + j * 78.233 + x * 3.1 + z) * 43758.5453; k = 1 + ((h - Math.floor(h)) - 0.5) * bump; }
      return [x + Math.sin(th) * Math.cos(ph) * rx * k, y + Math.cos(th) * ry * k, z + Math.sin(th) * Math.sin(ph) * rz * k];
    };
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
      const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
      const u0 = i / n, u1 = (i + 1) / n, v0 = j / rows, v1 = (j + 1) / rows;
      if (j === 0) this.tri(a, c, d, [u0, v0], [u1, v1], [u0, v1]);
      else if (j === rows - 1) this.tri(a, b, c, [u0, v0], [u1, v0], [u1, v1]);
      else this.quad(c, d, a, b, u0, v0, u1, v1);
    }
    return this;
  }
  // tube between two points
  rod(a, b, r0, r1 = r0, n = 5) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1;
    const f = [dx / L, dy / L, dz / L];
    let up = Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let s = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]];
    const sl = Math.hypot(...s); s = s.map(v => v / sl);
    const t = [f[1] * s[2] - f[2] * s[1], f[2] * s[0] - f[0] * s[2], f[0] * s[1] - f[1] * s[0]];
    const P = (c, r, i) => { const an = (i / n) * Math.PI * 2, cs = Math.cos(an) * r, sn = Math.sin(an) * r; return [c[0] + s[0] * cs + t[0] * sn, c[1] + s[1] * cs + t[1] * sn, c[2] + s[2] * cs + t[2] * sn]; };
    for (let i = 0; i < n; i++) {
      if (r1 <= 0.0001) this.tri(P(a, r0, i), P(a, r0, i + 1), b);
      else this.quad(P(a, r0, i), P(a, r0, i + 1), P(b, r1, i + 1), P(b, r1, i));
    }
    return this;
  }
  // flat ring / torus-ish band in the xz plane
  ring(x, y, z, r, w, h, n = 16, a0 = 0, a1 = Math.PI * 2) {
    for (let i = 0; i < n; i++) {
      const A = a0 + ((a1 - a0) * i) / n, B = a0 + ((a1 - a0) * (i + 1)) / n;
      const P = (an, rr, yy) => [x + Math.cos(an) * rr, yy, z + Math.sin(an) * rr];
      const ri = r - w / 2, ro = r + w / 2;
      this.quad(P(B, ro, y), P(A, ro, y), P(A, ro, y + h), P(B, ro, y + h));
      this.quad(P(A, ri, y), P(B, ri, y), P(B, ri, y + h), P(A, ri, y + h));
      this.quad(P(B, ro, y + h), P(A, ro, y + h), P(A, ri, y + h), P(B, ri, y + h));
      this.quad(P(A, ro, y), P(B, ro, y), P(B, ri, y), P(A, ri, y));
    }
    return this;
  }
  // Loft through elliptical rings [y, rx, rz, ox=0, oz=0], bottom to top. Optional arc keeps it open (for cloth).
  loft(rings, n = 8, o = {}) {
    const { a0 = 0, a1 = Math.PI * 2, caps = true, rot = 0, fold = 0 } = o, full = a1 - a0 > 6.28;
    const P = (r, i) => { const [y, rx, rz, ox = 0, oz = 0, f = fold] = r; const a = rot + a0 + ((a1 - a0) * i) / n, k = 1 + (i % 2 ? f : -f); return [ox + Math.cos(a) * rx * k, y, oz + Math.sin(a) * rz * k]; };
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) {
      const A = rings[j], B = rings[j + 1];
      if (o.cols) this.col = rgb(o.cols[j] ?? o.cols[o.cols.length - 1]);
      this.quad(P(A, i + 1), P(A, i), P(B, i), P(B, i + 1), i / n, 1 - (j + 1) / (rings.length - 1), (i + 1) / n, 1 - j / (rings.length - 1));
    }
    if (caps && full) {
      const T = rings[rings.length - 1], B = rings[0];
      for (let i = 0; i < n; i++) {
        if (T[1] > 0.001) this.tri([T[3] || 0, T[0], T[4] || 0], P(T, i + 1), P(T, i));
        if (o.bottom && B[1] > 0.001) this.tri([B[3] || 0, B[0], B[4] || 0], P(B, i), P(B, i + 1));
      }
    }
    return this;
  }
  // octahedron crystal
  gem(x, y, z, r, h = r * 1.5, n = 4) { this.cyl(x, y, z, r, 0, h, n); this.cyl(x, y, z, r, 0, -h, n); return this; }
  data() { return new Float32Array(this.v); }
}
