// Flat-shaded low-poly mesh builder. No GL here, so it runs under node too.
// Vertex layout: pos3 nrm3 col3 ext2 (tint mask, glow) = 11 floats.
export const STRIDE = 11;

export function hex(h) {
  if (Array.isArray(h)) return h;
  const n = typeof h === 'string' ? parseInt(h.slice(1), 16) : h;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export const mix = (a, b, t) => { a = hex(a); b = hex(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
export const mul = (a, k) => { a = hex(a); return [a[0] * k, a[1] * k, a[2] * k]; };
// sRGB -> linear so authored colours survive tone mapping
const lin = c => Math.pow(c, 2.2);

// ---- 3x4 row-major affine matrices: [m0 m1 m2 tx, m4 m5 m6 ty, m8 m9 m10 tz]
export const M = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
export function mIdent(o) { o[0] = 1; o[1] = 0; o[2] = 0; o[3] = 0; o[4] = 0; o[5] = 1; o[6] = 0; o[7] = 0; o[8] = 0; o[9] = 0; o[10] = 1; o[11] = 0; return o; }
export function mMul(o, a, b) {
  const a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3], a4 = a[4], a5 = a[5], a6 = a[6], a7 = a[7], a8 = a[8], a9 = a[9], a10 = a[10], a11 = a[11];
  for (let j = 0; j < 4; j++) { const b0 = b[j], b1 = b[j + 4], b2 = b[j + 8]; o[j] = a0 * b0 + a1 * b1 + a2 * b2; o[j + 4] = a4 * b0 + a5 * b1 + a6 * b2; o[j + 8] = a8 * b0 + a9 * b1 + a10 * b2; }
  o[3] += a3; o[7] += a7; o[11] += a11; return o;
}
// o = T * Ry * Rx * Rz * S
export function mTRS(o, x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  const cy = Math.cos(ry), sy_ = Math.sin(ry), cx = Math.cos(rx), sx_ = Math.sin(rx), cz = Math.cos(rz), sz_ = Math.sin(rz);
  // R = Ry*Rx*Rz
  const r00 = cy * cz + sy_ * sx_ * sz_, r01 = -cy * sz_ + sy_ * sx_ * cz, r02 = sy_ * cx;
  const r10 = cx * sz_, r11 = cx * cz, r12 = -sx_;
  const r20 = -sy_ * cz + cy * sx_ * sz_, r21 = sy_ * sz_ + cy * sx_ * cz, r22 = cy * cx;
  o[0] = r00 * sx; o[1] = r01 * sy; o[2] = r02 * sz; o[3] = x;
  o[4] = r10 * sx; o[5] = r11 * sy; o[6] = r12 * sz; o[7] = y;
  o[8] = r20 * sx; o[9] = r21 * sy; o[10] = r22 * sz; o[11] = z;
  return o;
}
const _t = M();
// child transform relative to parent
export function mChild(o, parent, x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) { mTRS(_t, x, y, z, ry, rx, rz, sx, sy, sz); return mMul(o, parent, _t); }
// Basis whose +Y axis runs from a to b (for limbs, arrows, beams). Length scaled on y.
export function mSpan(o, ax, ay, az, bx, by, bz, w = 1, d = w, upx = 0, upy = 0, upz = 1) {
  let yx = bx - ax, yy = by - ay, yz = bz - az; const L = Math.hypot(yx, yy, yz) || 1e-5; yx /= L; yy /= L; yz /= L;
  let xx = yy * upz - yz * upy, xy = yz * upx - yx * upz, xz = yx * upy - yy * upx; let l = Math.hypot(xx, xy, xz);
  if (l < 1e-4) { xx = 1; xy = 0; xz = 0; const k = yx; xx -= yx * k; xy -= yy * k; xz -= yz * k; l = Math.hypot(xx, xy, xz) || 1; }
  xx /= l; xy /= l; xz /= l;
  const zx = xy * yz - xz * yy, zy = xz * yx - xx * yz, zz = xx * yy - xy * yx;
  o[0] = xx * w; o[1] = yx * L; o[2] = zx * d; o[3] = ax;
  o[4] = xy * w; o[5] = yy * L; o[6] = zy * d; o[7] = ay;
  o[8] = xz * w; o[9] = yz * L; o[10] = zz * d; o[11] = az;
  return o;
}
export const tp = (m, x, y, z, out = [0, 0, 0]) => { out[0] = m[0] * x + m[1] * y + m[2] * z + m[3]; out[1] = m[4] * x + m[5] * y + m[6] * z + m[7]; out[2] = m[8] * x + m[9] * y + m[10] * z + m[11]; return out; };

export class Mesh {
  constructor(cap = 1024) { this.a = new Float32Array(cap * STRIDE); this.n = 0; this.m = M(); this.stack = []; this.c = [1, 1, 1]; this.mask = 0; this.glow = 0; this.jit = 0; this.seed = 1; }
  get count() { return this.n; }
  col(c, mask = 0, glow = 0) { const h = hex(c); this.c = [lin(h[0]), lin(h[1]), lin(h[2])]; this.mask = mask; this.glow = glow; return this; }
  tint(k = 1, glow = 0) { this.c = [k, k, k]; this.mask = 1; this.glow = glow; return this; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) { this.stack.push(this.m); this.m = mChild(M(), this.m, x, y, z, ry, rx, rz, sx, sy, sz); return this; }
  pushM(m) { this.stack.push(this.m); this.m = mMul(M(), this.m, m); return this; }
  pop() { this.m = this.stack.pop(); return this; }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  grow(k) { if ((this.n + k) * STRIDE > this.a.length) { const b = new Float32Array(Math.max(this.a.length * 2, (this.n + k) * STRIDE)); b.set(this.a); this.a = b; } }
  tri(ax, ay, az, bx, by, bz, cx, cy, cz) {
    const m = this.m;
    const X0 = m[0] * ax + m[1] * ay + m[2] * az + m[3], Y0 = m[4] * ax + m[5] * ay + m[6] * az + m[7], Z0 = m[8] * ax + m[9] * ay + m[10] * az + m[11];
    const X1 = m[0] * bx + m[1] * by + m[2] * bz + m[3], Y1 = m[4] * bx + m[5] * by + m[6] * bz + m[7], Z1 = m[8] * bx + m[9] * by + m[10] * bz + m[11];
    const X2 = m[0] * cx + m[1] * cy + m[2] * cz + m[3], Y2 = m[4] * cx + m[5] * cy + m[6] * cz + m[7], Z2 = m[8] * cx + m[9] * cy + m[10] * cz + m[11];
    const ux = X1 - X0, uy = Y1 - Y0, uz = Z1 - Z0, vx = X2 - X0, vy = Y2 - Y0, vz = Z2 - Z0;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz);
    if (l < 1e-10) return this;
    nx /= l; ny /= l; nz /= l;
    this.grow(3);
    const k = this.jit ? 1 + (this.rnd() - 0.5) * this.jit : 1, r = this.c[0] * k, g = this.c[1] * k, b = this.c[2] * k, a = this.a;
    let o = this.n * STRIDE;
    a[o] = X0; a[o + 1] = Y0; a[o + 2] = Z0; a[o + 11] = X1; a[o + 12] = Y1; a[o + 13] = Z1; a[o + 22] = X2; a[o + 23] = Y2; a[o + 24] = Z2;
    for (let i = 0; i < 3; i++, o += STRIDE) { a[o + 3] = nx; a[o + 4] = ny; a[o + 5] = nz; a[o + 6] = r; a[o + 7] = g; a[o + 8] = b; a[o + 9] = this.mask; a[o + 10] = this.glow; }
    this.n += 3;
    return this;
  }
  // counter-clockwise seen from outside
  quad(a, b, c, d) { this.tri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); return this.tri(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]); }
  // Hexahedron from 4 bottom and 4 top corners, each ordered (-x,-z),(+x,-z),(+x,+z),(-x,+z)
  hexa(b, t, skipBottom = false) {
    this.quad(t[0], t[3], t[2], t[1]);
    if (!skipBottom) this.quad(b[0], b[1], b[2], b[3]);
    this.quad(b[3], b[2], t[2], t[3]); // +z
    this.quad(b[1], b[0], t[0], t[1]); // -z
    this.quad(b[2], b[1], t[1], t[2]); // +x
    this.quad(b[0], b[3], t[3], t[0]); // -x
    return this;
  }
  // box centred at x,y,z
  box(x, y, z, w, h, d, skipBottom) { return this.taper(x, y - h / 2, z, w, d, w, d, h, 0, 0, skipBottom); }
  // frustum box standing on y
  taper(x, y, z, w0, d0, w1, d1, h, ox = 0, oz = 0, skipBottom) {
    const b = [[x - w0 / 2, y, z - d0 / 2], [x + w0 / 2, y, z - d0 / 2], [x + w0 / 2, y, z + d0 / 2], [x - w0 / 2, y, z + d0 / 2]];
    const X = x + ox, Z = z + oz, Y = y + h;
    const t = [[X - w1 / 2, Y, Z - d1 / 2], [X + w1 / 2, Y, Z - d1 / 2], [X + w1 / 2, Y, Z + d1 / 2], [X - w1 / 2, Y, Z + d1 / 2]];
    return this.hexa(b, t, skipBottom);
  }
  // box between corners
  aabb(x0, y0, z0, x1, y1, z1, skipBottom) { return this.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, skipBottom); }
  // n-sided prism/cone along y from y
  cyl(x, y, z, r0, r1, h, n = 8, caps = true, rot = 0) {
    const P = (r, i, yy) => { const a = rot + i / n * Math.PI * 2; return [x + Math.cos(a) * r, yy, z + Math.sin(a) * r]; };
    for (let i = 0; i < n; i++) {
      const a = P(r0, i, y), b = P(r0, i + 1, y), c = P(r1, i + 1, y + h), d = P(r1, i, y + h);
      if (r1 <= 1e-5) this.tri(b[0], b[1], b[2], a[0], a[1], a[2], x, y + h, z);
      else if (r0 <= 1e-5) this.tri(x, y, z, d[0], d[1], d[2], c[0], c[1], c[2]);
      else this.quad(b, a, d, c);
      if (caps) {
        if (r1 > 1e-5) this.tri(x, y + h, z, c[0], c[1], c[2], d[0], d[1], d[2]);
        if (r0 > 1e-5 && caps !== 'top') this.tri(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2]);
      }
    }
    return this;
  }
  // beam between two points with square section
  beam(ax, ay, az, bx, by, bz, w, d = w) { this.pushM(mSpan(M(), ax, ay, az, bx, by, bz, 1, 1, 0.3, 0.9, 0.31)); this.taper(0, 0, 0, w, d, w, d, 1); return this.pop(); }
  // low-poly blob
  blob(x, y, z, rx, ry = rx, rz = rx, detail = 1, rough = 0) {
    const g = ico(detail), v = g.v, s = this.rnd() * 100;
    const P = i => { const p = v[i]; let k = 1; if (rough) { const h = Math.sin(p[0] * 12.9898 + p[1] * 78.233 + p[2] * 37.719 + s) * 43758.5453; k = 1 + ((h - Math.floor(h)) - 0.5) * rough; } return [x + p[0] * rx * k, y + p[1] * ry * k, z + p[2] * rz * k]; };
    for (const f of g.f) { const a = P(f[0]), b = P(f[1]), c = P(f[2]); this.tri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); }
    return this;
  }
  // Extrude a 2D outline (in x,y, counter-clockwise) along z by thickness t, centred on z.
  slab(pts, t, z = 0) {
    let area = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; }
    if (area < 0) pts = [...pts].reverse();
    const z0 = z - t / 2, z1 = z + t / 2;
    let cx = 0, cy = 0; for (const p of pts) { cx += p[0]; cy += p[1]; } cx /= pts.length; cy /= pts.length;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      this.tri(cx, cy, z1, p[0], p[1], z1, q[0], q[1], z1);
      this.tri(cx, cy, z0, q[0], q[1], z0, p[0], p[1], z0);
      this.quad([p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1]);
    }
    return this;
  }
  // gable prism: ridge along x
  gable(x0, x1, y, z0, z1, h, ends = true) {
    const zm = (z0 + z1) / 2, A = [x0, y, z1], B = [x1, y, z1], C = [x1, y + h, zm], D = [x0, y + h, zm], E = [x1, y, z0], Fq = [x0, y, z0];
    this.quad(A, B, C, D); this.quad(E, Fq, D, C);
    if (ends) { this.tri(B[0], B[1], B[2], E[0], E[1], E[2], C[0], C[1], C[2]); this.tri(Fq[0], Fq[1], Fq[2], A[0], A[1], A[2], D[0], D[1], D[2]); }
    this.quad(Fq, E, B, A);
    return this;
  }
  data() { return this.a.slice(0, this.n * STRIDE); }
}

const ICO = [];
function ico(detail) {
  if (ICO[detail]) return ICO[detail];
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let d = 0; d < detail; d++) {
    const cache = new Map(), nf = [];
    const mid = (a, b) => { const k = a < b ? a * 1000 + b : b * 1000 + a; if (!cache.has(k)) { cache.set(k, v.length); v.push(norm([(v[a][0] + v[b][0]) / 2, (v[a][1] + v[b][1]) / 2, (v[a][2] + v[b][2]) / 2])); } return cache.get(k); };
    for (const [a, b, c] of f) { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    f = nf;
  }
  return (ICO[detail] = { v, f });
}
function norm(p) { const l = Math.hypot(...p); return p.map(c => c / l); }
