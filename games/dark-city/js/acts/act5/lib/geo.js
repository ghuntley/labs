// A modeller that writes shapes straight into one buffer per material.
// Each vertex carries what the renderer's library reads: UVs in metres, a colour multiplier,
// distances to exposed edges (wear and silhouette relief) and occlusion.
import * as THREE from '../../../vendor/three.js';

const NOCELL = [0, 0, 0, 0, 0];
const FAR = 1000, TAU = Math.PI * 2, ST = 19;
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export const rgb = c => (c == null ? [1, 1, 1] : Array.isArray(c) ? c : (_c.set(c), [_c.r, _c.g, _c.b]));

class Buf {
  constructor(name, info) { this.name = name; this.info = info; this.cap = 512; this.n = 0; this.a = new Float32Array(this.cap * ST); this.i = []; }
  grow() { this.cap *= 2; const b = new Float32Array(this.cap * ST); b.set(this.a); this.a = b; }
}

// name, normal, u axis, v axis
const FACES = [
  ['r', [1, 0, 0], [0, 0, -1], [0, 1, 0]], ['l', [-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  ['t', [0, 1, 0], [1, 0, 0], [0, 0, -1]], ['b', [0, -1, 0], [1, 0, 0], [0, 0, 1]],
  ['f', [0, 0, 1], [1, 0, 0], [0, 1, 0]], ['k', [0, 0, -1], [-1, 0, 0], [0, 1, 0]],
];
const dot3 = (a, h) => Math.abs(a[0]) * h[0] + Math.abs(a[1]) * h[1] + Math.abs(a[2]) * h[2];
const area = p => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
const clean = p => { const o = []; for (const q of p) { const l = o[o.length - 1]; if (!l || Math.hypot(l[0] - q[0], l[1] - q[1]) > 1e-6) o.push([q[0], q[1]]); } if (o.length > 1 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < 1e-6) o.pop(); return o; };

export class Modeller {
  // info(name) -> { relief, glow, tile }
  constructor(level = 2, info = () => ({})) {
    this.level = level; this.info = info; this.bufs = new Map(); this.cur = null;
    this.M = new THREE.Matrix4(); this.N = new THREE.Matrix3(); this.stack = [];
    this.col = [1, 1, 1]; this.occ = 0; this.ou = 0; this.ov = 0; this.shade = null; this.cellUV = null;
    this.detail = [0.35, 0.55, 0.8, 1, 1.2][level] ?? 1;
    this.cell = 0; this.cellKey = '';
  }
  get lo() { return this.level < 2; }
  get hi() { return this.level >= 2; }
  get bare() { return this.level === 0; }
  n(k, min = 4) { return Math.max(min, Math.round(k * this.detail)); }

  // ---------------------------------------------------------------- state
  use(name) {
    const key = this.cellKey ? name + '@' + this.cellKey : name;
    let b = this.bufs.get(key); if (!b) this.bufs.set(key, (b = new Buf(name, this.info(name) || {})));
    this.cur = b; this.col = [1, 1, 1]; return this;
  }
  // Sorts what follows into a culling cell around (x, z).
  zone(x, z) { if (!this.cell) return this; this.cellKey = `${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`; if (this.cur) { const c = this.col; this.use(this.cur.name); this.col = c; } return this; }
  tint(c, k = 1) { const r = rgb(c); this.col = [r[0] * k, r[1] * k, r[2] * k]; return this; }
  grey(k) { this.col = [k, k, k]; return this; }
  // Material and tint in one: m('stone', 0x8a8070)
  m(name, c, k = 1) { this.use(name); if (c != null) this.tint(c, k); else if (k !== 1) this.grey(k); return this; }
  glow(c, k = 1, name = 'glow') { this.use(name); const r = rgb(c), g = this.level ? k : Math.min(k, 1.2); this.col = [r[0] * g, r[1] * g, r[2] * g]; return this; }
  ao(k) { this.occ = k; return this; }

  // ---------------------------------------------------------------- frames
  keep() { this.stack.push([this.M.clone(), this.col, this.occ, this.cur?.name]); }
  push(x = 0, y = 0, z = 0, yaw = 0, rx = 0, rz = 0, s = 1) {
    this.keep(); _q.setFromEuler(_e.set(rx, yaw, rz, 'YXZ'));
    if (Array.isArray(s)) _s.set(s[0], s[1], s[2]); else _s.setScalar(s);
    this.M.multiply(_m.compose(_v.set(x, y, z), _q, _s)); this.N.getNormalMatrix(this.M); return this;
  }
  pushM(m) { this.keep(); this.M.multiply(m); this.N.getNormalMatrix(this.M); return this; }
  // Frame with +Y running from a to b. Returns the length.
  along(a, b) {
    this.keep(); const d = _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
    _q.setFromUnitVectors(UP, d.normalize());
    this.M.multiply(_m.compose(_v.set(a[0], a[1], a[2]), _q, _s.set(1, 1, 1))); this.N.getNormalMatrix(this.M); return L;
  }
  pop() { const [M, c, o, n] = this.stack.pop(); this.M = M; this.N.getNormalMatrix(M); if (n && n !== this.cur?.name) this.use(n); this.col = c; this.occ = o; return this; }
  at(x, y, z, yaw, fn, rx = 0, rz = 0, s = 1) { this.push(x, y, z, yaw, rx, rz, s); fn(this); return this.pop(); }
  // Frame on a circle about the origin, local +Z outward.
  round(a, r, y, fn) { return this.at(Math.sin(a) * r, y, Math.cos(a) * r, a, fn); }
  world(x, y, z) { return _v.set(x, y, z).applyMatrix4(this.M).toArray(); }
  dir(x, y, z) { return _v.set(x, y, z).applyMatrix3(this.N).normalize().toArray(); }

  // ---------------------------------------------------------------- raw
  v(x, y, z, nx, ny, nz, u, w, e0 = FAR, e1 = FAR, e2 = FAR, e3 = FAR, lim = 0.02, clip = 0, k = 1) {
    const b = this.cur; if (b.n >= b.cap) b.grow();
    const A = b.a, o = b.n * ST, m = this.M.elements, n = this.N.elements, t = b.info.tile || 1;
    A[o] = m[0] * x + m[4] * y + m[8] * z + m[12]; A[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; A[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    const X = n[0] * nx + n[3] * ny + n[6] * nz, Y = n[1] * nx + n[4] * ny + n[7] * nz, Z = n[2] * nx + n[5] * ny + n[8] * nz, l = Math.hypot(X, Y, Z) || 1;
    A[o + 3] = X / l; A[o + 4] = Y / l; A[o + 5] = Z / l;
    A[o + 6] = (u + this.ou) * t; A[o + 7] = (w + this.ov) * t;
    if (this.shade) k *= this.shade(A[o], A[o + 1], A[o + 2], A[o + 3], A[o + 4], A[o + 5]);
    A[o + 8] = this.col[0] * k; A[o + 9] = this.col[1] * k; A[o + 10] = this.col[2] * k;
    if (b.info.deep) {
      // panes that look into a room carry the bounds of their picture and a depth of their own
      const c = this.cellUV || NOCELL; e0 = c[0]; e1 = c[1]; e2 = c[2]; e3 = c[3];
      lim = c[4] ?? 0; clip = 0;
    }
    A[o + 11] = e0; A[o + 12] = e1; A[o + 13] = e2; A[o + 14] = e3;
    A[o + 15] = lim; A[o + 16] = clip; A[o + 17] = this.occ; A[o + 18] = 1;
    return b.n++;
  }
  t(a, b, c) {
    const A = this.cur.a, i = a * ST, j = b * ST, k = c * ST;
    const ux = A[j] - A[i], uy = A[j + 1] - A[i + 1], uz = A[j + 2] - A[i + 2], vx = A[k] - A[i], vy = A[k + 1] - A[i + 1], vz = A[k + 2] - A[i + 2];
    const f = (uy * vz - uz * vy) * (A[i + 3] + A[j + 3] + A[k + 3]) + (uz * vx - ux * vz) * (A[i + 4] + A[j + 4] + A[k + 4]) + (ux * vy - uy * vx) * (A[i + 5] + A[j + 5] + A[k + 5]);
    if (f >= 0) this.cur.i.push(a, b, c); else this.cur.i.push(a, c, b);
  }
  q(a, b, c, d) { this.t(a, b, c); this.t(a, c, d); }

  // ---------------------------------------------------------------- flat faces
  // Corners counter-clockwise seen from the front. o.uv [u0, v0, u1, v1]; o.k [k0..k3] shading; o.edges.
  quad(p0, p1, p2, p3, o = {}) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const W = Math.hypot(ux, uy, uz), H = Math.hypot(vx, vy, vz), W2 = Math.hypot(p2[0] - p3[0], p2[1] - p3[1], p2[2] - p3[2]);
    const uv = o.uv || [0, 0, W, H], u2 = o.uv ? uv[2] : W2, K = o.k || [1, 1, 1, 1]; this.cellUV = o.cell || o.uv;
    const e = o.edges, lim = e ? Math.min(0.12, Math.min(W, H) * 0.3) : 0.12, cl = e ? 1 : 0;
    const E = (u, v) => (e ? [u, W - u, v, H - v] : [FAR, FAR, FAR, FAR]);
    this.q(this.v(...p0, nx, ny, nz, uv[0], uv[1], ...E(0, 0), lim, cl, K[0]), this.v(...p1, nx, ny, nz, uv[2], uv[1], ...E(W, 0), lim, cl, K[1]),
      this.v(...p2, nx, ny, nz, u2, uv[3], ...E(W, H), lim, cl, K[2]), this.v(...p3, nx, ny, nz, uv[0], uv[3], ...E(0, H), lim, cl, K[3]));
    return this;
  }
  tri(p0, p1, p2) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const W = Math.hypot(ux, uy, uz) || 1;
    this.t(this.v(...p0, nx, ny, nz, 0, 0), this.v(...p1, nx, ny, nz, W, 0), this.v(...p2, nx, ny, nz, (vx * ux + vy * uy + vz * uz) / W, l / W)); return this;
  }
  // Upright rectangle facing +Z about (x, y, z).
  face(x, y, z, w, h, o) { return this.quad([x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z], o); }
  // The same carrying a picture cell.
  card(x, y, z, w, h, uv = [0, 0, 1, 1], o = {}) { return this.face(x, y, z, w, h, { ...o, uv }); }
  // Level rectangle facing up, or down with o.down.
  flat(x, y, z, w, d, o = {}) {
    const a = [x - w / 2, y, z + d / 2], b = [x + w / 2, y, z + d / 2], c = [x + w / 2, y, z - d / 2], e = [x - w / 2, y, z - d / 2];
    return o.down ? this.quad(e, c, b, a, o) : this.quad(a, b, c, e, o);
  }
  // Wall between two points, seen from the left-to-right side.
  wall(x0, z0, x1, z1, y0, y1, o) { return this.quad([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], o); }
  // A disc facing +Z with picture UVs, or level with o.flat.
  disc(x, y, z, r, o = {}) {
    const n = o.n || this.n(24, 8), uv = o.uv, f = !!o.flat; this.cellUV = o.cell || uv;
    const P = (a, b, k = 1) => {
      const u = uv ? uv[0] + (a / r * 0.5 + 0.5) * (uv[2] - uv[0]) : a, w = uv ? uv[1] + (b / r * 0.5 + 0.5) * (uv[3] - uv[1]) : b;
      return f ? this.v(x + a, y, z - b, 0, o.down ? -1 : 1, 0, u, w, FAR, FAR, FAR, FAR, 0.05, 0, k) : this.v(x + a, y + b, z, 0, 0, 1, u, w, FAR, FAR, FAR, FAR, 0.02, 0, k);
    };
    const c = P(0, 0, o.k0 ?? 1), s = this.cur.n;
    for (let i = 0; i <= n; i++) P(Math.cos(i / n * TAU) * r, Math.sin(i / n * TAU) * r, o.k1 ?? 1);
    for (let i = 0; i < n; i++) this.t(c, s + i, s + i + 1);
    return this;
  }
  // Level ring sector. UVs run round the ring (u) and outward (v).
  annulus(x, y, z, r0, r1, o = {}) {
    const a0 = o.a0 || 0, arc = o.arc ?? TAU, n = o.n || Math.max(3, Math.round(this.n(64, 16) * arc / TAU)), rm = (r0 + r1) / 2, s = this.cur.n;
    for (let i = 0; i <= n; i++) {
      const a = a0 + i / n * arc, c = Math.sin(a), d = Math.cos(a), u = (i / n) * arc * rm;
      this.v(x + c * r0, y, z + d * r0, 0, 1, 0, o.polar === false ? c * r0 : u, o.polar === false ? d * r0 : r0, FAR, FAR, o.edges ? 0 : FAR, o.edges ? r1 - r0 : FAR, 0.05, 0, o.k0 ?? 1);
      this.v(x + c * r1, y, z + d * r1, 0, 1, 0, o.polar === false ? c * r1 : u, o.polar === false ? d * r1 : r1, FAR, FAR, o.edges ? r1 - r0 : FAR, o.edges ? 0 : FAR, 0.05, 0, o.k1 ?? 1);
    }
    for (let i = 0; i < n; i++) this.q(s + i * 2, s + i * 2 + 1, s + i * 2 + 3, s + i * 2 + 2);
    return this;
  }

  // ---------------------------------------------------------------- solids
  // Box standing on y (o.c centres it). o.skip letters: t b f k(back) l r. o.bev, o.yaw, o.rx, o.rz.
  box(x, y, z, w, h, d, o = {}) {
    if (w <= 1e-5 || h <= 1e-5 || d <= 1e-5) return this;
    if (o.yaw || o.rx || o.rz) { this.push(x, y, z, o.yaw || 0, o.rx || 0, o.rz || 0); this.box(0, 0, 0, w, h, d, { ...o, yaw: 0, rx: 0, rz: 0 }); return this.pop(); }
    const info = this.cur.info, thin = Math.min(w, h, d), cy = o.c ? y : y + h / 2;
    let r = o.bev ?? (info.relief || info.glow ? 0 : Math.min(0.012, thin * 0.15));
    if (this.level === 0 || thin < 0.01 || (this.level < 2 && o.bev === undefined && thin < 0.08)) r = 0;
    r = Math.min(r, thin * 0.45);
    const lim = Math.max(0.0005, Math.min(0.12, thin * 0.3)), cl = r > 0 ? 0 : 1, skip = o.skip || '';
    const H = [w / 2, h / 2, d / 2], ou = this.ou, ov = this.ov;
    if (!o.keep) { this.ou = ou + ((x * 0.731 + z * 0.377) % 3); this.ov = ov + ((y * 0.613 + x * 0.171) % 3); }
    const ax = hh => (r ? [[-hh + r, -1], [-hh + r, 0], [hh - r, 0], [hh - r, 1]] : [[-hh, 0], [hh, 0]]);
    for (const [nm, N, U, V] of FACES) {
      if (skip && skip.includes(nm)) continue;
      const hn = dot3(N, H), hu = dot3(U, H), hv = dot3(V, H), A = ax(hu), C = ax(hv), s0 = this.cur.n;
      for (const [cv, tv] of C) for (const [cu, tu] of A) {
        let du = 0, dv = 0, dn = 1, su = cu, sv = cv, sn = hn;
        if (tu || tv) { const l = Math.hypot(tu, tv, 1); du = tu / l; dv = tv / l; dn = 1 / l; su = cu + du * r; sv = cv + dv * r; sn = hn - r + dn * r; }
        const fu = cu + tu * r * 0.785, fv = cv + tv * r * 0.785;
        const px = x + N[0] * sn + U[0] * su + V[0] * sv, py = cy + N[1] * sn + U[1] * su + V[1] * sv, pz = z + N[2] * sn + U[2] * su + V[2] * sv;
        this.v(px, py, pz, N[0] * dn + U[0] * du + V[0] * dv, N[1] * dn + U[1] * du + V[1] * dv, N[2] * dn + U[2] * du + V[2] * dv,
          fu + hu, fv + hv, Math.max(0, fu + hu), Math.max(0, hu - fu), Math.max(0, fv + hv), Math.max(0, hv - fv), lim, cl);
      }
      for (let j = 0; j < C.length - 1; j++) for (let i = 0; i < A.length - 1; i++) { const a = s0 + j * A.length + i; this.q(a, a + 1, a + A.length + 1, a + A.length); }
    }
    this.ou = ou; this.ov = ov;
    return this;
  }
  cbox(x, y, z, w, h, d, o = {}) { return this.box(x, y, z, w, h, d, { ...o, c: true }); }
  // Box between corners.
  span(x0, y0, z0, x1, y1, z1, o) { return this.box((x0 + x1) / 2, Math.min(y0, y1), (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), o); }
  // A box fixed to a wall at z = 0, reaching out by d; its back is left off.
  on(x, y, w, h, d, o = {}) { return this.box(x, y, (o.z || 0) + d / 2, w, h, d, { skip: 'k', ...o }); }

  // Turned profile [[r, y], ...] from bottom to top about Y.
  lathe(x, y, z, pts, o = {}) {
    let rmax = 0; for (const p of pts) rmax = Math.max(rmax, p[0]);
    const n = o.fixed || o.n && Math.max(o.min || 5, this.n(o.n, o.min || 5)) || this.n(Math.min(40, 10 + rmax * 40), 6);
    const arc = o.arc ?? TAU, a0 = o.a0 || 0, cr = Math.cos(o.crease ?? 0.7), flatS = !!o.facet;
    const sn = [];
    for (let i = 0; i < pts.length - 1; i++) { const dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dx, dy); sn.push([dy / (l || 1), -dx / (l || 1), l]); }
    const circ = TAU * Math.max(rmax, 0.01) * 0.75 * arc / TAU, lim = Math.min(0.06, rmax * 0.12);
    let v = 0;
    for (let i = 0; i < sn.length; i++) {
      const s = sn[i]; if (s[2] < 1e-6) continue;
      const sm = j => { const t = sn[j]; if (t && t[2] > 1e-6 && s[0] * t[0] + s[1] * t[1] > cr) { const a = s[0] + t[0], b = s[1] + t[1], l = Math.hypot(a, b); return [a / l, b / l, 0]; } return [s[0], s[1], t ? 1 : 0]; };
      const A = sm(i - 1), C = sm(i + 1), flat = Math.abs(s[1]) > 0.8;
      const put = (p, N, vv, k, j, an) => {
        const a = a0 + j / n * arc, c = Math.sin(a), d = Math.cos(a), nc = Math.sin(an), nd = Math.cos(an);
        const d0 = A[2] ? k * s[2] : FAR, d1 = C[2] ? (1 - k) * s[2] : FAR;
        const kk = o.k ? o.k(i + k, p) : 1;
        if (o.uv) return this.v(x + c * p[0], y + p[1], z + d * p[0], nc * N[0], N[1], nd * N[0], o.uv[0] + (o.uv[2] - o.uv[0]) * j / n, o.uv[1] + (o.uv[3] - o.uv[1]) * (i + k) / sn.length, FAR, FAR, FAR, FAR, 0.01, 0, kk);
        return flat ? this.v(x + c * p[0], y + p[1], z + d * p[0], nc * N[0], N[1], nd * N[0], c * p[0], -d * p[0], Math.min(d0, d1), FAR, FAR, FAR, Math.min(lim, 0.006), 0, kk)
          : this.v(x + c * p[0], y + p[1], z + d * p[0], nc * N[0], N[1], nd * N[0], j / n * circ, vv, -Math.max(p[0], 0.01), 0, d0, d1, lim, 0, kk);
      };
      if (flatS) for (let j = 0; j < n; j++) { const an = a0 + (j + 0.5) / n * arc; this.q(put(pts[i], A, v, 0, j, an), put(pts[i], A, v, 0, j + 1, an), put(pts[i + 1], C, v + s[2], 1, j + 1, an), put(pts[i + 1], C, v + s[2], 1, j, an)); }
      else {
        const st = this.cur.n;
        for (let j = 0; j <= n; j++) put(pts[i], A, v, 0, j, a0 + j / n * arc);
        for (let j = 0; j <= n; j++) put(pts[i + 1], C, v + s[2], 1, j, a0 + j / n * arc);
        for (let j = 0; j < n; j++) this.q(st + j, st + j + 1, st + n + 2 + j, st + n + 1 + j);
      }
      v += s[2];
    }
    return this;
  }
  // Upright cylinder standing on y. o.top radius at the top, o.open, o.axis 'x' | 'z' (then centred).
  cyl(x, y, z, r, h, o = {}) {
    const r2 = o.top ?? r;
    if (o.axis) { this.push(x, y, z, 0, o.axis === 'z' ? Math.PI / 2 : 0, o.axis === 'x' ? -Math.PI / 2 : 0); this.cyl(0, -h / 2, 0, r, h, { ...o, axis: null }); return this.pop(); }
    const pts = [];
    if (!o.open && !o.nobot) pts.push([0, 0]);
    pts.push([r, 0], [r2, h]);
    if (!o.open && r2 > 0) pts.push([0, h]);
    return this.lathe(x, y, z, pts, { crease: 0.5, ...o, n: o.n || Math.min(36, 8 + Math.max(r, r2) * 50) });
  }
  ball(x, y, z, r, o = {}) {
    const rows = o.rows || this.n(r > 0.5 ? 12 : 8, 4), pts = [], f0 = o.from ?? -1, f1 = o.to ?? 1;
    for (let i = 0; i <= rows; i++) { const a = (f0 + (f1 - f0) * i / rows) * Math.PI / 2; pts.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r * (o.sy || 1)]); }
    return this.lathe(x, y, z, pts, { ...o, fixed: o.fixed || Math.max(6, rows * 2), crease: 1.4 });
  }
  // Ring about Y.
  torus(x, y, z, R, r, o = {}) {
    const m = o.m || (this.lo ? 4 : 8), pts = [];
    for (let i = 0; i <= m; i++) { const a = -Math.PI / 2 + i / m * TAU; pts.push([R + Math.cos(a) * r, Math.sin(a) * r * (o.sy || 1)]); }
    return this.lathe(x, y, z, pts, { n: Math.min(64, 16 + R * 30), ...o, crease: 1.7 });
  }
  // Ring about Z.
  hoop(x, y, z, R, r, o) { this.push(x, y, z, 0, Math.PI / 2); this.torus(0, 0, 0, R, r, o); return this.pop(); }

  // Outline [[x, y], ...] in XY pushed from z0 to z0 + depth.
  ext(pts, depth, z0 = 0, o = {}) {
    const outer = clean(pts); if (outer.length < 3) return this; this.cellUV = o.cell; if (area(outer) < 0) outer.reverse();
    const holes = (o.holes || []).map(h => { h = clean(h); return area(h) > 0 ? h.reverse() : h; });
    const V2 = p => p.map(q => new THREE.Vector2(q[0], q[1]));
    const tris = THREE.ShapeUtils.triangulateShape(V2(outer), holes.map(V2)), all = outer.concat(...holes), z1 = z0 + depth;
    const lim = Math.max(0.0005, Math.min(0.08, depth * 0.35));
    const cap = (z, s) => {
      const st = this.cur.n;
      for (const [px, py] of all) this.v(px, py, z, 0, 0, s, o.uv ? (px - o.uv[0]) / o.uv[2] : px * s, o.uv ? (py - o.uv[1]) / o.uv[3] : py, FAR, FAR, FAR, FAR, Math.min(lim, 0.02));
      for (const t of tris) this.t(st + t[0], st + t[1], st + t[2]);
    };
    if (o.front !== false) cap(z1, 1);
    if (o.back !== false && depth > 0) cap(z0, -1);
    if (depth <= 0) return this;
    const cr = Math.cos(o.crease ?? 0.6);
    for (const loop of [outer, ...holes]) {
      const n = loop.length, N = [], L = [];
      for (let i = 0; i < n; i++) { const p = loop[i], q = loop[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-9; L.push(l); N.push([(q[1] - p[1]) / l, -(q[0] - p[0]) / l]); }
      let u = 0;
      for (let i = 0; i < n; i++) {
        const p = loop[i], q = loop[(i + 1) % n], c = N[i], a = N[(i + n - 1) % n], d = N[(i + 1) % n], l = L[i];
        const sm = m => { if (c[0] * m[0] + c[1] * m[1] > cr) { const x = c[0] + m[0], y = c[1] + m[1], k = Math.hypot(x, y); return [x / k, y / k]; } return null; };
        const na = sm(a), nd = sm(d), A = na || c, D = nd || c, ca = !na && a[0] * c[1] - a[1] * c[0] > 0, cd = !nd && c[0] * d[1] - c[1] * d[0] > 0;
        const sl = Math.max(0.0005, Math.min(lim, l * 0.3 + (na ? 0.01 : 0)));
        const E = (s, t) => [ca ? s : FAR, cd ? l - s : FAR, t, depth - t, sl, 0];
        this.q(this.v(p[0], p[1], z0, A[0], A[1], 0, u, 0, ...E(0, 0)), this.v(q[0], q[1], z0, D[0], D[1], 0, u + l, 0, ...E(l, 0)), this.v(q[0], q[1], z1, D[0], D[1], 0, u + l, depth, ...E(l, depth)), this.v(p[0], p[1], z1, A[0], A[1], 0, u, depth, ...E(0, depth)));
        u += l;
      }
    }
    return this;
  }
  // Plan outline [[x, z], ...] raised from y0 by h.
  prism(pts, y0, h, o = {}) { this.push(0, y0, 0, 0, -Math.PI / 2); this.ext(pts.map(p => [p[0], -p[1]]), h, 0, { ...o, holes: o.holes?.map(H => H.map(p => [p[0], -p[1]])) }); return this.pop(); }
  // Flat outline in XY.
  shape(pts, z = 0, o = {}) { return this.ext(pts, 0, z, o); }

  // A moulding: profile [[out, up], ...] from bottom to top, run along a level path [[x, z], ...].
  // Travelling toward +x, `out` points toward +z.
  sweep(prof, path, y = 0, o = {}) {
    const closed = !!o.closed, P = closed ? [...path, path[0]] : path, n = P.length;
    const seg = []; for (let i = 0; i < n - 1; i++) { const dx = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1], l = Math.hypot(dx, dz) || 1; seg.push([-dz / l, dx / l, l]); }
    const mit = i => {
      const a = seg[i - 1] || (closed ? seg[seg.length - 1] : null), b = seg[i] || (closed ? seg[0] : null);
      if (!a) return b; if (!b) return a;
      const mx = a[0] + b[0], mz = a[1] + b[1], l = Math.hypot(mx, mz) || 1, k = 1 / Math.max(0.3, (mx * a[0] + mz * a[1]) / l);
      return [mx / l * k, mz / l * k];
    };
    const M = P.map((_, i) => mit(i));
    let u = 0;
    for (let i = 0; i < n - 1; i++) {
      const [nx, nz, l] = seg[i]; let v = 0;
      for (let j = 0; j < prof.length - 1; j++) {
        const p = prof[j], q = prof[j + 1], dO = q[0] - p[0], dY = q[1] - p[1], L = Math.hypot(dO, dY); if (L < 1e-6) continue;
        const no = dY / L, ny = -dO / L;
        const W = (k, s, vv, uu) => this.v(P[k][0] + M[k][0] * s[0], y + s[1], P[k][1] + M[k][1] * s[0], nx * no, ny, nz * no, uu, vv, FAR, FAR, vv - v, v + L - vv, Math.min(0.01, L * 0.2), 0, o.k ? o.k(j) : 1);
        this.q(W(i, p, v, u), W(i + 1, p, v, u + l), W(i + 1, q, v + L, u + l), W(i, q, v + L, u));
        v += L;
      }
      u += l;
    }
    if (!closed && o.caps !== false) for (const [k, s] of [[0, -1], [n - 1, 1]]) {
      const sg = seg[k ? n - 2 : 0], tx = sg[1], tz = -sg[0];
      const tris = THREE.ShapeUtils.triangulateShape(prof.map(p => new THREE.Vector2(p[0], p[1])), []), st = this.cur.n;
      for (const p of prof) this.v(P[k][0] + sg[0] * p[0], y + p[1], P[k][1] + sg[1] * p[0], tx * s, 0, tz * s, p[0], p[1]);
      for (const t of tris) this.t(st + t[0], st + t[1], st + t[2]);
    }
    return this;
  }
  // Moulding along a wall from x0 to x1 at z, with returns into the wall.
  mould(prof, x0, x1, y, z = 0, o = {}) {
    const ret = o.ret ?? 0.02;
    return this.sweep(prof, ret ? [[x0, z - ret], [x0, z], [x1, z], [x1, z - ret]] : [[x0, z], [x1, z]], y, o);
  }
  // Moulding round a rectangle.
  girdle(prof, x, y, z, w, d, o = {}) { return this.sweep(prof, [[x - w / 2, z + d / 2], [x + w / 2, z + d / 2], [x + w / 2, z - d / 2], [x - w / 2, z - d / 2]], y, { closed: true, ...o }); }

  // Tube through points. r may be a function of t.
  tube(path, r, o = {}) {
    if (path.length < 2) return this;
    let pts = path.map(p => new THREE.Vector3(p[0], p[1], p[2]));
    if (o.smooth !== false && pts.length > 2) {
      const c = new THREE.CatmullRomCurve3(pts, !!o.closed, 'centripetal'), len = c.getLength();
      pts = c.getSpacedPoints(o.cuts || Math.max(pts.length * 2, Math.min(200, Math.ceil(len / ((o.step || 0.2) / this.detail)))));
    }
    const rr = typeof r === 'function' ? r(0) : r, n = o.fixed || this.n(o.n || (rr > 0.1 ? 12 : rr > 0.03 ? 8 : 6), 4);
    const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), st = this.cur.n; let v = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      T.subVectors(b, a).normalize();
      if (i === 0) { N.set(0, 1, 0); if (Math.abs(T.y) > 0.9) N.set(1, 0, 0); } else v += pts[i].distanceTo(pts[i - 1]);
      N.addScaledVector(T, -N.dot(T)).normalize(); B.crossVectors(T, N);
      const R = typeof r === 'function' ? r(i / (pts.length - 1)) : r, p = pts[i];
      for (let j = 0; j <= n; j++) {
        const an = j / n * TAU, c = Math.cos(an), s = Math.sin(an), x = N.x * c + B.x * s, y = N.y * c + B.y * s, z = N.z * c + B.z * s;
        this.v(p.x + x * R, p.y + y * R, p.z + z * R, x, y, z, j / n * TAU * rr, v, -Math.max(R, 0.005), 0, FAR, FAR, R * 0.1, 0);
      }
    }
    for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < n; j++) { const a = st + i * (n + 1) + j; this.q(a, a + 1, a + n + 2, a + n + 1); }
    return this;
  }
  // A straight round bar, or a square one with o.w.
  rod(a, b, r, o = {}) {
    const L = this.along(a, b);
    if (L > 1e-5) { if (o.w) this.box(0, 0, 0, o.w, L, o.d || o.w, o); else this.cyl(0, 0, 0, r, L, { open: o.cap ? false : true, n: o.n || (r > 0.05 ? 10 : 6), ...o }); }
    return this.pop();
  }
  beam(a, b, w, d = w, o = {}) { return this.rod(a, b, 0, { ...o, w, d }); }
  // A sagging cable.
  cable(a, b, r = 0.012, sag = 0.3, o = {}) {
    const n = o.cuts || (this.lo ? 6 : 12), p = [];
    for (let i = 0; i <= n; i++) { const t = i / n; p.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); }
    return this.tube(p, r, { smooth: false, fixed: o.fixed || 4 });
  }
  // A sheet over a grid: fn(u, v) -> [x, y, z].
  grid(nu, nv, fn, o = {}) {
    const st = this.cur.n, P = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(fn(i / nu, j / nv));
    const at = (i, j) => P[Math.max(0, Math.min(nv, j)) * (nu + 1) + Math.max(0, Math.min(nu, i))];
    const [su, sv] = o.size || [1, 1], uv = o.uv;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = at(i, j); let a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1);
      // where a row or column closes to a point, take the direction from its neighbour
      const same = (s, t) => Math.abs(s[0] - t[0]) + Math.abs(s[1] - t[1]) + Math.abs(s[2] - t[2]) < 1e-7;
      if (same(a, b)) { const q = j < nv ? j + 1 : j - 1; a = at(i - 1, q); b = at(i + 1, q); }
      if (same(c, d)) { const q = i < nu ? i + 1 : i - 1; c = at(q, j - 1); d = at(q, j + 1); }
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
      const u = i / nu, v = j / nv;
      this.v(p[0], p[1], p[2], uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx, uv ? uv[0] + (uv[2] - uv[0]) * u : u * su, uv ? uv[1] + (uv[3] - uv[1]) * v : v * sv, FAR, FAR, FAR, FAR, 0.01, 0, o.k ? o.k(u, v) : 1);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = st + j * (nu + 1) + i; this.q(a, a + 1, a + nu + 2, a + nu + 1); }
    return this;
  }
  // Takes in a three geometry.
  geo(g, o = {}) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, st = this.cur.n;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
      let u, v;
      if (o.uv && U) { u = U.getX(i); v = U.getY(i); } else if (Math.abs(ny) > 0.7) { u = x; v = z; } else if (Math.abs(nx) > Math.abs(nz)) { u = z; v = y; } else { u = x; v = y; }
      this.v(x, y, z, nx, ny, nz, u, v);
    }
    if (g.index) for (let i = 0; i < g.index.count; i += 3) this.t(st + g.index.getX(i), st + g.index.getX(i + 1), st + g.index.getX(i + 2));
    else for (let i = 0; i < P.count; i += 3) this.t(st + i, st + i + 1, st + i + 2);
    return this;
  }

  // ---------------------------------------------------------------- out
  *geometries(full = () => true) {
    for (const b of this.bufs.values()) {
      if (!b.i.length) continue;
      const n = b.n, A = b.a, lib = full(b.name);
      const take = (off, k) => { const o = new Float32Array(n * k); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) o[i * k + j] = A[i * ST + off + j]; return new THREE.BufferAttribute(o, k); };
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', take(0, 3)); g.setAttribute('normal', take(3, 3)); g.setAttribute('uv', take(6, 2)); g.setAttribute('color', take(8, 3));
      if (lib) { g.setAttribute('edge', take(11, 4)); g.setAttribute('surf', take(15, 4)); }
      g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(b.i) : new Uint16Array(b.i), 1));
      g.computeBoundingBox(); g.computeBoundingSphere();
      yield [b.name, g];
    }
    this.bufs.clear(); this.cur = null;
  }
}

// ---------------------------------------------------------------- outlines
export const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export function circle(cx, cy, r, n = 24, sy = 1) { return Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * TAU) * r, cy + Math.sin(i / n * TAU) * r * sy]); }
// An opening with a round (kind 0), pointed (1) or segmental (2) head. `spring` is where the curve starts.
export function archPts(cx, y0, w, spring, kind = 0, n = 12) {
  const r = w / 2, out = [[cx - r, y0], [cx + r, y0]];
  if (kind === 1) {
    const R = w * 0.85, top = Math.acos((R - r) / R);
    for (let i = 0; i <= n; i++) { const a = i / n * top; out.push([cx + r - R + Math.cos(a) * R, spring + Math.sin(a) * R]); }
    for (let i = n - 1; i >= 0; i--) { const a = i / n * top; out.push([cx - r + R - Math.cos(a) * R, spring + Math.sin(a) * R]); }
  } else if (kind === 2) {
    const rise = w * 0.18, R = (r * r + rise * rise) / (2 * rise), a0 = Math.asin(r / R);
    for (let i = 0; i <= n; i++) { const a = a0 - 2 * a0 * i / n; out.push([cx + Math.sin(a) * R, spring + rise - R + Math.cos(a) * R]); }
  } else if (kind === 3) out.push([cx + r, spring], [cx - r, spring]);
  else for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; out.push([cx + Math.cos(a) * r, spring + Math.sin(a) * r]); }
  return out;
}
export function gearPts(r, teeth, depth = r * 0.12) {
  const out = [];
  for (let i = 0; i < teeth; i++) for (const [f, k] of [[0, 0], [0.15, 1], [0.45, 1], [0.6, 0]]) { const a = (i + f) / teeth * TAU, R = r - depth * (1 - k); out.push([Math.cos(a) * R, Math.sin(a) * R]); }
  return out;
}
