// Geometry accumulator. Everything static in the city is merged through this.
import * as THREE from 'three';

const _c = new THREE.Color();
export function rgb(hex) {
  if (Array.isArray(hex)) return hex;
  _c.set(hex);
  return [_c.r, _c.g, _c.b];
}
export const mixc = (a, b, t) => { a = rgb(a); b = rgb(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
export const mulc = (a, k) => { a = rgb(a); return [a[0] * k, a[1] * k, a[2] * k]; };

const _v = new THREE.Vector3(), _n = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();

export class Geo {
  constructor() {
    this.p = []; this.n = []; this.c = []; this.uv = []; this.m = []; this.i = [];
    this.stack = [];
    this.mat = new THREE.Matrix4();
    this.nmat = new THREE.Matrix3();
    this.col = [1, 1, 1];
    this.layer = 0; this.emit = 0; this.gloss = 0; this.sway = 0;
    this.uvs = 1; // metres per texture repeat for world-projected uvs
    this.ao = null; // optional fn(x,y,z,ny) -> multiplier
  }
  get count() { return this.p.length / 3; }
  set(col, layer = 0, o = {}) {
    this.col = rgb(col); this.layer = layer;
    this.emit = o.emit ?? 0; this.gloss = o.gloss ?? 0; this.sway = o.sway ?? 0;
    if (o.uvs) this.uvs = o.uvs;
    return this;
  }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    this.stack.push(this.mat.clone());
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
    if (typeof s === 'number') _s.set(s, s, s); else _s.set(s[0], s[1], s[2]);
    _m.compose(_p.set(x, y, z), _q, _s);
    this.mat.multiply(_m); this.nmat.getNormalMatrix(this.mat);
    return this;
  }
  pushM(m) { this.stack.push(this.mat.clone()); this.mat.multiply(m); this.nmat.getNormalMatrix(this.mat); return this; }
  pop() { this.mat = this.stack.pop(); this.nmat.getNormalMatrix(this.mat); return this; }

  vert(x, y, z, nx, ny, nz, u = 0, v = 0, col = this.col, sway = this.sway) {
    _v.set(x, y, z).applyMatrix4(this.mat);
    _n.set(nx, ny, nz).applyMatrix3(this.nmat).normalize();
    this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z);
    let k = 1;
    if (this.ao) k = this.ao(_v.x, _v.y, _v.z, _n.y);
    this.c.push(col[0] * k, col[1] * k, col[2] * k);
    this.uv.push(u, v);
    this.m.push(this.layer, this.emit, this.gloss, sway);
    return this.p.length / 3 - 1;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
  quadI(a, b, c, d) { this.i.push(a, b, c, a, c, d); }

  // Flat quad, counter-clockwise seen from the front: a b c d.
  quad(a, b, c, d, uvs, cols) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (!uvs) {
      const w = Math.hypot(ux, uy, uz) / this.uvs, h = Math.hypot(vx, vy, vz) / this.uvs;
      uvs = [0, 0, w, 0, w, h, 0, h];
    }
    const i0 = this.vert(a[0], a[1], a[2], nx, ny, nz, uvs[0], uvs[1], cols ? cols[0] : this.col);
    this.vert(b[0], b[1], b[2], nx, ny, nz, uvs[2], uvs[3], cols ? cols[1] : this.col);
    this.vert(c[0], c[1], c[2], nx, ny, nz, uvs[4], uvs[5], cols ? cols[2] : this.col);
    this.vert(d[0], d[1], d[2], nx, ny, nz, uvs[6], uvs[7], cols ? cols[3] : this.col);
    this.quadI(i0, i0 + 1, i0 + 2, i0 + 3);
    return this;
  }
  tri3(a, b, c) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const i0 = this.vert(a[0], a[1], a[2], nx, ny, nz, 0, 0);
    this.vert(b[0], b[1], b[2], nx, ny, nz, 1, 0);
    this.vert(c[0], c[1], c[2], nx, ny, nz, 0.5, 1);
    this.tri(i0, i0 + 1, i0 + 2);
    return this;
  }
  // Axis-aligned box from min corner to max corner. skip is a string of faces: 'xXzZt b'
  boxMM(x0, y0, z0, x1, y1, z1, skip = 'b') {
    const s = 1 / this.uvs;
    const lo = this.shade ? mulc(this.col, this.shade) : this.col, hi = this.col;
    const cols = [lo, lo, hi, hi];
    if (!skip.includes('Z')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0 * s, y0 * s, x1 * s, y0 * s, x1 * s, y1 * s, x0 * s, y1 * s], cols);
    if (!skip.includes('z')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [-x1 * s, y0 * s, -x0 * s, y0 * s, -x0 * s, y1 * s, -x1 * s, y1 * s], cols);
    if (!skip.includes('X')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [-z1 * s, y0 * s, -z0 * s, y0 * s, -z0 * s, y1 * s, -z1 * s, y1 * s], cols);
    if (!skip.includes('x')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [z0 * s, y0 * s, z1 * s, y0 * s, z1 * s, y1 * s, z0 * s, y1 * s], cols);
    if (!skip.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [x0 * s, -z1 * s, x1 * s, -z1 * s, x1 * s, -z0 * s, x0 * s, -z0 * s]);
    if (!skip.includes('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], null, [lo, lo, lo, lo]);
    return this;
  }
  // Box centred on x,z sitting on y.
  box(x, y, z, w, h, d, skip) { return this.boxMM(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, skip); }
  // Box centred on all axes.
  cbox(x, y, z, w, h, d, skip = '') { return this.boxMM(x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, skip); }

  // Cylinder / cone along y.
  cyl(x, y, z, r0, r1, h, seg = 10, caps = 't') {
    const i0 = this.count, sl = (r0 - r1) / h;
    const lo = this.shade ? mulc(this.col, this.shade) : this.col;
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      this.vert(x + c * r0, y, z + s * r0, c, sl, s, k / seg * 2, 0, lo);
      this.vert(x + c * r1, y + h, z + s * r1, c, sl, s, k / seg * 2, h / this.uvs);
    }
    for (let k = 0; k < seg; k++) { const a = i0 + k * 2; this.quadI(a, a + 1, a + 3, a + 2); }
    if (caps.includes('t') && r1 > 0) this.disc(x, y + h, z, r1, seg, 1);
    if (caps.includes('b') && r0 > 0) this.disc(x, y, z, r0, seg, -1);
    return this;
  }
  disc(x, y, z, r, seg = 10, dir = 1) {
    const c0 = this.vert(x, y, z, 0, dir, 0, 0.5, 0.5);
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      this.vert(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0, dir, 0, 0.5 + Math.cos(a) / 2, 0.5 + Math.sin(a) / 2);
    }
    for (let k = 0; k < seg; k++) dir > 0 ? this.tri(c0, c0 + 2 + k, c0 + 1 + k) : this.tri(c0, c0 + 1 + k, c0 + 2 + k);
    return this;
  }
  // Tube between two points.
  rod(a, b, r0, r1 = r0, seg = 6, caps = '') {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = d.length(); if (len < 1e-5) return this;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    this.pushM(new THREE.Matrix4().compose(new THREE.Vector3(...a), q, new THREE.Vector3(1, 1, 1)));
    this.cyl(0, 0, 0, r0, r1, len, seg, caps);
    return this.pop();
  }
  // Ellipsoid.
  ball(x, y, z, rx, ry = rx, rz = rx, ws = 10, hs = 7, fn) {
    const i0 = this.count;
    for (let j = 0; j <= hs; j++) {
      const v = j / hs, ph = v * Math.PI;
      for (let k = 0; k <= ws; k++) {
        const u = k / ws, th = u * Math.PI * 2;
        const nx = Math.sin(ph) * Math.cos(th), ny = Math.cos(ph), nz = Math.sin(ph) * Math.sin(th);
        let px = nx * rx, py = ny * ry, pz = nz * rz, col = this.col, sw = this.sway;
        if (fn) { const r = fn(nx, ny, nz); if (r) { px *= r.k ?? 1; py *= r.k ?? 1; pz *= r.k ?? 1; col = r.col ?? col; sw = r.sway ?? sw; } }
        this.vert(x + px, y + py, z + pz, nx / rx, ny / ry, nz / rz, u, v, col, sw);
      }
    }
    for (let j = 0; j < hs; j++) for (let k = 0; k < ws; k++) {
      const a = i0 + j * (ws + 1) + k, b = a + ws + 1;
      this.quadI(a, a + 1, b + 1, b);
    }
    return this;
  }
  // Smooth loft through rings of points. rings: [[ [x,y,z], ... ], ...] all same length, closed loop.
  // Winding: rings advance along the axis; points go counter-clockwise looking against the axis? Computed normals fixed by `flip`.
  loft(rings, { closed = true, capA = false, capB = false, flip = false, col, uvf, flat = false } = {}) {
    const R = rings.length, N = rings[0].length;
    const P = (r, k) => rings[Math.max(0, Math.min(R - 1, r))][closed ? (k + N) % N : Math.max(0, Math.min(N - 1, k))];
    const nrm = (r, k) => {
      const a = P(r, k - 1), b = P(r, k + 1), c = P(r - 1, k), d = P(r + 1, k);
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      const f = flip ? -1 : 1;
      return [nx / l * f, ny / l * f, nz / l * f];
    };
    if (flat) {
      for (let r = 0; r < R - 1; r++) for (let k = 0; k < (closed ? N : N - 1); k++) {
        const a = P(r, k), b = P(r, k + 1), c = P(r + 1, k + 1), d = P(r + 1, k);
        const save = this.col; if (col) this.col = col(r, k, a);
        flip ? this.quad(a, d, c, b) : this.quad(a, b, c, d);
        this.col = save;
      }
    } else {
      const i0 = this.count, W = closed ? N + 1 : N;
      for (let r = 0; r < R; r++) for (let k = 0; k < W; k++) {
        const p = P(r, k), n = nrm(r, k % N);
        const t = uvf ? uvf(r, k, p) : [k / N, r / (R - 1)];
        this.vert(p[0], p[1], p[2], n[0], n[1], n[2], t[0], t[1], col ? col(r, k % N, p) : this.col);
      }
      for (let r = 0; r < R - 1; r++) for (let k = 0; k < W - 1; k++) {
        const a = i0 + r * W + k, b = a + W;
        flip ? this.quadI(a, b, b + 1, a + 1) : this.quadI(a, a + 1, b + 1, b);
      }
    }
    const cap = (r, rev) => {
      const ring = rings[r];
      const c = [0, 0, 0]; for (const p of ring) { c[0] += p[0] / N; c[1] += p[1] / N; c[2] += p[2] / N; }
      const o = rings[r === 0 ? 1 : R - 2], oc = [0, 0, 0];
      for (const p of o) { oc[0] += p[0] / N; oc[1] += p[1] / N; oc[2] += p[2] / N; }
      const n = [c[0] - oc[0], c[1] - oc[1], c[2] - oc[2]];
      const cc = col ? col(r, 0, c) : this.col;
      const c0 = this.vert(c[0], c[1], c[2], n[0], n[1], n[2], 0.5, 0.5, cc);
      for (let k = 0; k < N; k++) this.vert(ring[k][0], ring[k][1], ring[k][2], n[0], n[1], n[2], 0, 0, col ? col(r, k, ring[k]) : this.col);
      for (let k = 0; k < N; k++) {
        const a = c0 + 1 + k, b = c0 + 1 + (k + 1) % N;
        rev !== flip ? this.tri(c0, b, a) : this.tri(c0, a, b);
      }
    };
    if (capA) cap(0, true);
    if (capB) cap(R - 1, false);
    return this;
  }
  // Extrude a 2D profile [[a,b],...] (in the z,y plane) along x from x0 to x1.
  extrudeX(prof, x0, x1, caps = true) {
    let area = 0;
    for (let k = 0; k < prof.length; k++) { const a = prof[k], b = prof[(k + 1) % prof.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const pr = area < 0 ? [...prof].reverse() : prof;
    // pr counter-clockwise in (z,y). Viewed from -x, z is right.
    for (let k = 0; k < pr.length; k++) {
      const a = pr[k], b = pr[(k + 1) % pr.length];
      this.quad([x0, a[1], a[0]], [x1, a[1], a[0]], [x1, b[1], b[0]], [x0, b[1], b[0]]);
    }
    if (caps) {
      const tris = THREE.ShapeUtils.triangulateShape(pr.map(p => new THREE.Vector2(p[0], p[1])), []);
      for (const [i, j, k] of tris) {
        let A = pr[i], B = pr[j], C = pr[k];
        if ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < 0) [B, C] = [C, B];
        this.tri3([x0, A[1], A[0]], [x0, B[1], B[0]], [x0, C[1], C[0]]);
        this.tri3([x1, A[1], A[0]], [x1, C[1], C[0]], [x1, B[1], B[0]]);
      }
    }
    return this;
  }
  add(g, m) {
    if (m) this.pushM(m);
    const i0 = this.count;
    for (let k = 0; k < g.count; k++) {
      _v.set(g.p[k * 3], g.p[k * 3 + 1], g.p[k * 3 + 2]).applyMatrix4(this.mat);
      _n.set(g.n[k * 3], g.n[k * 3 + 1], g.n[k * 3 + 2]).applyMatrix3(this.nmat).normalize();
      this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z);
      this.c.push(g.c[k * 3], g.c[k * 3 + 1], g.c[k * 3 + 2]);
      this.uv.push(g.uv[k * 2], g.uv[k * 2 + 1]);
      this.m.push(g.m[k * 4], g.m[k * 4 + 1], g.m[k * 4 + 2], g.m[k * 4 + 3]);
    }
    for (const i of g.i) this.i.push(i + i0);
    if (m) this.pop();
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('amat', new THREE.Float32BufferAttribute(this.m, 4));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
