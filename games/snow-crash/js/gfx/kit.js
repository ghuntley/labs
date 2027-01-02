// Builds merged static geometry for a set, bucketed by material and chunk.
import * as THREE from './three.js';
import { surf, glow, facade, tileOf, SURF, reliefOf, LOOK } from './mats.js';
import { NOREFL } from './renderer.js';

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
export const col = c => (c?.isColor ? c : _c.set(c ?? 0xffffff));

const FAR = 500;
// Per-vertex shape: metres to the edges toward -u, +u, -v, +v; then curvature
// along u and v, the deepest relief allowed, and which edges are convex (bits
// 1, 2, 4, 8; 16 marks a bevel).
const FLAT = [FAR, FAR, FAR, FAR, 0, 0, 1, 0];
const BEVEL = [0, 0, 0, 0, 0, 0, 0, 16];

class Bucket {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.k = 0; this.e = null; this.w = null; }
  geo(fuv) {
    const g = new THREE.BufferGeometry();
    if (this.e) { g.setAttribute('aEdge', new THREE.Float32BufferAttribute(this.e, 4)); g.setAttribute('aRim', new THREE.Float32BufferAttribute(this.w, 4)); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute(fuv ? 'fuv' : 'uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.k > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

const prim = {};
const cached = (k, f) => prim[k] ||= f();

export class Kit {
  constructor({ chunk = 160 } = {}) {
    this.b = new Map(); this.chunk = chunk; this.stack = [new THREE.Matrix4()]; this.lights = [];
    this.solids = []; this.need = new Set(); this.custom = {}; this.seed = 1; this.ground = false;
    this.boxes = []; this.floors = []; this.marks = []; this.bevels = LOOK.bevels; this.rim = FLAT; this.record = true;
  }
  get M() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) {
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.setScalar(s));
    this.stack.push(this.M.clone().multiply(_m)); return this;
  }
  pop() { this.stack.pop(); return this; }
  at(x, y, z, ry, fn, s = 1) { this.push(x, y, z, ry, s); fn(this); this.pop(); return this; }
  world(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.M); }

  bucket(mat) {
    let key = mat;
    if (typeof mat === 'number') key = 'glow' + mat;
    else if (this.ground) key = mat + ':g';
    if (SURF[mat]) this.need.add(mat);
    const e = this.M.elements, cx = Math.floor((this.cx ?? e[12]) / this.chunk), cz = Math.floor((this.cz ?? e[14]) / this.chunk);
    const id = key + '|' + cx + '|' + cz;
    let b = this.b.get(id); if (!b) {
      b = new Bucket(); b.key = key; b.mat = mat; b.g = this.ground; this.b.set(id, b);
      if (LOOK.tier >= 1 && typeof mat === 'string' && !this.ground && !this.custom[mat] && !mat.startsWith('fac')) { b.e = []; b.w = []; }
    }
    return b;
  }

  // Emit one vertex in local space.
  vert(b, x, y, z, nx, ny, nz, u, v, c, shade = 1) {
    const e = this.M.elements, n = this._n.elements;
    const wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14];
    b.p.push(wx, wy, wz);
    let ax = n[0] * nx + n[3] * ny + n[6] * nz, ay = n[1] * nx + n[4] * ny + n[7] * nz, az = n[2] * nx + n[5] * ny + n[8] * nz;
    const l = Math.hypot(ax, ay, az) || 1; b.n.push(ax / l, ay / l, az / l);
    b.u.push(u, v);
    b.c.push(c.r * shade, c.g * shade, c.b * shade);
    if (b.e) { const r = this.rim; b.e.push(r[0], r[1], r[2], r[3]); b.w.push(r[4], r[5], r[6], r[7]); }
    return b.k++;
  }
  begin(mat, x, z, c) {
    _v.set(x, 0, z).applyMatrix4(this.M); this.cx = _v.x; this.cz = _v.z;
    const b = this.bucket(mat); b.glow = typeof mat === 'number';
    this._n = _n.getNormalMatrix(this.M);
    this._c = (this._cc ||= new THREE.Color()).copy(col(c));
    return b;
  }

  // Quad from four corners (counter-clockwise seen from the front). uv in metres.
  quad(mat, c, a, b2, c2, d, uv) {
    const b = this.begin(mat, a[0], a[2], c);
    this._quad(b, mat, a, b2, c2, d, uv);
    return this;
  }
  // rim: { free: [bottom, right, top, left] convex edges, deep }
  _quad(b, mat, a, p1, p2, p3, uv, shade, rim) {
    const ux = p1[0] - a[0], uy = p1[1] - a[1], uz = p1[2] - a[2], vx = p3[0] - a[0], vy = p3[1] - a[1], vz = p3[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (!uv) { const t = tileOf(mat), w = Math.hypot(ux, uy, uz) / t, h = Math.hypot(vx, vy, vz) / t, o = (a[0] * 0.37 + a[2] * 0.11) % 1; uv = [o, 0, o + w, 0, o + w, -h, o, -h]; }
    const i = b.k, P = [a, p1, p2, p3];
    if (rim && b.e) {
      // sort the edges onto the texture axes
      const A = Math.abs(uv[2] - uv[0]) >= Math.abs(uv[3] - uv[1]) ? 0 : 1, B = 1 - A, sa = uv[2 + A] > uv[A], sb = uv[6 + B] > uv[B];
      const e = this.M.elements, sc = Math.hypot(e[0], e[1], e[2]), la = Math.hypot(ux, uy, uz) * sc, lb = Math.hypot(vx, vy, vz) * sc;
      const [fb, fr, ft, fl] = rim.free, F = [0, 0, 0, 0];
      F[A * 2] = sa ? fl : fr; F[A * 2 + 1] = sa ? fr : fl; F[B * 2] = sb ? fb : ft; F[B * 2 + 1] = sb ? ft : fb;
      const r = [0, 0, 0, 0, 0, 0, rim.deep * sc, (F[0] ? 1 : 0) + (F[1] ? 2 : 0) + (F[2] ? 4 : 0) + (F[3] ? 8 : 0)];
      this.rim = r;
      for (let k = 0; k < 4; k++) {
        const s = k === 1 || k === 2 ? la : 0, t = k >= 2 ? lb : 0;
        r[A * 2] = sa ? s : la - s; r[A * 2 + 1] = la - r[A * 2]; r[B * 2] = sb ? t : lb - t; r[B * 2 + 1] = lb - r[B * 2];
        this.vert(b, P[k][0], P[k][1], P[k][2], nx, ny, nz, uv[k * 2], uv[k * 2 + 1], this._c, shade ? shade[k] : 1);
      }
      this.rim = FLAT;
    } else for (let k = 0; k < 4; k++) this.vert(b, P[k][0], P[k][1], P[k][2], nx, ny, nz, uv[k * 2], uv[k * 2 + 1], this._c, shade ? shade[k] : 1);
    b.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  // Box with its base centre at x,y,z. o: {ry, top, skip:'b' bottom etc, taper}
  box(mat, c, x, y, z, w, h, d, o) {
    if (o?.ry || o?.rx || o?.rz) { this.push(x, y, z, o.ry || 0, 1, o.rx || 0, o.rz || 0); this.box(mat, c, 0, 0, 0, w, h, d, { ...o, ry: 0, rx: 0, rz: 0 }); this.pop(); return this; }
    const b = this.begin(mat, x, z, c), t = tileOf(mat);
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h;
    const tp = o?.taper || 0, tx0 = x0 + tp, tx1 = x1 - tp, tz0 = z0 + (o?.taperZ ?? tp), tz1 = z1 - (o?.taperZ ?? tp);
    const fac = typeof mat === 'string' && mat.startsWith('fac');
    const s = fac ? 1 : t, off = fac ? (this.seed++ % 50) * 4096 : (x * 0.13 + z * 0.29) % 1;
    const sg = fac ? 1 : -1;
    const uv = (len, k = 0) => [off + k, y / s * sg, off + k + len / s, y / s * sg, off + k + len / s, y1 / s * sg, off + k, y1 / s * sg];
    const sk = o?.skip ?? (y <= 0.01 ? 'b' : '');
    const lo = Math.min(w, h, d), deep = lo * 0.18, has = f => !sk.includes(f) && !tp;
    if (this.record) { if (typeof mat === 'string' && !tp) this.note(mat, c, x, y, z, w, h, d, sk, o?.top); else this.note(mat, c, x, y, z, w, h, d, sk, null, this.marks); }
    const rim = (bt, rt, tp2, lt) => (b.e || o?.top ? { deep, free: [has(bt), has(rt), has(tp2), has(lt)] } : null);
    // micro-bevels; deeply carved surfaces get their outline from the relief instead
    if (b.e && !tp && !o?.top && !o?.sharp && this.bevels > 0 && lo > 0.035 && (reliefOf(mat) < 0.02 || !LOOK.pom) && (!this.sparse || (lo > 0.2 && Math.max(w, h, d) < 30))) {
      this.bevels--;
      this._bevelled(b, mat, [x0, y, z0], [x1, y1, z1], Math.min(0.025, lo * 0.12), sk, t, off, rim);
      if (o?.solid) this.solid(x, z, w, d, 0, h);
      return this;
    }
    if (!sk.includes('f')) this._quad(b, mat, [x0, y, z1], [x1, y, z1], [tx1, y1, tz1], [tx0, y1, tz1], uv(w), null, rim('b', 'r', 't', 'l'));
    if (!sk.includes('k')) this._quad(b, mat, [x1, y, z0], [x0, y, z0], [tx0, y1, tz0], [tx1, y1, tz0], uv(w, fac ? 400 : 0), null, rim('b', 'l', 't', 'r'));
    if (!sk.includes('r')) this._quad(b, mat, [x1, y, z1], [x1, y, z0], [tx1, y1, tz0], [tx0, y1, tz1], uv(d, fac ? 800 : 0), null, rim('b', 'k', 't', 'f'));
    if (!sk.includes('l')) this._quad(b, mat, [x0, y, z0], [x0, y, z1], [tx0, y1, tz1], [tx0, y1, tz0], uv(d, fac ? 1200 : 0), null, rim('b', 'f', 't', 'k'));
    const tuv = [tx0 / t, tz1 / t, tx1 / t, tz1 / t, tx1 / t, tz0 / t, tx0 / t, tz0 / t];
    if (!sk.includes('t')) {
      if (fac || o?.top) { const tm = o?.top || 'concrete'; const tb = this.begin(tm, x, z, o?.topC ?? (fac ? 0x555555 : c)); tb.glow = typeof tm === 'number'; this._quad(tb, tm, [tx0, y1, tz1], [tx1, y1, tz1], [tx1, y1, tz0], [tx0, y1, tz0], tuv, null, rim('f', 'r', 'k', 'l')); this.begin(mat, x, z, c); }
      else this._quad(b, mat, [tx0, y1, tz1], [tx1, y1, tz1], [tx1, y1, tz0], [tx0, y1, tz0], tuv, null, rim('f', 'r', 'k', 'l'));
    }
    if (!sk.includes('b')) this._quad(b, mat, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], tuv, [0.6, 0.6, 0.6, 0.6], rim('k', 'r', 'f', 'l'));
    if (o?.solid) this.solid(x, z, w, d, 0, h);
    return this;
  }
  // Remember upright boxes so that the set can be dressed afterwards.
  note(mat, c, x, y, z, w, h, d, sk, top, list = this.boxes) {
    const e = this.M.elements, s = Math.hypot(e[0], e[1], e[2]);
    if (e[5] / s < 0.999 || list.length > 4000) return;
    const p = this.world(x, y, z);
    list.push({ mat, top, c: col(c).getHex(), x: p.x, y: p.y, z: p.z, w: w * s, h: h * s, d: d * s, ry: Math.atan2(e[8], e[10]), sk });
  }

  // A box whose convex edges are chamfered, with normals rolled across the chamfer.
  _bevelled(b, mat, lo, hi, r, sk, t, off, rim) {
    // faces: [name, axis, sign, right axis, right sign, up axis, up sign]
    const NAME = [['l', 'r'], ['b', 't'], ['k', 'f']];
    const on = (ax, sg) => !sk.includes(NAME[ax][sg > 0 ? 1 : 0]);
    const at = (ax, sg, inset) => (sg > 0 ? hi[ax] - inset : lo[ax] + inset);
    const cut = (ax, sg) => (on(ax, sg) ? r : 0);
    const nm = (ax, sg) => NAME[ax][sg > 0 ? 1 : 0];
    const F = [[2, 1, 0, 1, 1, 1], [2, -1, 0, -1, 1, 1], [0, 1, 2, -1, 1, 1], [0, -1, 2, 1, 1, 1], [1, 1, 0, 1, 2, -1], [1, -1, 0, 1, 2, 1]];
    const pt = (f, su, sv) => { const q = [0, 0, 0]; q[f[0]] = at(f[0], f[1], 0); const a = su * f[3], c = sv * f[5]; q[f[2]] = at(f[2], a, cut(f[2], a)); q[f[4]] = at(f[4], c, cut(f[4], c)); return q; };
    const uvOf = (f, q) => (f[0] === 1 ? [q[0] / t, q[2] / t] : [off + (q[f[2]] - lo[f[2]]) * f[3] / t, -q[1] / t]);
    const nv = (ax, sg) => { const n = [0, 0, 0]; n[ax] = sg; return n; };
    const put = (f, q, n) => { const u = uvOf(f, q); return this.vert(b, q[0], q[1], q[2], n[0], n[1], n[2], u[0], u[1], this._c); };
    const tri = (i, j, k, P, Q, R, n) => { // keep the winding outward
      const ux = Q[0] - P[0], uy = Q[1] - P[1], uz = Q[2] - P[2], vx = R[0] - P[0], vy = R[1] - P[1], vz = R[2] - P[2];
      if ((uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] >= 0) b.i.push(i, j, k); else b.i.push(i, k, j);
    };
    for (const f of F) {
      if (!on(f[0], f[1])) continue;
      const C = [pt(f, -1, -1), pt(f, 1, -1), pt(f, 1, 1), pt(f, -1, 1)];
      this._quad(b, mat, ...C, C.flatMap(q => uvOf(f, q)), f[0] === 1 && f[1] < 0 ? [0.6, 0.6, 0.6, 0.6] : null, rim(nm(f[4], -f[5]), nm(f[2], f[3]), nm(f[4], f[5]), nm(f[2], -f[3])));
    }
    this.rim = BEVEL;
    const face = (ax, sg) => F.find(f => f[0] === ax && f[1] === sg);
    const corner = (s, ax) => [0, 1, 2].map(i => at(i, s[i], i === ax ? 0 : cut(i, s[i])));
    for (let ax = 0; ax < 3; ax++) {
      const i1 = (ax + 1) % 3, i2 = (ax + 2) % 3;
      for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
        if (!on(i1, s1) || !on(i2, s2)) continue;
        const f = face(i1, s1), n1 = nv(i1, s1), n2 = nv(i2, s2), s = [0, 0, 0]; s[i1] = s1; s[i2] = s2;
        s[ax] = -1; const A = corner(s, i1), B = corner(s, i2); s[ax] = 1; const C = corner(s, i2), D = corner(s, i1);
        const a = put(f, A, n1), bb = put(f, B, n2), c = put(f, C, n2), d = put(f, D, n1), n = [n1[0] + n2[0], n1[1] + n2[1], n1[2] + n2[2]];
        tri(a, bb, c, A, B, C, n); tri(a, c, d, A, C, D, n);
      }
    }
    for (let i = 0; i < 8; i++) {
      const s = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1];
      if (!on(0, s[0]) || !on(1, s[1]) || !on(2, s[2])) continue;
      const f = face(2, s[2]), P = [0, 1, 2].map(ax => corner(s, ax)), I = P.map((q, ax) => put(f, q, nv(ax, s[ax])));
      tri(I[0], I[1], I[2], P[0], P[1], P[2], s);
    }
    this.rim = FLAT;
  }

  // Flat ground rectangle.
  floor(mat, c, x, y, z, w, d, seg = 0) {
    if (this.record && typeof mat === 'string') { const p = this.world(x, y, z), e = this.M.elements; this.floors.push({ mat, c: col(c).getHex(), x: p.x, y: p.y, z: p.z, w, d, ry: Math.atan2(e[8], e[10]) }); }
    const was = this.ground; this.ground = y === 0 || this.ground;
    const t = tileOf(mat), n = seg || Math.max(1, Math.ceil(Math.max(w, d) / 80));
    const nx = Math.max(1, Math.round(n * w / Math.max(w, d))), nz = Math.max(1, Math.round(n * d / Math.max(w, d)));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x0 = x - w / 2 + w * i / nx, x1 = x0 + w / nx, z0 = z - d / 2 + d * j / nz, z1 = z0 + d / nz;
      const b = this.begin(mat, (x0 + x1) / 2, (z0 + z1) / 2, c);
      this._quad(b, mat, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [x0 / t, z1 / t, x1 / t, z1 / t, x1 / t, z0 / t, x0 / t, z0 / t]);
    }
    this.ground = was; return this;
  }
  ceil(mat, c, x, y, z, w, d) { const t = tileOf(mat); return this.quad(mat, c, [x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2], [0, 0, w / t, 0, w / t, d / t, 0, d / t]); }
  // Vertical panel centred at x,z facing +z rotated by ry.
  panel(mat, c, x, y, z, w, h, ry = 0, uv) {
    this.push(x, y, z, ry);
    if (this.record) this.note(mat, c, 0, 0, 0, w, h, 0.04, '', null, this.marks);
    this.quad(mat, c, [-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0], uv);
    return this.pop();
  }

  // Any three.js geometry.
  // bend: [radius around u, radius around v, metres of texture around u, along v]
  geo(mat, c, g, x = 0, y = 0, z = 0, { ry = 0, rx = 0, rz = 0, s = 1, sx = s, sy = s, sz = s, uvk = 1, keepUv = false, bend = null } = {}) {
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));
    this.stack.push(this.M.clone().multiply(_m));
    const b = this.begin(mat, 0, 0, c), P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, C = g.attributes.color, base = b.k;
    const t = keepUv ? 1 : tileOf(mat) / uvk, cc = new THREE.Color();
    let tu = 1 / t, tv = 1 / t, round = null;
    if (bend && SURF[mat]) {
      const e = this.M.elements, k = Math.hypot(e[0], e[1], e[2]) / Math.max(sx, sy, sz), tile = tileOf(mat);
      if (bend[2]) { tu = Math.max(1, Math.round(bend[2] / tile)); tv = -bend[3] / tile; }
      const ru = bend[0] * k, rv = bend[1] * k;
      round = [FAR, FAR, FAR, FAR, ru ? 1 / ru : 0, rv ? 1 / rv : 0, Math.min(ru || 9, rv || 9) * 0.22, 0];
    }
    for (let i = 0; i < P.count; i++) {
      cc.copy(this._c); if (C) { cc.r *= C.getX(i); cc.g *= C.getY(i); cc.b *= C.getZ(i); }
      if (round) this.rim = !bend[1] && Math.abs(N.getY(i)) > 0.95 ? FLAT : round;
      this.vert(b, P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), T ? T.getX(i) * tu : 0, T ? T.getY(i) * tv : 0, cc);
    }
    this.rim = FLAT;
    if (g.index) for (let i = 0; i < g.index.count; i++) b.i.push(base + g.index.getX(i));
    else for (let i = 0; i < P.count; i++) b.i.push(base + i);
    return this.pop();
  }
  cyl(mat, c, x, y, z, r, h, o = {}) {
    let n = o.n || (r > 3 ? 24 : r > 0.5 ? 14 : 8); const k = o.r2 === undefined ? 1 : +(o.r2 / r).toFixed(2);
    if (LOOK.pom && !this.lo && r >= 0.12 && reliefOf(mat) >= 0.02) n = Math.max(n, r > 0.5 ? 20 : 12);
    const g = cached(`c${n}_${k}_${o.open ? 1 : 0}`, () => new THREE.CylinderGeometry(k, 1, 1, n, 1, !!o.open).translate(0, 0.5, 0));
    const rm = r * (1 + k) / 2;
    if (this.record && !o.rx && !o.rz) this.note(mat, c, x, y, z, r * 2, h, r * 2, 'round', null, this.marks);
    return this.geo(mat, c, g, x, y, z, { ...o, sx: r, sy: h, sz: r, uvk: Math.max(1, r * 6.28), bend: [rm, 0, rm * 6.283, h] });
  }
  ball(mat, c, x, y, z, r, o = {}) {
    const n = o.n || (r > 4 ? 24 : r > 0.6 ? 14 : 8);
    const g = cached('s' + n + (o.half ? 'h' : ''), () => new THREE.SphereGeometry(1, n, Math.max(4, n >> 1), 0, Math.PI * 2, 0, o.half ? Math.PI / 2 : Math.PI));
    return this.geo(mat, c, g, x, y, z, { uvk: r * 6, ...o, sx: (o.sx || 1) * r, sy: (o.sy || 1) * r, sz: (o.sz || 1) * r, bend: [r, r, r * 6.283, r * (o.half ? 1.571 : 3.1416)] });
  }
  // Cylinder between two points.
  rod(mat, c, a, b, r, n = 6) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
    const g = cached(`c${n}_1_1`, () => new THREE.CylinderGeometry(1, 1, 1, n, 1, true).translate(0, 0.5, 0));
    _q.setFromUnitVectors(_v.set(0, 1, 0), d.normalize());
    _m.compose(_p.set(...a), _q, _s.set(r, L, r));
    this.stack.push(this.M.clone().multiply(_m)); this.geo(mat, c, g, 0, 0, 0, { bend: [r, 0, r * 6.283, L] }); return this.pop();
  }
  // Gable roof along x.
  gable(mat, c, x, y, z, w, h, d, wall = mat, wc = c, o = 0.3) {
    if (this.record) this.note(mat, c, x, y, z, w, h, d, 'roof', null, this.marks);
    const x0 = x - w / 2 - o, x1 = x + w / 2 + o, z0 = z - d / 2 - o, z1 = z + d / 2 + o;
    this.quad(mat, c, [x0, y, z1], [x1, y, z1], [x1, y + h, z], [x0, y + h, z]);
    this.quad(mat, c, [x1, y, z0], [x0, y, z0], [x0, y + h, z], [x1, y + h, z]);
    this.quad('matte', 0x333333, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
    const b = this.begin(wall, x, z, wc), t = tileOf(wall);
    for (const s of [1, -1]) {
      const X = x + s * w / 2, i = b.k;
      this.vert(b, X, y, z + s * d / 2, s, 0, 0, 0, 0, this._c); this.vert(b, X, y, z - s * d / 2, s, 0, 0, d / t, 0, this._c); this.vert(b, X, y + h, z, s, 0, 0, d / t / 2, -h / t, this._c);
      b.i.push(i, i + 1, i + 2);
    }
    return this;
  }
  hip(mat, c, x, y, z, w, h, d, inset = d / 2) { return this.box(mat, c, x, y, z, w, h, d, { taper: Math.min(inset, w / 2 - 0.01), taperZ: Math.min(inset, d / 2 - 0.01), skip: 't' }); }

  light(x, y, z, c, r = 12, k = 1, o = {}) { const p = this.world(x, y, z); const L = { x: p.x, y: p.y, z: p.z, c: new THREE.Color(c), r, k, ...o }; this.lights.push(L); return L; }
  solid(x, z, w, d, ry = 0, h = 3) {
    const p = this.world(x, 0, z), e = this.M.elements, a = Math.atan2(e[8], e[10]) + ry, s = Math.hypot(e[0], e[2]);
    this.solids.push({ x: p.x, z: p.z, hw: w / 2 * s, hd: d / 2 * s, a, h }); return this;
  }

  // Lights with a visible lamp nearby, moved onto that lamp, for scattering in the air.
  haze() {
    const G = 4, grid = new Map(), key = (i, j) => i * 65536 + j;
    for (const b of this.b.values()) {
      if (!b.glow || b.mat < 2 || b.g) continue;
      for (let i = 0; i < b.k; i += 3) {
        const x = b.p[i * 3], y = b.p[i * 3 + 1], z = b.p[i * 3 + 2], id = key(Math.floor(x / G), Math.floor(z / G));
        let c = grid.get(id); if (!c) grid.set(id, c = []);
        if (c.length < 96) c.push(x, y, z);
      }
    }
    const out = [];
    for (const l of this.lights) {
      if (l.haze === 0) continue;
      let best = (l.p ?? 30) >= 80 ? 8 : 4.5, at = l.at ? [l.at[0], l.at[1], l.at[2]] : l.fl ? [l.x, l.y - 0.8, l.z] : null;
      if (!at) {
        const ci = Math.floor(l.x / G), cj = Math.floor(l.z / G), n2 = best > 5 ? 2 : 1;
        for (let i = -n2; i <= n2; i++) for (let j = -n2; j <= n2; j++) {
          const c = grid.get(key(ci + i, cj + j)); if (!c) continue;
          for (let n = 0; n < c.length; n += 3) { const d = Math.hypot(c[n] - l.x, c[n + 1] - l.y, c[n + 2] - l.z); if (d < best && c[n + 1] > 0.8) { best = d; at = [c[n], c[n + 1], c[n + 2]]; } }
        }
      }
      if (at) out.push({ x: at[0], y: at[1] - 0.15, z: at[2], c: l.c, r: Math.min(l.at ? 16 : 9, l.r * 0.45), k: (l.k ?? 1) * Math.min(2, 0.6 + (l.p ?? 30) / 60) * (l.haze ?? 1), fl: l.fl });
    }
    return out;
  }

  build(group = new THREE.Group(), { shadow = true } = {}) {
    for (const b of this.b.values()) {
      if (!b.k) continue;
      let m, fuv = false;
      if (typeof b.mat === 'number') m = glow(b.mat);
      else if (this.custom[b.mat]) m = this.custom[b.mat];
      else if (b.mat.startsWith('fac')) { m = facade(+b.mat[3]); fuv = true; }
      else m = surf(b.mat, b.g, !!b.e);
      const mesh = new THREE.Mesh(b.geo(fuv), m);
      mesh.receiveShadow = !b.glow; mesh.castShadow = shadow && !b.glow && !b.g && !m.userData.noShadow;
      if (b.g) mesh.layers.set(NOREFL);
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    this.b.clear();
    return group;
  }
}

export function disposeTree(o) {
  o.traverse(n => {
    if (n.geometry && !n.geometry.userData.shared) n.geometry.dispose();
    const ms = Array.isArray(n.material) ? n.material : n.material ? [n.material] : [];
    for (const m of ms) if (!m.userData.shared) { if (m.userData.own) m.map?.dispose(); m.dispose(); }
    if (n.isInstancedMesh) n.dispose();
  });
  o.removeFromParent();
}
