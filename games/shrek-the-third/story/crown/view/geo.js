// Geometry batcher for crown sets. Shapes are written straight into per-material buffers
// with UVs in metres, so a whole room costs one draw call per material.
// Positions: boxes, cylinders and lathes sit on their base (x, y, z); balls are centred.
import * as THREE from '../../../vendor/three.module.min.js';

const TAU = Math.PI * 2;
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

class Buf {
  constructor(mat, vc, shadow) { this.mat = mat; this.vc = vc; this.shadow = shadow; this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  get count() { return this.p.length / 3; }
}

export class Geo {
  // mats: (spec) => { mat, color?, vc?, uv?, shadow? }
  constructor(mats, o = {}) {
    this.mats = mats; this.bufs = new Map(); this.M = new THREE.Matrix4(); this.stack = [];
    this.detail = o.detail ?? 2; this.ao = o.ao ?? null; this.shadow = o.shadow ?? true; this.cache = new Map(); this.warp = null;
  }
  use(spec) {
    let r = this.cache.get(spec);
    if (!r) {
      const d = typeof spec === 'string' ? this.mats(spec) : spec;
      const shadow = (d.shadow ?? true) && this.shadow, key = d.mat.uuid + (shadow ? 's' : 'n');
      let b = this.bufs.get(key); if (!b) this.bufs.set(key, b = new Buf(d.mat, !!d.vc, shadow));
      _c.set(d.color ?? '#ffffff'); r = { b, c: [_c.r, _c.g, _c.b], uv: d.uv || 1, glb: d.glb }; this.cache.set(spec, r);
    }
    this.cur = r; this.b = r.b; return r.b;
  }
  noShadow(fn) { const s = this.shadow, c = this.cache; this.shadow = false; this.cache = new Map(); fn(this); this.shadow = s; this.cache = c; return this; }
  // ---- transforms
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    this.stack.push(this.M.clone());
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), Array.isArray(s) ? _s.set(...s) : _s.setScalar(s));
    this.M.multiply(_m); return this;
  }
  pop() { this.M = this.stack.pop(); return this; }
  at(x, y, z, ry, fn, s = 1) { this.push(x, y, z, ry, 0, 0, s); fn(this); return this.pop(); }
  rot(x, y, z, rx, ry, rz, fn) { this.push(x, y, z, ry, rx, rz); fn(this); return this.pop(); }
  // world position of a local point
  w(x, y, z) { return _p.set(x, y, z).applyMatrix4(this.M).toArray(); }

  v(x, y, z, nx, ny, nz, u, v, k = 1) {
    const e = this.M.elements, b = this.b;
    let X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
    let NX = e[0] * nx + e[4] * ny + e[8] * nz, NY = e[1] * nx + e[5] * ny + e[9] * nz, NZ = e[2] * nx + e[6] * ny + e[10] * nz;
    const l = Math.hypot(NX, NY, NZ) || 1; NX /= l; NY /= l; NZ /= l;
    if (this.warp) [X, Y, Z] = this.warp(X, Y, Z);
    b.p.push(X, Y, Z); b.n.push(NX, NY, NZ); b.u.push(u * this.cur.uv, v * this.cur.uv);
    if (b.vc) { const c = this.cur.c, a = k * (this.ao ? this.ao(X, Y, Z, NY) : 1); b.c.push(c[0] * a, c[1] * a, c[2] * a); }
    return b.count - 1;
  }
  tri(a, b, c) { this.b.i.push(a, b, c); }
  quadI(a, b, c, d) { this.b.i.push(a, b, c, a, c, d); }
  // Flat polygon (convex, counter-clockwise seen from the front).
  poly(pts, k = 1, uvs) {
    const [a, b, c] = pts; let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), i0 = this.b.count;
    pts.forEach((p, i) => {
      let u, v; if (uvs) [u, v] = uvs[i];
      else if (ay >= ax && ay >= az) { u = p[0]; v = -p[2]; } else if (ax >= az) { u = -p[2] * Math.sign(nx); v = p[1]; } else { u = p[0] * Math.sign(nz); v = p[1]; }
      this.v(p[0], p[1], p[2], nx, ny, nz, u, v, k);
    });
    for (let i = 1; i < pts.length - 1; i++) this.tri(i0, i0 + i, i0 + i + 1);
  }
  face(spec, pts, uvs) { this.use(spec); this.poly(pts, 1, uvs); return this; }
  // A rectangle facing +Z with 0..1 UVs (for painted textures). Centred on x, base at y.
  card(spec, x, y, z, w, h, uv = [0, 0, 1, 1]) {
    this.use(spec); const [u0, v0, u1, v1] = uv, i = this.b.count;
    this.v(x - w / 2, y, z, 0, 0, 1, u0, v0); this.v(x + w / 2, y, z, 0, 0, 1, u1, v0); this.v(x + w / 2, y + h, z, 0, 0, 1, u1, v1); this.v(x - w / 2, y + h, z, 0, 0, 1, u0, v1);
    this.quadI(i, i + 1, i + 2, i + 3); return this;
  }
  // Horizontal rectangle facing up.
  floor(spec, x0, z0, x1, z1, y = 0, uv) {
    this.use(spec); const i = this.b.count, U = uv || [x0, -z1, x1, -z0];
    this.v(x0, y, z1, 0, 1, 0, U[0], U[1]); this.v(x1, y, z1, 0, 1, 0, U[2], U[1]); this.v(x1, y, z0, 0, 1, 0, U[2], U[3]); this.v(x0, y, z0, 0, 1, 0, U[0], U[3]);
    this.quadI(i, i + 1, i + 2, i + 3); return this;
  }
  ceil(spec, x0, z0, x1, z1, y) { return this.face(spec, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]); }

  // Box on its base. o: number (yaw) or {ry, rx, rz, b (bevel), top:[kx,kz] taper, open}
  box(spec, x, y, z, w, h, d, o) {
    if (typeof o === 'number') o = { ry: o };
    o ||= {};
    const t = o.ry || o.rx || o.rz;
    if (t) { this.push(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0); x = y = z = 0; }
    this.use(spec);
    const m = Math.min(w, h, d);
    let b = o.b ?? (this.detail >= 1 && m > 0.06 && Math.max(w, h, d) < 12 ? Math.min(0.025, m * 0.12) : 0);
    if (this.detail < 1 && m < 0.5) b = 0;
    if (o.top) b = 0;
    const hx = w / 2, hz = d / 2, x0 = x - hx, x1 = x + hx, y0 = y, y1 = y + h, z0 = z - hz, z1 = z + hz;
    if (b > 0.002) {
      const X0 = x0 + b, X1 = x1 - b, Y0 = y0 + b, Y1 = y1 - b, Z0 = z0 + b, Z1 = z1 - b, K = 1.18;
      this.poly([[X0, Y0, z1], [X1, Y0, z1], [X1, Y1, z1], [X0, Y1, z1]]);
      this.poly([[X1, Y0, z0], [X0, Y0, z0], [X0, Y1, z0], [X1, Y1, z0]]);
      this.poly([[x1, Y0, Z1], [x1, Y0, Z0], [x1, Y1, Z0], [x1, Y1, Z1]]);
      this.poly([[x0, Y0, Z0], [x0, Y0, Z1], [x0, Y1, Z1], [x0, Y1, Z0]]);
      this.poly([[X0, y1, Z1], [X1, y1, Z1], [X1, y1, Z0], [X0, y1, Z0]]);
      if (!o.nobottom) this.poly([[X0, y0, Z0], [X1, y0, Z0], [X1, y0, Z1], [X0, y0, Z1]]);
      // edges
      this.poly([[X0, Y1, z1], [X1, Y1, z1], [X1, y1, Z1], [X0, y1, Z1]], K);
      this.poly([[X1, Y1, z0], [X0, Y1, z0], [X0, y1, Z0], [X1, y1, Z0]], K);
      this.poly([[x1, Y1, Z1], [x1, Y1, Z0], [X1, y1, Z0], [X1, y1, Z1]], K);
      this.poly([[x0, Y1, Z0], [x0, Y1, Z1], [X0, y1, Z1], [X0, y1, Z0]], K);
      this.poly([[X0, y0, Z1], [X1, y0, Z1], [X1, Y0, z1], [X0, Y0, z1]], 0.9);
      this.poly([[X1, y0, Z0], [X0, y0, Z0], [X0, Y0, z0], [X1, Y0, z0]], 0.9);
      this.poly([[X1, y0, Z1], [X1, y0, Z0], [x1, Y0, Z0], [x1, Y0, Z1]], 0.9);
      this.poly([[X0, y0, Z0], [X0, y0, Z1], [x0, Y0, Z1], [x0, Y0, Z0]], 0.9);
      this.poly([[X1, Y0, z1], [x1, Y0, Z1], [x1, Y1, Z1], [X1, Y1, z1]], K);
      this.poly([[x0, Y0, Z1], [X0, Y0, z1], [X0, Y1, z1], [x0, Y1, Z1]], K);
      this.poly([[x1, Y0, Z0], [X1, Y0, z0], [X1, Y1, z0], [x1, Y1, Z0]], K);
      this.poly([[X0, Y0, z0], [x0, Y0, Z0], [x0, Y1, Z0], [X0, Y1, z0]], K);
      this.poly([[X1, Y1, z1], [x1, Y1, Z1], [X1, y1, Z1]], K); this.poly([[x0, Y1, Z1], [X0, Y1, z1], [X0, y1, Z1]], K);
      this.poly([[x1, Y1, Z0], [X1, Y1, z0], [X1, y1, Z0]], K); this.poly([[X0, Y1, z0], [x0, Y1, Z0], [X0, y1, Z0]], K);
      this.poly([[x1, Y0, Z1], [X1, Y0, z1], [X1, y0, Z1]]); this.poly([[X0, Y0, z1], [x0, Y0, Z1], [X0, y0, Z1]]);
      this.poly([[X1, Y0, z0], [x1, Y0, Z0], [X1, y0, Z0]]); this.poly([[x0, Y0, Z0], [X0, Y0, z0], [X0, y0, Z0]]);
    } else {
      const [kx, kz] = o.top || [1, 1], tx0 = x - hx * kx + (o.ox || 0), tx1 = x + hx * kx + (o.ox || 0), tz0 = z - hz * kz + (o.oz || 0), tz1 = z + hz * kz + (o.oz || 0);
      this.poly([[x0, y0, z1], [x1, y0, z1], [tx1, y1, tz1], [tx0, y1, tz1]]);
      this.poly([[x1, y0, z0], [x0, y0, z0], [tx0, y1, tz0], [tx1, y1, tz0]]);
      this.poly([[x1, y0, z1], [x1, y0, z0], [tx1, y1, tz0], [tx1, y1, tz1]]);
      this.poly([[x0, y0, z0], [x0, y0, z1], [tx0, y1, tz1], [tx0, y1, tz0]]);
      if (kx > 0.001 && kz > 0.001) this.poly([[tx0, y1, tz1], [tx1, y1, tz1], [tx1, y1, tz0], [tx0, y1, tz0]]);
      if (!o.nobottom) this.poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]);
    }
    if (t) this.pop();
    return this;
  }
  // Box from min/max corners.
  span(spec, x0, y0, z0, x1, y1, z1, o) { return this.box(spec, (x0 + x1) / 2, y0, (z0 + z1) / 2, Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0), o); }

  seg(r, n) { if (n) return this.detail < 1 ? Math.max(4, Math.round(n * 0.6)) : n; const k = [0.55, 0.75, 1, 1.15, 1.3][this.detail] || 1; return Math.max(6, Math.round(Math.min(40, 8 + r * 14) * k / 2) * 2); }

  // Surface of revolution. prof: [[r, y], ...] from bottom to top (outside faces outward).
  // o: {seg, a0, a1, flat, sz (z scale), caps}
  lathe(spec, x, y, z, prof, o = {}) {
    this.use(spec);
    const rmax = Math.max(...prof.map(p => p[0])), n = this.seg(rmax, o.seg), a0 = o.a0 || 0, a1 = o.a1 ?? TAU, sz = o.sz || 1, circ = TAU * Math.max(rmax, 0.05) * (a1 - a0) / TAU;
    // per-segment normals
    const sn = []; for (let i = 0; i < prof.length - 1; i++) { const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy) || 1; sn.push([dy / l, -dr / l, l]); }
    let vacc = 0;
    for (let i = 0; i < sn.length; i++) {
      const [nr, ny, l] = sn[i]; if (l < 1e-6) continue;
      const blend = j => { const s = sn[j]; if (!s || o.flat) return [nr, ny]; if (s[0] * nr + s[1] * ny < 0.7) return [nr, ny]; const a = s[0] + nr, b = s[1] + ny, q = Math.hypot(a, b) || 1; return [a / q, b / q]; };
      const A = blend(i - 1), B = blend(i + 1), [r0, y0] = prof[i], [r1, y1] = prof[i + 1];
      if (o.flat) {
        for (let k = 0; k < n; k++) {
          const t0 = a0 + (a1 - a0) * k / n, t1 = a0 + (a1 - a0) * (k + 1) / n, tm = (t0 + t1) / 2, i0 = this.b.count, nx = Math.sin(tm) * nr, nz = Math.cos(tm) * nr;
          this.v(x + Math.sin(t0) * r0, y + y0, z + Math.cos(t0) * r0 * sz, nx, ny, nz, circ * k / n, vacc); this.v(x + Math.sin(t1) * r0, y + y0, z + Math.cos(t1) * r0 * sz, nx, ny, nz, circ * (k + 1) / n, vacc);
          this.v(x + Math.sin(t1) * r1, y + y1, z + Math.cos(t1) * r1 * sz, nx, ny, nz, circ * (k + 1) / n, vacc + l); this.v(x + Math.sin(t0) * r1, y + y1, z + Math.cos(t0) * r1 * sz, nx, ny, nz, circ * k / n, vacc + l);
          this.quadI(i0, i0 + 1, i0 + 2, i0 + 3);
        }
      } else {
        const i0 = this.b.count;
        for (let k = 0; k <= n; k++) {
          const t = a0 + (a1 - a0) * k / n, s = Math.sin(t), c = Math.cos(t), u = circ * k / n;
          this.v(x + s * r0, y + y0, z + c * r0 * sz, s * A[0], A[1], c * A[0], u, vacc);
          this.v(x + s * r1, y + y1, z + c * r1 * sz, s * B[0], B[1], c * B[0], u, vacc + l);
          if (k) { const q = i0 + (k - 1) * 2; this.quadI(q, q + 2, q + 3, q + 1); }
        }
      }
      vacc += l;
    }
    return this;
  }
  cyl(spec, x, y, z, r, h, o = {}) {
    if (typeof o === 'number') o = { r2: o };
    const r2 = o.r2 ?? r, prof = [];
    if (o.bottom) prof.push([0, 0]);
    prof.push([r, 0], [r2, h]); if (r2 > 0.001 && !o.open) prof.push([0, h]);
    return this.lathe(spec, x, y, z, prof, o);
  }
  cone(spec, x, y, z, r, h, o = {}) { return this.lathe(spec, x, y, z, [[0, 0], [r, 0], [0, h]], o); }
  // Flared fairy-tale spire.
  spire(spec, x, y, z, r, h, o = {}) { return this.lathe(spec, x, y, z, [[0, 0], [r * 1.12, 0], [r * 0.86, h * 0.12], [r * 0.6, h * 0.32], [r * 0.36, h * 0.56], [r * 0.15, h * 0.8], [0, h]], o); }
  dome(spec, x, y, z, r, h = r, o = {}) { const p = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; p.push([Math.cos(a) * r, Math.sin(a) * h]); } return this.lathe(spec, x, y, z, p, o); }
  onion(spec, x, y, z, r, h, o = {}) { return this.lathe(spec, x, y, z, [[r * 0.7, 0], [r, h * 0.2], [r * 1.02, h * 0.35], [r * 0.8, h * 0.55], [r * 0.4, h * 0.72], [r * 0.1, h * 0.88], [0, h]], o); }
  disc(spec, x, y, z, r, o = {}) { return this.lathe(spec, x, y, z, [[r, 0], [0, 0]], o); }
  ring(spec, x, y, z, r, t, o = {}) { const p = []; for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + i / 8 * TAU; p.push([r + Math.cos(a) * t, Math.sin(a) * t]); } return this.lathe(spec, x, y, z, p, o); }
  // Ellipsoid centred at (x,y,z).
  ball(spec, x, y, z, rx, ry = rx, rz = rx, o = {}) {
    this.use(spec);
    const n = this.seg(Math.max(rx, ry, rz) * 0.8, o.seg), m = Math.max(4, n >> 1), i0 = this.b.count, lump = o.lump || 0, sd = o.seed || 1;
    for (let j = 0; j <= m; j++) {
      const ph = -Math.PI / 2 + Math.PI * j / m, cp = Math.cos(ph), sp = Math.sin(ph);
      for (let k = 0; k <= n; k++) {
        const t = TAU * k / n, nx = Math.sin(t) * cp, nz = Math.cos(t) * cp;
        const f = lump ? 1 + lump * (Math.sin(nx * 3.1 + sd) * Math.sin(sp * 2.7 + sd * 1.7) + Math.sin(nz * 4.3 + nx * 2 + sd * 2.3) * 0.6) * (j === 0 || j === m ? 0 : 1) : 1;
        this.v(x + nx * rx * f, y + sp * ry * f, z + nz * rz * f, nx / rx, sp / ry, nz / rz, k / n * TAU * rx, j / m * Math.PI * ry, o.shade ? 0.65 + 0.45 * (sp * 0.5 + 0.5) : 1);
      }
    }
    for (let j = 0; j < m; j++) for (let k = 0; k < n; k++) { const a = i0 + j * (n + 1) + k; this.quadI(a, a + 1, a + n + 2, a + n + 1); }
    return this;
  }
  // Tube along a polyline. r: number or (u)=>r.
  tube(spec, pts, r, o = {}) {
    this.use(spec);
    const R = typeof r === 'function' ? r : () => r, n = o.seg || (this.detail < 1 ? 4 : 7), i0 = this.b.count;
    let P = pts.map(p => new THREE.Vector3(...p));
    if (o.smooth !== false && P.length > 2) P = new THREE.CatmullRomCurve3(P).getPoints(o.steps || P.length * (this.detail < 1 ? 2 : 4));
    let up = new THREE.Vector3(0, 1, 0), acc = 0; const T = new THREE.Vector3(), N = new THREE.Vector3(), Bn = new THREE.Vector3();
    for (let i = 0; i < P.length; i++) {
      T.subVectors(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)]).normalize();
      if (i === 0 && Math.abs(T.y) > 0.9) up.set(1, 0, 0);
      N.crossVectors(up, T).normalize(); Bn.crossVectors(T, N).normalize(); up = Bn.clone();
      if (i) acc += P[i].distanceTo(P[i - 1]);
      const rr = R(i / (P.length - 1));
      for (let k = 0; k <= n; k++) { const a = TAU * k / n, c = Math.cos(a), s = Math.sin(a), nx = N.x * c + Bn.x * s, ny = N.y * c + Bn.y * s, nz = N.z * c + Bn.z * s; this.v(P[i].x + nx * rr, P[i].y + ny * rr, P[i].z + nz * rr, nx, ny, nz, k / n * rr * TAU, acc); }
      if (i) for (let k = 0; k < n; k++) { const a = i0 + (i - 1) * (n + 1) + k; this.quadI(a, a + 1, a + n + 2, a + n + 1); }
    }
    if (o.cap) { const e = P[P.length - 1], rr = R(1); this.ball(spec, e.x, e.y, e.z, rr, rr, rr, { seg: 6 }); }
    return this;
  }
  // Straight beam of square section between two points.
  beam(spec, a, b, w, d = w, o = {}) {
    const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length();
    this.stack.push(this.M.clone());
    _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()); _m.compose(A, _q, _s.set(1, 1, 1)); this.M.multiply(_m);
    if (o.round) this.cyl(spec, 0, 0, 0, w / 2, L, { r2: d / 2, seg: o.seg, bottom: true }); else this.box(spec, 0, 0, 0, w, L, d, o);
    return this.pop();
  }
  rod(spec, a, b, r, o = {}) { return this.beam(spec, a, b, r * 2, (o.r2 ?? r) * 2, { round: true, seg: o.seg || 8 }); }

  // Extrude a 2D outline [[x,y],...] (in the XY plane) along Z, centred on z. o: {holes, b (bevel), curve}
  extrude(spec, pts, depth, x = 0, y = 0, z = 0, o = {}) {
    const shape = pts instanceof THREE.Shape ? pts : new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
    for (const h of o.holes || []) shape.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1]))));
    const b = this.detail >= 1 ? (o.b ?? 0) : 0;
    const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, depth - 2 * b), bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 1, curveSegments: o.curve || (this.detail < 1 ? 5 : 10) });
    g.translate(0, 0, -depth / 2 + b);
    this.push(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0); this.add(spec, g); this.pop(); g.dispose();
    return this;
  }
  // Append any three.js geometry.
  add(spec, g, keepUv = false) {
    this.use(spec); if (!g.attributes.normal) g.computeVertexNormals();
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, i0 = this.b.count;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
      let u, v; if (U && (keepUv || U)) { u = U.getX(i); v = U.getY(i); } else { u = x; v = y; }
      this.v(x, y, z, nx, ny, nz, u, v);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.b.i.push(i0 + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.b.i.push(i0 + i);
    return this;
  }
  // Parametric surface f(u,v)->[x,y,z]; front faces along du x dv.
  surf(spec, nu, nv, f, o = {}) {
    this.use(spec); const i0 = this.b.count, e = 1e-3, su = o.su || 1, sv = o.sv || 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = f(u, v), a = f(Math.min(1, u + e), v), a0 = f(Math.max(0, u - e), v), b = f(u, Math.min(1, v + e)), b0 = f(u, Math.max(0, v - e));
      const ux = a[0] - a0[0], uy = a[1] - a0[1], uz = a[2] - a0[2], vx = b[0] - b0[0], vy = b[1] - b0[1], vz = b[2] - b0[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (o.flip) { nx = -nx; ny = -ny; nz = -nz; }
      this.v(p[0], p[1], p[2], nx, ny, nz, u * su, v * sv, o.k ? o.k(u, v) : 1);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = i0 + j * (nu + 1) + i; if (o.flip) this.quadI(a, a + nu + 1, a + nu + 2, a + 1); else this.quadI(a, a + 1, a + nu + 2, a + nu + 1); }
    return this;
  }
  // Pleated drape hanging in the XY plane, facing +Z. o: {folds, depth, gather (0..1 pulls the waist), side}
  drape(spec, x, y, z, w, h, o = {}) {
    const folds = o.folds || Math.max(3, Math.round(w * 3)), dp = o.depth ?? 0.08, nu = folds * (this.detail < 1 ? 2 : 4), g = o.gather || 0, side = o.side || 0;
    const f = (u, v) => {
      let k = 1, sh = 0;
      if (g) { const pinch = Math.exp(-(((v - 0.35) / 0.22) ** 2)); k = 1 - g * pinch - g * 0.3 * (1 - v); sh = side * (1 - k) * w / 2; }
      const wave = Math.sin(u * folds * TAU) * dp * (0.6 + 0.6 * (1 - v));
      return [x + sh + (u - 0.5) * w * k, y + v * h, z + wave];
    };
    this.surf(spec, nu, g ? 8 : 2, f, { su: w, sv: h, k: u => 0.72 + 0.32 * (0.5 + 0.5 * Math.sin(u * folds * TAU)) });
    if (o.back !== false) this.surf(spec, nu, g ? 8 : 2, f, { su: w, sv: h, flip: true, k: () => 0.7 });
    return this;
  }
  // Gable roof: ridge along X, eaves at y.
  gable(spec, x, y, z, w, h, d, o = {}) {
    const t = o.t ?? 0.15, ov = o.over ?? 0.3, sl = Math.hypot(d / 2, h), ang = Math.atan2(h, d / 2);
    this.push(x, y, z, o.ry || 0);
    for (const s of [1, -1]) this.rot(0, h / 2, s * d / 4, s * ang, 0, 0, () => this.box(spec, 0, 0, 0, w + ov * 2, t, sl + ov, { b: 0.03 }));
    if (o.wall) for (const s of [1, -1]) this.extrude(o.wall, [[-d / 2, 0], [d / 2, 0], [0, h]], 0.2, s * (w / 2 - 0.1), 0, 0, { ry: Math.PI / 2 });
    if (o.ridge) this.box(o.ridge, 0, h + t * 0.5, 0, w + ov * 2 + 0.05, 0.16, 0.24);
    return this.pop();
  }
  hip(spec, x, y, z, w, h, d, o = {}) { const r = o.ridge ?? Math.max(0, (w - d) / w); return this.box(spec, x, y, z, w, h, d, { top: [Math.max(0.001, r), 0.001], ry: o.ry }); }
  // Stairs rising toward -Z from (x,y,z) at the bottom front edge.
  stairs(spec, x, y, z, w, rise, run, n, o = {}) {
    this.push(x, y, z, o.ry || 0);
    for (let i = 0; i < n; i++) this.box(spec, 0, 0, -(i + 0.5) * run / n, w, (i + 1) * rise / n, run / n + 0.01, { b: 0.02, nobottom: true });
    return this.pop();
  }

  // Build merged meshes into a group.
  done(parent) {
    const grp = new THREE.Group();
    for (const b of this.bufs.values()) {
      if (!b.i.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
      if (b.vc) g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      g.setIndex(b.i); g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new THREE.Mesh(g, b.mat); m.castShadow = b.shadow; m.receiveShadow = true; m.userData.own = true; grp.add(m);
    }
    this.bufs.clear(); this.cache.clear();
    if (parent) parent.add(grp);
    return grp;
  }
}

// ---- 2D outlines
export function archPts(w, h, o = {}) {
  // Opening outline: base at y=0, total height h. kind 'round' | 'point' | 'flat'
  const r = w / 2, n = o.n || 10, kind = o.kind || 'round', pts = [[-r, 0], [r, 0]];
  if (kind === 'flat') return [[-r, 0], [r, 0], [r, h], [-r, h]];
  if (kind === 'point') {
    const rise = Math.min(h, o.rise || w * 0.8), s = h - rise;
    // two arcs
    const R = (r * r + rise * rise) / (2 * r), a1 = Math.atan2(rise, R - r);
    for (let i = 0; i <= n; i++) { const a = a1 * i / n; pts.push([r - R + Math.cos(a) * R, s + Math.sin(a) * R]); }
    for (let i = n - 1; i >= 0; i--) { const a = a1 * i / n; pts.push([-(r - R + Math.cos(a) * R), s + Math.sin(a) * R]); }
    return pts;
  }
  const rise = Math.min(h, o.rise || r), s = h - rise;
  for (let i = 0; i <= n * 2; i++) { const a = Math.PI * i / (n * 2); pts.push([Math.cos(a) * r, s + Math.sin(a) * rise]); }
  return pts;
}
export const circlePts = (r, n = 20, cx = 0, cy = 0, ry = r) => Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * TAU) * r, cy + Math.sin(i / n * TAU) * ry]);
export const starPts = (r, r2 = r * 0.45, n = 5) => Array.from({ length: n * 2 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r2 : r; return [Math.cos(a) * q, Math.sin(a) * q]; });
export const shift = (pts, dx, dy) => pts.map(p => [p[0] + dx, p[1] + dy]);
// Wall outline w x h with openings [{x, y, w, h, kind}] cut as holes (openings touching the floor become notches).
export function wallShape(w, h, holes = []) {
  const floor = holes.filter(o => !(o.y > 0.01)).sort((a, b) => a.x - b.x), up = holes.filter(o => o.y > 0.01);
  const pts = [[-w / 2, 0]];
  for (const o of floor) { const a = shift(archPts(o.w, o.h, o), o.x, 0); pts.push(a[0], ...a.slice(2).reverse(), a[1]); }
  pts.push([w / 2, 0], [w / 2, h], [-w / 2, h]);
  return { pts, holes: up.map(o => shift(o.kind === 'circle' ? circlePts(o.w / 2, 20, 0, o.w / 2) : archPts(o.w, o.h, o), o.x, o.y)) };
}
// Open-bottomed frame outline (an inverted U) around an arch.
export function archU(w, h, t, o = {}) {
  const kind = o.kind || 'round', rise = o.rise || (kind === 'point' ? w * 0.8 : w / 2);
  const inner = archPts(w, h, o), outer = archPts(w + 2 * t, h + t, { ...o, rise: rise + t });
  // outer: [bl, br, ...right->left over the top]
  const I = [inner[0], ...inner.slice(2).reverse(), inner[1]], O = [outer[0], ...outer.slice(2).reverse(), outer[1]];
  return [...O, ...I.reverse()];
}
