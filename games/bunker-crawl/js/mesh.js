// Procedural geometry kit. Everything static and every character is built from
// these primitives into one interleaved vertex stream.
import { m4 } from './gl.js';

export const MAT = { concrete: 0, wall: 1, panel: 2, rust: 3, marble: 4, tile: 5, tread: 6, carpet: 7, wood: 8, cloth: 9, asphalt: 10, paper: 11, metal: 12, leather: 13, tech: 14, grime: 15, flat: 16, skin: 17, glow: 18, screen: 19, hair: 20 };
// flags
export const F = { floor: 1, wall: 2, sky: 4, foliage: 8, bedrock: 16 };

const STRIDE = 20; // build-time floats per vertex
export const VBYTES = 36;

const cache = new Map();
export function rgb(c) {
  if (Array.isArray(c)) return c;
  let v = cache.get(c);
  if (!v) {
    const n = typeof c === 'number' ? c : parseInt(c.slice(1), 16);
    v = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; cache.set(c, v);
  }
  return v;
}
export const lin = c => rgb(c).map(v => v ** 2.2);

export class Mesh {
  constructor(cap = 4096) {
    this.v = new Float32Array(cap * STRIDE); this.n = 0;
    this.idx = new Uint32Array(cap * 2); this.ni = 0;
    this.M = m4.id(); this.stack = [];
    this.mat(MAT.grime, '#808080'); this.bone = 0; this.bone2 = 0; this.w = 1; this.skinFn = null; this.ao = null;
  }
  // Material for following primitives. rough<0 keeps the texture's own value.
  mat(layer, color = '#ffffff', o = {}) {
    const c = rgb(color), k = o.k ?? 1;
    this.c = [c[0] * k, c[1] * k, c[2] * k]; this.layer = layer;
    this.emis = o.e || 0; this.rough = o.r ?? -1; this.metal = o.m || 0; this.flag = o.f || 0; this.uvs = o.s || this.defScale || 0.5; this.bump = o.b ?? 1;
    return this;
  }
  col(color, k = 1) { const c = rgb(color); this.c = [c[0] * k, c[1] * k, c[2] * k]; return this; }
  bind(b, b2 = b, w = 1) { this.bone = b; this.bone2 = b2; this.w = w; this.skinFn = null; return this; }

  push() { this.stack.push(this.M.slice()); return this; }
  pop() { this.M = this.stack.pop(); return this; }
  at(x, y, z, ry = 0, rx = 0, rz = 0, s = 1, sy = s, sz = s) { m4.mul(this.M, m4.trs(TMP, x, y, z, ry, rx, rz, s, sy, sz), this.M); return this; }
  reset() { this.M = m4.id(); return this; }

  vert(x, y, z, nx, ny, nz, u, v, shade = 1) {
    if ((this.n + 1) * STRIDE > this.v.length) { const nv = new Float32Array(this.v.length * 2); nv.set(this.v); this.v = nv; }
    const M = this.M, o = this.n * STRIDE, a = this.v;
    const px = M[0] * x + M[4] * y + M[8] * z + M[12], py = M[1] * x + M[5] * y + M[9] * z + M[13], pz = M[2] * x + M[6] * y + M[10] * z + M[14];
    let qx = M[0] * nx + M[4] * ny + M[8] * nz, qy = M[1] * nx + M[5] * ny + M[9] * nz, qz = M[2] * nx + M[6] * ny + M[10] * nz;
    let l = Math.hypot(qx, qy, qz); if (!(l > 1e-12)) { qx = 0; qy = 1; qz = 0; l = 1; }
    a[o] = px; a[o + 1] = py; a[o + 2] = pz; a[o + 3] = qx / l; a[o + 4] = qy / l; a[o + 5] = qz / l; a[o + 6] = u; a[o + 7] = v;
    if (this.ao) shade *= this.ao(px, py, pz);
    a[o + 8] = this.c[0] * shade; a[o + 9] = this.c[1] * shade; a[o + 10] = this.c[2] * shade; a[o + 11] = this.emis;
    a[o + 12] = this.layer; a[o + 13] = this.rough; a[o + 14] = this.metal; a[o + 15] = this.flag;
    if (this.skinFn) { const s = this.skinFn(px, py, pz); a[o + 16] = s[0]; a[o + 17] = s[1]; a[o + 18] = s[2]; }
    else { a[o + 16] = this.bone; a[o + 17] = this.bone2; a[o + 18] = this.w; }
    a[o + 19] = this.bump;
    return this.n++;
  }
  tri(a, b, c) {
    if (this.ni + 3 > this.idx.length) { const n = new Uint32Array(this.idx.length * 2); n.set(this.idx); this.idx = n; }
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  }
  quadI(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }

  // Quad from 4 corners (counter-clockwise seen from the front).
  quad(p0, p1, p2, p3, uv, shade) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const s = this.uvs, w = Math.hypot(ux, uy, uz) * s, h = Math.hypot(vx, vy, vz) * s;
    const t = uv || [0, h, w, h, w, 0, 0, 0];
    const sh = shade || [1, 1, 1, 1];
    const a = this.vert(...p0, nx, ny, nz, t[0], t[1], sh[0]), b = this.vert(...p1, nx, ny, nz, t[2], t[3], sh[1]);
    const c = this.vert(...p2, nx, ny, nz, t[4], t[5], sh[2]), d = this.vert(...p3, nx, ny, nz, t[6], t[7], sh[3]);
    this.quadI(a, b, c, d); return this;
  }

  // Box centred at x,z with its base at y. `b` bevels the edges.
  box(x, y, z, w, h, d, b = 0, o) {
    const hx = w / 2, hz = d / 2, s = this.uvs, ou = (x * 0.37 + z * 0.11) % 1, ov = (y * 0.53 + x * 0.29) % 1;
    if (b > 0) return this.rbox(x, y + h / 2, z, w, h, d, Math.min(b, hx * 0.9, hz * 0.9, h * 0.45), o?.seg || 1);
    const X0 = x - hx, X1 = x + hx, Y0 = y, Y1 = y + h, Z0 = z - hz, Z1 = z + hz;
    const f = (a, bb, c, dd, W, H) => this.quad(a, bb, c, dd, [ou, ov + H * s, ou + W * s, ov + H * s, ou + W * s, ov, ou, ov]);
    f([X0, Y0, Z1], [X1, Y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1], w, h);
    f([X1, Y0, Z0], [X0, Y0, Z0], [X0, Y1, Z0], [X1, Y1, Z0], w, h);
    f([X1, Y0, Z1], [X1, Y0, Z0], [X1, Y1, Z0], [X1, Y1, Z1], d, h);
    f([X0, Y0, Z0], [X0, Y0, Z1], [X0, Y1, Z1], [X0, Y1, Z0], d, h);
    f([X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0], w, d);
    if (o?.bottom) f([X0, Y0, Z0], [X1, Y0, Z0], [X1, Y0, Z1], [X0, Y0, Z1], w, d);
    return this;
  }
  // Centred rounded box.
  rbox(cx, cy, cz, w, h, d, r, seg = 1) {
    const H = [w / 2, h / 2, d / 2], s = this.uvs;
    const steps = k => { const out = []; for (let i = seg; i >= 0; i--) out.push(-(H[k] - r) - r * Math.tan((i / seg) * Math.PI / 4) ); for (let i = 0; i <= seg; i++) out.push((H[k] - r) + r * Math.tan((i / seg) * Math.PI / 4)); return out; };
    const S = [steps(0), steps(1), steps(2)];
    for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) {
      const ua = (ax + 1) % 3, va = (ax + 2) % 3, base = this.n, nu = S[ua].length;
      for (let j = 0; j < S[va].length; j++) for (let i = 0; i < nu; i++) {
        const p = [0, 0, 0]; p[ax] = sg * H[ax]; p[ua] = S[ua][i]; p[va] = S[va][j];
        const q = p.map((v, k) => Math.max(-(H[k] - r), Math.min(H[k] - r, v)));
        let n = [p[0] - q[0], p[1] - q[1], p[2] - q[2]]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l);
        const P = [q[0] + n[0] * r, q[1] + n[1] * r, q[2] + n[2] * r];
        const tu = ax === 0 ? P[2] : P[0], tv = ax === 1 ? P[2] : -P[1];
        this.vert(cx + P[0], cy + P[1], cz + P[2], n[0], n[1], n[2], (tu + cx) * s, (tv + cz * 0.7) * s);
      }
      for (let j = 0; j < S[va].length - 1; j++) for (let i = 0; i < nu - 1; i++) {
        const a = base + j * nu + i, b = a + 1, c = a + nu + 1, dd = a + nu;
        if (sg > 0) this.quadI(a, b, c, dd); else this.quadI(a, dd, c, b);
      }
    }
    return this;
  }

  // Surface of revolution around Y. prof = [[r, y], ...] bottom to top.
  lathe(x, y, z, prof, seg = 12, o = {}) {
    const base = this.n, n = prof.length, sx = o.sx || 1, sz = o.sz || 1, a0 = o.a0 || 0, arc = o.arc || Math.PI * 2;
    let len = 0; const L = [0]; for (let i = 1; i < n; i++) L.push(len += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
    const circ = Math.max(...prof.map(p => p[0])) * arc;
    for (let i = 0; i < n; i++) {
      const A = prof[Math.max(0, i - 1)], B = prof[Math.min(n - 1, i + 1)];
      let tr = B[0] - A[0], ty = B[1] - A[1]; const l = Math.hypot(tr, ty) || 1; const nr = ty / l, ny = -tr / l;
      for (let j = 0; j <= seg; j++) {
        const a = a0 + (j / seg) * arc, c = Math.cos(a), s = Math.sin(a);
        let r = prof[i][0]; if (o.fn) r *= o.fn(a, i / (n - 1), prof[i][1]);
        this.vert(x + c * r * sx, y + prof[i][1], z + s * r * sz, c * nr / sx, ny, s * nr / sz, (j / seg) * circ * this.uvs, -L[i] * this.uvs, o.shade ? o.shade(i / (n - 1), a) : 1);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j; this.quadI(a, a + seg + 1, a + seg + 2, a + 1); }
    return this;
  }
  cyl(x, y, z, r, h, seg = 12, r2 = r, caps = true) {
    const b = Math.min(r, r2, h) * 0.12;
    const prof = caps === 'hard' || r < 0.04 ? [[r, 0], [r2, h]] : [[r - b, 0], [r, b], [r2, h - b], [r2 - b, h]];
    this.lathe(x, y, z, prof, seg);
    if (caps) { this.disc(x, y + h, z, prof[prof.length - 1][0], seg, 1); if (caps === 2 || caps === 'hard') this.disc(x, y, z, prof[0][0], seg, -1); }
    return this;
  }
  disc(x, y, z, r, seg = 12, up = 1) {
    if (r <= 0) return this;
    const c = this.vert(x, y, z, 0, up, 0, 0, 0), b = this.n;
    for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2; this.vert(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0, up, 0, Math.cos(a) * r * this.uvs, Math.sin(a) * r * this.uvs); }
    for (let j = 0; j < seg; j++) up > 0 ? this.tri(c, b + j + 1, b + j) : this.tri(c, b + j, b + j + 1);
    return this;
  }
  sphere(x, y, z, rx, ry = rx, rz = rx, seg = 10, rings = Math.max(4, seg >> 1), fn) {
    const base = this.n;
    for (let i = 0; i <= rings; i++) {
      const v = i / rings, ph = v * Math.PI, sy = -Math.cos(ph), sr = Math.sin(ph);
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * Math.PI * 2, nx = Math.cos(a) * sr, nz = Math.sin(a) * sr, k = fn ? fn(nx, sy, nz) : 1;
        this.vert(x + nx * rx * k, y + sy * ry * k, z + nz * rz * k, nx / rx, sy / ry, nz / rz, (j / seg) * rx * 6.28 * this.uvs, v * ry * 3.14 * this.uvs);
      }
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j; this.quadI(a, a + seg + 1, a + seg + 2, a + 1); }
    return this;
  }
  // Tube swept along points. rad: number | array | fn(t). o.flat squashes the section.
  tube(pts, rad, seg = 8, o = {}) {
    const n = pts.length, base = this.n, R = typeof rad === 'function' ? rad : Array.isArray(rad) ? t => { const f = t * (rad.length - 1), i = Math.min(rad.length - 2, Math.floor(f)); return rad[i] + (rad[i + 1] - rad[i]) * (f - i); } : () => rad;
    let up = o.up || [0, 1, 0], len = 0, prevN = null;
    const flat = o.flat || 1, frames = [];
    for (let i = 0; i < n; i++) {
      const A = pts[Math.max(0, i - 1)], B = pts[Math.min(n - 1, i + 1)];
      let t = norm([B[0] - A[0], B[1] - A[1], B[2] - A[2]]);
      let N;
      if (!prevN) { if (Math.abs(dot(t, up)) > 0.95) up = [1, 0, 0]; N = norm(cross(cross(t, up), t)); }
      else { const d = dot(prevN, t); N = norm([prevN[0] - t[0] * d, prevN[1] - t[1] * d, prevN[2] - t[2] * d]); }
      prevN = N; frames.push([t, N, cross(t, N)]);
    }
    for (let i = 0; i < n; i++) {
      if (i) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
      const [t, N, B] = frames[i], u = i / (n - 1), r = R(u);
      const r0 = R(Math.max(0, u - 0.05)), r1 = R(Math.min(1, u + 0.05));
      if (o.skin) o.skin(u, i, this);
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * Math.PI * 2 + (o.twist || 0), c = Math.cos(a), s = Math.sin(a);
        const k = o.fn ? o.fn(a, u) : 1, fl = typeof flat === 'function' ? flat(u) : flat;
        const dx = N[0] * c * fl + B[0] * s, dy = N[1] * c * fl + B[1] * s, dz = N[2] * c * fl + B[2] * s;
        const slope = (r0 - r1) * 2;
        this.vert(pts[i][0] + dx * r * k, pts[i][1] + dy * r * k, pts[i][2] + dz * r * k, N[0] * c / fl + B[0] * s + t[0] * slope, N[1] * c / fl + B[1] * s + t[1] * slope, N[2] * c / fl + B[2] * s + t[2] * slope, (j / seg) * r * 6.28 * this.uvs, len * this.uvs);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j; this.quadI(a, a + 1, a + seg + 2, a + seg + 1); }
    if (o.cap !== false) for (const [i, sg] of [[0, -1], [n - 1, 1]]) {
      const r = R(i / (n - 1)); if (r < 0.004) continue;
      if (o.skin) o.skin(i / (n - 1), i, this);
      const t = frames[i][0], c = this.vert(pts[i][0] + t[0] * r * 0.3 * sg, pts[i][1] + t[1] * r * 0.3 * sg, pts[i][2] + t[2] * r * 0.3 * sg, t[0] * sg, t[1] * sg, t[2] * sg, 0, 0);
      const ring = base + i * (seg + 1);
      for (let j = 0; j < seg; j++) sg > 0 ? this.tri(c, ring + j, ring + j + 1) : this.tri(c, ring + j + 1, ring + j);
    }
    return this;
  }
  rod(a, b, r, seg = 6, r2 = r) { return this.tube([a, b], [r, r2], seg); }
  torus(x, y, z, R, r, seg = 16, sides = 6, arc = Math.PI * 2) {
    const pts = []; for (let i = 0; i <= seg; i++) { const a = (i / seg) * arc; pts.push([x + Math.cos(a) * R, y, z + Math.sin(a) * R]); }
    return this.tube(pts, r, sides, { cap: arc < 6.28 });
  }
  // General parametric patch with computed normals. fn(u,v) -> [x,y,z]
  patch(nu, nv, fn, o = {}) {
    const P = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(fn(i / nu, j / nv));
    const at = (i, j) => P[Math.max(0, Math.min(nv, j)) * (nu + 1) + (o.wrap ? (i + nu) % nu : Math.max(0, Math.min(nu, i)))];
    const base = this.n, su = o.su || 1, sv = o.sv || 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = at(i, j), a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1);
      let n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - c[0], d[1] - c[1], d[2] - c[2]]);
      if (Math.hypot(...n) < 1e-10) { const c2 = at(i, j === 0 ? 1 : j - 1); n = [p[0] - c2[0], p[1] - c2[1], p[2] - c2[2]]; }
      if (o.flip) n = n.map(v => -v);
      if (o.skin) o.skin(i / nu, j / nv, p, this);
      this.vert(p[0], p[1], p[2], n[0], n[1], n[2], (i / nu) * su * this.uvs, (j / nv) * sv * this.uvs, p[3] ?? 1);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i; o.flip ? this.quadI(a, a + nu + 1, a + nu + 2, a + 1) : this.quadI(a, a + 1, a + nu + 2, a + nu + 1); }
    return this;
  }
  // Extrude a 2D outline [[x,y],...] (ccw) along z.
  extrude(pts, depth, z0 = -depth / 2) {
    const n = pts.length, s = this.uvs;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; this.quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z0 + depth], [a[0], a[1], z0 + depth]); }
    const tris = earcut(pts);
    for (const [z, sg] of [[z0 + depth, 1], [z0, -1]]) {
      const base = this.n; for (const p of pts) this.vert(p[0], p[1], z, 0, 0, sg, p[0] * s, p[1] * s);
      for (let i = 0; i < tris.length; i += 3) sg > 0 ? this.tri(base + tris[i], base + tris[i + 1], base + tris[i + 2]) : this.tri(base + tris[i], base + tris[i + 2], base + tris[i + 1]);
    }
    return this;
  }
  append(other) {
    const base = this.n;
    while ((this.n + other.n) * STRIDE > this.v.length) { const nv = new Float32Array(this.v.length * 2); nv.set(this.v); this.v = nv; }
    while (this.ni + other.ni > this.idx.length) { const n = new Uint32Array(this.idx.length * 2); n.set(this.idx); this.idx = n; }
    this.v.set(other.v.subarray(0, other.n * STRIDE), this.n * STRIDE);
    for (let i = 0; i < other.ni; i++) this.idx[this.ni + i] = other.idx[i] + base;
    this.n += other.n; this.ni += other.ni; return this;
  }

  pack() {
    const buf = new ArrayBuffer(this.n * VBYTES), f = new Float32Array(buf), b8 = new Int8Array(buf), u8 = new Uint8Array(buf), a = this.v;
    for (let i = 0; i < this.n; i++) {
      const o = i * STRIDE, q = i * 9, k = i * VBYTES;
      f[q] = a[o]; f[q + 1] = a[o + 1]; f[q + 2] = a[o + 2]; f[q + 3] = a[o + 6]; f[q + 4] = a[o + 7];
      b8[k + 20] = a[o + 3] * 127; b8[k + 21] = a[o + 4] * 127; b8[k + 22] = a[o + 5] * 127; b8[k + 23] = Math.min(127, a[o + 19] * 63);
      u8[k + 24] = cl(a[o + 8] * 255); u8[k + 25] = cl(a[o + 9] * 255); u8[k + 26] = cl(a[o + 10] * 255); u8[k + 27] = cl(a[o + 11] * 16);
      u8[k + 28] = a[o + 12]; u8[k + 29] = a[o + 13] < 0 ? 0 : Math.max(1, cl(a[o + 13] * 255)); u8[k + 30] = cl(a[o + 14] * 255); u8[k + 31] = a[o + 15];
      u8[k + 32] = a[o + 16]; u8[k + 33] = a[o + 17]; u8[k + 34] = cl(a[o + 18] * 255); u8[k + 35] = 0;
    }
    return { buf, idx: this.n < 65536 ? Uint16Array.from(this.idx.subarray(0, this.ni)) : this.idx.slice(0, this.ni), count: this.ni };
  }
}
const TMP = new Float32Array(16);
const cl = v => (v < 0 ? 0 : v > 255 ? 255 : v);
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function earcut(pts) {
  const idx = pts.map((_, i) => i), out = []; let guard = 0;
  const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  if (area < 0) idx.reverse();
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  while (idx.length > 3 && guard++ < 500) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length], a = pts[ia], b = pts[ib], c = pts[ic];
      if (cr(a, b, c) <= 0) continue;
      if (idx.some(j => j !== ia && j !== ib && j !== ic && cr(a, b, pts[j]) > 0 && cr(b, c, pts[j]) > 0 && cr(c, a, pts[j]) > 0)) continue;
      out.push(ia, ib, ic); idx.splice(i, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push(...idx);
  return out;
}

// Smooth a polyline with Catmull-Rom.
export function spline(P, n = 4) {
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push([0, 1, 2].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); }
  }
  out.push(P[P.length - 1]); return out;
}

export function upload(gl, mesh) {
  const { buf, idx, count } = mesh.pack ? mesh.pack() : mesh;
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  const at = (i, n, t, norm, off) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, norm, VBYTES, off); };
  at(0, 3, gl.FLOAT, false, 0); at(1, 2, gl.FLOAT, false, 12); at(2, 4, gl.BYTE, true, 20); at(3, 4, gl.UNSIGNED_BYTE, true, 24); at(4, 4, gl.UNSIGNED_BYTE, false, 28); at(5, 4, gl.UNSIGNED_BYTE, false, 32);
  gl.bindVertexArray(null);
  return { vao, vb, ib, count, type: idx instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, free() { gl.deleteVertexArray(vao); gl.deleteBuffer(vb); gl.deleteBuffer(ib); } };
}
