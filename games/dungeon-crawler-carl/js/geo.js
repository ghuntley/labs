// Small static-geometry builder: accumulates transformed primitives into one buffer per material.
// A builder made with `solids` sends its boxes and columns to a second buffer, where every vertex also knows
// the volume it bounds. The surface shader carves relief into that volume, silhouette and all.
import * as THREE from './three.js';

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const _cq = new THREE.Quaternion(), _cs = new THREE.Vector3(), _cp = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
// Sides of a solid that are exposed: +x, -x, +y, -y, +z, -z.
const SIDE = { r: 1, l: 2, t: 4, d: 8, f: 16, b: 32 };
const sides = (shut = '') => { let m = 63; for (const c of shut) m &= ~(SIDE[c] || 0); return m; };

export class Geo {
  /** solids: { carve: true to leave hulls sharp for the shader to carve, bevel: chamfer in metres otherwise } */
  constructor(uvScale = 0.25, solids = null) {
    this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.k = uvScale; this.stack = [new THREE.Matrix4()]; this.col = [1, 1, 1]; this.ao = null;
    this.solid = null; this.cell = null;
    if (solids) { const S = this.solid = new Geo(uvScale); S.stack = this.stack; S.opt = solids; S.ce = []; S.ha = []; S.ro = []; }
  }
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
    const C = this.cell;
    if (C) { this.ce.push((x - C.x) * C.s, (y - C.y) * C.s, (z - C.z) * C.s, C.code); this.ha.push(C.hx, C.hy, C.hz, C.seed); this.ro.push(C.q[0], C.q[1], C.q[2], C.q[3]); }
    return this.count - 1;
  }
  /** Opens a volume centred on (x, y, z) in the current frame. Returns the builder to fill, or null if it cannot hold one. */
  open(mode, x, y, z, hx, hy, hz, mask, seed) {
    const S = this.solid; if (!S) return null;
    this.M.decompose(_cp, _cq, _cs);
    if (Math.abs(_cs.x - _cs.y) > 1e-3 || Math.abs(_cs.x - _cs.z) > 1e-3 || _cs.x <= 0) return null;
    const s = _cs.x; S.col = this.col; S.ao = this.ao;
    S.cell = { x, y, z, s, hx: hx * s, hy: hy * s, hz: hz * s, code: mode * 64 + mask, seed: ((seed % 1) + 1) % 1, q: [_cq.x, _cq.y, _cq.z, _cq.w] };
    return S;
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
    if (this.solid && !o.flat && Math.min(w, h, d) > 0.02) {
      const shut = (o.skip || '') + (o.shut || '') + (o.bottom ? '' : 'd');
      const S = this.open(0, x, y + h / 2, z, a, h / 2, b, sides(shut), off + x * 0.113 + z * 0.057);
      if (S) {
        const c = Math.min(o.c ?? S.opt.bevel ?? 0, Math.min(w, h, d) * 0.2);
        if (!S.opt.carve && c > 0.004) S.chamfer(x, y, z, w, h, d, c, o); else S.box(x, y, z, w, h, d, o);
        S.cell = null; return this;
      }
    }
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
  /** Box with every exposed edge chamfered. */
  chamfer(x, y, z, w, h, d, c, o = {}) {
    const H = [w / 2, h / 2, d / 2], C = [x, y + h / 2, z], skip = o.skip || '', lo = o.lo ?? 1, k = this.k;
    const has = (ax, sg) => ax === 1 && sg < 0 ? !!o.bottom : !skip.includes(ax === 0 ? (sg > 0 ? 'r' : 'l') : ax === 1 ? 't' : sg > 0 ? 'f' : 'b');
    // corner point on the face of axis `ax`
    const P = (sg, ax) => [0, 1, 2].map(i => C[i] + sg[i] * (i === ax || !has(i, sg[i]) ? H[i] : H[i] - c));
    const face = (pts, n) => {
      const e1 = pts[1].map((v, i) => v - pts[0][i]), e2 = pts[2].map((v, i) => v - pts[0][i]);
      const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0) pts = pts.slice().reverse();
      const b = this.count, l = Math.hypot(...n);
      for (const p of pts) this.vert(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, (p[0] + p[2]) * k, -p[1] * k, n[1] < -0.9 ? 0.6 : lo + (1 - lo) * ((p[1] - y) / h));
      for (let i = 1; i < pts.length - 1; i++) this.i.push(b, b + i, b + i + 1);
    };
    const S2 = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
      if (!has(ax, sg)) continue;
      const u = (ax + 1) % 3, v = (ax + 2) % 3, n = [0, 0, 0]; n[ax] = sg;
      face(S2.map(([i, j]) => { const s = [0, 0, 0]; s[ax] = sg; s[u] = i; s[v] = j; return P(s, ax); }), n);
      for (const s2 of [-1, 1]) { // the edge shared with axis u
        if (!has(u, s2)) continue;
        const mk = (t, f) => { const s = [0, 0, 0]; s[ax] = sg; s[u] = s2; s[v] = t; return P(s, f); }, m = [0, 0, 0]; m[ax] = sg; m[u] = s2;
        face([mk(-1, ax), mk(1, ax), mk(1, u), mk(-1, u)], m);
      }
    }
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const l of [-1, 1]) if (has(0, i) && has(1, j) && has(2, l)) face([0, 1, 2].map(ax => P([i, j, l], ax)), [i, j, l]);
    return this;
  }
  /** Chamfered box: a box with bevelled vertical and top edges, for chunky masonry. */
  block(x, y, z, w, h, d, c = 0.08, o = {}) {
    if (this.solid && !o.flat) return this.box(x, y, z, w, h, d, { lo: 0.8, ...o, c });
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
    if (this.solid?.opt.carve && !o.flip && !o.smooth && !o.flat && a1 - a0 > 6.28) {
      // each upright stretch of the profile becomes a column the shader can carve
      const flatAt = (p, q) => p && q && Math.abs(p[1] - q[1]) < 1e-4;
      const ok = j => { const p = prof[j], q = prof[j + 1]; return p && q && q[1] - p[1] > 0.08 && Math.min(p[0], q[0]) > 0.12 && Math.abs(q[0] - p[0]) < (q[1] - p[1]) * 0.8; };
      for (let j = 0; j < prof.length - 1; j++) {
        const [r0, y0, s0 = 1] = prof[j], [r1, y1, s1 = 1] = prof[j + 1], nx = prof[j + 2], pv = prof[j - 1];
        if (r0 <= 0.001 && flatAt(prof[j], prof[j + 1]) && ok(j + 1)) continue;
        const top = !!nx && nx[0] <= 0.001 && flatAt(prof[j + 1], nx), bot = !!pv && pv[0] <= 0.001 && flatAt(pv, prof[j]);
        if (ok(j) && this.column(cx, cy + y0, cz, r0, r1, y1 - y0, seg, { top, bot, lo: s0, hi: s1 })) { if (top) j++; }
        else this.lathe([prof[j], prof[j + 1]], seg, a0, a1, { ...o, flat: true, v0: vAcc });
        vAcc += Math.hypot(r1 - r0, y1 - y0);
      }
      return this;
    }
    vAcc = o.v0 || 0;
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
  /** A tapered column as a carvable volume. Its hull encloses the true round. */
  column(x, y, z, r0, r1, h, seg, o = {}) {
    const S = this.open(1, x, y + h / 2, z, r0, h / 2, r1, (o.top ? 4 : 0) | (o.bot ? 8 : 0), x * 0.37 + z * 0.71 + y * 0.13);
    if (!S) return false;
    const e = 1 / Math.cos(Math.PI / seg), prof = [[r0 * e, 0, o.lo ?? 1], [r1 * e, h, o.hi ?? 1]];
    if (o.bot) prof.unshift([0, 0, 0.6]); if (o.top) prof.push([0, h, 1]);
    S.lathe(prof, seg, 0, Math.PI * 2, { x, y, z }); S.cell = null;
    return true;
  }
  /** A straight beam or slab from a to b, `w` across and `t` thick, as a box in its own frame. */
  beam(a, b, w, t, o = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), X = B.clone().sub(A), L = X.length(); X.normalize();
    const Z = new THREE.Vector3(...(o.side || [0, 0, 1])); Z.addScaledVector(X, -Z.dot(X)).normalize();
    const Y = new THREE.Vector3().crossVectors(Z, X), M = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(A.add(B).multiplyScalar(0.5));
    this.stack.push(this.M.clone().multiply(M)); this.box(0, -t / 2, 0, L + (o.ext || 0), t, w, { bottom: true, ...o }); this.stack.pop();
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
    if (this.solid?.opt.carve && typeof rad === 'number' && rad >= 0.1 && !o.flat && pts.length === 2) {
      for (let i = 0; i < pts.length - 1; i++) {
        const A = new THREE.Vector3(...pts[i]), D = new THREE.Vector3(...pts[i + 1]).sub(A), L = D.length(); if (L < 1e-3) continue;
        const M = new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(_up, D.normalize()), new THREE.Vector3(1, 1, 1));
        this.stack.push(this.M.clone().multiply(M));
        if (!this.column(0, 0, 0, rad, rad, L, Math.max(seg, 8))) { this.stack.pop(); return this.tube(pts, rad, seg, { ...o, flat: true }); }
        this.stack.pop();
      }
      return this;
    }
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
  /** A grid surface from fn(u, v) -> [x, y, z, shade?, tu?, tv?]. Faces toward du × dv. */
  sheet(nu, nv, fn, flip = false) {
    const P = [], base = this.count;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(fn(i / nu, j / nv));
    const at = (i, j) => P[Math.max(0, Math.min(nv, j)) * (nu + 1) + Math.max(0, Math.min(nu, i))];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = at(i, j), a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1);
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2], f = flip ? -1 : 1;
      this.vert(p[0], p[1], p[2], (uy * vz - uz * vy) * f, (uz * vx - ux * vz) * f, (ux * vy - uy * vx) * f, (p[4] ?? i / nu) * this.k, (p[5] ?? j / nv) * this.k, p[3] ?? 1);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = base + j * (nu + 1) + i; if (flip) this.i.push(q, q + nu + 2, q + 1, q, q + nu + 1, q + nu + 2); else this.i.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1); }
    return this;
  }
  /** Spandrel filling the space above a segmental arch in the XY plane, from x = -w/2 to w/2.
      The opening springs at y0 and rises by `rise`; the masonry runs up to `top`. */
  spandrel(w, y0, rise, top, d, seg = 12, o = {}) {
    const k = this.k, z0 = d / 2, z1 = -d / 2, R = (w * w / 4 + rise * rise) / (2 * rise), cy = y0 + rise - R, A = Math.asin(Math.min(1, w / 2 / R));
    const pt = i => { const a = -A + 2 * A * i / seg; return [Math.sin(a) * R, cy + Math.cos(a) * R]; };
    let acc = 0;
    for (let i = 0; i < seg; i++) {
      const [xa, ya] = pt(i), [xb, yb] = pt(i + 1), l = Math.hypot(xb - xa, yb - ya);
      for (const [z, f] of [[z0, 1], [z1, -1]]) {
        if ((f > 0 && o.noFront) || (f < 0 && o.noBack)) continue;
        const q = [[xa, ya], [xb, yb], [xb, top], [xa, top]]; if (f < 0) q.reverse();
        const b = this.count; for (const p of q) this.vert(p[0], p[1], z, 0, 0, f, p[0] * k, -p[1] * k, p[1] === top ? 0.7 : 1);
        this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      this.quad([xa, ya, z0], [xa, ya, z1], [xb, yb, z1], [xb, yb, z0], [0, acc * k, d * k, (acc + l) * k], [0.85, 0.85, 0.85, 0.85]);
      acc += l;
    }
    if (o.ring && this.solid) for (let i = 0; i < seg; i++) {
      const a = -A + 2 * A * (i + 0.5) / seg, t = o.ring * (i === seg >> 1 ? 1.3 : 1), e = d / 2 + 0.06, rm = R + t / 2 - 0.02, sh = 0.85 + ((i * 7) % 5) * 0.06;
      const wd = 2 * A / seg * (R + t * 0.3) * 0.97;
      this.push(Math.sin(a) * rm, cy + Math.cos(a) * rm, 0, 0, 0, -a);
      this.box(0, -t / 2, 0, wd, t, e * 2, { bottom: true, lo: sh, c: 0.03, shut: o.noBack ? 'b' : '', off: i * 0.37 });
      this.pop();
    }
    else if (o.ring) for (let i = 0; i < seg; i++) { // voussoirs standing proud of both faces
      const a0 = -A + 2 * A * (i + 0.04) / seg, a1 = -A + 2 * A * (i + 0.96) / seg, t = o.ring * (i === seg >> 1 ? 1.3 : 1), e = d / 2 + 0.06;
      const P = (a, r, z) => [Math.sin(a) * r, cy + Math.cos(a) * r, z], r0 = R - 0.02, r1 = R + t;
      const sh = 0.85 + ((i * 7) % 5) * 0.06, S4 = [sh, sh, sh, sh], uv = [i * 0.37, i * 0.11, i * 0.37 + 0.5 * k, i * 0.11 + t * k];
      if (!o.noFront) this.quad(P(a0, r0, e), P(a1, r0, e), P(a1, r1, e), P(a0, r1, e), uv, S4);
      if (!o.noBack) this.quad(P(a1, r0, -e), P(a0, r0, -e), P(a0, r1, -e), P(a1, r1, -e), uv, S4);
      this.quad(P(a0, r0, e), P(a0, r0, -e), P(a1, r0, -e), P(a1, r0, e), uv, S4);
      this.quad(P(a0, r1, -e), P(a0, r1, e), P(a1, r1, e), P(a1, r1, -e), uv, S4);
      this.quad(P(a0, r0, -e), P(a0, r0, e), P(a0, r1, e), P(a0, r1, -e), uv, S4);
      this.quad(P(a1, r0, e), P(a1, r0, -e), P(a1, r1, -e), P(a1, r1, e), uv, S4);
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.ce) { g.setAttribute('aCell', new THREE.Float32BufferAttribute(this.ce, 4)); g.setAttribute('aHalf', new THREE.Float32BufferAttribute(this.ha, 4)); g.setAttribute('aRot', new THREE.Float32BufferAttribute(this.ro, 4)); }
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
