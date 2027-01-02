// A modelling bench. Shapes are written straight into one buffer per material, carrying the
// attributes the renderer's library reads: metre UVs, a colour multiplier, distances to exposed
// edges (for wear and silhouette relief) and per-vertex occlusion.
import * as THREE from '../../../vendor/three.js';

const FAR = 1000, TAU = Math.PI * 2;
const _c = new THREE.Color();
export const rgb = c => (c == null ? [1, 1, 1] : Array.isArray(c) ? c : (_c.set(c), [_c.r, _c.g, _c.b]));

class Buf {
  constructor() { this.cap = 256; this.n = 0; this.a = new Float32Array(this.cap * 19); this.i = []; }
  grow() { this.cap *= 2; const b = new Float32Array(this.cap * 19); b.set(this.a); this.a = b; }
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Matrix3();
const UP = new THREE.Vector3(0, 1, 0);

export class Bench {
  // level: quality tier 0..4
  constructor(level = 2) {
    this.level = level; this.bufs = new Map(); this.mat = 'matte'; this.b = null;
    this.M = new THREE.Matrix4(); this.N = new THREE.Matrix3(); this.flip = false; this.stack = [];
    this.col = [1, 1, 1]; this.occ = 0; this.shade = null; this.ou = 0; this.ov = 0; this.uvk = 1;
    this.detail = [0.35, 0.55, 0.8, 1, 1.2][level] ?? 1;
    this.bevelOn = level >= 1; this.clipMats = null;
    this.use('matte');
  }
  use(mat) { this.mat = mat; let b = this.bufs.get(mat); if (!b) this.bufs.set(mat, (b = new Buf())); this.b = b; this.uvk = this.tiles?.[mat] || 1; return this; }
  // Colour multiplier for what follows: hex, [r,g,b], or a plain factor when given as grey().
  tint(c) { this.col = c == null ? [1, 1, 1] : rgb(c); return this; }
  grey(k) { this.col = [k, k, k]; return this; }
  ao(k) { this.occ = k; return this; }
  seg(n, min = 5) { return Math.max(min, Math.round(n * this.detail)); }

  // ---------------------------------------------------------------- frames
  push(x = 0, y = 0, z = 0, yaw = 0, rx = 0, rz = 0, s = 1) {
    this.stack.push([this.M.clone(), this.col, this.occ, this.mat, this.flip]);
    _e.set(rx, yaw, rz, 'YXZ'); _q.setFromEuler(_e);
    if (Array.isArray(s)) _s.set(s[0], s[1], s[2]); else _s.set(s, s, s);
    this.M.multiply(_m.compose(_v.set(x, y, z), _q, _s)); this.sync(); return this;
  }
  pushM(m) { this.stack.push([this.M.clone(), this.col, this.occ, this.mat, this.flip]); this.M.multiply(m); this.sync(); return this; }
  // A frame whose +Y runs from a to b.
  along(a, b) {
    this.stack.push([this.M.clone(), this.col, this.occ, this.mat, this.flip]);
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
    _q.setFromUnitVectors(UP, d.normalize());
    this.M.multiply(_m.compose(_v.set(a[0], a[1], a[2]), _q, _s.set(1, 1, 1))); this.sync(); return L;
  }
  pop() { const [M, c, o, m] = this.stack.pop(); this.M = M; this.col = c; this.occ = o; if (m !== this.mat) this.use(m); this.sync(); return this; }
  sync() { this.N.getNormalMatrix(this.M); this.flip = this.M.determinant() < 0; }
  at(x, y, z, yaw, fn, rx, rz, s) { this.push(x, y, z, yaw, rx, rz, s); fn(this); this.pop(); return this; }
  // Frame on a circle: local +Z points outward (or inward with `inward`).
  ring(a, r, y, fn, inward = false) { return this.at(Math.sin(a) * r, y, Math.cos(a) * r, inward ? a + Math.PI : a, fn); }
  world(x, y, z) { return _v.set(x, y, z).applyMatrix4(this.M).toArray(); }

  // ---------------------------------------------------------------- raw
  v(x, y, z, nx, ny, nz, u, w, e0 = FAR, e1 = FAR, e2 = FAR, e3 = FAR, lim = 0.02, clip = 0, k = 1) {
    const b = this.b; if (b.n >= b.cap) b.grow();
    const A = b.a, o = b.n * 19, m = this.M.elements, n = this.N.elements;
    const X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Z = m[2] * x + m[6] * y + m[10] * z + m[14];
    let NX = n[0] * nx + n[3] * ny + n[6] * nz, NY = n[1] * nx + n[4] * ny + n[7] * nz, NZ = n[2] * nx + n[5] * ny + n[8] * nz;
    const l = Math.hypot(NX, NY, NZ) || 1; NX /= l; NY /= l; NZ /= l;
    A[o] = X; A[o + 1] = Y; A[o + 2] = Z; A[o + 3] = NX; A[o + 4] = NY; A[o + 5] = NZ;
    A[o + 6] = u * this.uvk + this.ou; A[o + 7] = w * this.uvk + this.ov;
    let occ = this.occ;
    if (this.shade) { const r = this.shade(X, Y, Z, NX, NY, NZ); if (Array.isArray(r)) { k *= r[0]; occ = Math.max(occ, r[1]); } else k *= r; }
    A[o + 8] = this.col[0] * k; A[o + 9] = this.col[1] * k; A[o + 10] = this.col[2] * k;
    A[o + 11] = e0; A[o + 12] = e1; A[o + 13] = e2; A[o + 14] = e3;
    A[o + 15] = lim; A[o + 16] = clip; A[o + 17] = occ; A[o + 18] = 1;
    return b.n++;
  }
  // Triangle wound to agree with its first normal.
  t(a, b, c) {
    const A = this.b.a, i = a * 19, j = b * 19, k = c * 19;
    const ux = A[j] - A[i], uy = A[j + 1] - A[i + 1], uz = A[j + 2] - A[i + 2], vx = A[k] - A[i], vy = A[k + 1] - A[i + 1], vz = A[k + 2] - A[i + 2];
    const f = (uy * vz - uz * vy) * (A[i + 3] + A[j + 3] + A[k + 3]) + (uz * vx - ux * vz) * (A[i + 4] + A[j + 4] + A[k + 4]) + (ux * vy - uy * vx) * (A[i + 5] + A[j + 5] + A[k + 5]);
    if (f >= 0) this.b.i.push(a, b, c); else this.b.i.push(a, c, b);
  }
  q(a, b, c, d) { this.t(a, b, c); this.t(a, c, d); }

  // ---------------------------------------------------------------- faces
  // A flat quad from four corners (counter-clockwise seen from the front). UVs in metres along its edges.
  quad(p0, p1, p2, p3, o = {}) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (o.n) [nx, ny, nz] = o.n;
    const W = Math.hypot(ux, uy, uz), H = Math.hypot(vx, vy, vz), W2 = Math.hypot(p2[0] - p3[0], p2[1] - p3[1], p2[2] - p3[2]);
    const e = o.edges, lim = o.lim ?? (e ? Math.min(0.12, Math.min(W, H) * 0.3) : 0.12), cl = e ? 1 : 0;
    const E = (u, v) => (e ? [u, W - u, v, H - v] : [FAR, FAR, FAR, FAR]);
    const uv = o.uv;
    const a = this.v(...p0, nx, ny, nz, uv ? uv[0] : 0, uv ? uv[1] : 0, ...E(0, 0), lim, cl);
    const b = this.v(...p1, nx, ny, nz, uv ? uv[2] : W, uv ? uv[1] : 0, ...E(W, 0), lim, cl);
    const c = this.v(...p2, nx, ny, nz, uv ? uv[2] : W2, uv ? uv[3] : H, ...E(W, H), lim, cl);
    const d = this.v(...p3, nx, ny, nz, uv ? uv[0] : 0, uv ? uv[3] : H, ...E(0, H), lim, cl);
    this.q(a, b, c, d); return this;
  }
  tri(p0, p1, p2) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const W = Math.hypot(ux, uy, uz) || 1, s = (vx * ux + vy * uy + vz * uz) / W;
    this.t(this.v(...p0, nx, ny, nz, 0, 0), this.v(...p1, nx, ny, nz, W, 0), this.v(...p2, nx, ny, nz, s, l / W)); return this;
  }
  // Upright rectangle facing +Z, centred on (x, y, z).
  face(x, y, z, w, h, o) { return this.quad([x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z], o); }
  // Level rectangle facing up (or down).
  flat(x, y, z, w, d, o = {}) {
    const a = [x - w / 2, y, z + d / 2], b = [x + w / 2, y, z + d / 2], c = [x + w / 2, y, z - d / 2], e = [x - w / 2, y, z - d / 2];
    return o.down ? this.quad(e, c, b, a, o) : this.quad(a, b, c, e, o);
  }
  // A wall face running left to right as seen from the front.
  wallf(x0, z0, x1, z1, y0, y1, o) { return this.quad([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], o); }

  // Box standing on y. o: bev, skip ('tbflrk' letters: top bottom front back(k) left right), c (centred), yaw, rx, rz, ao.
  box(x, y, z, w, h, d, o = {}) {
    if (o.yaw || o.rx || o.rz) { this.push(x, y, z, o.yaw || 0, o.rx || 0, o.rz || 0); this.box(0, 0, 0, w, h, d, { ...o, yaw: 0, rx: 0, rz: 0 }); return this.pop(); }
    const thin = Math.min(w, h, d), cy = o.c ? y : y + h / 2;
    const clipM = this.clipMats?.has(this.mat);
    let r = o.bev ?? (clipM ? 0 : Math.min(0.012, thin * 0.15));
    if (!this.bevelOn || thin < 0.012 || (this.level < 2 && thin < 0.05 && o.bev === undefined)) r = 0;
    r = Math.min(r, thin * 0.45);
    const lim = Math.max(0.0005, Math.min(0.12, thin * 0.3)), cl = r > 0 ? 0 : 1, skip = o.skip || '';
    const H = [w / 2, h / 2, d / 2];
    const ou = this.ou, ov = this.ov; this.ou = ou + ((x * 0.731 + z * 0.377) % 3); this.ov = ov + ((y * 0.613 + x * 0.171) % 3);
    const seg = this.level >= 3 && r > 0.01 ? 2 : 1;
    const ax = hh => (r ? (seg === 2 ? [[-hh + r, -1], [-hh + r, -0.5], [-hh + r, 0], [hh - r, 0], [hh - r, 0.5], [hh - r, 1]] : [[-hh + r, -1], [-hh + r, 0], [hh - r, 0], [hh - r, 1]]) : [[-hh, 0], [hh, 0]]);
    for (const [nm, N, U, V] of FACES) {
      if (skip && skip.includes(nm)) continue;
      const hn = Math.abs(N[0]) * H[0] + Math.abs(N[1]) * H[1] + Math.abs(N[2]) * H[2];
      const hu = Math.abs(U[0]) * H[0] + Math.abs(U[1]) * H[1] + Math.abs(U[2]) * H[2];
      const hv = Math.abs(V[0]) * H[0] + Math.abs(V[1]) * H[1] + Math.abs(V[2]) * H[2];
      const A = ax(hu), C = ax(hv), s0 = this.b.n;
      for (const [cv, tv] of C) for (const [cu, tu] of A) {
        let du = 0, dv = 0, dn = 1, su = cu, sv = cv, sn = hn;
        if (tu || tv) {
          du = Math.tan(tu * 0.7854); dv = Math.tan(tv * 0.7854); const l = Math.hypot(du, dv, 1); du /= l; dv /= l; dn = 1 / l;
          su = cu + du * r; sv = cv + dv * r; sn = hn - r + dn * r;
        }
        const fu = cu + tu * r * 0.785, fv = cv + tv * r * 0.785;
        this.v(x + N[0] * sn + U[0] * su + V[0] * sv, cy + N[1] * sn + U[1] * su + V[1] * sv, z + N[2] * sn + U[2] * su + V[2] * sv,
          N[0] * dn + U[0] * du + V[0] * dv, N[1] * dn + U[1] * du + V[1] * dv, N[2] * dn + U[2] * du + V[2] * dv,
          fu + hu, fv + hv, Math.max(0, fu + hu), Math.max(0, hu - fu), Math.max(0, fv + hv), Math.max(0, hv - fv), lim, cl);
      }
      const n = A.length;
      for (let j = 0; j < C.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = s0 + j * n + i; this.b.i.push(a, a + 1, a + n + 1, a, a + n + 1, a + n); if (this.flip) { const I = this.b.i, L = I.length; [I[L - 5], I[L - 4]] = [I[L - 4], I[L - 5]]; [I[L - 2], I[L - 1]] = [I[L - 1], I[L - 2]]; } }
    }
    this.ou = ou; this.ov = ov;
    return this;
  }
  // Box from corner to corner.
  span(x0, y0, z0, x1, y1, z1, o) { return this.box((x0 + x1) / 2, Math.min(y0, y1), (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), o); }
  // A beam of section w x d between two points.
  beam(a, b, w, d = w, o) { const L = this.along(a, b); this.box(0, 0, 0, w, L, d, o); return this.pop(); }
  rod(a, b, r, o = {}) { const L = this.along(a, b); this.cyl(0, 0, 0, r, L, o); return this.pop(); }

  // ---------------------------------------------------------------- turned shapes
  cyl(x, y, z, r, h, o = {}) {
    const r2 = o.r2 ?? r, n = o.n || this.seg(Math.min(48, 8 + Math.max(r, r2) * 50), 5);
    const slope = (r - r2) / (h || 1), l = Math.hypot(1, slope), nr = 1 / l, ny = slope / l, sg = o.inside ? -1 : 1;
    const circ = Math.PI * (r + r2), lim = Math.min(0.12, Math.max(r, r2) * 0.2), s0 = this.b.n, rows = o.rows || 1;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, rr = r + (r2 - r) * t;
      for (let i = 0; i <= n; i++) {
        const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a);
        this.v(x + c * rr, y + h * t, z - s * rr, c * nr * sg, ny * sg, -s * nr * sg, i / n * circ, h * t, o.inside ? FAR : -Math.max(rr, 0.005), o.inside ? FAR : 0, h * t, h * (1 - t), lim, o.inside ? 0 : 1);
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const a = s0 + j * (n + 1) + i; this.q(a, a + 1, a + n + 2, a + n + 1); }
    if (!o.open) for (const [rr, yy, s] of [[r2, y + h, 1], [r, y, -1]]) {
      if (rr <= 1e-5 || (s < 0 && o.cap !== 'both' && !o.bottom) || (s > 0 && o.cap === 'none')) continue;
      this.disc(x, yy, z, rr, n, s);
    }
    return this;
  }
  disc(x, y, z, r, n = 24, s = 1, o = {}) {
    const uv = o.uv, c0 = this.v(x, y, z, 0, s, 0, uv ? 0.5 : 0, uv ? 0.5 : 0, r, FAR, FAR, FAR, 0.01);
    for (let i = 0; i <= n; i++) { const a = i / n * TAU, px = Math.cos(a) * r, pz = -Math.sin(a) * r; this.v(x + px, y, z + pz, 0, s, 0, uv ? 0.5 + px / r / 2 : px, uv ? 0.5 - pz / r / 2 : -pz * s, 0, FAR, FAR, FAR, 0.01); }
    for (let i = 0; i < n; i++) this.t(c0, c0 + 1 + i, c0 + 2 + i);
    return this;
  }
  // Upright disc facing +Z with 0..1 UVs.
  medal(x, y, z, r, n = 48) {
    const c0 = this.v(x, y, z, 0, 0, 1, 0.5, 0.5);
    for (let i = 0; i <= n; i++) { const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a); this.v(x + c * r, y + s * r, z, 0, 0, 1, 0.5 + c / 2, 0.5 + s / 2); }
    for (let i = 0; i < n; i++) this.t(c0, c0 + 1 + i, c0 + 2 + i);
    return this;
  }
  // Turned profile [[r, y], ...] from bottom to top (outside on the right). o: n, a0, a1 (yaw angles), crease, inside, sx, sz.
  lathe(x, y, z, pts, o = {}) {
    let rmax = 0; for (const p of pts) rmax = Math.max(rmax, p[0]);
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU, arc = a1 - a0;
    const n = o.n || Math.max(3, this.seg(Math.min(96, 10 + rmax * 40) * Math.abs(arc) / TAU, 3));
    const cr = Math.cos(o.crease ?? 0.75), sg = o.inside ? -1 : 1, sx = o.sx || 1, sz = o.sz || 1;
    const S = [];
    for (let i = 0; i < pts.length - 1; i++) { const dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dx, dy) || 1e-9; S.push([dy / l * sg, -dx / l * sg, l]); }
    const lim = o.lim ?? Math.min(0.1, rmax * 0.12);
    let v = 0;
    for (let i = 0; i < S.length; i++) {
      const s = S[i]; if (s[2] < 1e-7) continue;
      const sm = t => { if (t && t[2] > 1e-7 && s[0] * t[0] + s[1] * t[1] > cr) { const a = s[0] + t[0], b = s[1] + t[1], l = Math.hypot(a, b); return [a / l, b / l, 0]; } return [s[0], s[1], t ? 1 : 0]; };
      const A = sm(S[i - 1]), C = sm(S[i + 1]), st = this.b.n, flat = Math.abs(s[1]) > 0.8, rm = (pts[i][0] + pts[i + 1][0]) / 2;
      for (const [p, N, vv, k] of [[pts[i], A, v, 0], [pts[i + 1], C, v + s[2], 1]]) for (let j = 0; j <= n; j++) {
        const a = a0 + arc * j / n, c = Math.sin(a), d = Math.cos(a), px = c * p[0] * sx, pz = d * p[0] * sz;
        const d0 = A[2] ? k * s[2] : FAR, d1 = C[2] ? (1 - k) * s[2] : FAR, kk = p[2] ?? 1;
        if (flat) this.v(x + px, y + p[1], z + pz, c * N[0], N[1], d * N[0], px, -pz, Math.min(d0, d1), FAR, FAR, FAR, Math.min(lim, 0.03), 0, kk);
        else this.v(x + px, y + p[1], z + pz, c * N[0], N[1], d * N[0], arc * j / n * rm, vv, -Math.max(p[0], 0.01), 0, d0, d1, lim, 0, kk);
      }
      for (let j = 0; j < n; j++) { const a = st + j; this.q(a, a + 1, a + n + 2, a + n + 1); }
      v += s[2];
    }
    return this;
  }
  ball(x, y, z, r, o = {}) {
    const rows = o.rows || Math.max(4, this.seg(Math.min(20, 6 + r * 20), 4)), pts = [], sy = o.sy || 1, f0 = o.from ?? -1, f1 = o.to ?? 1;
    for (let i = 0; i <= rows; i++) { const a = (f0 + (f1 - f0) * i / rows) * Math.PI / 2; pts.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r * sy]); }
    return this.lathe(x, y, z, pts, { ...o, n: o.n || rows * 2, crease: 1.3 });
  }
  // Ring about Y.
  torus(x, y, z, R, r, o = {}) {
    const m = o.m || (this.level < 2 ? 5 : 8), pts = [];
    for (let i = 0; i <= m; i++) { const a = -Math.PI / 2 + i / m * TAU; pts.push([R + Math.cos(a) * r, Math.sin(a) * r * (o.sy || 1)]); }
    return this.lathe(x, y, z, pts, { ...o, crease: 1.6 });
  }
  // Ring about Z, facing the viewer.
  hoop(x, y, z, R, r, o = {}) { this.push(x, y, z, 0, Math.PI / 2); this.torus(0, 0, 0, R, r, o); return this.pop(); }

  // ---------------------------------------------------------------- extrusions and sweeps
  // Outline [[x, y], ...] in XY pushed along Z from z0 to z0 + depth. o.holes, o.back (draw the rear), o.bev.
  extrude(pts, depth, z0 = 0, o = {}) {
    let outer = clean(pts); if (area(outer) < 0) outer.reverse();
    const holes = (o.holes || []).map(h => { h = clean(h); return area(h) > 0 ? h.reverse() : h; });
    const V2 = p => p.map(q => new THREE.Vector2(q[0], q[1]));
    const tris = THREE.ShapeUtils.triangulateShape(V2(outer), holes.map(V2));
    const bev = this.bevelOn && o.bev ? Math.min(o.bev, depth * 0.4) : 0, z1 = z0 + depth;
    const inner = bev ? inset(outer, bev) : outer;
    const cap = (z, s, loop) => {
      const st = this.b.n, P = loop.concat(...holes);
      for (const [px, py] of P) this.v(px, py, z, 0, 0, s, o.uv ? (px - o.uv[0]) / o.uv[2] : px * s, o.uv ? (py - o.uv[1]) / o.uv[3] : py, FAR, FAR, FAR, FAR, 0.01);
      for (const t of tris) this.t(st + t[0], st + t[1], st + t[2]);
    };
    if (o.front !== false) cap(z1, 1, inner);
    if (o.back !== false) cap(z0, -1, outer);
    const cr = Math.cos(o.crease ?? 0.6);
    [outer, ...holes].forEach((loop, li) => {
      const n = loop.length, N = [], L = [], zt = li === 0 ? z1 - bev : z1;
      for (let i = 0; i < n; i++) { const p = loop[i], q = loop[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-9; L.push(l); N.push([(q[1] - p[1]) / l, -(q[0] - p[0]) / l]); }
      let u = 0;
      for (let i = 0; i < n; i++) {
        const p = loop[i], q = loop[(i + 1) % n], c = N[i], a = N[(i + n - 1) % n], d = N[(i + 1) % n];
        const sm = m => { if (c[0] * m[0] + c[1] * m[1] > cr) { const x = c[0] + m[0], y = c[1] + m[1], l = Math.hypot(x, y); return [x / l, y / l]; } return null; };
        const na = sm(a), nd = sm(d), A = na || c, D = nd || c, l = L[i], h = zt - z0;
        const ca = !na && a[0] * c[1] - a[1] * c[0] > 0, cd = !nd && c[0] * d[1] - c[1] * d[0] > 0, lim = Math.max(0.0005, Math.min(0.1, depth * 0.3, l * 0.3 + (na ? 0.01 : 0)));
        const e0 = s => (ca ? s : FAR), e1 = s => (cd ? l - s : FAR);
        this.q(this.v(p[0], p[1], z0, A[0], A[1], 0, u, 0, e0(0), e1(0), 0, h, lim), this.v(q[0], q[1], z0, D[0], D[1], 0, u + l, 0, e0(l), e1(l), 0, h, lim),
          this.v(q[0], q[1], zt, D[0], D[1], 0, u + l, h, e0(l), e1(l), h, 0, lim), this.v(p[0], p[1], zt, A[0], A[1], 0, u, h, e0(0), e1(0), h, 0, lim));
        if (bev && li === 0) {
          const P2 = inner[i], Q2 = inner[(i + 1) % n];
          this.q(this.v(p[0], p[1], zt, A[0], A[1], 0.7, u, h, 0, FAR, 0, 0), this.v(q[0], q[1], zt, D[0], D[1], 0.7, u + l, h, 0, FAR, 0, 0),
            this.v(Q2[0], Q2[1], z1, D[0] * 0.5, D[1] * 0.5, 1, u + l, h + bev, 0, FAR, 0, 0), this.v(P2[0], P2[1], z1, A[0] * 0.5, A[1] * 0.5, 1, u, h + bev, 0, FAR, 0, 0));
        }
        u += l;
      }
    });
    return this;
  }
  // Outline [[x, z], ...] in plan, raised from y0 by h.
  prism(pts, y0, h, o = {}) {
    this.push(0, y0, 0, 0, -Math.PI / 2);
    this.extrude(pts.map(p => [p[0], -p[1]]), h, 0, { back: false, ...o, holes: (o.holes || []).map(l => l.map(p => [p[0], -p[1]])) });
    return this.pop();
  }

  // Carries a 2D section [[across, up], ...] along a path of [x, y, z]. The section's outside lies to
  // the right of its direction of travel, so counter-clockwise sections face out.
  // o: up [x,y,z] or fn(i, p), scale fn(t) or [s0, s1], closed, caps, smooth, twist.
  sweep(path, sec, o = {}) {
    const n = path.length; if (n < 2) return this;
    const P = path.map(p => new THREE.Vector3(p[0], p[1], p[2]));
    const T = P.map((p, i) => { const a = P[o.closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = P[o.closed ? (i + 1) % n : Math.min(n - 1, i + 1)]; return b.clone().sub(a).normalize(); });
    let up = new THREE.Vector3(...(Array.isArray(o.up) ? o.up : Math.abs(T[0].y) > 0.95 ? [0, 0, 1] : [0, 1, 0]));
    const F = []; let len = 0; const acc = [0];
    for (let i = 1; i < n; i++) acc.push((len += P[i].distanceTo(P[i - 1])));
    for (let i = 0; i < n; i++) {
      const t = T[i];
      let u = typeof o.up === 'function' ? new THREE.Vector3(...o.up(i, path[i], i / (n - 1))) : up.clone();
      let X = new THREE.Vector3().crossVectors(u, t); if (X.lengthSq() < 1e-8) X.set(1, 0, 0).cross(t); X.normalize();
      let Y = new THREE.Vector3().crossVectors(t, X);
      if (!o.up) up = Y.clone();
      let mitre = 1;
      if (o.mitre && i > 0 && i < n - 1) { const d0 = P[i].clone().sub(P[i - 1]).normalize(); mitre = 1 / Math.max(0.5, d0.dot(t)); }
      if (o.twist) { const a = o.twist * (i / (n - 1)); X.applyAxisAngle(t, a); Y.applyAxisAngle(t, a); }
      const f = i / (n - 1), s = typeof o.scale === 'function' ? o.scale(f) : o.scale ? o.scale[0] + (o.scale[1] - o.scale[0]) * f : 1;
      F.push({ X, Y, s: Array.isArray(s) ? s : [s, s], mitre });
    }
    const S = o.loop ? [...sec, sec[0]] : sec, m = S.length, SN = [], SL = [0];
    for (let j = 0; j < m - 1; j++) { const dx = S[j + 1][0] - S[j][0], dy = S[j + 1][1] - S[j][1], l = Math.hypot(dx, dy) || 1e-9; SN.push([dy / l, -dx / l]); SL.push(SL[j] + l); }
    const cr = Math.cos(o.crease ?? 0.7), sg = o.flipN ? -1 : 1;
    const rows = o.closed ? n + 1 : n;
    const put = (i, j, N) => {
      const ii = i % n, f = F[ii], p = P[ii], a = S[j][0] * f.s[0] * f.mitre, b = S[j][1] * f.s[1];
      const nx = (f.X.x * N[0] + f.Y.x * N[1]) * sg, ny = (f.X.y * N[0] + f.Y.y * N[1]) * sg, nz = (f.X.z * N[0] + f.Y.z * N[1]) * sg;
      const L = i < n ? acc[i] : len + P[n - 1].distanceTo(P[0]);
      const k = (S[j][2] ?? 1) * (path[ii][3] ?? 1);
      return o.round ? this.v(p.x + f.X.x * a + f.Y.x * b, p.y + f.X.y * a + f.Y.y * b, p.z + f.X.z * a + f.Y.z * b, nx, ny, nz, SL[j], L, -o.round, 0, FAR, FAR, o.round * 0.15, 0, k)
        : this.v(p.x + f.X.x * a + f.Y.x * b, p.y + f.X.y * a + f.Y.y * b, p.z + f.X.z * a + f.Y.z * b, nx, ny, nz, L, SL[j], FAR, FAR, FAR, FAR, 0.01, 0, k);
    };
    const avg = (a, b) => { if (a && b && a[0] * b[0] + a[1] * b[1] > cr) { const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l]; } return null; };
    if (o.round) {
      const st = this.b.n;
      for (let i = 0; i < rows; i++) for (let j = 0; j < m; j++) { const l = Math.hypot(S[j][0], S[j][1]) || 1; put(i, j, [S[j][0] / l, S[j][1] / l]); }
      for (let i = 0; i < rows - 1; i++) for (let j = 0; j < m - 1; j++) { const a = st + i * m + j; this.q(a, a + 1, a + m + 1, a + m); }
    } else for (let j = 0; j < m - 1; j++) {
      const c = SN[j], A = avg(c, SN[j - 1] || (o.loop ? SN[m - 2] : null)) || c, B = avg(c, SN[j + 1] || (o.loop ? SN[0] : null)) || c, st = this.b.n;
      for (let i = 0; i < rows; i++) { put(i, j, A); put(i, j + 1, B); }
      for (let i = 0; i < rows - 1; i++) { const a = st + i * 2; this.q(a, a + 1, a + 3, a + 2); }
    }
    if (o.caps && !o.closed) for (const [i, s] of [[0, -1], [n - 1, 1]]) {
      const f = F[i], p = P[i], t = T[i], loop = clean(sec.map(q => [q[0], q[1]]));
      const tris = THREE.ShapeUtils.triangulateShape(loop.map(q => new THREE.Vector2(q[0], q[1])), []), st = this.b.n;
      for (const [a0, b0] of loop) { const a = a0 * f.s[0], b = b0 * f.s[1]; this.v(p.x + f.X.x * a + f.Y.x * b, p.y + f.X.y * a + f.Y.y * b, p.z + f.X.z * a + f.Y.z * b, t.x * s, t.y * s, t.z * s, a, b); }
      for (const tr of tris) this.t(st + tr[0], st + tr[1], st + tr[2]);
    }
    return this;
  }
  // Round pipe along points. o.smooth rounds the corners through a spline.
  tube(path, r, o = {}) {
    const pts = o.smooth ? spline(path, o.smooth === true ? 6 : o.smooth, o.closed) : o.bend ? fillet(path, o.bend, this.level < 2 ? 2 : 4) : path;
    const n = o.n || (r < 0.02 ? (this.level < 2 ? 4 : 6) : this.seg(r > 0.3 ? 14 : 10, 5)), sec = [];
    for (let i = 0; i < n; i++) { const a = i / n * TAU; sec.push([Math.cos(a) * r, Math.sin(a) * r]); }
    return this.sweep(pts, sec, { ...o, loop: true, round: r });
  }
  // A moulding run along a level path [[x, z], ...] at height y. Section [[out, up], ...] from bottom to top;
  // `out` points to the left of someone walking along the path.
  mould(path, y, sec, o = {}) {
    return this.sweep(path.map(p => [p[0], y, p[1]]), sec, { up: [0, 1, 0], mitre: true, ...o });
  }

  // A smooth sheet over a grid. fn(u, v, i, j) -> [x, y, z, shade?, s?, t?]. Front faces cross(du, dv).
  grid(nu, nv, fn, o = {}) {
    const W = nu + 1, G = new Array(W * (nv + 1));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) G[j * W + i] = fn(i / nu, j / nv, i, j);
    const st = this.b.n, sg = o.flip ? -1 : 1, su = o.su || 1, sv = o.sv || 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = G[j * W + i];
      const i0 = o.wrap && i === 0 ? nu - 1 : Math.max(0, i - 1), i1 = o.wrap && i === nu ? 1 : Math.min(nu, i + 1);
      const a = G[j * W + i0], b = G[j * W + i1], c = G[Math.max(0, j - 1) * W + i], d = G[Math.min(nv, j + 1) * W + i];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
      const nx = (uy * vz - uz * vy) * sg, ny = (uz * vx - ux * vz) * sg, nz = (ux * vy - uy * vx) * sg;
      this.v(p[0], p[1], p[2], nx, ny, nz, p[4] ?? i / nu * su, p[5] ?? j / nv * sv, FAR, FAR, FAR, FAR, o.lim ?? 0.01, 0, p[3] ?? 1);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (o.skip && o.skip((i + 0.5) / nu, (j + 0.5) / nv)) continue;
      const a = st + j * W + i; this.q(a, a + 1, a + W + 1, a + W);
    }
    return this;
  }

  // Copies in a three.js geometry.
  geo(g, o = {}) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, st = this.b.n, k = o.uv || 1;
    for (let i = 0; i < P.count; i++) this.v(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), U ? U.getX(i) * k : 0, U ? U.getY(i) * k : 0, FAR, FAR, FAR, FAR, 0.01, 0, C && o.color ? C.getX(i) : 1);
    if (g.index) { const I = g.index.array; for (let i = 0; i < I.length; i += 3) this.t(st + I[i], st + I[i + 1], st + I[i + 2]); }
    else for (let i = 0; i < P.count; i += 3) this.t(st + i, st + i + 1, st + i + 2);
    return this;
  }
  // Stamps everything on another bench into this one under the current frame.
  stamp(other, k = 1) {
    const keep = this.mat, m = this.M.elements, n = this.N.elements;
    for (const [mat, src] of other.bufs) {
      if (!src.n) continue;
      this.use(mat); const b = this.b, st = b.n;
      while (b.n + src.n > b.cap) b.grow();
      const A = b.a, S = src.a;
      for (let i = 0; i < src.n; i++) {
        const s = i * 19, o = (st + i) * 19, x = S[s], y = S[s + 1], z = S[s + 2], nx = S[s + 3], ny = S[s + 4], nz = S[s + 5];
        A[o] = m[0] * x + m[4] * y + m[8] * z + m[12]; A[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; A[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
        A[o + 3] = n[0] * nx + n[3] * ny + n[6] * nz; A[o + 4] = n[1] * nx + n[4] * ny + n[7] * nz; A[o + 5] = n[2] * nx + n[5] * ny + n[8] * nz;
        A[o + 6] = S[s + 6]; A[o + 7] = S[s + 7];
        A[o + 8] = S[s + 8] * this.col[0] * k; A[o + 9] = S[s + 9] * this.col[1] * k; A[o + 10] = S[s + 10] * this.col[2] * k;
        for (let q = 11; q < 19; q++) A[o + q] = S[s + q];
      }
      b.n += src.n;
      for (let i = 0; i < src.i.length; i += 3) { if (this.flip) b.i.push(st + src.i[i], st + src.i[i + 2], st + src.i[i + 1]); else b.i.push(st + src.i[i], st + src.i[i + 1], st + src.i[i + 2]); }
    }
    return this.use(keep);
  }

  // ---------------------------------------------------------------- output
  geometry(mat, full = true) {
    const b = this.bufs.get(mat); if (!b || !b.n) return null;
    const n = b.n, A = b.a, g = new THREE.BufferGeometry();
    const take = (name, off, s) => { const out = new Float32Array(n * s); for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) out[i * s + j] = A[i * 19 + off + j]; g.setAttribute(name, new THREE.BufferAttribute(out, s)); };
    take('position', 0, 3); take('normal', 3, 3); take('uv', 6, 2); take('color', 8, 3);
    if (full) { take('edge', 11, 4); take('surf', 15, 4); }
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(b.i) : new Uint16Array(b.i), 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
  get tris() { let t = 0; for (const b of this.bufs.values()) t += b.i.length / 3; return t; }
}

const FACES = [
  ['r', [1, 0, 0], [0, 0, -1], [0, 1, 0]], ['l', [-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  ['t', [0, 1, 0], [1, 0, 0], [0, 0, -1]], ['b', [0, -1, 0], [1, 0, 0], [0, 0, 1]],
  ['f', [0, 0, 1], [1, 0, 0], [0, 1, 0]], ['k', [0, 0, -1], [-1, 0, 0], [0, 1, 0]],
];

// ---------------------------------------------------------------- outline helpers
export const area = p => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
function clean(p) { const out = []; for (const q of p) { const l = out[out.length - 1]; if (!l || Math.hypot(l[0] - q[0], l[1] - q[1]) > 1e-6) out.push([q[0], q[1]]); } if (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 1e-6) out.pop(); return out; }
function inset(p, d) {
  const n = p.length;
  return p.map((c, i) => {
    const a = p[(i + n - 1) % n], b = p[(i + 1) % n];
    let ux = c[0] - a[0], uy = c[1] - a[1], vx = b[0] - c[0], vy = b[1] - c[1];
    const lu = Math.hypot(ux, uy) || 1, lv = Math.hypot(vx, vy) || 1; ux /= lu; uy /= lu; vx /= lv; vy /= lv;
    let nx = -(uy + vy), ny = ux + vx; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    const k = Math.min(d / Math.max(0.4, nx * -uy + ny * ux), Math.min(lu, lv) * 0.45);
    return [c[0] + nx * k, c[1] + ny * k];
  });
}
export function spline(pts, per = 6, closed = false) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), closed, 'centripetal');
  const n = (closed ? pts.length : pts.length - 1) * per, out = c.getPoints(n).map(v => [v.x, v.y, v.z]);
  if (closed) out.pop();
  return out;
}
// Rounds the corners of a polyline.
export function fillet(pts, r, n = 4) {
  if (pts.length < 3) return pts;
  const out = [pts[0]], V = p => new THREE.Vector3(p[0], p[1], p[2]);
  for (let i = 1; i < pts.length - 1; i++) {
    const a = V(pts[i - 1]), b = V(pts[i]), c = V(pts[i + 1]), la = a.distanceTo(b), lc = c.distanceTo(b), k = Math.min(r, la / 2, lc / 2);
    const p = b.clone().lerp(a, k / la), q = b.clone().lerp(c, k / lc);
    for (let j = 0; j <= n; j++) { const t = j / n, u = 1 - t; out.push([u * u * p.x + 2 * u * t * b.x + t * t * q.x, u * u * p.y + 2 * u * t * b.y + t * t * q.y, u * u * p.z + 2 * u * t * b.z + t * t * q.z]); }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
export const arc2 = (cx, cy, r, a0, a1, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
export const circle = (r, n = 24, cx = 0, cy = 0) => arc2(cx, cy, r, 0, TAU, n).slice(0, n);
export const rect = (w, h, x = 0, y = 0) => [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x - w / 2, y + h]];
// Opening with a round (rise = w/2), segmental or pointed head.
export function archway(w, h, rise = w / 2, n = 12, x = 0, y = 0, pointed = false) {
  const s = h - rise, pts = [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + s]];
  if (pointed) {
    const R = (w * w / 4 + rise * rise) / w, a = Math.atan2(rise, R - w / 2);
    for (let i = 1; i <= n; i++) { const t = a * i / n; pts.push([x + w / 2 - R + Math.cos(t) * R, y + s + Math.sin(t) * R]); }
    for (let i = n - 1; i >= 0; i--) { const t = a * i / n; pts.push([x - w / 2 + R - Math.cos(t) * R, y + s + Math.sin(t) * R]); }
  } else {
    const R = (w * w / 4 + rise * rise) / (2 * rise), cy = y + h - R, a = Math.asin(Math.min(1, w / 2 / R));
    for (let i = 1; i <= n; i++) { const t = a - 2 * a * i / n; pts.push([x + Math.sin(t) * R, cy + Math.cos(t) * R]); }
  }
  return pts;
}
export function cog(r, teeth, depth = r * 0.12) {
  const pts = [];
  for (let i = 0; i < teeth; i++) for (const [f, k] of [[0, 0], [0.15, 1], [0.45, 1], [0.6, 0]]) { const a = (i + f) / teeth * TAU, rr = r - depth * (1 - k); pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  return pts;
}
// Points on a level circle (yaw convention).
export const ringPath = (r, y, a0 = 0, a1 = TAU, n = 32, cx = 0, cz = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.sin(a) * r, y, cz + Math.cos(a) * r]; });
// A hanging curve between two points.
export const sag = (a, b, d, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * d * t * (1 - t), a[2] + (b[2] - a[2]) * t]; });
