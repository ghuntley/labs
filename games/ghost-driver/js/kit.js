// Small procedural geometry kit. Every vertex carries colour and a material
// pair (gloss, glow) so a whole model draws in one call.
import * as THREE from '../../skyspine/vendor/three.module.min.js';
export { THREE };

const _c = new THREE.Color();
export function rgb(c) {
  if (Array.isArray(c)) return c;
  _c.set(c); // converts sRGB hex to linear
  return [_c.r, _c.g, _c.b];
}
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.i = []; this.stack = []; this.M = new THREE.Matrix4(); this.N = new THREE.Matrix3(); this.mat(0x808080); }
  get count() { return this.p.length / 3; }
  mat(color, gloss = 0, glow = 0) { this.col = rgb(color); this.gloss = gloss; this.glow = glow; return this; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    this.stack.push(this.M.clone());
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? V(s, s, s) : V(...s));
    this.M.multiply(m); this.N.getNormalMatrix(this.M); return this;
  }
  pop() { this.M = this.stack.pop(); this.N.getNormalMatrix(this.M); return this; }
  vert(x, y, z, nx, ny, nz, col = this.col) {
    const e = this.M.elements, n = this.N.elements;
    this.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    const a = n[0] * nx + n[3] * ny + n[6] * nz, b = n[1] * nx + n[4] * ny + n[7] * nz, c = n[2] * nx + n[5] * ny + n[8] * nz;
    const l = Math.hypot(a, b, c) || 1;
    this.n.push(a / l, b / l, c / l);
    this.c.push(col[0], col[1], col[2]);
    this.m.push(this.gloss, this.glow);
    return this.count - 1;
  }
  // flat quad a b c d counter-clockwise seen from the front
  quad(a, b, c, d) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (Math.abs(nx) + Math.abs(ny) + Math.abs(nz) < 1e-12) { const wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2]; nx = uy * wz - uz * wy; ny = uz * wx - ux * wz; nz = ux * wy - uy * wx; }
    const i = this.vert(...a, nx, ny, nz); this.vert(...b, nx, ny, nz); this.vert(...c, nx, ny, nz); this.vert(...d, nx, ny, nz);
    this.i.push(i, i + 1, i + 2, i, i + 2, i + 3); return this;
  }
  tri(a, b, c) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const i = this.vert(...a, nx, ny, nz); this.vert(...b, nx, ny, nz); this.vert(...c, nx, ny, nz);
    this.i.push(i, i + 1, i + 2); return this;
  }
  // box centred at x,y,z; optional taper of the top face
  box(x, y, z, w, h, d, o = {}) {
    const { tx = 1, tz = 1, sz = 0, sx = 0, skipBottom = false } = o;
    const X = w / 2, Y = h / 2, Z = d / 2;
    const b = [[x - X, y - Y, z + Z], [x + X, y - Y, z + Z], [x + X, y - Y, z - Z], [x - X, y - Y, z - Z]];
    const t = [[x - X * tx + sx, y + Y, z + Z * tz + sz], [x + X * tx + sx, y + Y, z + Z * tz + sz], [x + X * tx + sx, y + Y, z - Z * tz + sz], [x - X * tx + sx, y + Y, z - Z * tz + sz]];
    for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; this.quad(b[k], b[j], t[j], t[k]); }
    this.quad(t[0], t[1], t[2], t[3]);
    if (!skipBottom) this.quad(b[3], b[2], b[1], b[0]);
    return this;
  }
  // cylinder along Y from y0, radius r0 at bottom r1 at top
  cyl(x, y, z, r0, r1, h, seg = 8, caps = true, smooth = true) {
    const base = this.count, sl = (r0 - r1) / h;
    if (smooth) {
      for (let k = 0; k <= seg; k++) {
        const a = k / seg * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
        this.vert(x + cx * r0, y, z + cz * r0, cx, sl, cz); this.vert(x + cx * r1, y + h, z + cz * r1, cx, sl, cz);
      }
      for (let k = 0; k < seg; k++) { const i = base + k * 2; this.i.push(i, i + 1, i + 3, i, i + 3, i + 2); }
    } else for (let k = 0; k < seg; k++) {
      const a = k / seg * Math.PI * 2, b = (k + 1) / seg * Math.PI * 2;
      this.quad([x + Math.cos(a) * r0, y, z + Math.sin(a) * r0], [x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1], [x + Math.cos(b) * r1, y + h, z + Math.sin(b) * r1], [x + Math.cos(b) * r0, y, z + Math.sin(b) * r0]);
    }
    if (caps) {
      if (r1 > 0) { const c = this.vert(x, y + h, z, 0, 1, 0); for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2; this.vert(x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1, 0, 1, 0); } for (let k = 0; k < seg; k++) this.i.push(c, c + 2 + k, c + 1 + k); }
      if (r0 > 0 && caps === true) { const c = this.vert(x, y, z, 0, -1, 0); for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2; this.vert(x + Math.cos(a) * r0, y, z + Math.sin(a) * r0, 0, -1, 0); } for (let k = 0; k < seg; k++) this.i.push(c, c + 1 + k, c + 2 + k); }
    }
    return this;
  }
  // tube between two points
  rod(a, b, r0, r1 = r0, seg = 5, caps = false) {
    const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
    if (len < 1e-6) return this;
    this.stack.push(this.M.clone());
    const m = new THREE.Matrix4().compose(V(...a), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1));
    this.M.multiply(m); this.N.getNormalMatrix(this.M);
    this.cyl(0, 0, 0, r0, r1, len, seg, caps);
    return this.pop();
  }
  // lumpy ellipsoid
  blob(x, y, z, rx, ry, rz, seg = 7, rings = 5, jit = 0, rnd = Math.random, flat = false) {
    const pts = [];
    for (let j = 0; j <= rings; j++) {
      const row = [], v = j / rings, th = v * Math.PI;
      for (let k = 0; k < seg; k++) {
        const a = (k + (j % 2) * 0.5) / seg * Math.PI * 2, q = 1 + (j && j < rings ? (rnd() - 0.5) * jit : 0);
        row.push([Math.sin(th) * Math.cos(a) * q, Math.cos(th) * q, Math.sin(th) * Math.sin(a) * q]);
      }
      pts.push(row);
    }
    const P = q => [x + q[0] * rx, y + q[1] * ry, z + q[2] * rz];
    if (flat) {
      for (let j = 0; j < rings; j++) for (let k = 0; k < seg; k++) {
        const k2 = (k + 1) % seg, a = P(pts[j][k]), b = P(pts[j][k2]), c = P(pts[j + 1][k2]), d = P(pts[j + 1][k]);
        if (j > 0) this.tri(a, b, c); if (j < rings - 1) this.tri(a, c, d);
      }
      return this;
    }
    const base = this.count;
    for (let j = 0; j <= rings; j++) for (let k = 0; k < seg; k++) { const q = pts[j][k]; this.vert(...P(q), q[0] / rx * rx, q[1], q[2]); }
    for (let j = 0; j < rings; j++) for (let k = 0; k < seg; k++) {
      const a = base + j * seg + k, b = base + j * seg + (k + 1) % seg, c = b + seg, d = a + seg;
      this.i.push(a, b, c, a, c, d);
    }
    return this;
  }
  // grid surface: rows[j][k] = [x,y,z]; smooth normals. Winding: k to the right, j upward when seen from front.
  grid(rows, { closed = false, flip = false, flat = false, colorAt = null } = {}) {
    const R = rows.length, C = rows[0].length;
    const at = (j, k) => rows[Math.max(0, Math.min(R - 1, j))][closed ? (k + C) % C : Math.max(0, Math.min(C - 1, k))];
    const K = closed ? C : C - 1;
    if (flat) {
      for (let j = 0; j < R - 1; j++) for (let k = 0; k < K; k++) {
        if (colorAt) this.col = colorAt(j, k);
        const a = at(j, k), b = at(j, k + 1), c = at(j + 1, k + 1), d = at(j + 1, k);
        flip ? this.quad(a, d, c, b) : this.quad(a, b, c, d);
      }
      return this;
    }
    const base = this.count;
    for (let j = 0; j < R; j++) for (let k = 0; k < C; k++) {
      const l = at(j, k - 1), r = at(j, k + 1), d = at(j - 1, k), u = at(j + 1, k);
      const ax = r[0] - l[0], ay = r[1] - l[1], az = r[2] - l[2], bx = u[0] - d[0], by = u[1] - d[1], bz = u[2] - d[2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      if (flip) { nx = -nx; ny = -ny; nz = -nz; }
      const q = rows[j][k];
      this.vert(q[0], q[1], q[2], nx, ny, nz, colorAt ? colorAt(j, k) : this.col);
    }
    for (let j = 0; j < R - 1; j++) for (let k = 0; k < K; k++) {
      const a = base + j * C + k, b = base + j * C + (k + 1) % C, c = b + C, d = a + C;
      if (flip) this.i.push(a, c, b, a, d, c); else this.i.push(a, b, c, a, c, d);
    }
    return this;
  }
  // extrude a side profile [[z,y],...] (counter-clockwise seen from +x... any order) across x
  slab(profile, x0, x1) {
    const shape = profile.map(q => new THREE.Vector2(q[0], q[1]));
    const tris = THREE.ShapeUtils.triangulateShape(shape, []);
    let area = 0; for (let i = 0; i < profile.length; i++) { const a = profile[i], b = profile[(i + 1) % profile.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const s = area > 0 ? 1 : -1; // in (z,y)
    for (const [x, dir] of [[x1, 1], [x0, -1]]) {
      const base = this.count;
      for (const q of profile) this.vert(x, q[1], q[0], dir, 0, 0);
      for (const t of tris) {
        const [a, b, c] = t.map(i => profile[i]);
        const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        // (z,y) ccw faces -x
        const wantNeg = dir < 0;
        if ((cr > 0) === wantNeg) this.i.push(base + t[0], base + t[1], base + t[2]); else this.i.push(base + t[0], base + t[2], base + t[1]);
      }
    }
    for (let i = 0; i < profile.length; i++) {
      const a = profile[i], b = profile[(i + 1) % profile.length];
      const A0 = [x0, a[1], a[0]], A1 = [x1, a[1], a[0]], B0 = [x0, b[1], b[0]], B1 = [x1, b[1], b[0]];
      if (s > 0) this.quad(A0, A1, B1, B0); else this.quad(A0, B0, B1, A1);
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('mat', new THREE.Float32BufferAttribute(this.m, 2));
    g.setIndex(this.i);
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// Catmull-rom sample of keyframes [[t, ...vals]]
export function spline(keys, t) {
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(keys.length - 1, i + 2)];
  const h = k2[0] - k1[0], u = Math.max(0, Math.min(1, (t - k1[0]) / h));
  const out = [];
  for (let c = 1; c < k1.length; c++) {
    const m1 = (k2[c] - k0[c]) / (k2[0] - k0[0]) * h, m2 = (k3[c] - k1[c]) / (k3[0] - k1[0]) * h;
    const u2 = u * u, u3 = u2 * u;
    out.push((2 * u3 - 3 * u2 + 1) * k1[c] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * k2[c] + (u3 - u2) * m2);
  }
  return out;
}
