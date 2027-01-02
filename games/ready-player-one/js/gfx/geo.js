// Small static-geometry builder: accumulates transformed primitives into one buffer per material.
import * as THREE from 'three';

const NONE = [false, false, false, false], FAR = 1e4, OPEN = [FAR, FAR, FAR, FAR], PLAIN = [1, 0, 0, 10];
const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _w = new THREE.Vector3();

export class Geo {
  constructor(uvScale = 0.25) { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.k = uvScale; this.stack = [new THREE.Matrix4()]; this.col = [1, 1, 1]; this.ao = null; this.e = null; }
  /** Also record what relief shading needs: distance to each exposed edge, thickness, curvature and height above the foot. */
  relief(solids, o = {}) { this.e = []; this.s = []; this.solids = solids; this.faces = []; this.bevel = o.bevel || 0; this.budget = o.budget || { n: 1500 }; this.ground = o.ground || null; this.foot = null; this.ed = OPEN; this.sl = PLAIN; return this; }
  get M() { return this.stack[this.stack.length - 1]; }
  get count() { return this.p.length / 3; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), typeof s === 'number' ? _s.set(s, s, s) : _s.set(...s));
    this.stack.push(this.M.clone().multiply(_m)); return this;
  }
  pop() { this.stack.pop(); return this; }
  color(r, g = r, b = r) { this.col = [r, g, b]; return this; }
  vert(x, y, z, nx, ny, nz, u, v, shade = 1) {
    _v.set(x, y, z).applyMatrix4(this.M); this.p.push(_v.x, _v.y, _v.z); if (this.e) _w.copy(_v);
    let a = shade; if (this.ao) a *= this.ao(_v.x, _v.y, _v.z);
    _n.getNormalMatrix(this.M); _v.set(nx, ny, nz).applyMatrix3(_n).normalize(); this.n.push(_v.x, _v.y, _v.z);
    this.uv.push(u, v); this.c.push(this.col[0] * a, this.col[1] * a, this.col[2] * a);
    if (this.e) { this.e.push(this.ed[0], this.ed[1], this.ed[2], this.ed[3]); this.s.push(this.sl[0], this.sl[1], this.sl[2], this.foot === null ? this.sl[3] : _w.y - this.foot); }
    return this.count - 1;
  }
  /** Quad a-b-c-d counter-clockwise seen from the front. uv in metres. */
  quad(a, b, c, d, uv, sh) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const w = Math.hypot(ux, uy, uz), h = Math.hypot(vx, vy, vz), k = this.k;
    const o = uv || [0, 0, w * k, h * k];
    const s = sh || [1, 1, 1, 1];
    const i = this.count, E = this.face;
    if (E) {
      const sc = this.scale(), W = w * sc, H = h * sc, fu = o[2] < o[0], fv = o[3] < o[1];
      const at = (pu, pv) => { const l = pu * W, r = W - l, d0 = pv * H, d1 = H - d0; this.ed = [fu ? r : l, fu ? l : r, fv ? d1 : d0, fv ? d0 : d1]; };
      this.sl = [E.t * sc, 0, 0, 10];
      if (!E.tiny) this.faces.push({ i, fu, fv, cut: E.cut, solid: E.solid, n: new THREE.Vector3(nx, ny, nz).transformDirection(this.M),
        c: [a, b, c, d].map(p => new THREE.Vector3(...p).applyMatrix4(this.M)) });
      at(0, 0); this.vert(...a, nx, ny, nz, o[0], o[1], s[0]);
      at(1, 0); this.vert(...b, nx, ny, nz, o[2], o[1], s[1]); at(1, 1); this.vert(...c, nx, ny, nz, o[2], o[3], s[2]); at(0, 1); this.vert(...d, nx, ny, nz, o[0], o[3], s[3]);
      if (E.tiny) for (let e = 0; e < 4; e++) if (!E.cut[e]) for (let j = 0; j < 4; j++) this.e[(i + j) * 4 + (e < 2 ? (fu ? 1 - e : e) : (fv ? 5 - e : e))] += FAR;
      this.ed = OPEN; this.sl = PLAIN;
    } else {
      this.vert(...a, nx, ny, nz, o[0], o[1], s[0]);
      this.vert(...b, nx, ny, nz, o[2], o[1], s[1]); this.vert(...c, nx, ny, nz, o[2], o[3], s[2]); this.vert(...d, nx, ny, nz, o[0], o[3], s[3]);
    }
    this.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
    return this;
  }
  scale() { const m = this.M.elements; return Math.hypot(m[0], m[1], m[2]); }
  /** Box centred on x,z with its base at y. */
  box(x, y, z, w, h, d, o = {}) {
    const a = w / 2, b = d / 2, k = this.k, X0 = x - a, X1 = x + a, Y0 = y, Y1 = y + h, Z0 = z - b, Z1 = z + b;
    const off = o.off ?? ((x * 0.37 + z * 0.71 + y * 0.13) % 1);
    const lo = o.lo ?? 1, sh = [lo, lo, 1, 1];
    const U = (s, t) => [off, off, off + s * k, off + t * k];
    const skip = o.skip || '';
    let solid = null;
    const tiny = !!o.sharp || Math.max(w, h, d) < 0.6 || Math.min(w, h, d) < 0.07;
    if (this.solids && !tiny) solid = this.solids.add(this.M, x, y + h / 2, z, a, h / 2, b);
    if (!this.e) {
      if (!skip.includes('f')) this.quad([X0, Y0, Z1], [X1, Y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1], U(w, h), sh);
      if (!skip.includes('b')) this.quad([X1, Y0, Z0], [X0, Y0, Z0], [X0, Y1, Z0], [X1, Y1, Z0], U(w, h), sh);
      if (!skip.includes('r')) this.quad([X1, Y0, Z1], [X1, Y0, Z0], [X1, Y1, Z0], [X1, Y1, Z1], U(d, h), sh);
      if (!skip.includes('l')) this.quad([X0, Y0, Z0], [X0, Y0, Z1], [X0, Y1, Z1], [X0, Y1, Z0], U(d, h), sh);
      if (!skip.includes('t')) this.quad([X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0], U(w, d));
      if (o.bottom) this.quad([X0, Y0, Z0], [X1, Y0, Z0], [X1, Y0, Z1], [X0, Y0, Z1], U(w, d), [0.6, 0.6, 0.6, 0.6]);
      return this;
    }
    const keep = this.foot; if (keep === null && !o.bottom) this.foot = this.footAt(x, y, z);
    const thin = Math.min(w, h, d), big = Math.max(w, h, d);
    const sc = this.scale();
    if (this.bevel && !skip && !o.sharp && thin * sc > 0.035 && big * sc > 0.6 && big * sc < 90 && this.budget.n-- > 0) this.chamfer(x, y, z, w, h, d, Math.min(Math.max(this.bevel, Math.min(big, 20) * 0.002) / sc, thin * 0.2), off, lo, o.bottom, solid);
    else {
      // cut: which of left, right, bottom, top are exposed edges
      const side = (l, r) => [!skip.includes(l), !skip.includes(r), !!o.bottom, !skip.includes('t')];
      const F = (t, cut) => { this.face = { t, cut: o.sharp ? NONE : cut, solid, tiny }; };
      if (!skip.includes('f')) { F(d, side('l', 'r')); this.quad([X0, Y0, Z1], [X1, Y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1], U(w, h), sh); }
      if (!skip.includes('b')) { F(d, side('r', 'l')); this.quad([X1, Y0, Z0], [X0, Y0, Z0], [X0, Y1, Z0], [X1, Y1, Z0], U(w, h), sh); }
      if (!skip.includes('r')) { F(w, side('f', 'b')); this.quad([X1, Y0, Z1], [X1, Y0, Z0], [X1, Y1, Z0], [X1, Y1, Z1], U(d, h), sh); }
      if (!skip.includes('l')) { F(w, side('b', 'f')); this.quad([X0, Y0, Z0], [X0, Y0, Z1], [X0, Y1, Z1], [X0, Y1, Z0], U(d, h), sh); }
      if (!skip.includes('t')) { F(h, ['l', 'r', 'f', 'b'].map(q => !skip.includes(q))); this.quad([X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0], U(w, d)); }
      if (o.bottom) { F(h, ['l', 'r', 'b', 'f'].map(q => !skip.includes(q))); this.quad([X0, Y0, Z0], [X1, Y0, Z0], [X1, Y0, Z1], [X0, Y0, Z1], U(w, d), [0.6, 0.6, 0.6, 0.6]); }
      this.face = null;
    }
    this.foot = keep;
    return this;
  }
  footAt(x, y, z) { _w.set(x, y, z).applyMatrix4(this.M); const g = this.ground ? this.ground(_w.x, _w.y, _w.z) : _w.y; return g > _w.y - 0.3 ? Math.max(g, _w.y) : _w.y - 20; }
  /** A box whose edges are cut back by c, with normals that roll across the cut so each edge catches a line of light. */
  chamfer(x, y, z, w, h, d, c, off, lo, bottom, solid) {
    const k = this.k, H = [w / 2, h / 2, d / 2], C = [x, y + h / 2, z], sc = this.scale();
    // For each face: normal axis and sign, u axis, v axis (u x v = n).
    const FACES = [[2, 1, 0, 1, 1, 1], [2, -1, 0, -1, 1, 1], [0, 1, 2, -1, 1, 1], [0, -1, 2, 1, 1, 1], [1, 1, 0, 1, 2, -1], [1, -1, 0, 1, 2, 1]];
    const shade = py => (py < C[1] ? lo : 1);
    const P = (f, su, sv, inset) => { const p = [0, 0, 0]; p[f[0]] = C[f[0]] + f[1] * (H[f[0]] - (inset ? 0 : c)); p[f[2]] = C[f[2]] + f[3] * su * (H[f[2]] - (inset ? c : 0)); p[f[4]] = C[f[4]] + f[5] * sv * (H[f[4]] - (inset ? c : 0)); return p; };
    const N = f => { const n = [0, 0, 0]; n[f[0]] = f[1]; return n; };
    const uvOf = (f, p) => [off + (f[3] * (p[f[2]] - C[f[2]]) + H[f[2]]) * k, off + (f[5] * (p[f[4]] - C[f[4]]) + H[f[4]]) * k];
    const V = (f, p, n, s) => { const t = uvOf(f, p); return this.vert(p[0], p[1], p[2], n[0], n[1], n[2], t[0], t[1], s ?? (f[0] === 1 ? (f[1] < 0 ? 0.6 : 1) : shade(p[1]))); };
    const low = f => (f[0] !== 1 && !bottom ? 0 : c); // boxes standing on the ground keep a square foot
    for (const f of FACES) {
      if (f[0] === 1 && f[1] < 0 && !bottom) continue;
      const n = N(f), W = H[f[2]] * 2, Hh = H[f[4]] * 2, b0 = low(f);
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sv]) => { const p = P(f, su, sv, 1); if (sv < 0 && !b0) p[1] = y; return p; });
      this.sl = [-1, 0, 0, 10]; // bevelled: shallow relief only, and edges still wear
      const i = this.count, cs = [[c, W - c, b0, Hh - b0], [W - c, c, b0, Hh - b0], [W - c, c, Hh - c, c], [c, W - c, Hh - c, c]];
      q.forEach((p, j) => { this.ed = cs[j].map(v => v * sc); V(f, p, n); });
      this.faces.push({ i, fu: false, fv: false, cut: [true, true, !!b0, true], solid, n: new THREE.Vector3(...n).transformDirection(this.M),
        c: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sv]) => { const p = P(f, su, sv, 0); p[f[0]] += f[1] * c; return new THREE.Vector3(...p).applyMatrix4(this.M); }) });
      this.ed = OPEN;
      this.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
    this.sl = [-1, 0, 0, 10]; this.ed = [0, 1, 0, 1];
    const find = (ax, sg) => FACES.find(f => f[0] === ax && f[1] === sg);
    const strip = (A, B, a0, a1, b0, b1) => {
      const i = this.count; V(A, a0, N(A)); V(B, b0, N(B)); V(B, b1, N(B)); V(A, a1, N(A));
      // wind to face outward
      const e1 = [b0[0] - a0[0], b0[1] - a0[1], b0[2] - a0[2]], e2 = [b1[0] - a0[0], b1[1] - a0[1], b1[2] - a0[2]], o = N(A);
      const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      if (cr[0] * o[0] + cr[1] * o[1] + cr[2] * o[2] > 0) this.i.push(i, i + 1, i + 2, i, i + 2, i + 3); else this.i.push(i, i + 2, i + 1, i, i + 3, i + 2);
    };
    const corner = (s, ax) => [0, 1, 2].map(j => C[j] + s[j] * (H[j] - (j === ax ? 0 : c)));
    for (let ax = 0; ax < 3; ax++) {
      const u = (ax + 1) % 3, v = (ax + 2) % 3;
      for (const su of [-1, 1]) for (const sv of [-1, 1]) {
        if (!bottom && ((u === 1 && su < 0) || (v === 1 && sv < 0))) continue;
        const s0 = [0, 0, 0], s1 = [0, 0, 0]; s0[ax] = -1; s1[ax] = 1; s0[u] = s1[u] = su; s0[v] = s1[v] = sv;
        const a0 = corner(s0, u), b0 = corner(s0, v), a1 = corner(s1, u), b1 = corner(s1, v);
        if (ax === 1 && !bottom) { a0[1] = b0[1] = y; }
        strip(find(u, su), find(v, sv), a0, a1, b0, b1);
      }
    }
    for (const sx of [-1, 1]) for (const sy of bottom ? [-1, 1] : [1]) for (const sz of [-1, 1]) {
      const s = [sx, sy, sz], i = this.count, pts = [0, 1, 2].map(ax => corner(s, ax));
      pts.forEach((p, ax) => V(find(ax, s[ax]), p, N(find(ax, s[ax]))));
      if (sx * sy * sz > 0) this.i.push(i, i + 1, i + 2); else this.i.push(i, i + 2, i + 1);
    }
    this.ed = OPEN; this.sl = PLAIN;
    return this;
  }
  /** Edges that run into a neighbour are not exposed. */
  seal(ground) {
    if (!this.faces) return;
    const m = new THREE.Vector3(), ax = new THREE.Vector3();
    for (const f of this.faces) {
      const C = f.c;
      for (let e = 0; e < 4; e++) {
        let cut = f.cut[e];
        if (cut) {
          const p = C[EDGES[e][0]], q = C[EDGES[e][1]];
          ax.subVectors(p, C[EDGES[e][2]]).normalize();
          for (let i = 0; i < 3; i++) {
            m.lerpVectors(p, q, ALONG[i]).addScaledVector(ax, 0.03).addScaledVector(f.n, -0.01);
            if ((this.solids && this.solids.has(m, f.solid)) || (ground && m.y < ground(m.x, m.y, m.z) - 0.005)) { cut = false; break; }
          }
        }
        if (cut) continue;
        const ch = e < 2 ? (f.fu ? 1 - e : e) : (f.fv ? 5 - e : e);
        for (let j = 0; j < 4; j++) this.e[(f.i + j) * 4 + ch] += FAR;
      }
    }
    this.faces = [];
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
    const rel = this.e && !o.flip && seg >= 8, sc = rel ? this.scale() : 1, keep = this.foot;
    if (rel && keep === null && this.solids) this.foot = this.footAt(cx, cy + Math.min(prof[0][1], 0), cz);
    // a joint sharper than this is an exposed rim
    const rim = j => { if (j <= 0) return false; if (j >= prof.length - 1) return prof[j][0] > 0.01 && prof[j][1] > prof[j - 1][1];
      const A = [prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]], B = [prof[j + 1][0] - prof[j][0], prof[j + 1][1] - prof[j][1]], la = Math.hypot(...A) || 1, lb = Math.hypot(...B) || 1;
      return (A[0] * B[0] + A[1] * B[1]) / (la * lb) < 0.6 && A[0] * B[1] - A[1] * B[0] > 0; };
    for (let j = 0; j < prof.length - 1; j++) {
      const [r0, y0, s0 = 1] = prof[j], [r1, y1, s1 = 1] = prof[j + 1];
      const dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy); if (l < 1e-6) continue;
      let nr = dy / l, ny = -dr / l; if (o.flip) { nr = -nr; ny = -ny; }
      const base = this.count, rm = Math.max(r0, r1, 0.01);
      const us = o.us ?? Math.max(1, Math.round(rm * Math.PI * 2 * k)) / (Math.PI * 2);
      let kv = 0, e0 = FAR, e1 = FAR;
      if (rel) {
        if (!o.smooth) { if (rim(j)) e0 = 0; if (rim(j + 1)) e1 = 0; }
        else if (j > 0 && j < prof.length - 2) { const A = this._sn(prof, j), B = this._sn(prof, j + 1); kv = Math.max(0, Math.acos(Math.min(1, A[0] * B[0] + A[1] * B[1])) / l) * (A[0] * B[1] - A[1] * B[0] > 0 ? 1 : 0); }
      }
      for (let i = 0; i <= seg; i++) {
        const a = a0 + (a1 - a0) * i / seg, sx = Math.sin(a), sz = Math.cos(a);
        let n0 = [nr, ny], n1 = [nr, ny];
        if (o.smooth) { n0 = this._sn(prof, j, o.flip); n1 = this._sn(prof, j + 1, o.flip); }
        if (rel) { this.sl = [rm * sc, Math.max(0, nr) / Math.max(r0, 0.02) / sc, kv / sc, 10]; this.ed = [FAR, FAR, e0, e1 + l * sc]; }
        this.vert(cx + sx * r0, cy + y0, cz + sz * r0, sx * n0[0], n0[1], sz * n0[0], a * us, vAcc * k, s0);
        if (rel) { this.sl = [rm * sc, Math.max(0, nr) / Math.max(r1, 0.02) / sc, kv / sc, 10]; this.ed = [FAR, FAR, e0 + l * sc, e1]; }
        this.vert(cx + sx * r1, cy + y1, cz + sz * r1, sx * n1[0], n1[1], sz * n1[0], a * us, (vAcc + l) * k, s1);
      }
      for (let i = 0; i < seg; i++) { const q = base + i * 2; if (o.flip) this.i.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); else this.i.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
      vAcc += l;
    }
    if (rel) { this.ed = OPEN; this.sl = PLAIN; this.foot = keep; }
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
  /** A column shaft cut with n flutes. */
  fluted(x, y, z, r0, r1, h, n = 16) {
    const k = this.k, N = n * 4, base = this.count, us = Math.max(1, Math.round(r0 * Math.PI * 2 * k));
    if (this.e) this.sl = [-1, 0, 0, 10];
    for (let i = 0; i <= N; i++) {
      const a = i / N * Math.PI * 2, ph = (i % 4) / 4, dep = [0, 0.05, 0.07, 0.05][i % 4], tilt = [0, 0.5, 0, -0.5][i % 4], sh = ph ? 0.85 : 1;
      const sx = Math.sin(a), sz = Math.cos(a), nx = Math.sin(a + tilt), nz = Math.cos(a + tilt);
      this.vert(x + sx * r0 * (1 - dep), y, z + sz * r0 * (1 - dep), nx, 0, nz, i / N * us, 0, sh);
      this.vert(x + sx * r1 * (1 - dep), y + h, z + sz * r1 * (1 - dep), nx, 0, nz, i / N * us, h * k, sh);
      if (i) { const q = base + i * 2; this.i.push(q - 2, q, q + 1, q - 2, q + 1, q - 1); }
    }
    if (this.e) this.sl = PLAIN;
    return this;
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
      if (this.e) { const sc = this.scale(); this.sl = seg >= 6 ? [r * sc, 1 / Math.max(r * sc, 0.02), 0, 10] : PLAIN; }
      for (let j = 0; j <= seg; j++) {
        const a = j / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), nx = A.x * c + B.x * s, ny = A.y * c + B.y * s, nz = A.z * c + B.z * s;
        this.vert(P[i].x + nx * r, P[i].y + ny * r, P[i].z + nz * r, nx, ny, nz, j / seg * (o.us || 1), acc * this.k * 2);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const q = base + i * (seg + 1) + j; this.i.push(q, q + 1, q + seg + 1, q + 1, q + seg + 2, q + seg + 1); }
    if (this.e) this.sl = PLAIN;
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
    if (this.e) { this.seal(this.ground && ((x, y, z) => this.ground(x, y, z))); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(this.e, 4)); g.setAttribute('aSlab', new THREE.Float32BufferAttribute(this.s, 4)); }
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

/** Every box in a batch, to tell exposed edges from joints. */
export class Solids {
  constructor(cell = 6) { this.cell = cell; this.grid = new Map(); this.big = []; }
  add(M, x, y, z, a, h, b) {
    const e = _m.copy(M).multiply(_m2.makeTranslation(x, y, z)).elements;
    const ex = Math.abs(e[0]) * a + Math.abs(e[4]) * h + Math.abs(e[8]) * b, ey = Math.abs(e[1]) * a + Math.abs(e[5]) * h + Math.abs(e[9]) * b, ez = Math.abs(e[2]) * a + Math.abs(e[6]) * h + Math.abs(e[10]) * b;
    const cx = e[12], cy = e[13], cz = e[14];
    const s = { inv: Float64Array.from(_m.invert().elements), a, h, b, x0: cx - ex, x1: cx + ex, y0: cy - ey, y1: cy + ey, z0: cz - ez, z1: cz + ez };
    const c = this.cell, i0 = Math.floor(s.x0 / c), i1 = Math.floor(s.x1 / c), j0 = Math.floor(s.z0 / c), j1 = Math.floor(s.z1 / c);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 100) { this.big.push(s); return s; }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * 65536 + j; let l = this.grid.get(k); if (!l) this.grid.set(k, l = []); l.push(s); }
    return s;
  }
  has(p, skip) {
    const l = this.grid.get(Math.floor(p.x / this.cell) * 65536 + Math.floor(p.z / this.cell));
    if (l) for (let i = 0; i < l.length; i++) if (l[i] !== skip && inside(l[i], p)) return true;
    for (let i = 0; i < this.big.length; i++) if (this.big[i] !== skip && inside(this.big[i], p)) return true;
    return false;
  }
}
const _m2 = new THREE.Matrix4();
function inside(s, p) {
  const x = p.x, y = p.y, z = p.z;
  if (x > s.x1 || x < s.x0 || y > s.y1 || y < s.y0 || z > s.z1 || z < s.z0) return false;
  const e = s.inv;
  return Math.abs(e[0] * x + e[4] * y + e[8] * z + e[12]) < s.a && Math.abs(e[1] * x + e[5] * y + e[9] * z + e[13]) < s.h && Math.abs(e[2] * x + e[6] * y + e[10] * z + e[14]) < s.b;
}
const EDGES = [[0, 3, 1], [1, 2, 0], [0, 1, 3], [3, 2, 0]], ALONG = [0.5, 0.15, 0.85];
