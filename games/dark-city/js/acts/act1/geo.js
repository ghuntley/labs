// Geometry for the act 1 sets. A Builder collects pieces in a stack of local frames and
// turns them into one mesh per material. Vertices carry the attributes the renderer's
// library materials read: metre UVs, a colour multiplier, edge distances and occlusion.
import * as THREE from '../../vendor/three.js';
import { rng } from '../../core/util.js';

const FAR = 1000, NONE = [FAR, FAR, FAR, FAR], TAU = Math.PI * 2;
const _c = new THREE.Color(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _n3 = new THREE.Matrix3();
export const lin = c => (c == null ? [1, 1, 1] : Array.isArray(c) ? c : typeof c === 'number' && c <= 4 && c >= 0 && !Number.isInteger(c) || c === 0 || c === 1 ? [c, c, c] : (_c.set(c), [_c.r, _c.g, _c.b]));

// Materials the plain stand-in renderer does not know.
const PLAIN = { matte: 'plaster', metal: 'steel', wax: 'porcelain', skin: 'porcelain', window: 'rubber', carpaint: 'enamel' };

const FOLD_NOT = new Set(['glass', 'mirror', 'glassFrosted']);

class Buf {
  constructor(mat, o) { Object.assign(this, { mat, o, p: [], n: [], u: [], c: [], e: [], s: [], i: [], k: 0 }); }
}

const FACES = [ // normal, u, v
  [[1, 0, 0], [0, 0, -1], [0, 1, 0], 'r'], [[-1, 0, 0], [0, 0, 1], [0, 1, 0], 'l'],
  [[0, 1, 0], [1, 0, 0], [0, 0, -1], 't'], [[0, -1, 0], [1, 0, 0], [0, 0, 1], 'd'],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0], 'f'], [[0, 0, -1], [-1, 0, 0], [0, 1, 0], 'b'],
];

export class Builder {
  constructor(c, seed = 1) {
    this.c = c; this.R = c.R; this.level = c.R.q?.level ?? 2; this.rich = !!c.R.geo;
    this.bufs = new Map(); this.mats = new Map(); this.stack = [];
    this.M = new THREE.Matrix4(); this.N = new THREE.Matrix3(); this.flip = false;
    this.col = [1, 1, 1]; this.occ = 0; this.buf = null; this.r = rng(seed); this.ou = 0; this.ov = 0;
    this.segK = [0.4, 0.6, 1, 1.25, 1.5][this.level] ?? 1;
  }
  // ---------------------------------------------------------------- state
  // A library material. `m` is an id, [id, options] or a three material.
  mat(m, o) {
    if (m && m.isMaterial) return m;
    if (Array.isArray(m)) { o = o ? { ...m[1], ...o } : m[1]; m = m[0]; }
    const key = o ? m + JSON.stringify(o) : m;
    let out = this.mats.get(key);
    if (!out) {
      if (this.rich) out = this.R.material(m, o || {});
      else {
        const p = { ...(o || {}) }; if (p.tint !== undefined && p.color === undefined) p.color = p.tint;
        out = this.R.material(PLAIN[m] || m, { ...p, vc: 1 }); out.vertexColors = true;
        if (p.side === 'double') out.side = THREE.DoubleSide;
      }
      this.mats.set(key, out);
    }
    return out;
  }
  // Whatever is drawn now is thrown away.
  discard() { this.buf = (this._none ||= new Buf(null, { none: true })); this.col = [1, 1, 1]; this.occ = 0; return this; }
  // Unlit light. With vertex colours one material serves every glowing piece.
  glowMat() {
    if (!this._glow) {
      const g = this.R.glow(0xffffff, 1, { vertexColors: true }); g.vertexColors = true; g.userData.noShadow = true; this._glow = g;
    }
    return this._glow;
  }
  use(m, o) {
    let col = [1, 1, 1];
    if (Array.isArray(m)) { o = o ? { ...m[1], ...o } : m[1]; m = m[0]; }
    // Colour variants of one surface share a material and differ in their vertices.
    if (o && typeof m === 'string' && !FOLD_NOT.has(m) && o.emit === undefined && o.opacity === undefined && !o.solo) {
      const q = {};
      for (const k in o) {
        const v = o[k];
        if (k === 'color') { if (v !== undefined) { col = lin(v); q.color = 0xffffff; } }
        else if (k === 'wear' || k === 'grime') { const r = v < 0.35 ? 0.2 : v < 0.75 ? 0.5 : v < 1.35 ? 1 : 1.6; if (r !== 1) q[k] = r; }
        else if (k === 'sheen' || k === 'trans') q[k] = Math.round(v * 2) / 2 || 0.3;
        else q[k] = v;
      }
      o = Object.keys(q).length ? Object.fromEntries(Object.keys(q).sort().map(k => [k, q[k]])) : undefined;
    }
    const mat = this.mat(m, o);
    let b = this.bufs.get(mat);
    if (!b) this.bufs.set(mat, (b = new Buf(mat, { glow: !!mat.userData?.glow, own: !!mat.userData?.a1own })));
    this.buf = b; this.col = col; this.occ = 0;
    return this;
  }
  // Glowing pieces in this colour at strength k.
  glow(color, k = 2) { this.use(this.glowMat()); const c = lin(color), s = this.level ? k : Math.min(k, 1.4); this.col = [c[0] * s, c[1] * s, c[2] * s]; return this; }
  // A tintable base: one material, many colours.
  paint(base, color, o) { return this.use(base, { ...o, color }); }
  tint(c) { this.col = lin(c); return this; }
  shade(k) { this.col = [this.col[0] * k, this.col[1] * k, this.col[2] * k]; return this; }
  ao(a) { this.occ = 1 - a; return this; }
  // Runs fn and restores material and tint afterwards.
  keep(fn) { const b = this.buf, c = this.col, o = this.occ; fn(this); this.buf = b; this.col = c; this.occ = o; return this; }
  with(m, fn, o) { return this.keep(() => { this.use(m, o); fn(this); }); }

  // ---------------------------------------------------------------- frames
  push(x = 0, y = 0, z = 0, yaw = 0, rx = 0, rz = 0, s = 1) {
    this.stack.push(this.M.clone());
    _q.setFromEuler(_e.set(rx, yaw, rz, 'YXZ'));
    if (Array.isArray(s)) _s.set(...s); else _s.setScalar(s);
    this.M.multiply(_m.compose(_v.set(x, y, z), _q, _s)); this.sync();
    return this;
  }
  pushM(m) { this.stack.push(this.M.clone()); this.M.multiply(m); this.sync(); return this; }
  pop() { this.M = this.stack.pop(); this.sync(); return this; }
  sync() { this.N.getNormalMatrix(this.M); this.flip = this.M.determinant() < 0; }
  at(x, y, z, yaw, fn, rx, rz, s) { this.push(x, y, z, yaw, rx, rz, s); fn(this); return this.pop(); }
  // Frame whose +Y runs from a to b; fn(length).
  along(a, b, fn) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
    if (L < 1e-5) return this;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(L));
    this.pushM(new THREE.Matrix4().compose(new THREE.Vector3(...a), q, new THREE.Vector3(1, 1, 1))); fn(L); return this.pop();
  }
  world(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.M).toArray(); }

  // ---------------------------------------------------------------- raw
  v(x, y, z, nx, ny, nz, u, w, e = NONE, lim = 0.02, clip = 0, k = 1, occ = this.occ) {
    const b = this.buf, c = this.col;
    _v.set(x, y, z).applyMatrix4(this.M); _n.set(nx, ny, nz).applyMatrix3(this.N).normalize();
    b.p.push(_v.x, _v.y, _v.z); b.n.push(_n.x, _n.y, _n.z); b.u.push(u + this.ou, w + this.ov);
    b.c.push(c[0] * k, c[1] * k, c[2] * k); b.e.push(e[0], e[1], e[2], e[3]); b.s.push(lim, clip, occ, 1);
    return b.k++;
  }
  tri(a, b, c) { if (this.flip) this.buf.i.push(a, c, b); else this.buf.i.push(a, b, c); }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  // Quad wound to agree with its first normal.
  wq(a, b, c, d) {
    const P = this.buf.p, N = this.buf.n, A = a * 3, B = b * 3, C = (c === b ? d : c) * 3, D = d * 3;
    const ux = P[C] - P[A], uy = P[C + 1] - P[A + 1], uz = P[C + 2] - P[A + 2], vx = P[D] - P[B], vy = P[D + 1] - P[B + 1], vz = P[D + 2] - P[B + 2];
    const f = (uy * vz - uz * vy) * (N[A] + N[C]) + (uz * vx - ux * vz) * (N[A + 1] + N[C + 1]) + (ux * vy - uy * vx) * (N[A + 2] + N[C + 2]);
    if (f >= 0) this.buf.i.push(a, b, c, a, c, d); else this.buf.i.push(a, d, c, a, c, b);
  }
  wt(a, b, c) {
    const P = this.buf.p, N = this.buf.n, A = a * 3, B = b * 3, C = c * 3;
    const ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[C] - P[A], vy = P[C + 1] - P[A + 1], vz = P[C + 2] - P[A + 2];
    const f = (uy * vz - uz * vy) * (N[A] + N[B] + N[C]) + (uz * vx - ux * vz) * (N[A + 1] + N[B + 1] + N[C + 1]) + (ux * vy - uy * vx) * (N[A + 2] + N[B + 2] + N[C + 2]);
    if (f >= 0) this.buf.i.push(a, b, c); else this.buf.i.push(a, c, b);
  }
  seg(n, min = 5) { return Math.max(min, Math.round(n * this.segK)); }

  // ---------------------------------------------------------------- primitives
  // Box standing on y. o: bev (m), skip ('fb lr td' letters), yaw, rx, rz, c (centred on y), clip, k (shade), uv.
  box(x, y, z, w, h, d, o) {
    if (w <= 0 || h <= 0 || d <= 0) return this;
    if (o && (o.yaw || o.rx || o.rz)) { this.push(x, y, z, o.yaw || 0, o.rx || 0, o.rz || 0); this.box(0, 0, 0, w, h, d, { ...o, yaw: 0, rx: 0, rz: 0 }); return this.pop(); }
    const thin = Math.min(w, h, d), big = Math.max(w, h, d), H = [w / 2, h / 2, d / 2], cy = o?.c ? y : y + h / 2;
    let r = o?.bev ?? Math.min(0.008, thin * 0.15);
    if (!this.level || this.buf.o.glow || (o?.bev === undefined && (big < (this.level < 2 ? 0.25 : 0.06) || thin < 0.006))) r = 0;
    r = Math.min(r, thin * 0.45);
    const lim = Math.max(0.0005, Math.min(0.12, thin * 0.3)), clip = o?.clip ? 1 : 0, k = o?.k ?? 1, skip = o?.skip || '';
    const ou = o?.uv ? o.uv[0] : (x * 0.731 + z * 0.377 + y * 0.19) % 3, ov = o?.uv ? o.uv[1] : (z * 0.613 + x * 0.217) % 3;
    const grain = o?.grain; // run u along the long side
    for (const [N, U, V, name] of FACES) {
      if (skip.includes(name)) continue;
      const hu = Math.abs(U[0]) * H[0] + Math.abs(U[1]) * H[1] + Math.abs(U[2]) * H[2], hv = Math.abs(V[0]) * H[0] + Math.abs(V[1]) * H[1] + Math.abs(V[2]) * H[2], hn = Math.abs(N[0]) * H[0] + Math.abs(N[1]) * H[1] + Math.abs(N[2]) * H[2];
      const A = r ? [[-hu + r, -1], [-hu + r, 0], [hu - r, 0], [hu - r, 1]] : [[-hu, 0], [hu, 0]];
      const C = r ? [[-hv + r, -1], [-hv + r, 0], [hv - r, 0], [hv - r, 1]] : [[-hv, 0], [hv, 0]];
      const s0 = this.buf.k, sw = grain && hv > hu;
      for (const [cv, tv] of C) for (const [cu, tu] of A) {
        let du = 0, dv = 0, dn = 1, sn = hn;
        if (tu || tv) { const l = Math.hypot(tu, tv, 1); du = tu / l; dv = tv / l; dn = 1 / l; sn = hn - r + dn * r; }
        const su = cu + du * r, sv = cv + dv * r, fu = cu + tu * r * 0.785, fv = cv + tv * r * 0.785;
        const e = [fu + hu, hu - fu, fv + hv, hv - fv];
        this.v(x + N[0] * sn + U[0] * su + V[0] * sv, cy + N[1] * sn + U[1] * su + V[1] * sv, z + N[2] * sn + U[2] * su + V[2] * sv,
          N[0] * dn + U[0] * du + V[0] * dv, N[1] * dn + U[1] * du + V[1] * dv, N[2] * dn + U[2] * du + V[2] * dv,
          (sw ? fv : fu) + ou, (sw ? fu : fv) + ov, sw ? [e[2], e[3], e[0], e[1]] : e, lim, clip, k);
      }
      const n = A.length;
      for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = s0 + j * n + i; this.quad(a, a + 1, a + n + 1, a + n); }
    }
    return this;
  }
  // Box from corner to corner.
  span(x0, y0, z0, x1, y1, z1, o) { return this.box((x0 + x1) / 2, Math.min(y0, y1), (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), o); }
  // A beam of section w x d between two points.
  beam(a, b, w, d = w, o) { return this.along(a, b, L => this.box(0, 0, 0, w, L, d, { grain: true, ...o })); }
  rod(a, b, r, o) { return this.along(a, b, L => this.cyl(0, 0, 0, r, L, o)); }

  // Flat rectangle facing +Z, centred. uv: [u0, v0, u1, v1] for pictures.
  face(x, y, z, w, h, o) {
    const uv = o?.uv || [x - w / 2, y - h / 2, x + w / 2, y + h / 2], k = o?.k ?? 1, kb = o?.kb ?? k;
    const e = o?.edges, lim = o?.lim ?? 0.05, clip = o?.clip ? 1 : 0;
    const E = (i, j) => (e ? [i * w, (1 - i) * w, j * h, (1 - j) * h] : NONE);
    const a = this.v(x - w / 2, y - h / 2, z, 0, 0, 1, uv[0], uv[1], E(0, 0), lim, clip, kb), b = this.v(x + w / 2, y - h / 2, z, 0, 0, 1, uv[2], uv[1], E(1, 0), lim, clip, kb);
    const c = this.v(x + w / 2, y + h / 2, z, 0, 0, 1, uv[2], uv[3], E(1, 1), lim, clip, k), d = this.v(x - w / 2, y + h / 2, z, 0, 0, 1, uv[0], uv[3], E(0, 1), lim, clip, k);
    this.quad(a, b, c, d);
    if (o?.two) { const f = (px, py, u, w2) => this.v(px, py, z, 0, 0, -1, u, w2, NONE, lim, 0, k); this.quad(f(x + w / 2, y - h / 2, uv[0], uv[1]), f(x - w / 2, y - h / 2, uv[2], uv[1]), f(x - w / 2, y + h / 2, uv[2], uv[3]), f(x + w / 2, y + h / 2, uv[0], uv[3])); }
    return this;
  }
  // Flat rectangle facing up (or down with o.down), centred.
  flat(x, y, z, w, d, o) {
    const uv = o?.uv || [x - w / 2, -z - d / 2, x + w / 2, -z + d / 2], s = o?.down ? -1 : 1, k = o?.k ?? 1, lim = o?.lim ?? 0.05;
    if (o?.yaw) { this.push(x, y, z, o.yaw); this.flat(0, 0, 0, w, d, { ...o, yaw: 0 }); return this.pop(); }
    const f = (i, j) => this.v(x + (i - 0.5) * w, y, z + (0.5 - j) * d * s, 0, s, 0, i ? uv[2] : uv[0], j ? uv[3] : uv[1], NONE, lim, 0, k);
    this.quad(f(0, 0), f(1, 0), f(1, 1), f(0, 1));
    return this;
  }
  // Disc facing +Z (or up with o.up).
  disc(x, y, z, r, o) {
    const n = o?.seg || this.seg(24, 10), ry = o?.ry || r, up = o?.up, uv = o?.uv, k = o?.k ?? 1, a0 = o?.a0 || 0, a1 = o?.a1 ?? TAU, sg = o?.back ? -1 : 1;
    const P = (px, py, u, w) => (up ? this.v(x + px, y, z - py, 0, sg, 0, u, w, NONE, 0.01, 0, k) : this.v(x + px, y, z, 0, 0, sg, u, w, NONE, 0.01, 0, k));
    const T = (cx, cy) => (uv ? [uv[0] + (uv[2] - uv[0]) * (cx * 0.5 + 0.5), uv[1] + (uv[3] - uv[1]) * (cy * 0.5 + 0.5)] : [cx * r, cy * ry]);
    const c0 = P(0, 0, ...T(0, 0)), s0 = this.buf.k;
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, cx = Math.cos(a), cy = Math.sin(a); P(cx * r, cy * ry, ...T(cx, cy)); }
    for (let i = 0; i < n; i++) this.wt(c0, s0 + i, s0 + i + 1);
    return this;
  }

  // Cylinder standing on y. o: r2 (top radius), seg, open, inside, k.
  cyl(x, y, z, r, h, o) {
    const r2 = o?.r2 ?? r, n = o?.seg || this.seg(Math.min(40, 8 + Math.max(r, r2) * 80), r < 0.02 ? 4 : 6), k = o?.k ?? 1;
    const sl = (r - r2) / Math.max(h, 1e-5), nl = Math.hypot(1, sl), sg = o?.inside ? -1 : 1, circ = TAU * (r + r2) / 2, lim = Math.min(0.02, Math.max(r, r2) * 0.2);
    const s0 = this.buf.k;
    for (let j = 0; j < 2; j++) for (let i = 0; i <= n; i++) {
      const a = i / n * TAU, c = Math.cos(a), s = -Math.sin(a), rr = j ? r2 : r;
      this.v(x + c * rr, y + j * h, z + s * rr, c / nl * sg, sl / nl * sg, s / nl * sg, i / n * circ, j * h, [-Math.max(rr, 0.005), 0, j * h, (1 - j) * h], lim, 0, k);
    }
    for (let i = 0; i < n; i++) this.wq(s0 + i, s0 + i + 1, s0 + n + 2 + i, s0 + n + 1 + i);
    if (!o?.open) for (const [rr, yy, d] of [[r2, y + h, 1], [r, y, -1]]) {
      if (rr < 1e-5 || (d < 0 && o?.nobot)) continue;
      const c0 = this.v(x, yy, z, 0, d, 0, 0, 0, [rr, FAR, FAR, FAR], 0.005, 0, k), t0 = this.buf.k;
      for (let i = 0; i <= n; i++) { const a = i / n * TAU, px = Math.cos(a) * rr, pz = -Math.sin(a) * rr; this.v(x + px, yy, z + pz, 0, d, 0, px, pz, [0, FAR, FAR, FAR], 0.005, 0, k); }
      for (let i = 0; i < n; i++) this.wt(c0, t0 + i, t0 + i + 1);
    }
    return this;
  }
  // Turned profile [[r, y], ...] about the Y axis through (x, y, z), listed from the bottom up the outside.
  lathe(x, y, z, pts, o) {
    let rm = 0; for (const p of pts) rm = Math.max(rm, p[0]);
    const n = o?.seg || this.seg(Math.min(48, 12 + rm * 60), 6), arc = o?.arc ?? TAU, a0 = o?.a0 || 0, crease = Math.cos(o?.crease ?? 0.75), k = o?.k ?? 1, sz = o?.sz || 1;
    const S = [];
    for (let i = 0; i < pts.length - 1; i++) { const dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dx, dy) || 1e-6; S.push([dy / l, -dx / l, l]); }
    let v = 0; const circ = TAU * Math.max(rm, 0.01) * 0.8, lim = Math.min(0.015, rm * 0.1);
    for (let i = 0; i < S.length; i++) {
      const s = S[i]; if (s[2] < 1e-5) continue;
      const sm = j => { const t = S[j]; if (t && s[0] * t[0] + s[1] * t[1] > crease) { const a = s[0] + t[0], b = s[1] + t[1], l = Math.hypot(a, b); return [a / l, b / l, FAR]; } return [s[0], s[1], t ? 0 : FAR]; };
      const A = sm(i - 1), C = sm(i + 1), s0 = this.buf.k;
      for (const [p, N, vv, q] of [[pts[i], A, v, 0], [pts[i + 1], C, v + s[2], 1]]) for (let j = 0; j <= n; j++) {
        const a = a0 + j / n * arc, c = Math.cos(a), zz = -Math.sin(a);
        const kk = p[2] !== undefined ? k * p[2] : k;
        this.v(x + c * p[0], y + p[1], z + zz * p[0] * sz, c * N[0], N[1], zz * N[0] / sz, j / n * circ * arc / TAU, vv, [-Math.max(p[0], 0.01), 0, A[2] + q * s[2], C[2] + (1 - q) * s[2]], lim, 0, kk);
      }
      for (let j = 0; j < n; j++) this.wq(s0 + j, s0 + j + 1, s0 + n + 2 + j, s0 + n + 1 + j);
      v += s[2];
    }
    return this;
  }
  // Lathe facing +Z: profile heights run out of the wall.
  turn(x, y, z, pts, o) { this.push(x, y, z, 0, Math.PI / 2); this.lathe(0, 0, 0, pts, o); return this.pop(); }
  ball(x, y, z, r, o) {
    const n = o?.seg || this.seg(r < 0.05 ? 8 : r < 0.3 ? 14 : 24, 6), rows = Math.max(3, n >> 1), sy = o?.sy || 1, sz = o?.sz || 1, k = o?.k ?? 1, s0 = this.buf.k;
    const lo = o?.lo ?? -0.5, hi = o?.hi ?? 0.5;
    for (let j = 0; j <= rows; j++) {
      const t = (lo + (hi - lo) * j / rows) * Math.PI, ct = Math.cos(t), st = Math.sin(t);
      for (let i = 0; i <= n; i++) { const a = i / n * TAU, c = Math.cos(a) * ct, s = -Math.sin(a) * ct; this.v(x + c * r, y + st * r * sy, z + s * r * sz, c, st / sy, s / sz, i / n * TAU * r, j / rows * 3 * r, [-r, 0, FAR, FAR], r * 0.1, 0, k); }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const a = s0 + j * (n + 1) + i; this.wq(a, a + 1, a + n + 2, a + n + 1); }
    return this;
  }
  // Ring in the XY plane facing +Z; o.up lays it flat.
  ring(x, y, z, R, r, o) {
    if (o?.up) { this.push(x, y, z, 0, -Math.PI / 2); this.ring(0, 0, 0, R, r, { ...o, up: false }); return this.pop(); }
    const n = o?.seg || this.seg(Math.min(64, 16 + R * 50), 8), m = o?.m || (this.level < 2 || r < 0.01 ? 4 : 8), a0 = o?.a0 || 0, arc = o?.arc ?? TAU, sy = o?.sy || 1, s0 = this.buf.k, k = o?.k ?? 1;
    const cnt = Math.max(3, Math.round(n * arc / TAU));
    for (let i = 0; i <= cnt; i++) {
      const a = a0 + arc * i / cnt, c = Math.cos(a), s = Math.sin(a);
      for (let j = 0; j <= m; j++) { const b = j / m * TAU, cb = Math.cos(b), sb = Math.sin(b); this.v(x + c * (R + cb * r), y + s * (R * sy + cb * r), z + sb * r, c * cb, s * cb, sb, i / cnt * arc * R, j / m * TAU * r, [-r, 0, FAR, FAR], r * 0.1, 0, k); }
    }
    for (let i = 0; i < cnt; i++) for (let j = 0; j < m; j++) { const a = s0 + i * (m + 1) + j; this.wq(a, a + m + 1, a + m + 2, a + 1); }
    return this;
  }
  // Tube through points. o: hard (straight runs), r1 (end radius), seg, step, closed.
  tube(path, r, o) {
    if (path.length < 2) return this;
    let P;
    if (o?.hard || path.length === 2) P = path.map(p => new THREE.Vector3(...p));
    else {
      const cv = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)), !!o?.closed, 'centripetal');
      const n = o?.n || Math.max(path.length * 2, Math.ceil(cv.getLength() / ((o?.step || 0.08) / Math.max(0.5, this.segK))));
      P = cv.getSpacedPoints(Math.min(n, o?.max || 160));
    }
    const m = o?.seg || (r < 0.012 ? (this.level < 2 ? 3 : 5) : this.seg(10, 5)), r1 = o?.r1 ?? r, s0 = this.buf.k, k = o?.k ?? 1;
    const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), prev = new THREE.Vector3();
    let len = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      if (o?.hard && i > 0 && i < P.length - 1) T.subVectors(P[i], a).normalize().add(_v.subVectors(b, P[i]).normalize()).normalize(); else T.subVectors(b, a).normalize();
      if (i === 0) { N.set(Math.abs(T.y) < 0.9 ? 0 : 1, Math.abs(T.y) < 0.9 ? 1 : 0, 0); } else len += P[i].distanceTo(prev);
      N.addScaledVector(T, -N.dot(T)).normalize(); B.crossVectors(T, N); prev.copy(P[i]);
      const rr = r + (r1 - r) * i / (P.length - 1);
      for (let j = 0; j <= m; j++) { const t = j / m * TAU, c = Math.cos(t), s = Math.sin(t), nx = N.x * c + B.x * s, ny = N.y * c + B.y * s, nz = N.z * c + B.z * s; this.v(P[i].x + nx * rr, P[i].y + ny * rr, P[i].z + nz * rr, nx, ny, nz, j / m * TAU * r, len, [-rr, 0, FAR, FAR], rr * 0.1, 0, k); }
    }
    for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < m; j++) { const a = s0 + i * (m + 1) + j; this.wq(a, a + 1, a + m + 2, a + m + 1); }
    return this;
  }
  // Pipe with square elbows.
  pipe(path, r, o) {
    for (let i = 0; i < path.length - 1; i++) this.rod(path[i], path[i + 1], r, { open: true, seg: this.seg(10, 5) });
    if (this.level) for (let i = 1; i < path.length - 1; i++) this.ball(...path[i], r * 1.35, { seg: 8 });
    if (o?.flange && this.level) for (let i = 0; i < path.length - 1; i++) this.along(path[i], path[i + 1], L => { const n = Math.floor(L / o.flange); for (let j = 0; j <= n; j++) this.cyl(0, Math.min(L - 0.03, Math.max(0.02, j * L / Math.max(1, n))), 0, r * 1.4, r * 1.2, { seg: 8 }); });
    return this;
  }
  // A cable sagging between two points.
  cable(a, b, sag = 0.2, r = 0.008, n = 8) {
    const P = []; for (let i = 0; i <= n; i++) { const t = i / n; P.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); }
    return this.tube(P, r, { hard: true, seg: this.level < 2 ? 3 : 4 });
  }

  // Outline [[x, y], ...] in XY pushed along Z from z to z + d. o: holes, bev, uv (picture rect over the bounds), noback, k.
  extrude(pts, d, x = 0, y = 0, z = 0, o) {
    let outer = pts.map(p => [p[0], p[1]]);
    const area = p => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
    if (area(outer) < 0) outer.reverse();
    const holes = (o?.holes || []).map(h => { const q = h.map(p => [p[0], p[1]]); return area(q) > 0 ? q.reverse() : q; });
    const V2 = p => p.map(q => new THREE.Vector2(q[0], q[1]));
    const tris = THREE.ShapeUtils.triangulateShape(V2(outer), holes.map(V2)), all = outer.concat(...holes), k = o?.k ?? 1;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [px, py] of outer) { x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
    const uv = o?.uv, U = (px, py) => (uv ? [uv[0] + (uv[2] - uv[0]) * (px - x0) / (x1 - x0), uv[1] + (uv[3] - uv[1]) * (py - y0) / (y1 - y0)] : [px, py]);
    const lim = Math.min(0.01, d * 0.3);
    for (const [zz, sg] of [[z + d, 1], [z, -1]]) {
      if ((sg < 0 && o?.noback) || o?.nocap) continue;
      const s = this.buf.k;
      for (const [px, py] of all) this.v(x + px, y + py, zz, 0, 0, sg, ...U(px, py), NONE, lim, 0, k);
      for (const t of tris) this.wt(s + t[0], s + t[1], s + t[2]);
    }
    if (d > 0) for (const loop of [outer, ...holes]) {
      const n = loop.length, N = [], L = [];
      for (let i = 0; i < n; i++) { const p = loop[i], q = loop[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-6; L.push(l); N.push([(q[1] - p[1]) / l, -(q[0] - p[0]) / l]); }
      let u = 0; const cr = Math.cos(o?.crease ?? 0.7);
      for (let i = 0; i < n; i++) {
        const p = loop[i], q = loop[(i + 1) % n], c = N[i];
        const sm = m => { if (c[0] * m[0] + c[1] * m[1] > cr) { const a = c[0] + m[0], b = c[1] + m[1], l = Math.hypot(a, b); return [a / l, b / l]; } return c; };
        const A = sm(N[(i + n - 1) % n]), D = sm(N[(i + 1) % n]), l = L[i], ks = k * (o?.ks ?? 1);
        this.wq(this.v(x + p[0], y + p[1], z, A[0], A[1], 0, u, 0, [FAR, FAR, 0, d], lim, 0, ks), this.v(x + q[0], y + q[1], z, D[0], D[1], 0, u + l, 0, [FAR, FAR, 0, d], lim, 0, ks),
          this.v(x + q[0], y + q[1], z + d, D[0], D[1], 0, u + l, d, [FAR, FAR, d, 0], lim, 0, ks), this.v(x + p[0], y + p[1], z + d, A[0], A[1], 0, u, d, [FAR, FAR, d, 0], lim, 0, ks));
        u += l;
      }
    }
    return this;
  }
  // Outline in plan [[x, z], ...] raised from y by h.
  prism(pts, h, y = 0, o) { this.push(0, y, 0, 0, -Math.PI / 2); this.extrude(pts.map(p => [p[0], -p[1]]), h, 0, 0, 0, o?.holes ? { ...o, holes: o.holes.map(q => q.map(p => [p[0], -p[1]])) } : o); return this.pop(); }

  // Moulding: a profile [[out, up], ...] run along X from x0 to x1, standing out of the wall toward +Z.
  // List the profile from the bottom upward. o.caps closes the ends; o.miter slants the ends by 45 degrees.
  mould(prof, x0, x1, y = 0, z = 0, o) {
    if (x1 - x0 < 1e-3) return this;
    if (!this.level && prof.length > 4) { let mx = 0; for (const p of prof) mx = Math.max(mx, p[0]); prof = [[0, prof[0][1]], [mx, prof[0][1]], [mx, prof[prof.length - 1][1]], [0, prof[prof.length - 1][1]]]; }
    const S = [];
    for (let i = 0; i < prof.length - 1; i++) { const dx = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dx, dy) || 1e-6; S.push([dy / l, -dx / l, l]); }
    const m0 = o?.m0 || 0, m1 = o?.m1 || 0, ax = o?.ax || 0, k = o?.k ?? 1; let v = 0;
    for (let i = 0; i < S.length; i++) {
      const s = S[i]; if (s[2] < 1e-5) continue;
      const sm = j => { const t = S[j]; if (t && s[0] * t[0] + s[1] * t[1] > 0.75) { const a = s[0] + t[0], b = s[1] + t[1], l = Math.hypot(a, b); return [a / l, b / l, FAR]; } return [s[0], s[1], t ? 0 : FAR]; };
      const A = sm(i - 1), C = sm(i + 1), p = prof[i], q = prof[i + 1];
      // undersides sit in shade
      const sh = k * (s[1] < -0.5 ? 0.72 : 1);
      const V = (px, P, N, vv, e0, e1) => this.v(px, y + P[1], z + P[0], 0, N[1], N[0], px, vv, [FAR, FAR, e0, e1], 0.004, 0, sh);
      const L0 = P => x0 + (o?.sq0 ? 0 : m0 * P[ax]), L1 = P => x1 - (o?.sq1 ? 0 : m1 * P[ax]);
      this.wq(V(L0(p), p, A, v, A[2], C[2] + s[2]), V(L1(p), p, A, v, A[2], C[2] + s[2]), V(L1(q), q, C, v + s[2], A[2] + s[2], C[2]), V(L0(q), q, C, v + s[2], A[2] + s[2], C[2]));
      v += s[2];
    }
    if (o?.caps !== false && !m0 && !m1) {
      const poly = prof.map(p => new THREE.Vector2(p[0], p[1]));
      if (prof[0][0] > 0.001) poly.unshift(new THREE.Vector2(0, prof[0][1]));
      if (prof[prof.length - 1][0] > 0.001) poly.push(new THREE.Vector2(0, prof[prof.length - 1][1]));
      const T = THREE.ShapeUtils.triangulateShape(poly, []);
      for (const [px, sg] of [[x0, -1], [x1, 1]]) { const s = this.buf.k; for (const p of poly) this.v(px, y + p.y, z + p.x, sg, 0, 0, p.x, p.y, NONE, 0.004, 0, k); for (const t of T) this.wt(s + t[0], s + t[1], s + t[2]); }
    }
    return this;
  }
  // The same moulding run upward from y0 to y1; profile `up` runs toward -X.
  mouldV(prof, x, y0, y1, z = 0, o) { this.push(x, y0, z, 0, 0, Math.PI / 2); this.mould(prof, 0, y1 - y0, 0, 0, o); return this.pop(); }
  // A mitred frame around the rectangle centred at (x, y). Profile `up` runs outward from the opening.
  frame(prof, x, y, z, w, h, o) {
    const sides = [[0, -h / 2, Math.PI, w], [0, h / 2, 0, w], [w / 2, 0, -Math.PI / 2, h], [-w / 2, 0, Math.PI / 2, h]];
    sides.forEach(([dx, dy, rz, L], i) => { if (o?.open && i === 0) return; this.push(x + dx, y + dy, z, 0, 0, rz); this.mould(prof, -L / 2, L / 2, 0, 0, { m0: -1, m1: -1, ax: 1, k: o?.k, sq0: o?.open && i === 3, sq1: o?.open && i === 2 }); this.pop(); });
    return this;
  }

  // A grid surface: fn(u, v) -> [x, y, z, shade?]. o: uv [u0,v0,u1,v1], two (both sides), flip.
  grid(nu, nv, fn, o) {
    const P = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(fn(i / nu, j / nv));
    const at = (i, j) => P[Math.min(nv, Math.max(0, j)) * (nu + 1) + Math.min(nu, Math.max(0, i))];
    const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    let W = 0, H = 0; for (let i = 0; i < nu; i++) W += D(at(i, nv >> 1), at(i + 1, nv >> 1)); for (let j = 0; j < nv; j++) H += D(at(nu >> 1, j), at(nu >> 1, j + 1));
    const uv = o?.uv || [0, 0, W, H];
    for (const sg of o?.two ? [1, -1] : [o?.flip ? -1 : 1]) {
      const s0 = this.buf.k;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const p = at(i, j), a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1);
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = (Math.hypot(nx, ny, nz) || 1) * sg;
        this.v(p[0], p[1], p[2], nx / l, ny / l, nz / l, uv[0] + (uv[2] - uv[0]) * i / nu, uv[1] + (uv[3] - uv[1]) * j / nv, NONE, o?.lim ?? 0.006, 0, (p[3] ?? 1) * (o?.k ?? 1));
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = s0 + j * (nu + 1) + i; if (sg > 0) this.quad(a, a + 1, a + nu + 2, a + nu + 1); else this.quad(a, a + nu + 1, a + nu + 2, a + 1); }
    }
    return this;
  }
  // Hanging cloth from (x, y) upward, folds across its width.
  drape(x, y, z, w, h, o = {}) {
    const folds = o.folds || Math.max(3, Math.round(w / 0.16)), depth = o.depth ?? 0.05, ph = o.ph ?? this.r() * 6;
    const nu = Math.max(4, Math.round(folds * (this.level < 2 ? 3 : 5))), nv = o.nv || (this.level < 2 ? 2 : 5);
    return this.grid(nu, nv, (u, v) => {
      const a = u * folds * TAU + ph + Math.sin(v * 3 + ph) * 0.4, amp = depth * (0.7 + 0.5 * (1 - v)) * (0.8 + 0.3 * Math.sin(u * 7 + ph));
      const f = Math.sin(a), pinch = o.tie ? 1 - 0.55 * Math.exp(-(((v - o.tie) / 0.18) ** 2)) : 1, side = o.side || 0;
      const px = side ? x + side * w / 2 - side * (side > 0 ? 1 - u : u) * w * pinch : x + (u - 0.5) * w * pinch;
      const hem = o.hem ? o.hem(u) : 0;
      return [px, y + hem + (h - hem) * v, z + f * amp, 0.62 + 0.38 * (f * 0.5 + 0.5)];
    }, { two: o.two, uv: o.uv });
  }
  // A body of elliptical sections stacked up Y: [[y, rx, rz, cx?, cz?], ...]. o.sq squares the section off.
  loft(secs, o) {
    const n = o?.seg || this.seg(16, 8), e = o?.sq || 1, P = (v, k) => Math.sign(v) * Math.abs(v) ** e * k;
    return this.grid(n, secs.length - 1, (u, v) => { const [y, rx, rz, cx = 0, cz = 0, k = 1] = secs[Math.round(v * (secs.length - 1))], a = u * TAU; return [cx + P(Math.cos(a), rx), y, cz - P(Math.sin(a), rz), k]; }, o);
  }
  // Any three geometry.
  geo(g, o) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, s0 = this.buf.k, sc = o?.uvs || 1, k = o?.k ?? 1;
    if (!N) g.computeVertexNormals();
    const NN = g.attributes.normal;
    for (let i = 0; i < P.count; i++) this.v(P.getX(i), P.getY(i), P.getZ(i), NN.getX(i), NN.getY(i), NN.getZ(i), U ? U.getX(i) * sc : P.getX(i), U ? U.getY(i) * sc : P.getY(i), NONE, 0.005, 0, k);
    if (g.index) for (let i = 0; i < g.index.count; i += 3) this.tri(s0 + g.index.getX(i), s0 + g.index.getX(i + 1), s0 + g.index.getX(i + 2));
    else for (let i = 0; i < P.count; i += 3) this.tri(s0 + i, s0 + i + 1, s0 + i + 2);
    if (!o?.keep) g.dispose();
    return this;
  }

  // ---------------------------------------------------------------- output
  get tris() { let n = 0; for (const b of this.bufs.values()) n += b.i.length / 3; return n; }
  // o: shadow (false to skip casting), warp(p) to bend every vertex.
  build(parent = this.c.root, o = {}) {
    const g = new THREE.Group(), sh = (this.R.q?.shadows ?? 0) > 0;
    for (const b of this.bufs.values()) {
      if (!b.i.length) continue;
      if (o.warp) for (let i = 0; i < b.p.length; i += 3) o.warp(b.p, i);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      if (this.rich && !b.o.glow && !b.o.own) { geo.setAttribute('edge', new THREE.Float32BufferAttribute(b.e, 4)); geo.setAttribute('surf', new THREE.Float32BufferAttribute(b.s, 4)); }
      geo.setIndex(b.k > 65535 ? new THREE.Uint32BufferAttribute(b.i, 1) : new THREE.Uint16BufferAttribute(b.i, 1));
      geo.computeBoundingBox(); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, b.mat);
      m.castShadow = sh && o.shadow !== false && !b.o.glow && !b.mat.transparent && !b.mat.userData?.noShadow;
      m.receiveShadow = sh && !b.o.glow;
      m.userData.own = true; m.name = 'a1:' + (b.mat.name || '');
      if (b.mat.userData?.order) m.renderOrder = b.mat.userData.order;
      g.add(m);
    }
    this.bufs.clear(); this.buf = null;
    if (parent) parent.add(g);
    return g;
  }
}

// ---------------------------------------------------------------- outlines
export const circle = (r, n = 24, cx = 0, cy = 0, ry = r) => Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * TAU) * r, cy + Math.sin(i / n * TAU) * ry]);
export const arc = (cx, cy, r, a0, a1, n = 12, ry = r) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry]; });
export const rect = (w, h, cx = 0, cy = 0) => [[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]];
export function rrect(w, h, r, cx = 0, cy = 0, n = 4) {
  const a = w / 2 - r, b = h / 2 - r, q = Math.PI / 2;
  return [...arc(cx + a, cy - b, r, -q, 0, n), ...arc(cx + a, cy + b, r, 0, q, n), ...arc(cx - a, cy + b, r, q, 2 * q, n), ...arc(cx - a, cy - b, r, 2 * q, 3 * q, n)];
}
// Doorway with a round or pointed head, standing on y = 0.
export function archway(w, h, rise = w / 2, n = 12, cx = 0, y0 = 0) {
  return [[cx - w / 2, y0], [cx + w / 2, y0], ...arc(cx, y0 + h - rise, w / 2, 0, Math.PI, n, rise)];
}
export function gearOutline(R, teeth = 16, depth = 0.12) {
  const P = [];
  for (let i = 0; i < teeth; i++) for (const [f, r] of [[0, 1 - depth], [0.15, 1], [0.45, 1], [0.6, 1 - depth]]) { const a = (i + f) / teeth * TAU; P.push([Math.cos(a) * R * r, Math.sin(a) * R * r]); }
  return P;
}
// Smooths a polyline by corner cutting.
export function soften(P, n = 2, closed = true) {
  for (let k = 0; k < n; k++) {
    const Q = [], L = P.length;
    if (!closed) Q.push(P[0]);
    for (let i = 0; i < (closed ? L : L - 1); i++) { const a = P[i], b = P[(i + 1) % L]; Q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); }
    if (!closed) Q.push(P[L - 1]);
    P = Q;
  }
  return P;
}
// Rectangle with its corners cut off.
export const chamfer = (w, h, c, cx = 0, cy = 0) => { const a = w / 2, b = h / 2; return [[-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c]].map(p => [p[0] + cx, p[1] + cy]); };
