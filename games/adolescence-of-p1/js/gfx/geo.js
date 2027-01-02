// Static geometry builder. Collects triangles per material, bakes lamp light
// into vertices and emits one mesh per material.
// Each vertex of a surface also knows how far it is from the outer edges of its face (aEdge)
// and how the face curves (aForm), which lets parallax mapping cut true silhouettes.
import * as THREE from './three.js';
import { getMat } from './materials.js';
import { MATS, carved, shaped } from './surfaces.js';
import { findEdges, contactMap, bounceLights } from './bake.js';

const _c = new THREE.Color();
export const col = c => { if (Array.isArray(c)) return c; _c.set(c); return [_c.r, _c.g, _c.b]; };

class Buf {
  constructor(key, gain) { this.key = key; this.gain = gain; this.p = []; this.n = []; this.uv = []; this.c = []; this.m = []; this.i = []; this.nv = 0; this.e = []; this.f = []; this.shaped = shaped(key); }
}
export const FAR = 1000;
const NOEDGE = [FAR, FAR, FAR, FAR];

export class Geo {
  constructor(detail = 2) {
    this.bufs = new Map(); this.M = new THREE.Matrix4(); this.stack = []; this.N3 = new THREE.Matrix3();
    this.cur = null; this.color = [1, 1, 1]; this.mat = [0, 0.6, 0, 0]; this.size = 1; this.detail = detail;
    this.seg = detail === 0 ? 6 : detail === 1 ? 3 : 1.6; this.custom = {};
    this.faces = []; this.solids = []; this.edge = NOEDGE; this.form = [0, 0, 1, 0]; this.relief = 1; this.placed = [];
    this.set('concrete', '#808080');
  }
  buf(key, gain = 1) { let b = this.bufs.get(key); if (!b) this.bufs.set(key, b = new Buf(key, gain)); return b; }
  // set(material, colour, {e: emission, r: roughness, m: metal, w: extra})
  set(key, color = '#ffffff', o = {}) {
    const d = MATS[key];
    this.cur = this.buf(key, d?.n ? 2 : 1); this.size = o.size || d?.size || 1;
    this.color = col(color); this.mat = [o.e || 0, o.r ?? 0.6, o.m || 0, o.w || 0];
    this.swap = !!o.swap; this.relief = o.relief ?? 1; return this;
  }
  glow(color, e = 3, flick = 0) { return this.set('glow', color, { e, r: flick }); }
  // A bank of indicator lamps facing ry.
  lamps(x, y, z, w, h, cols, rows, ry = 0, { color = '#ffe2b0', e = 2.5, rate = 3, share = 0.45, seed = 0 } = {}) {
    this.set('lamps', color, { e, r: rate, m: share, w: seed || (x * 3.1 + z * 1.7 + y) % 50 });
    return this.panel(x, y, z, w, h, ry, [0, 0, cols, rows]);
  }
  plain(color, r = 0.6, m = 0, e = 0) { return this.set('plain', color, { r, m, e }); }
  chrome(color = '#d0d4d8', r = 0.15) { return this.plain(color, r, 1); }

  push(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) {
    this.stack.push(this.M.clone());
    const sc = Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s);
    this.M.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), sc));
    this.N3.getNormalMatrix(this.M); return this;
  }
  pop() { this.M = this.stack.pop(); this.N3.getNormalMatrix(this.M); return this; }

  v(x, y, z, nx, ny, nz, u, w, shade = 1) {
    const b = this.cur, e = this.M.elements, n = this.N3.elements;
    b.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    let X = n[0] * nx + n[3] * ny + n[6] * nz, Y = n[1] * nx + n[4] * ny + n[7] * nz, Z = n[2] * nx + n[5] * ny + n[8] * nz;
    const l = Math.hypot(X, Y, Z) || 1; b.n.push(X / l, Y / l, Z / l);
    b.uv.push(u, w);
    const g = b.gain * shade; b.c.push(this.color[0] * g, this.color[1] * g, this.color[2] * g);
    b.m.push(this.mat[0], this.mat[1], this.mat[2], this.mat[3]);
    if (b.shaped) { const E = this.edge, F = this.form; b.e.push(E[0], E[1], E[2], E[3]); b.f.push(F[0], F[1], F[2] * this.relief, F[3]); }
    return b.nv++;
  }
  tri(a, b, c) { this.cur.i.push(a, b, c); }
  world(x, y, z) { const e = this.M.elements; return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]; }

  // Quad from origin o along edges a and b (a x b = normal). uv in metres unless given.
  quad(o, a, b, { uv = null, seg = this.seg, ao = 0, shade = null, uo = 0, vo = 0, solid = null, inset = null, relief = 1 } = {}) {
    const la = Math.hypot(...a), lb = Math.hypot(...b); if (la < 1e-6 || lb < 1e-6) return this;
    let nx = a[1] * b[2] - a[2] * b[1], ny = a[2] * b[0] - a[0] * b[2], nz = a[0] * b[1] - a[1] * b[0]; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const na = uv ? 1 : Math.min(48, Math.max(1, Math.ceil(la / seg))), nb = uv ? 1 : Math.min(48, Math.max(1, Math.ceil(lb / seg)));
    const base = this.cur.nv, s = 1 / this.size;
    // world-anchored uvs keep neighbouring faces continuous
    const e = this.M.elements, wx = e[0] * o[0] + e[4] * o[1] + e[8] * o[2] + e[12], wy = e[1] * o[0] + e[5] * o[1] + e[9] * o[2] + e[13], wz = e[2] * o[0] + e[6] * o[1] + e[10] * o[2] + e[14];
    const du = (wx * a[0] + wy * a[1] + wz * a[2]) / la + uo, dv = (wx * b[0] + wy * b[1] + wz * b[2]) / lb + vo;
    const B = this.cur;
    if (!uv && !['glass', 'water', 'glow', 'add', 'cut', 'propCut', 'decal'].includes(B.key)) {
      const O = this.world(...o), A = this.world(o[0] + a[0], o[1] + a[1], o[2] + a[2]).map((v, i) => v - O[i]), C = this.world(o[0] + b[0], o[1] + b[1], o[2] + b[2]).map((v, i) => v - O[i]);
      this.faces.push({ o: O, a: A, b: C, buf: B.shaped ? B : null, base, na, nb, swap: this.swap, solid, inset, key: B.key });
    }
    if (relief !== 1) this.form = [0, 0, relief, 0];
    for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) {
      const s1 = i / na, t1 = j / nb;
      let u, w;
      if (uv) { u = uv[0] + (uv[2] - uv[0]) * s1; w = uv[3] + (uv[1] - uv[3]) * t1; }
      else { u = (du + s1 * la) * s; w = -(dv + t1 * lb) * s; if (this.swap) [u, w] = [w, u]; }
      let sh = 1;
      if (ao) sh = 1 - ao * Math.max(0, 1 - t1 * lb / 1.2);
      if (shade) sh *= shade(s1, t1);
      this.v(o[0] + a[0] * s1 + b[0] * t1, o[1] + a[1] * s1 + b[1] * t1, o[2] + a[2] * s1 + b[2] * t1, nx, ny, nz, u, w, sh);
    }
    for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const k = base + j * (na + 1) + i; this.tri(k, k + 1, k + na + 2); this.tri(k, k + na + 2, k + na + 1); }
    if (relief !== 1) this.form = [0, 0, 1, 0];
    return this;
  }
  // Axis-aligned box. skip: string of faces to omit (x X y Y z Z)
  box(x0, y0, z0, x1, y1, z1, skip = '', o = {}) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, B = this.cur;
    let solid = null;
    if (B.shaped && Math.min(w, h, d) > 0) {
      const O = this.world(x0, y0, z0), ax = [[w, 0, 0], [0, h, 0], [0, 0, d]].map(v => this.world(x0 + v[0], y0 + v[1], z0 + v[2]).map((c, i) => c - O[i]));
      solid = { o: O, ax, key: B.key }; this.solids.push(solid);
      const lo = Math.min(w, h, d), hi = Math.max(w, h, d), mid = w + h + d - lo - hi;
      const bev = o.bev ?? (this.detail && !carved(B.key) && lo >= 0.015 && mid >= 0.04 && hi < 40 ? Math.min(0.012, Math.max(0.003, lo * 0.12), lo * 0.25) : 0);
      if (bev > 0) return this.chamfer(x0, y0, z0, [w, h, d], bev, skip, solid, o);
    }
    const q = { ...((Math.max(w, h, d) < this.seg * 1.5 && !o.ao) ? { ...o, seg: 1e9 } : o), solid, relief: Math.min(1, Math.min(w, h, d) * 0.3 / Math.max(MATS[B.key]?.d || 0, 1e-4)) }, f = { ...q, ao: 0 };
    if (!skip.includes('Z')) this.quad([x0, y0, z1], [w, 0, 0], [0, h, 0], q);
    if (!skip.includes('z')) this.quad([x1, y0, z0], [-w, 0, 0], [0, h, 0], q);
    if (!skip.includes('X')) this.quad([x1, y0, z1], [0, 0, -d], [0, h, 0], q);
    if (!skip.includes('x')) this.quad([x0, y0, z0], [0, 0, d], [0, h, 0], q);
    if (!skip.includes('Y')) this.quad([x0, y1, z1], [w, 0, 0], [0, 0, -d], f);
    if (!skip.includes('y')) this.quad([x0, y0, z0], [w, 0, 0], [0, 0, d], f);
    return this;
  }
  // A box whose outer edges are cut back by `c`, with normals rolling over the cut.
  chamfer(x0, y0, z0, S, c, skip, solid, o) {
    const O = [x0, y0, z0], has = (ax, s) => !skip.includes(s > 0 ? 'XYZ'[ax] : 'xyz'[ax]);
    const cut = (ax, s) => (has(ax, s) ? c : 0), at = (ax, s, k) => O[ax] + (s > 0 ? S[ax] - k : k);
    const seg = Math.max(...S) < this.seg * 1.5 && !o.ao ? 1e9 : o.seg || this.seg;
    // faces as (axis, sign, a axis, a sign, b axis, b sign), matching box()
    for (const [ax, s, A, sa, Bx, sb] of [[2, 1, 0, 1, 1, 1], [2, -1, 0, -1, 1, 1], [0, 1, 2, -1, 1, 1], [0, -1, 2, 1, 1, 1], [1, 1, 0, 1, 2, -1], [1, -1, 0, 1, 2, 1]]) {
      if (!has(ax, s)) continue;
      const i0 = cut(A, -sa), i1 = cut(A, sa), j0 = cut(Bx, -sb), j1 = cut(Bx, sb), p = [0, 0, 0], a = [0, 0, 0], b = [0, 0, 0];
      p[ax] = at(ax, s, 0); p[A] = at(A, -sa, i0); p[Bx] = at(Bx, -sb, j0); a[A] = sa * (S[A] - i0 - i1); b[Bx] = sb * (S[Bx] - j0 - j1);
      this.quad(p, a, b, { seg, ao: ax === 1 ? 0 : o.ao || 0, solid, inset: [i0, i1, j0, j1] });
    }
    const keep = this.edge, sc = 1 / this.size; this.edge = [0, FAR, 0, FAR];
    const vert = (p, n) => this.v(p[0], p[1], p[2], n[0], n[1], n[2], (p[0] + p[2]) * sc, -(p[1] + p[2] * 0.5) * sc);
    const face = ids => { // wind to face outward
      const P = this.cur.p, N = this.cur.n, g = (i, k) => P[ids[i] * 3 + k], u = [0, 1, 2].map(k => g(1, k) - g(0, k)), v = [0, 1, 2].map(k => g(2, k) - g(0, k));
      const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      let dt = 0; for (const i of ids) for (let k = 0; k < 3; k++) dt += cr[k] * N[i * 3 + k];
      const q = dt < 0 ? [...ids].reverse() : ids; this.tri(q[0], q[1], q[2]); if (q[3] !== undefined) this.tri(q[0], q[2], q[3]);
    };
    const unit = (ax, s) => { const n = [0, 0, 0]; n[ax] = s; return n; };
    for (let L = 0; L < 3; L++) {
      const A = (L + 1) % 3, Bx = (L + 2) % 3;
      for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
        if (!has(A, sa) || !has(Bx, sb)) continue;
        const pt = (sl, ka, kb) => { const p = [0, 0, 0]; p[L] = at(L, sl, cut(L, sl)); p[A] = at(A, sa, ka); p[Bx] = at(Bx, sb, kb); return p; };
        face([vert(pt(-1, 0, c), unit(A, sa)), vert(pt(1, 0, c), unit(A, sa)), vert(pt(1, c, 0), unit(Bx, sb)), vert(pt(-1, c, 0), unit(Bx, sb))]);
      }
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const sg = [sx, sy, sz]; if (!sg.every((s, i) => has(i, s))) continue;
      face([0, 1, 2].map(ax => vert([0, 1, 2].map(i => at(i, sg[i], i === ax ? 0 : c)), unit(ax, sg[ax]))));
    }
    this.edge = keep; return this;
  }
  // centred box sitting on y
  cbox(x, y, z, w, h, d, skip = 'y') { return this.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, skip); }
  // inside of a room
  room(x0, y0, z0, x1, y1, z1, skip = 'yY', o = { ao: 0.35 }) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    if (!skip.includes('z')) this.quad([x0, y0, z0], [w, 0, 0], [0, h, 0], o);
    if (!skip.includes('Z')) this.quad([x1, y0, z1], [-w, 0, 0], [0, h, 0], o);
    if (!skip.includes('x')) this.quad([x0, y0, z1], [0, 0, -d], [0, h, 0], o);
    if (!skip.includes('X')) this.quad([x1, y0, z0], [0, 0, d], [0, h, 0], o);
    if (!skip.includes('y')) this.quad([x0, y0, z1], [w, 0, 0], [0, 0, -d], {});
    if (!skip.includes('Y')) this.quad([x0, y1, z0], [w, 0, 0], [0, 0, d], {});
    return this;
  }
  floor(x0, z0, x1, z1, y = 0, o = {}) { return this.quad([x0, y, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], o); }
  ceil(x0, z0, x1, z1, y, o = {}) { return this.quad([x0, y, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], o); }
  // vertical panel centred at x,y,z facing ry (0 faces +z)
  panel(x, y, z, w, h, ry = 0, uv = null, o = {}) {
    const cx = Math.cos(ry), cz = -Math.sin(ry);
    return this.quad([x - cx * w / 2, y - h / 2, z - cz * w / 2], [cx * w, 0, cz * w], [0, h, 0], { uv, ...o });
  }
  // lathe around y. prof: [[r, y], ...] bottom to top
  lathe(x, y, z, prof, n = 16, { inside = false, a0 = 0, a1 = Math.PI * 2, uvs = 1 } = {}) {
    if (this.detail === 0) n = Math.max(6, n >> 1);
    const base = this.cur.nv, m = prof.length, s = uvs / this.size; let acc = 0;
    const R = Math.max(...prof.map(p => p[0]));
    let total = 0; for (let j = 1; j < m; j++) total += Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]);
    const dep = MATS[this.cur.key]?.d || 0.01, ends = this.ends || [0, 0];
    for (let j = 0; j < m; j++) {
      const [r, h] = prof[j], p0 = prof[Math.max(0, j - 1)], p1 = prof[Math.min(m - 1, j + 1)];
      if (j) acc += Math.hypot(r - prof[j - 1][0], h - prof[j - 1][1]);
      let dr = p1[0] - p0[0], dh = p1[1] - p0[1]; const l = Math.hypot(dr, dh) || 1; let nr = dh / l, ny = -dr / l; if (inside) { nr = -nr; ny = -ny; }
      if (!inside && n >= 8) {
        // bend around the axis and along the profile
        let kv = 0;
        if (j > 0 && j < m - 1) { const t1 = Math.atan2(h - p0[1], r - p0[0]), t2 = Math.atan2(p1[1] - h, p1[0] - r); kv = Math.max(0, (t2 - t1) / Math.max(1e-3, (Math.hypot(r - p0[0], h - p0[1]) + Math.hypot(p1[0] - r, p1[1] - h)) / 2)); }
        else if (this.round) kv = 1 / R;
        this.form = [Math.abs(nr) / Math.max(r, 0.02), kv, Math.min(1, r * 0.25 / dep), 0];
        this.edge = [FAR, FAR, ends[1] ? total - acc : FAR, ends[0] ? acc : FAR];
      } else this.form = [0, 0, 0.5, 0];
      for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, c = Math.cos(a), sn = Math.sin(a); this.v(x + c * r, y + h, z + sn * r, c * nr, ny, sn * nr, a * R * s, -acc * s); }
    }
    this.form = [0, 0, 1, 0]; this.edge = NOEDGE;
    for (let j = 0; j < m - 1; j++) for (let i = 0; i < n; i++) {
      const k = base + j * (n + 1) + i;
      if (inside) { this.tri(k, k + 1, k + n + 2); this.tri(k, k + n + 2, k + n + 1); } else { this.tri(k, k + n + 1, k + n + 2); this.tri(k, k + n + 2, k + 1); }
    }
    return this;
  }
  cyl(x, y, z, r, h, n = 12, r2 = r, caps = true) {
    this.ends = [caps === 2 ? 1 : 0, caps && r2 > 0 ? 1 : 0];
    this.lathe(x, y, z, [[r, 0], [r2, h]], n); this.ends = null;
    if (caps) { if (r2 > 0) this.disc(x, y + h, z, r2, n, 1, h); if (r > 0 && caps === 2) this.disc(x, y, z, r, n, -1, h); }
    return this;
  }
  // `cap` is the height of the cylinder this disc closes.
  disc(x, y, z, r, n = 16, up = 1, cap = 0) {
    const s = 1 / this.size;
    if (cap) { this.form = [0, 0, Math.min(1, Math.min(cap, r) * 0.3 / (MATS[this.cur.key]?.d || 0.01)), r]; this.edge = [0, 0, 0, 0]; }
    const c = this.v(x, y, z, 0, up, 0, x * s, z * s);
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (cap) this.edge = [px - x, pz - z, 0, 0]; this.v(px, y, pz, 0, up, 0, px * s, pz * s); }
    this.form = [0, 0, 1, 0]; this.edge = NOEDGE;
    for (let i = 0; i < n; i++) up > 0 ? this.tri(c, c + 2 + i, c + 1 + i) : this.tri(c, c + 1 + i, c + 2 + i);
    return this;
  }
  sphere(x, y, z, r, n = 12, sy = 1) {
    const prof = []; for (let j = 0; j <= n / 2; j++) { const a = -Math.PI / 2 + j / (n / 2) * Math.PI; prof.push([Math.max(0.0001, Math.cos(a) * r), Math.sin(a) * r * sy]); }
    this.round = true; this.lathe(x, y, z, prof, n); this.round = false; return this;
  }
  // tube along points
  tube(pts, r, n = 6, r2 = r) {
    if (this.detail === 0) n = Math.max(3, n >> 1);
    const base = this.cur.nv, P = pts.map(p => new THREE.Vector3(...p)); let acc = 0, side = null;
    for (let j = 0; j < P.length; j++) {
      const t = new THREE.Vector3().subVectors(P[Math.min(P.length - 1, j + 1)], P[Math.max(0, j - 1)]).normalize();
      if (j) acc += P[j].distanceTo(P[j - 1]);
      if (!side) side = new THREE.Vector3(0, 1, 0).cross(t); if (side.lengthSq() < 1e-4) side.set(1, 0, 0).cross(t);
      side.addScaledVector(t, -side.dot(t)).normalize(); const up = new THREE.Vector3().crossVectors(t, side);
      const rr = r + (r2 - r) * j / (P.length - 1);
      this.form = [1 / Math.max(rr, 0.02), 0, Math.min(1, rr * 0.25 / (MATS[this.cur.key]?.d || 0.01)), 0];
      for (let i = 0; i <= n; i++) {
        const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), nx = side.x * c + up.x * s, ny = side.y * c + up.y * s, nz = side.z * c + up.z * s;
        this.v(P[j].x + nx * rr, P[j].y + ny * rr, P[j].z + nz * rr, nx, ny, nz, i / n * Math.max(1, Math.round(r * 6.283 / this.size)) * (r > 0.08 ? 1 : 0.25), acc / this.size);
      }
    }
    this.form = [0, 0, 1, 0];
    for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < n; i++) { const k = base + j * (n + 1) + i; this.tri(k, k + 1, k + n + 2); this.tri(k, k + n + 2, k + n + 1); }
    return this;
  }
  rod(a, b, r, n = 6) { return this.tube([a, b], r, n); }
  cable(a, b, sag, r = 0.015, n = 10) {
    const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); }
    return this.tube(pts, r, 4);
  }
  // heightfield grid
  grid(x0, z0, x1, z1, nx, nz, fn, shadeFn) {
    const base = this.cur.nv, s = 1 / this.size, dx = (x1 - x0) / nx, dz = (z1 - z0) / nz;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + i * dx, z = z0 + j * dz, y = fn(x, z), e = Math.max(dx, 0.2);
      this.v(x, y, z, fn(x - e, z) - fn(x + e, z), 2 * e, fn(x, z - e) - fn(x, z + e), x * s, z * s, shadeFn ? shadeFn(x, y, z) : 1);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = base + j * (nx + 1) + i; this.tri(k, k + nx + 1, k + nx + 2); this.tri(k, k + nx + 2, k + 1); }
    return this;
  }
  // arbitrary parametric surface fn(u,v)->[x,y,z]
  surf(nu, nv, fn, { su = 1, sv = 1, flip = false, shade } = {}) {
    const base = this.cur.nv, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), e = 0.01;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = fn(u, v);
      A.fromArray(fn(Math.min(1, u + e), v)).sub(C.fromArray(fn(Math.max(0, u - e), v)));
      B.fromArray(fn(u, Math.min(1, v + e))).sub(C.fromArray(fn(u, Math.max(0, v - e))));
      A.cross(B).normalize(); if (flip) A.negate();
      this.v(p[0], p[1], p[2], A.x, A.y, A.z, u * su / this.size, -v * sv / this.size, shade ? shade(u, v) : 1);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = base + j * (nu + 1) + i; if (flip) { this.tri(k, k + nu + 1, k + nu + 2); this.tri(k, k + nu + 2, k + 1); } else { this.tri(k, k + 1, k + nu + 2); this.tri(k, k + nu + 2, k + nu + 1); } }
    return this;
  }
  // extruded polygon in xz, from y0 to y1
  prism(pts, y0, y1, top = true) {
    let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const P = area > 0 ? pts : [...pts].reverse();
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; this.quad([b[0], y0, b[1]], [a[0] - b[0], 0, a[1] - b[1]], [0, y1 - y0, 0]); }
    if (top) {
      const tris = THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(p[0], p[1])), []), base = this.cur.nv;
      for (const p of P) this.v(p[0], y1, p[1], 0, 1, 0, p[0] / this.size, p[1] / this.size);
      for (const t of tris) { const [a, b, c] = t.map(i => P[i]); const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); cr > 0 ? this.tri(base + t[0], base + t[2], base + t[1]) : this.tri(base + t[0], base + t[1], base + t[2]); }
    }
    return this;
  }
  // stamp a decoded model {key, P, N, UV, M, idx}
  model(md, x, y, z, ry = 0, s = 1, o = {}) {
    if (!md) return this;
    const keep = [this.cur, this.color, this.mat];
    this.push(x, y, z, ry, s, o.rx || 0, o.rz || 0);
    const tint = col(o.tint || '#ffffff'), sc = Array.isArray(s) ? s[1] : s, seed = ((x * 12.9898 + z * 78.233) % 1 + 1) % 1;
    if (md.lo) { // remember where things stand, for dressing and contact shade
      const A = [1e9, 1e9, 1e9], Z = [-1e9, -1e9, -1e9];
      for (let i = 0; i < 8; i++) { const p = this.world(i & 1 ? md.hi[0] : md.lo[0], i & 2 ? md.hi[1] : md.lo[1], i & 4 ? md.hi[2] : md.lo[2]); for (let k = 0; k < 3; k++) { A[k] = Math.min(A[k], p[k]); Z[k] = Math.max(Z[k], p[k]); } }
      this.placed.push({ name: md.name, lo: A, hi: Z });
    }
    for (const part of md.parts) {
      this.cur = this.buf(part.key); const b = this.cur, base = b.nv, { P, N, UV, C, M, F, idx } = part;
      for (let i = 0, n = P.length / 3; i < n; i++) {
        this.color = C ? [C[i * 3] * tint[0], C[i * 3 + 1] * tint[1], C[i * 3 + 2] * tint[2]] : tint;
        this.mat = [M ? M[i * 4] * (o.e ?? 1) : (o.e || 0), M ? M[i * 4 + 1] : 0.6, M ? M[i * 4 + 2] : 0, M ? M[i * 4 + 3] : 0];
        if (F) { for (let k = 0; k < 4; k++) b.e.push(F[i * 4 + k] * sc); this.v(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], P[i * 3 + 1] * sc + Math.max(0, y), seed); }
        else this.v(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], UV ? UV[i * 2] : 0, UV ? UV[i * 2 + 1] : 0);
      }
      for (let i = 0; i < idx.length; i++) b.i.push(base + idx[i]);
    }
    this.pop(); [this.cur, this.color, this.mat] = keep; return this;
  }

  // lamps: [{x,y,z,c:[r,g,b],i,r, dir?, cone?, box?}]
  // Returns baked light per vertex, and the direction most of it comes from.
  bake(lamps, amb = 0, bounce = []) {
    const out = new Map(); out.dir = new Map();
    for (const b of this.bufs.values()) {
      const L = new Float32Array(b.nv * 3), K = new Int8Array(b.nv * 3);
      if (b.key !== 'glow' && b.key !== 'lamps') for (let i = 0; i < b.nv; i++) {
        const x = b.p[i * 3], y = b.p[i * 3 + 1], z = b.p[i * 3 + 2], nx = b.n[i * 3], ny = b.n[i * 3 + 1], nz = b.n[i * 3 + 2];
        let r = 0, g = 0, bl = 0, X = 0, Y = 0, Z = 0, W = 0;
        for (const l of lamps) {
          const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz, R2 = l.r * l.r;
          if (d2 > R2) continue;
          if (l.box && (x < l.box[0] || z < l.box[1] || x > l.box[2] || z > l.box[3])) continue;
          const d = Math.sqrt(d2) + 1e-3; let w = 1 - d2 / R2; w *= w;
          let k = Math.max(0, (dx * nx + dy * ny + dz * nz) / d * 0.8 + 0.2);
          if (l.dir) { const c = -(dx * l.dir[0] + dy * l.dir[1] + dz * l.dir[2]) / d; k *= Math.min(1, Math.max(0, (c - l.cone) / 0.25)); }
          k *= l.i * w / (1 + d2 * (l.f ?? 0.35));
          r += l.c[0] * k; g += l.c[1] * k; bl += l.c[2] * k;
          X += dx / d * k; Y += dy / d * k; Z += dz / d * k; W += k;
        }
        if (W > 1e-4) { K[i * 3] = X / W * 127; K[i * 3 + 1] = Y / W * 127; K[i * 3 + 2] = Z / W * 127; }
        for (const l of bounce) {
          const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz, R2 = l.r * l.r;
          if (d2 > R2) continue;
          const d = Math.sqrt(d2) + 1e-3, w = 1 - d2 / R2;
          const k = Math.max(0, (dx * nx + dy * ny + dz * nz) / d * 0.6 + 0.4) * Math.max(0.15, -(dx * l.n[0] + dy * l.n[1] + dz * l.n[2]) / d * 0.7 + 0.3) * w * w / (1 + d2 * 0.25);
          r += l.c[0] * k; g += l.c[1] * k; bl += l.c[2] * k;
        }
        L[i * 3] = r + amb; L[i * 3 + 1] = g + amb; L[i * 3 + 2] = bl + amb;
      }
      out.set(b.key, L); out.dir.set(b.key, K);
    }
    return out;
  }

  // `contact`: [x0, z0, x1, z1] of floor to shade where things stand on it. `sun`: {dir, c} for bounced daylight.
  async build(lamps = [], { shadow = true, contact = null, bounce = 0, sun = null } = {}) {
    if (this.detail) findEdges(this.faces, this.solids);
    const virt = bounce ? bounceLights(this.bufs, lamps, sun, bounce, this.detail) : [];
    const baked = this.bake(lamps, 0, virt), group = new THREE.Group();
    group.userData.bounce = virt;
    if (contact) group.userData.contact = contactMap(this.bufs, contact, this.detail ? 0.08 : 0.2);
    const keys = [...this.bufs.keys()].filter(k => this.bufs.get(k).nv);
    const mats = await Promise.all(keys.map(k => this.custom[k] || getMat(k)));
    keys.forEach((k, j) => {
      const b = this.bufs.get(k), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      g.setAttribute('aMat', new THREE.Float32BufferAttribute(b.m, 4));
      g.setAttribute('aBake', new THREE.BufferAttribute(baked.get(k), 3));
      if (this.detail) {
        g.setAttribute('aKey', new THREE.BufferAttribute(baked.dir.get(k), 3, true));
        if (b.e.length) g.setAttribute('aEdge', new THREE.Float32BufferAttribute(b.e, 4));
        if (b.f.length) g.setAttribute('aForm', new THREE.Float32BufferAttribute(b.f, 4));
      }
      g.setIndex(b.nv > 65535 ? new THREE.Uint32BufferAttribute(b.i, 1) : new THREE.Uint16BufferAttribute(b.i, 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new THREE.Mesh(g, mats[j]); m.name = k;
      const mode = MATS[k]?.mode;
      m.receiveShadow = shadow && k !== 'glow'; m.castShadow = shadow && !['glow', 'lamps', 'glass', 'water', 'win'].includes(k) && !mats[j].transparent;
      if (['wet', 'floor', 'water', 'sand', 'mirror'].includes(mode) || k === 'decal') m.userData.floor = true;
      if (k === 'decal') m.renderOrder = 2;
      m.matrixAutoUpdate = false; m.updateMatrix();
      group.add(m);
    });
    return group;
  }
}

export const lamp = (x, y, z, c, i = 4, r = 8, o = {}) => ({ x, y, z, c: col(c), i, r, ...o });
