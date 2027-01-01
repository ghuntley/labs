// A small modelling kit. Every model in the game is assembled from these
// primitives into one vertex buffer with colour, surface and bone data.
import * as THREE from 'three';
import { TEX } from './texgen.js';
import { fbm, clamp } from '../util.js';

const _c = new THREE.Color();
const cache = new Map();
export function col(c) {
  if (Array.isArray(c)) return c;
  let v = cache.get(c);
  if (!v) { _c.set(c); v = [_c.r, _c.g, _c.b]; cache.set(c, v); }
  return v;
}
export const mixc = (a, b, t) => { a = col(a); b = col(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
export const mulc = (a, k) => { a = col(a); return [a[0] * k, a[1] * k, a[2] * k]; };

const M4 = () => new THREE.Matrix4();
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Kit {
  constructor(o = {}) {
    this.P = []; this.N = []; this.C = []; this.U = []; this.S = []; this.X = []; this.I = []; this.B = []; this.Wt = [];
    this.skin = !!o.skin; this.m = M4(); this.nm = new THREE.Matrix3(); this.stack = [];
    this.n = 0; this.detail = o.detail ?? 1;
    this.reset();
  }
  reset() { this.c = [1, 1, 1]; this.cf = null; this.rough = 0.8; this.metal = 0; this.emit = 0; this.tex = 0; this.ts = 1; this.sway = 0; this.swayF = null; this.b0 = 0; this.b1 = 0; this.bw = 0; this.bf = null; this.ao = null; this.flag = 0; return this; }
  // material: kit.mat('#a0522d', 'wood', {r, m, e, s})
  mat(c, tex = 'flat', o = {}) {
    if (typeof c === 'function') { this.cf = c; } else { this.c = col(c); this.cf = null; }
    this.tex = typeof tex === 'number' ? tex : TEX[tex]; this.rough = o.r ?? 0.8; this.metal = o.m ?? 0; this.emit = o.e ?? 0; this.ts = o.s ?? 1; this.flag = o.f ?? 0;
    return this;
  }
  color(c) { if (typeof c === 'function') this.cf = c; else { this.c = col(c); this.cf = null; } return this; }
  bone(a, b = a, w = 0) { this.b0 = a; this.b1 = b; this.bw = w; this.bf = null; return this; }
  boneFn(f) { this.bf = f; return this; }

  // ---- transforms
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    this.stack.push(this.m.clone());
    const t = M4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), Array.isArray(s) ? _s.set(s[0], s[1], s[2]) : _s.set(s, s, s));
    this.m.multiply(t); this.nm.getNormalMatrix(this.m); return this;
  }
  pushM(t) { this.stack.push(this.m.clone()); this.m.multiply(t); this.nm.getNormalMatrix(this.m); return this; }
  // frame whose +Y runs from a to b
  along(a, b) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = d.length(); d.normalize();
    this.pushM(M4().compose(_p.set(a[0], a[1], a[2]), _q.setFromUnitVectors(UP, d), _s.set(1, 1, 1)));
    return L;
  }
  pop() { this.m = this.stack.pop(); this.nm.getNormalMatrix(this.m); return this; }
  at(x, y, z, ry, fn, rx = 0, rz = 0, s = 1) { this.push(x, y, z, ry, rx, rz, s); fn(this); this.pop(); return this; }

  // ---- raw vertex in local space
  v(x, y, z, nx, ny, nz, u, v) {
    _v.set(x, y, z).applyMatrix4(this.m); _n.set(nx, ny, nz).applyMatrix3(this.nm).normalize();
    this.P.push(_v.x, _v.y, _v.z); this.N.push(_n.x, _n.y, _n.z);
    const c = this.cf ? col(this.cf(x, y, z, u, v, _v, _n)) : this.c;
    const k = this.ao ? this.ao(_v.x, _v.y, _v.z, _n) : 1;
    this.C.push(c[0] * k, c[1] * k, c[2] * k);
    this.U.push(u * this.ts, v * this.ts);
    this.S.push(this.rough, this.metal, this.emit, this.tex);
    this.X.push(this.swayF ? this.swayF(_v.x, _v.y, _v.z, x, y, z) : this.sway, this.flag);
    if (this.skin) {
      if (this.bf) { const r = this.bf(x, y, z, _v); this.B.push(r[0], r[1]); this.Wt.push(r[2]); }
      else { this.B.push(this.b0, this.b1); this.Wt.push(this.bw); }
    }
    return this.n++;
  }
  tri(a, b, c) { this.I.push(a, b, c); }
  quad(a, b, c, d) { this.I.push(a, b, c, a, c, d); }

  // Grid surface. f(u,v) in 0..1 -> [x,y,z]. Normals from neighbours.
  grid(nu, nv, f, o = {}) {
    const pts = [], W = nu + 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pts.push(f(i / nu, j / nv, i, j));
    const base = this.n, su = o.su ?? 1, sv = o.sv ?? 1, wrapU = o.wrap, flip = o.flip ? -1 : 1;
    const P = (i, j) => pts[clamp(j, 0, nv) * W + (wrapU ? ((i % nu) + nu) % nu : clamp(i, 0, nu))];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = pts[j * W + i];
      let n;
      if (o.normal) n = o.normal(i / nu, j / nv, p);
      else {
        let a = P(i - 1, j), b = P(i + 1, j), c = P(i, j - 1), d = P(i, j + 1);
        let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        if (ux * ux + uy * uy + uz * uz < 1e-12) { const jj = j === 0 ? 1 : j - 1; a = P(i - 1, jj); b = P(i + 1, jj); ux = b[0] - a[0]; uy = b[1] - a[1]; uz = b[2] - a[2];
          if (o.pole) { n = o.pole(j === 0 ? 0 : 1); } }
        if (!n) {
          const vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
          n = [(uy * vz - uz * vy) * flip, (uz * vx - ux * vz) * flip, (ux * vy - uy * vx) * flip];
          if (n[0] * n[0] + n[1] * n[1] + n[2] * n[2] < 1e-16) n = [0, 1, 0];
        }
      }
      this.v(p[0], p[1], p[2], n[0], n[1], n[2], (o.u0 || 0) + (i / nu) * su, (o.v0 || 0) + (j / nv) * sv);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * W + i, b = a + 1, c = a + W + 1, d = a + W;
      if (o.skip && o.skip(i, j)) continue;
      if (flip > 0) this.quad(a, b, c, d); else this.quad(a, d, c, b);
    }
    return this;
  }
  seg(n, min = 3) { return Math.max(min, Math.round(n * this.detail)); }

  // ---- primitives
  // Lathe around Y. prof = [[r, y], ...] bottom to top.
  lathe(prof, n = 12, o = {}) {
    n = this.seg(n, o.min || 5);
    const m = prof.length - 1; let len = 0; const acc = [0];
    for (let i = 1; i <= m; i++) { len += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]); acc.push(len); }
    const rmax = Math.max(...prof.map(p => p[0])), circ = o.su ?? Math.max(0.25, Math.round(rmax * 6.283 * 2) / 2);
    const sx = o.sx ?? 1, sz = o.sz ?? 1, arc = o.arc ?? Math.PI * 2, a0 = o.a0 ?? 0;
    // per-profile normals for crisp-but-smooth shading
    const base = this.n;
    for (let j = 0; j <= m; j++) {
      const p = prof[j], a = prof[Math.max(0, j - 1)], b = prof[Math.min(m, j + 1)];
      const tr = b[0] - a[0], ty = b[1] - a[1];
      for (let i = 0; i <= n; i++) {
        const t = a0 + (i / n) * arc, cs = Math.cos(t), sn = Math.sin(t);
        let r = p[0]; if (o.rfn) r *= o.rfn(t, j / m, p);
        const x = cs * r * sx, z = -sn * r * sz;
        let nx = ty * cs / sx, ny = -tr, nz = -ty * sn / sz;
        if (p[0] < 1e-6) { nx = 0; nz = 0; ny = j === 0 ? -1 : 1; if (Math.abs(tr) < 1e-9) ny = 1; }
        this.v(x, p[1], z, nx, ny, nz, (i / n) * circ, acc[j] * (o.sv ?? 1));
      }
    }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i; this.quad(a, a + 1, a + n + 2, a + n + 1); }
    return this;
  }
  // Faceted-by-segment lathe: each profile span gets its own normals (hard creases).
  turned(prof, n = 12, o = {}) {
    for (let i = 0; i < prof.length - 1; i++) {
      const a = prof[i], b = prof[i + 1];
      if (a[0] === b[0] && a[1] === b[1]) continue;
      if (o.cols) this.color(o.cols[i % o.cols.length]);
      this.lathe([a[0] < 1e-6 ? [1e-4 * 20, a[1]] : a, b[0] < 1e-6 ? [1e-4 * 20, b[1]] : b], n, o);
    }
    return this;
  }
  cyl(x, y, z, r0, r1, h, n = 10, caps = true) {
    this.push(x, y, z);
    this.lathe([[r0, 0], [r1, h]], n);
    if (caps) { if (r1 > 0) this.disc(0, h, 0, r1, n, 1); if (r0 > 0 && caps !== 'top') this.disc(0, 0, 0, r0, n, -1); }
    return this.pop();
  }
  disc(x, y, z, r, n = 10, dir = 1) {
    n = this.seg(n, 5);
    const c = this.v(x, y, z, 0, dir, 0, 0, 0), b = this.n;
    for (let i = 0; i <= n; i++) { const t = (i / n) * Math.PI * 2, px = Math.cos(t) * r, pz = -Math.sin(t) * r; this.v(x + px, y, z + pz, 0, dir, 0, px, pz); }
    for (let i = 0; i < n; i++) dir > 0 ? this.tri(c, b + i, b + i + 1) : this.tri(c, b + i + 1, b + i);
    return this;
  }
  // cylinder between two points
  rod(a, b, r0, r1 = r0, n = 8, caps = true) { const L = this.along(a, b); this.cyl(0, 0, 0, r0, r1, L, n, caps); return this.pop(); }

  ball(x, y, z, rx, ry = rx, rz = rx, n = 12, o = {}) {
    const nu = this.seg(n, 5), nv = Math.max(3, Math.round(nu * 0.6));
    const t0 = o.t0 ?? 0, t1 = o.t1 ?? 1;
    return this.grid(nu, nv, (u, v) => {
      const th = (t0 + (t1 - t0) * v) * Math.PI, ph = u * Math.PI * 2, s = Math.sin(th);
      return [x + Math.cos(ph) * s * rx, y - Math.cos(th) * ry, z - Math.sin(ph) * s * rz];
    }, { wrap: true, su: o.su ?? Math.max(0.5, rx * 6), sv: o.sv ?? Math.max(0.5, ry * 3), normal: (u, v, p) => [(p[0] - x) / (rx * rx), (p[1] - y) / (ry * ry), (p[2] - z) / (rz * rz)] });
  }
  // Lumpy ellipsoid for rocks, bushes, clouds.
  blob(x, y, z, rx, ry, rz, o = {}) {
    const nu = this.seg(o.n ?? 12, 6), nv = Math.max(4, Math.round(nu * 0.65)), amp = o.amp ?? 0.25, f = o.f ?? 1.5, sd = o.seed ?? 0;
    const fn = (u, v) => {
      const th = v * Math.PI, ph = u * Math.PI * 2, s = Math.sin(th);
      const dx = Math.cos(ph) * s, dy = -Math.cos(th), dz = -Math.sin(ph) * s;
      let k = 1 + amp * ((fbm(dx * f + sd + dy * 0.7, dz * f + sd * 1.3 - dy * f, 3) - 0.5) * 2.4);
      if (o.k) k *= o.k(dx, dy, dz);
      let py = dy * k * ry; if (o.floor !== undefined && py < o.floor) py = o.floor + (py - o.floor) * 0.15;
      return [x + dx * k * rx, y + py, z + dz * k * rz];
    };
    if (o.facet) return this.facet(nu, nv, fn, o);
    return this.grid(nu, nv, fn, { wrap: true, su: o.su ?? rx * 3, sv: o.sv ?? ry * 1.5, pole: e => [0, e ? 1 : -1, 0], normal: o.soft ? (u, v, p) => [(p[0] - x) / rx, (p[1] - y) / ry + (o.lift || 0), (p[2] - z) / rz] : null });
  }
  // flat-shaded grid
  facet(nu, nv, f, o = {}) {
    const g = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) g.push(f((i % nu) / nu, j / nv));
    const s = o.su ?? 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = g[j * (nu + 1) + i], b = g[j * (nu + 1) + i + 1], c = g[(j + 1) * (nu + 1) + i + 1], d = g[(j + 1) * (nu + 1) + i];
      if (j > 0 || !o.closed) this.ftri(a, b, c, s); this.ftri(a, c, d, s);
    }
    return this;
  }
  ftri(a, b, c, s = 1) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz);
    if (l < 1e-10) return this;
    nx /= l; ny /= l; nz /= l;
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    const uv = p => (ay > ax && ay > az ? [p[0], p[2]] : ax > az ? [p[2], p[1]] : [p[0], p[1]]);
    const i0 = this.n;
    for (const p of [a, b, c]) { const t = uv(p); this.v(p[0], p[1], p[2], nx, ny, nz, t[0] * s, t[1] * s); }
    this.tri(i0, i0 + 1, i0 + 2); return this;
  }
  fquad(a, b, c, d, uv) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const w = Math.hypot(ux, uy, uz), h = Math.hypot(vx, vy, vz); uv = uv || [[0, 0], [w, 0], [w, h], [0, h]];
    const i = this.n;[a, b, c, d].forEach((p, k) => this.v(p[0], p[1], p[2], nx, ny, nz, uv[k][0], uv[k][1]));
    this.quad(i, i + 1, i + 2, i + 3); return this;
  }

  // Box centred at x,y,z. bev rounds the edges with smooth normals.
  box(x, y, z, w, h, d, bev = 0, o = {}) {
    const hx = w / 2, hy = h / 2, hz = d / 2;
    const uo = o.uo ?? ((x * 7.31 + y * 3.17 + z * 5.13) % 1 + 1) % 1;
    if (bev <= 0 || this.detail < 0.5) {
      const P = (a, b, c) => [x + a * hx, y + b * hy, z + c * hz];
      const F = (a, b, c, e, fw, fh) => {
        // wood grain follows the long side
        const uv = this.tex === TEX.wood && fw < fh ? [[uo, 0], [uo, fw], [uo + fh, fw], [uo + fh, 0]] : [[uo, 0], [uo + fw, 0], [uo + fw, fh], [uo, fh]];
        this.fquad(a, b, c, e, uv);
      };
      F(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), w, h);
      F(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), w, h);
      F(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), d, h);
      F(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), d, h);
      F(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), w, d);
      if (!o.noBottom) F(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), w, d);
      return this;
    }
    bev = Math.min(bev, hx * 0.95, hy * 0.95, hz * 0.95);
    const H = [hx, hy, hz], steps = o.steps ?? 1;
    // For each face emit a grid whose outer ring lies on the 45° line; normals blend across.
    const ring = hh => { const inner = hh - bev, k = []; for (let i = steps; i >= 1; i--) k.push(-(inner + bev * Math.tan((i / steps) * Math.PI / 4))); k.push(-inner); if (inner > 1e-5) k.push(inner); for (let i = 1; i <= steps; i++) k.push(inner + bev * Math.tan((i / steps) * Math.PI / 4)); return k; };
    const R = H.map(ring);
    for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) {
      if (o.noBottom && ax === 1 && sg < 0) continue;
      const ua = (ax + 1) % 3, va = (ax + 2) % 3, A = R[ua], B = R[va], base = this.n;
      const swap = this.tex === TEX.wood && H[va] > H[ua];
      for (let j = 0; j < B.length; j++) for (let i = 0; i < A.length; i++) {
        const p = [0, 0, 0]; p[ax] = sg * H[ax]; p[ua] = A[i]; p[va] = B[j];
        const q = [0, 0, 0], n = [0, 0, 0];
        for (let k = 0; k < 3; k++) { const inn = H[k] - bev; q[k] = clamp(p[k], -inn, inn); n[k] = p[k] - q[k]; }
        const l = Math.hypot(n[0], n[1], n[2]) || 1;
        const tu = swap ? p[va] : p[ua], tv = swap ? p[ua] : p[va];
        this.v(x + q[0] + (n[0] / l) * bev, y + q[1] + (n[1] / l) * bev, z + q[2] + (n[2] / l) * bev, n[0] / l, n[1] / l, n[2] / l, tu + uo, tv + uo * 0.7);
      }
      const W = A.length;
      for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < W - 1; i++) { const a = base + j * W + i; sg > 0 ? this.quad(a, a + 1, a + W + 1, a + W) : this.quad(a, a + W, a + W + 1, a + 1); }
    }
    return this;
  }

  // Tube swept along points with radius r (number or fn(t)).
  tube(pts, r, n = 8, o = {}) {
    n = this.seg(n, o.min || 4);
    let P = pts.map(p => new THREE.Vector3(p[0], p[1], p[2]));
    if (o.smooth !== false && P.length > 2) { const c = new THREE.CatmullRomCurve3(P, !!o.closed, 'centripetal'); P = c.getSpacedPoints(this.seg(o.sub ?? P.length * 4, 2)); }
    const m = P.length, T = [], Nn = [], Bn = [];
    for (let i = 0; i < m; i++) T.push(new THREE.Vector3().subVectors(P[Math.min(m - 1, i + 1)], P[Math.max(0, i - 1)]).normalize());
    let nr = Math.abs(T[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    if (o.up) nr.set(...o.up);
    nr.addScaledVector(T[0], -nr.dot(T[0])).normalize();
    let len = 0; const acc = [0];
    for (let i = 0; i < m; i++) {
      if (i) { nr = nr.clone().applyQuaternion(_q.setFromUnitVectors(T[i - 1], T[i])); nr.addScaledVector(T[i], -nr.dot(T[i])).normalize(); len += P[i].distanceTo(P[i - 1]); acc.push(len); }
      Nn.push(nr.clone()); Bn.push(new THREE.Vector3().crossVectors(T[i], nr));
    }
    const base = this.n, rf = typeof r === 'function' ? r : () => r, sq = o.sq ?? 1, r0 = rf(0);
    const su = o.su ?? Math.max(0.25, r0 * 6.283);
    for (let i = 0; i < m; i++) {
      const t = i / (m - 1), rr = rf(t);
      for (let k = 0; k <= n; k++) {
        const a = (k / n) * Math.PI * 2 + (o.twist || 0) * t, c = Math.cos(a), s = Math.sin(a);
        const A = Nn[i], B = Bn[i];
        const ox = A.x * c * sq + B.x * s, oy = A.y * c * sq + B.y * s, oz = A.z * c * sq + B.z * s;
        this.v(P[i].x + ox * rr, P[i].y + oy * rr, P[i].z + oz * rr, A.x * c / sq + B.x * s, A.y * c / sq + B.y * s, A.z * c / sq + B.z * s, o.swapUV ? acc[i] : (k / n) * su, o.swapUV ? (k / n) * su : acc[i] * (o.sv ?? 1));
      }
    }
    for (let i = 0; i < m - 1; i++) for (let k = 0; k < n; k++) { const a = base + i * (n + 1) + k; this.quad(a, a + 1, a + n + 2, a + n + 1); }
    if (o.caps !== false && !o.closed) for (const e of [0, m - 1]) {
      const rr = rf(e ? 1 : 0); if (rr < 1e-4) continue;
      const d = e ? 1 : -1, t = T[e], c = this.v(P[e].x + t.x * rr * 0.3 * d, P[e].y + t.y * rr * 0.3 * d, P[e].z + t.z * rr * 0.3 * d, t.x * d, t.y * d, t.z * d, 0, acc[e]);
      const b = base + e * (n + 1);
      for (let k = 0; k < n; k++) e ? this.tri(c, b + k, b + k + 1) : this.tri(c, b + k + 1, b + k);
    }
    return this;
  }
  // Capsule-ish limb between two points with rounded ends.
  limb(a, b, r0, r1 = r0, n = 8, bulge = 0) {
    const L = this.along(a, b), prof = [];
    const k = 3;
    for (let i = 0; i <= k; i++) { const t = (i / k) * Math.PI / 2; prof.push([Math.sin(t) * r0, -Math.cos(t) * r0 * 0.9]); }
    prof.push([(r0 + r1) / 2 * (1 + bulge), L / 2]);
    for (let i = 0; i <= k; i++) { const t = (i / k) * Math.PI / 2; prof.push([Math.cos(t) * r1, L + Math.sin(t) * r1 * 0.9]); }
    this.lathe(prof, n); return this.pop();
  }

  // Extrude a 2D outline [[x,y],...] (counter-clockwise or not) along Z, centred, with optional bevel.
  extrude(pts, depth, bev = 0, o = {}) {
    let V = pts.map(p => new THREE.Vector2(p[0], p[1]));
    if (THREE.ShapeUtils.isClockWise(V)) V.reverse();
    const n = V.length, hz = depth / 2;
    bev = Math.min(bev, hz * 0.9);
    // inset outline
    const en = V.map((p, i) => { const q = V[(i + 1) % n]; return new THREE.Vector2(q.y - p.y, -(q.x - p.x)).normalize(); });
    const vn = V.map((p, i) => en[i].clone().add(en[(i + n - 1) % n]).normalize());
    const inset = bev > 0 ? V.map((p, i) => { const d = Math.max(0.5, vn[i].dot(en[i])); return p.clone().addScaledVector(vn[i], -bev / d); }) : V;
    const faces = THREE.ShapeUtils.triangulateShape(inset, []);
    const sm = o.smooth ?? 0.6;
    for (const sg of [1, -1]) {
      const b = this.n;
      for (const p of inset) this.v(p.x, p.y, sg * hz, 0, 0, sg, p.x, p.y);
      for (const f of faces) sg > 0 ? this.tri(b + f[0], b + f[1], b + f[2]) : this.tri(b + f[0], b + f[2], b + f[1]);
    }
    let acc = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = V[i], c = V[j], e = en[i], L = a.distanceTo(c);
      const na = vn[i].dot(e) > sm ? vn[i] : e, nc = vn[j].dot(e) > sm ? vn[j] : e, z0 = hz - bev;
      const q = this.v(a.x, a.y, -z0, na.x, na.y, 0, acc, -z0); this.v(c.x, c.y, -z0, nc.x, nc.y, 0, acc + L, -z0); this.v(c.x, c.y, z0, nc.x, nc.y, 0, acc + L, z0); this.v(a.x, a.y, z0, na.x, na.y, 0, acc, z0);
      this.quad(q, q + 1, q + 2, q + 3);
      if (bev > 0) for (const sg of [1, -1]) {
        const ia = inset[i], ic = inset[j];
        const w = this.v(a.x, a.y, sg * z0, na.x, na.y, sg * 0.4, acc, 0); this.v(c.x, c.y, sg * z0, nc.x, nc.y, sg * 0.4, acc + L, 0);
        this.v(ic.x, ic.y, sg * hz, nc.x * 0.4, nc.y * 0.4, sg, acc + L, bev); this.v(ia.x, ia.y, sg * hz, na.x * 0.4, na.y * 0.4, sg, acc, bev);
        sg > 0 ? this.quad(w, w + 1, w + 2, w + 3) : this.quad(w, w + 3, w + 2, w + 1);
      }
      acc += L;
    }
    return this;
  }
  // Side-profile extrusion: outline in (z, y), thickness along x. Handy for guns.
  slab(pts, thick, bev = 0, x = 0, o) { this.push(x, 0, 0, -Math.PI / 2); this.extrude(pts, thick, bev, o); return this.pop(); }

  // A thin two-sided sheet (fins, leaves, cloth). f(u,v)->[x,y,z]
  sheet(nu, nv, f, o = {}) {
    this.grid(nu, nv, f, o);
    if (o.single) return this;
    return this.grid(nu, nv, f, { ...o, flip: !o.flip, normal: o.normal });
  }
  torus(x, y, z, R, r, n = 16, m = 6, arc = Math.PI * 2) {
    n = this.seg(n, 6); m = this.seg(m, 3);
    return this.grid(n, m, (u, v) => { const a = u * arc, b = v * Math.PI * 2, rr = R + Math.cos(b) * r; return [x + Math.cos(a) * rr, y + Math.sin(b) * r, z - Math.sin(a) * rr]; }, { su: R * 6, sv: r * 6 });
  }

  get empty() { return this.n === 0; }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.n;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    g.setAttribute('surf', new THREE.Float32BufferAttribute(this.S, 4));
    g.setAttribute('ext', new THREE.Float32BufferAttribute(this.X, 2));
    if (this.skin) {
      const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { si[i * 4] = this.B[i * 2]; si[i * 4 + 1] = this.B[i * 2 + 1]; sw[i * 4] = 1 - this.Wt[i]; sw[i * 4 + 1] = this.Wt[i]; }
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    }
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.I, 1) : new THREE.Uint16BufferAttribute(this.I, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// Skeleton description: bones at absolute rest positions, no rest rotation.
export class RigDef {
  constructor() { this.bones = []; this.idx = {}; }
  add(name, parent, x, y, z) { const i = this.bones.length; this.bones.push({ name, parent: parent == null ? -1 : this.idx[parent], x, y, z }); this.idx[name] = i; return i; }
  i(n) { const i = this.idx[n]; if (i === undefined) throw new Error('bone ' + n); return i; }
}
export function makeRig(def, geo, mat) {
  const bones = def.bones.map(b => { const o = new THREE.Bone(); o.name = b.name; return o; });
  const by = {};
  def.bones.forEach((b, i) => {
    const o = bones[i]; by[b.name] = o;
    if (b.parent < 0) o.position.set(b.x, b.y, b.z);
    else { const p = def.bones[b.parent]; o.position.set(b.x - p.x, b.y - p.y, b.z - p.z); bones[b.parent].add(o); }
    o.rest = o.position.clone();
  });
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.add(bones[0]); mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.frustumCulled = false;
  return { mesh, bones, b: by, reset() { for (const o of bones) { o.position.copy(o.rest); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); } } };
}
