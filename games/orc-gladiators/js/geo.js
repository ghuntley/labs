// Small static-geometry builder: accumulates transformed primitives into one buffer per material.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();

export class Geo {
  constructor(uvScale = 0.25) { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.k = uvScale; this.stack = [new THREE.Matrix4()]; this.col = [1, 1, 1]; this.ao = null; }
  get M() { return this.stack[this.stack.length - 1]; }
  get count() { return this.p.length / 3; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), typeof s === 'number' ? _s.set(s, s, s) : _s.set(...s));
    this.stack.push(this.M.clone().multiply(_m)); return this;
  }
  pop() { this.stack.pop(); return this; }
  color(r, g = r, b = r) { this.col = [r, g, b]; return this; }
  vert(x, y, z, nx, ny, nz, u, v, shade = 1) {
    _v.set(x, y, z).applyMatrix4(this.M); this.p.push(_v.x, _v.y, _v.z);
    let a = shade; if (this.ao) a *= this.ao(_v.x, _v.y, _v.z);
    _n.getNormalMatrix(this.M); _v.set(nx, ny, nz).applyMatrix3(_n).normalize(); this.n.push(_v.x, _v.y, _v.z);
    this.uv.push(u, v); this.c.push(this.col[0] * a, this.col[1] * a, this.col[2] * a);
    return this.count - 1;
  }
  /** Quad a-b-c-d counter-clockwise seen from the front. uv in metres. */
  quad(a, b, c, d, uv, sh) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const w = Math.hypot(ux, uy, uz), h = Math.hypot(vx, vy, vz), k = this.k;
    const o = uv || [0, 0, w * k, h * k];
    const s = sh || [1, 1, 1, 1];
    const i = this.vert(...a, nx, ny, nz, o[0], o[1], s[0]);
    this.vert(...b, nx, ny, nz, o[2], o[1], s[1]); this.vert(...c, nx, ny, nz, o[2], o[3], s[2]); this.vert(...d, nx, ny, nz, o[0], o[3], s[3]);
    this.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
    return this;
  }
  /** Box centred on x,z with its base at y. */
  box(x, y, z, w, h, d, o = {}) {
    const a = w / 2, b = d / 2, k = this.k, X0 = x - a, X1 = x + a, Y0 = y, Y1 = y + h, Z0 = z - b, Z1 = z + b;
    const off = o.off ?? ((x * 0.37 + z * 0.71 + y * 0.13) % 1);
    const lo = o.lo ?? 1, sh = [lo, lo, 1, 1];
    const U = (s, t) => [off, off, off + s * k, off + t * k];
    const skip = o.skip || '';
    if (!skip.includes('f')) this.quad([X0, Y0, Z1], [X1, Y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1], U(w, h), sh);
    if (!skip.includes('b')) this.quad([X1, Y0, Z0], [X0, Y0, Z0], [X0, Y1, Z0], [X1, Y1, Z0], U(w, h), sh);
    if (!skip.includes('r')) this.quad([X1, Y0, Z1], [X1, Y0, Z0], [X1, Y1, Z0], [X1, Y1, Z1], U(d, h), sh);
    if (!skip.includes('l')) this.quad([X0, Y0, Z0], [X0, Y0, Z1], [X0, Y1, Z1], [X0, Y1, Z0], U(d, h), sh);
    if (!skip.includes('t')) this.quad([X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0], U(w, d));
    if (o.bottom) this.quad([X0, Y0, Z0], [X1, Y0, Z0], [X1, Y0, Z1], [X0, Y0, Z1], U(w, d), [0.6, 0.6, 0.6, 0.6]);
    return this;
  }
  /** Chamfered box: a box with bevelled vertical and top edges, for chunky masonry. */
  block(x, y, z, w, h, d, c = 0.08, o = {}) {
    const a = w / 2, b = d / 2, k = this.k, off = (x * 0.37 + z * 0.71 + y * 0.13) % 1;
    const ring = (ins, yy) => [[-a + c, b - ins], [a - c, b - ins], [a - ins, b - c], [a - ins, -b + c], [a - c, -b + ins], [-a + c, -b + ins], [-a + ins, -b + c], [-a + ins, b - c]].map(([px, pz]) => [x + px, y + yy, z + pz]);
    const r0 = ring(0, 0), r1 = ring(0, h - c), r2 = ring(c, h).map((p, i) => [x + (p[0] - x) * ((a - c * 0.5) / a), p[1], z + (p[2] - z) * ((b - c * 0.5) / b)]);
    let u = off; const lo = o.lo ?? 0.8;
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8, w0 = Math.hypot(r0[j][0] - r0[i][0], r0[j][2] - r0[i][2]) * k;
      this.quad(r0[i], r0[j], r1[j], r1[i], [u, off, u + w0, off + h * k], [lo, lo, 1, 1]);
      this.quad(r1[i], r1[j], r2[j], r2[i], [u, off, u + w0, off + c * k], [1.15, 1.15, 1.15, 1.15]);
      u += w0;
    }
    const ci = this.vert(x, y + h, z, 0, 1, 0, off + x * k, off + z * k);
    const base = this.count; for (const p of r2) this.vert(p[0], p[1], p[2], 0, 1, 0, off + p[0] * k, off + p[2] * k);
    for (let i = 0; i < 8; i++) this.i.push(ci, base + i, base + (i + 1) % 8);
    return this;
  }
  /** Surface of revolution around Y. prof: [[r, y, shade?], ...] bottom to top on the outside. inward flips. */
  lathe(prof, seg = 16, a0 = 0, a1 = Math.PI * 2, o = {}) {
    const k = this.k, cx = o.x || 0, cy = o.y || 0, cz = o.z || 0;
    let vAcc = 0;
    for (let j = 0; j < prof.length - 1; j++) {
      const [r0, y0, s0 = 1] = prof[j], [r1, y1, s1 = 1] = prof[j + 1];
      const dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy); if (l < 1e-6) continue;
      let nr = dy / l, ny = -dr / l; if (o.flip) { nr = -nr; ny = -ny; }
      const base = this.count, rm = Math.max(r0, r1, 0.01);
      const us = o.us ?? Math.max(1, Math.round(rm * Math.PI * 2 * k)) / (Math.PI * 2);
      for (let i = 0; i <= seg; i++) {
        const a = a0 + (a1 - a0) * i / seg, sx = Math.sin(a), sz = Math.cos(a);
        let n0 = [nr, ny], n1 = [nr, ny];
        if (o.smooth) { n0 = this._sn(prof, j, o.flip); n1 = this._sn(prof, j + 1, o.flip); }
        this.vert(cx + sx * r0, cy + y0, cz + sz * r0, sx * n0[0], n0[1], sz * n0[0], a * us, vAcc * k, s0);
        this.vert(cx + sx * r1, cy + y1, cz + sz * r1, sx * n1[0], n1[1], sz * n1[0], a * us, (vAcc + l) * k, s1);
      }
      for (let i = 0; i < seg; i++) { const q = base + i * 2; if (o.flip) this.i.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); else this.i.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
      vAcc += l;
    }
    return this;
  }
  _sn(prof, j, flip) {
    const a = prof[Math.max(0, j - 1)], b = prof[Math.min(prof.length - 1, j + 1)], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1;
    return flip ? [-dy / l, dr / l] : [dy / l, -dr / l];
  }
  cyl(x, y, z, r0, r1, h, seg = 10, o = {}) {
    const prof = [[r0, 0, o.lo ?? 1], [r1, h, 1]]; if (r1 > 0 && !o.open) prof.push([0, h, 1]);
    return this.lathe(prof, seg, 0, Math.PI * 2, { x, y, z, ...o });
  }
  /** Tube along points. */
  tube(pts, rad, seg = 6, o = {}) {
    const base = this.count, n = pts.length, T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), P = pts.map(p => new THREE.Vector3(...p));
    let acc = 0;
    for (let i = 0; i < n; i++) {
      T.subVectors(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)]).normalize();
      if (i === 0) { A.set(0, 1, 0).cross(T); if (A.lengthSq() < 1e-4) A.set(1, 0, 0); A.normalize(); } else { A.addScaledVector(T, -A.dot(T)).normalize(); acc += P[i].distanceTo(P[i - 1]); }
      B.crossVectors(T, A);
      const r = typeof rad === 'function' ? rad(i / (n - 1)) : rad;
      for (let j = 0; j <= seg; j++) {
        const a = j / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), nx = A.x * c + B.x * s, ny = A.y * c + B.y * s, nz = A.z * c + B.z * s;
        this.vert(P[i].x + nx * r, P[i].y + ny * r, P[i].z + nz * r, nx, ny, nz, j / seg * (o.us || 1), acc * this.k * 2);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const q = base + i * (seg + 1) + j; this.i.push(q, q + 1, q + seg + 1, q + 1, q + seg + 2, q + seg + 1); }
    return this;
  }
  /** Append a three.js geometry. */
  add(g, m, shade) {
    const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, base = this.count;
    if (m) this.stack.push(this.M.clone().multiply(m));
    for (let i = 0; i < pos.count; i++) this.vert(pos.getX(i), pos.getY(i), pos.getZ(i), nor.getX(i), nor.getY(i), nor.getZ(i), uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0, shade ? shade(pos.getX(i), pos.getY(i), pos.getZ(i)) : 1);
    if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(base + g.index.getX(i)); else for (let i = 0; i < pos.count; i++) this.i.push(base + i);
    if (m) this.stack.pop();
    return this;
  }
  /** Extruded wall with an arched opening, in the XY plane, thickness along z centred on 0. */
  archWall(w, h, d, ow, oh, seg = 10) {
    const k = this.k, r = ow / 2, spring = oh - r, z0 = d / 2, z1 = -d / 2, side = (w - ow) / 2;
    this.box(-(r + side / 2), 0, 0, side, h, d, { skip: 't', off: 0.1 }); this.box(r + side / 2, 0, 0, side, h, d, { skip: 't', off: 0.6 });
    this.quad([-w / 2, h, z0], [w / 2, h, z0], [w / 2, h, z1], [-w / 2, h, z1]);
    const pt = i => { const a = Math.PI - Math.PI * i / seg; return [Math.cos(a) * r, spring + Math.sin(a) * r]; };
    for (let i = 0; i < seg; i++) {
      const [xa, ya] = pt(i), [xb, yb] = pt(i + 1);
      const f = (za, flip) => {
        const q = [[xa, ya, za], [xb, yb, za], [xb, h, za], [xa, h, za]]; if (flip) q.reverse();
        const nz = flip ? -1 : 1, b = this.count;
        for (const p of q) this.vert(p[0], p[1], p[2], 0, 0, nz, p[0] * k, p[1] * k);
        this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
      };
      f(z0, false); f(z1, true);
      this.quad([xa, ya, z0], [xa, ya, z1], [xb, yb, z1], [xb, yb, z0], [0, i * 0.1, d * k, i * 0.1 + 0.1], [0.8, 0.6, 0.6, 0.8]);
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
