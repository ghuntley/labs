// Accumulates static scenery into one merged mesh per material.
import * as THREE from './three.js';
import { surface, plainMat, propMat, leafMat, modelMat, decalMat } from './materials.js';
import { Solids, OPEN } from './solids.js';
import { CARVE_MIN, shapeOf } from './pom.js';

const colCache = new Map();
export const rgb = c => {
  if (Array.isArray(c)) return c;
  let v = colCache.get(c); if (!v) { const k = new THREE.Color(c); v = [k.r, k.g, k.b]; colCache.set(c, v); } return v;
};

class Buf {
  constructor(kind, mat) { this.kind = kind; this.mat = mat; this.p = []; this.n = []; this.uv = []; this.c = []; this.x = []; this.i = []; this.e = []; this.k = []; this.count = 0; }
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _nm = new THREE.Matrix3();

export class Builder {
  constructor(o = {}) {
    this.bufs = new Map(); this.stack = [new THREE.Matrix4()]; this.M = this.stack[0]; this.N3 = new THREE.Matrix3();
    this.tint = [1, 1, 1]; this.ao = 1; this.wet = 0; this.snow = 0; this.cur = null; this.lamps = []; this.lite = !!o.lite; this.groundAO = o.groundAO ?? 1;
    this.extra = [0, 0, 0.6]; this.cast = true; this.flip = false;
    this.solids = this.lite || o.loose ? null : new Solids(); this.flat = null; this.edge = null; this.shell = [0, 0, 9, 0]; this.owner = -1;
    this.walls = []; this.floors = new Map(); this.slabs = []; this.rugs = []; this.bevel = !!o.bevel;
  }
  // Solids with relief go to a batch that knows its edges and curvature.
  shaped(fn) {
    const f = this.cur;
    if (!this.solids || f.kind !== 's' || !f.mat.relief || this.flat) return fn();
    this.flat = f;
    this.buf(f.key + '#', 's', () => Object.assign(new Buf('s', surface(f.name, { ...f.opt, shaped: true })), { cast: f.cast, shaped: true }));
    fn(); this.cur = this.flat; this.flat = null; this.edge = null; this.shell = [0, 0, 9, 0]; this.owner = -1;
    return this;
  }
  world(p) { return new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(this.M).toArray(); }
  dir(d) { return new THREE.Vector3(d[0], d[1], d[2]).transformDirection(this.M).toArray(); }
  get unit() { const e = this.M.elements; return Math.cbrt(Math.abs(this.M.determinant())) || Math.hypot(e[0], e[1], e[2]); }
  // ---- transforms
  push(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0, sy = s, sz = s) {
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(s, sy, sz));
    this.M = this.M.clone().multiply(_m); this.stack.push(this.M); this.sync(); return this;
  }
  pop() { this.stack.pop(); this.M = this.stack[this.stack.length - 1]; this.sync(); return this; }
  sync() { this.N3.getNormalMatrix(this.M); this.flip = this.M.determinant() < 0; }
  at(x, y, z, ry, fn, s = 1) { this.push(x, y, z, ry, s); fn(this); this.pop(); return this; }

  // ---- materials
  buf(key, kind, make) { let b = this.bufs.get(key); if (!b) { b = make(); b.key = key; this.bufs.set(key, b); } this.cur = b; return b; }
  mat(name, tint = 0xffffff, o) {
    const opt = this.lite ? { ...o, lite: true } : o;
    this.buf('s:' + name + (o ? JSON.stringify(o) : '') + (this.cast ? '' : '!'), 's', () => Object.assign(new Buf('s', surface(name, opt || {})), { cast: this.cast, name, opt: opt || {} }));
    this.tint = rgb(tint); return this;
  }
  plain(tint, { glow = 0, metal = 0, rough = 0.6 } = {}) {
    this.buf('plain', 'p', () => Object.assign(new Buf('p', plainMat()), { cast: true }));
    this.tint = rgb(tint); this.extra = [glow / 8, metal, rough]; return this;
  }
  glow(tint, k = 3) { return this.plain(tint, { glow: k }); }

  v(x, y, z, nx, ny, nz, u = 0, w = 0) {
    const b = this.cur, e = this.M.elements, n = this.N3.elements;
    const wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14];
    let ax = n[0] * nx + n[3] * ny + n[6] * nz, ay = n[1] * nx + n[4] * ny + n[7] * nz, az = n[2] * nx + n[5] * ny + n[8] * nz;
    const l = Math.hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l;
    b.p.push(wx, wy, wz); b.n.push(ax, ay, az); b.uv.push(u, w); b.c.push(this.tint[0], this.tint[1], this.tint[2]);
    if (b.kind === 'p') b.x.push(this.ao, this.extra[0], this.extra[1], this.extra[2]);
    else {
      let ao = this.ao;
      if (this.groundAO && Math.abs(ay) < 0.7 && wy < 1.6) ao *= 1 - 0.45 * this.groundAO * (1 - Math.max(0, wy) / 1.6);
      b.x.push(ao, 0, b.kind === 'l' || b.kind === 'd' ? this.sway || 0 : b.kind === 'k' ? this.metal || 0 : this.wet, this.snow);
    }
    if (b.shaped) { const E = this.edge; if (E) b.e.push(E[0], E[1], E[2], E[3]); else b.e.push(OPEN, OPEN, OPEN, OPEN); b.k.push(this.shell[0], this.shell[1], this.shell[2], this.shell[3]); }
    return b.count++;
  }
  tri(a, b, c) { if (this.flip) this.cur.i.push(a, c, b); else this.cur.i.push(a, b, c); }
  quadI(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }

  // Quad from four corners (counter-clockwise seen from the front), subdivided for baked light.
  // cut: which of the left, right, bottom and top edges are convex rims of a solid.
  face(p0, p1, p2, p3, seg = 0, uv0 = [0, 0], cut = null) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const lu = Math.hypot(ux, uy, uz), lv = Math.hypot(vx, vy, vz);
    const g = seg || this.seg || 0;
    const su = g ? Math.min(24, Math.max(1, Math.round(lu / g))) : 1, sv = g ? Math.min(24, Math.max(1, Math.round(lv / g))) : 1;
    if (this.solids && this.cur.kind === 's' && lu > 1.5 && lv > 1.5) this.note(p0, p1, p3, [nx, ny, nz], lu * lv);
    const base = this.cur.count, U = cut && this.cur.shaped ? this.unit : 0;
    if (U) {
      const W = [p0, p1, p2, p3].map(p => this.world(p)), N = this.dir([nx, ny, nz]), du = [ux / (lu || 1), uy / (lu || 1), uz / (lu || 1)], dv = [vx / (lv || 1), vy / (lv || 1), vz / (lv || 1)];
      const end = base + (su + 1) * (sv + 1), neg = d => d.map(c => -c);
      [[W[0], W[3], neg(du)], [W[1], W[2], du], [W[0], W[1], neg(dv)], [W[3], W[2], dv]].forEach(([A, B, O], k) => { if (cut[k]) this.solids.edge(this.cur, base, end, k, A, B, this.dir(O), N, this.owner); });
      this.edge = [0, 0, 0, 0];
    }
    for (let j = 0; j <= sv; j++) for (let i = 0; i <= su; i++) {
      const a = i / su, b = j / sv;
      if (U) { const E = this.edge; E[0] = cut[0] ? a * lu * U : OPEN; E[1] = cut[1] ? (1 - a) * lu * U : OPEN; E[2] = cut[2] ? b * lv * U : OPEN; E[3] = cut[3] ? (1 - b) * lv * U : OPEN; }
      const x = (p0[0] * (1 - a) + p1[0] * a) * (1 - b) + (p3[0] * (1 - a) + p2[0] * a) * b;
      const y = (p0[1] * (1 - a) + p1[1] * a) * (1 - b) + (p3[1] * (1 - a) + p2[1] * a) * b;
      const z = (p0[2] * (1 - a) + p1[2] * a) * (1 - b) + (p3[2] * (1 - a) + p2[2] * a) * b;
      this.v(x, y, z, nx, ny, nz, uv0[0] + a * lu, uv0[1] + b * lv);
    }
    this.edge = null;
    for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) { const k = base + j * (su + 1) + i; this.quadI(k, k + 1, k + su + 2, k + su + 1); }
    return this;
  }
  // Remembers broad walls for decals and the make-up of the floor for bounced light.
  note(p0, p1, p3, n, area) {
    const name = this.cur.name || this.flat?.name, N = this.dir(n);
    if (N[1] > 0.9) {
      const f = this.floors.get(name) || { area: 0, tint: this.tint }; f.area += Math.min(area, 4000); this.floors.set(name, f);
      const A = this.world(p0), B = this.world(p1), C = this.world(p3), r = [Math.min(A[0], B[0], C[0]), Math.min(A[2], B[2], C[2]), Math.max(A[0], B[0], C[0]), Math.max(A[2], B[2], C[2]), A[1]];
      if ((this.cur.opt || this.flat?.opt)?.rug) this.rugs.push(r);
      else if (Math.abs(A[1]) < 0.1 && area > 30) this.slabs.push(r);
    }
    else if (Math.abs(N[1]) < 0.05 && this.walls.length < 400) {
      const A = this.world(p0), B = this.world(p1), C = this.world(p3);
      if (Math.abs(A[1] - B[1]) < 0.01 && Math.hypot(C[0] - A[0], C[2] - A[2]) < 0.01) this.walls.push({ A, B, h: C[1] - A[1], N, name, owner: this.owner });
    }
  }
  // Box by min/max corners. skip: string of faces to omit (t b n s e w) n=-z s=+z.
  // rim: faces whose shared edges count as convex although they are not drawn.
  box(x0, y0, z0, x1, y1, z1, skip = 'b', rim = '') {
    const has = f => !skip.includes(f), c = f => has(f) || rim.includes(f);
    if (this.solids && this.owner < 0) {
      const id = this.solids.add(this.M, x0, y0, z0, x1, y1, z1);
      const f = this.cur, thin = Math.min(x1 - x0, y1 - y0, z1 - z0);
      // hard, shallow finishes get a true micro-bevel; deep relief carves its own
      if (this.bevel && thin > 0.06 && (skip === 'b' || skip === '') && ((f.kind === 's' && f.mat.relief && f.mat.relief < CARVE_MIN) || (f.kind === 'p' && !this.extra[0]))) {
        const r = Math.min(0.025, thin * 0.12);
        const go = () => {
          this.owner = id; this.bevelled(x0, y0, z0, x1, y1, z1, r, skip === '');
          if (f.kind !== 's') return;
          const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, n = (a, b, c, N, u, v) => { if (u > 1.5 && v > 1.5) this.note(a, b, c, N, u * v); };
          n([x0, y1, z1], [x1, y1, z1], [x0, y1, z0], [0, 1, 0], dx, dz);
          n([x0, y0, z1], [x1, y0, z1], [x0, y1, z1], [0, 0, 1], dx, dy); n([x1, y0, z0], [x0, y0, z0], [x1, y1, z0], [0, 0, -1], dx, dy);
          n([x1, y0, z1], [x1, y0, z0], [x1, y1, z1], [1, 0, 0], dz, dy); n([x0, y0, z0], [x0, y0, z1], [x0, y1, z0], [-1, 0, 0], dz, dy);
        };
        if (f.kind === 's') return this.shaped(go);
        go(); this.owner = -1; return this;
      }
      if (this.cur.kind === 's' && this.cur.mat.relief && !this.flat) return this.shaped(() => { this.owner = id; this.box(x0, y0, z0, x1, y1, z1, skip, rim); });
    }
    const U = this.cur.shaped ? this.unit : 1, dx = (x1 - x0) * U, dy = (y1 - y0) * U, dz = (z1 - z0) * U;
    // relief may sink a third of the way through a solid, and further where its back is hidden
    const deep = (t, back) => { this.shell = [0, 0, Math.max(0.002, t * (has(back) ? 0.3 : 0.6)), 0]; };
    if (has('s')) { deep(dz, 'n'); this.face([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, [x0, y0], [c('w'), c('e'), c('b'), c('t')]); }
    if (has('n')) { deep(dz, 's'); this.face([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, [-x1, y0], [c('e'), c('w'), c('b'), c('t')]); }
    if (has('e')) { deep(dx, 'w'); this.face([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 0, [-z1, y0], [c('s'), c('n'), c('b'), c('t')]); }
    if (has('w')) { deep(dx, 'e'); this.face([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], 0, [z0, y0], [c('n'), c('s'), c('b'), c('t')]); }
    if (has('t')) { deep(dy, 'b'); this.face([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, [x0, -z1], [c('w'), c('e'), c('s'), c('n')]); }
    if (has('b')) { deep(dy, 't'); this.face([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, [x0, z0], [c('w'), c('e'), c('n'), c('s')]); }
    return this;
  }
  // A box whose every edge is chamfered by r, with normals rounded across the chamfer.
  bevelled(x0, y0, z0, x1, y1, z1, r, bottom) {
    const lo = [x0, y0, z0], hi = [x1, y1, z1], U = this.cur.shaped ? this.unit : 0;
    if (U) this.shell = [0, 0, Math.max(0.002, Math.min(x1 - x0, y1 - y0, z1 - z0) * 0.3 * U), 0];
    const P = (s, inset) => [0, 1, 2].map(a => (s[a] > 0 ? hi[a] : lo[a]) - (inset[a] ? s[a] * r : 0) + (!bottom && a === 1 && s[1] < 0 && inset[1] ? -r : 0));
    // vertex on the face of axis `ax` nearest corner s
    const at = (s, ax) => { const n = [0, 0, 0]; n[ax] = s[ax]; const p = P(s, [0, 1, 2].map(a => a !== ax)); return { p, n }; };
    const quad = (vs, ax, sg) => {
      const [A, B, C] = vs.map(v => v.p), e1 = [0, 1, 2].map(a => B[a] - A[a]), e2 = [0, 1, 2].map(a => C[a] - A[a]);
      const g = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const out = [0, 1, 2].map(a => vs.reduce((t, v) => t + v.n[a], 0));
      if (g[0] * out[0] + g[1] * out[1] + g[2] * out[2] < 0) vs = [...vs].reverse();
      const ua = ax === 0 ? 2 : 0, va = ax === 1 ? 2 : 1, su = (ax === 0 ? -sg : ax === 2 ? sg : 1), sv = ax === 1 ? -1 : 1;
      const ids = vs.map(v => {
        if (U) {
          const du0 = v.p[ua] - lo[ua] - r, du1 = hi[ua] - r - v.p[ua], dv0 = v.p[va] - lo[va] - r, dv1 = hi[va] - r - v.p[va];
          this.edge = [...(su > 0 ? [du0, du1] : [du1, du0]), ...(sv > 0 ? [dv0, dv1] : [dv1, dv0])].map(d => Math.max(0, d) * U);
          if (!bottom && va === 1) this.edge[2] = OPEN;
        }
        return this.v(...v.p, ...v.n, v.p[ua] * su, v.p[va] * sv);
      });
      this.edge = null;
      if (ids.length === 4) this.quadI(...ids); else this.tri(...ids);
    };
    const S2 = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
      if (ax === 1 && sg < 0 && !bottom) continue;
      const a = (ax + 1) % 3, b = (ax + 2) % 3;
      quad(S2.map(([i, j]) => { const s = [0, 0, 0]; s[ax] = sg; s[a] = i; s[b] = j; return at(s, ax); }), ax, sg);
    }
    for (let k = 0; k < 3; k++) for (const [i, j] of S2) {
      const a = (k + 1) % 3, b = (k + 2) % 3;
      if (!bottom && ((a === 1 && i < 0) || (b === 1 && j < 0))) continue;
      const s0 = [0, 0, 0], s1 = [0, 0, 0]; s0[a] = s1[a] = i; s0[b] = s1[b] = j; s0[k] = -1; s1[k] = 1;
      quad([at(s0, a), at(s1, a), at(s1, b), at(s0, b)], a, i);
    }
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) if (bottom || j > 0) quad([0, 1, 2].map(ax => at([i, j, k], ax)), 0, i);
    return this;
  }
  // centred box: x,z centre, y base
  blk(x, y, z, w, h, d, skip) { return this.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, skip); }
  // chamfered box
  cbox(x, y, z, w, h, d, c = 0.05) {
    const hw = w / 2, hd = d / 2; c = Math.min(c, hw * 0.5, hd * 0.5, h * 0.5);
    // deep relief carves its own corners
    if (this.solids && !this.flat && this.cur.kind === 's' && this.cur.mat.relief >= CARVE_MIN) return this.box(x - hw, y, z - hd, x + hw, y + h, z + hd);
    if (this.solids && !this.flat) {
      const id = this.solids.add(this.M, x - hw, y, z - hd, x + hw, y + h, z + hd);
      if (this.cur.kind === 's' && this.cur.mat.relief) return this.shaped(() => { this.owner = id; this.shell = [0, 0, Math.min(w, h, d) * 0.3 * this.unit, 1]; this.cbox(x, y, z, w, h, d, c); });
    }
    const rim = this.cur.shaped ? [1, 1, 0, 1] : null;
    const ring = (i, yy) => [[-hw + c, -hd + i], [hw - c, -hd + i], [hw - i, -hd + c], [hw - i, hd - c], [hw - c, hd - i], [-hw + c, hd - i], [-hw + i, hd - c], [-hw + i, -hd + c]].map(([a, b]) => [x + a, yy, z + b]);
    const r0 = ring(0, y), r1 = ring(0, y + h - c), r2 = ring(c, y + h);
    let u = 0;
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8, L = Math.hypot(r0[j][0] - r0[i][0], r0[j][2] - r0[i][2]);
      this.face(r0[j], r0[i], r1[i], r1[j], 0, [u, y], rim); this.face(r1[j], r1[i], r2[i], r2[j], 0, [u, y + h], rim && [1, 1, 1, 1]); u += L;
    }
    const ctr = this.v(x, y + h, z, 0, 1, 0, x, z), ids = r2.map(p => this.v(p[0], p[1], p[2], 0, 1, 0, p[0], p[2]));
    for (let i = 0; i < 8; i++) this.tri(ctr, ids[(i + 1) % 8], ids[i]);
    return this;
  }
  floor(x0, z0, x1, z1, y = 0, seg = 2) { return this.face([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], seg, [x0, -z1]); }
  ceil(x0, z0, x1, z1, y, seg = 3) { return this.face([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], seg, [x0, z0]); }

  // Lathe about Y. prof: [[r, y], ...] bottom to top.
  lathe(x, y, z, prof, n = 12, { a0 = 0, arc = Math.PI * 2, flat = false, inside = false, sz = 1 } = {}) {
    let vacc = 0; const R = Math.max(...prof.map(p => p[0]));
    if (this.solids && !this.flat && !inside && this.cur.kind === 's' && this.cur.mat.relief) return this.shaped(() => this.lathe(x, y, z, prof, n, { a0, arc, flat, inside, sz }));
    const U = this.cur.shaped ? this.unit : 0, square = Math.abs(arc / n - Math.PI / 2) < 0.05;
    // how sharply the profile turns away at joint j
    const bend = j => {
      if (j <= 0 || j >= prof.length - 1) return 0;
      const [ra, ya] = prof[j - 1], [rb, yb] = prof[j], [rc, yc] = prof[j + 1];
      const a1 = Math.atan2(rb - ra, yb - ya), a2 = Math.atan2(rc - rb, yc - yb); return Math.atan2(Math.sin(a1 - a2), Math.cos(a1 - a2));
    };
    for (let j = 0; j < prof.length - 1; j++) {
      const [r0, y0] = prof[j], [r1, y1] = prof[j + 1], dr = r1 - r0, dy = y1 - y0, L = Math.hypot(dr, dy) || 1;
      const nr = (dy / L) * (inside ? -1 : 1), ny = (-dr / L) * (inside ? -1 : 1);
      const base = this.cur.count, rm = Math.max(0.01, (r0 + r1) / 2) * Math.min(1, sz) * (U || 1);
      const lo = bend(j) > 0.6, hi = bend(j + 1) > 0.6;
      if (U) this.shell = flat ? [0, 0, rm * (square ? 0.25 : 0.12), square ? 0 : 1] : [Math.abs(nr) / rm, 0, rm * 0.2, 0];
      if (flat) {
        const cut = U && r0 > 0.01 && r1 > 0.01 && Math.abs(nr) > 0.5 ? [1, 1, 0, hi && Math.abs(dr) < 0.3 * L] : null;
        for (let i = 0; i < n; i++) {
          const a = a0 + arc * i / n, b = a0 + arc * (i + 1) / n;
          const P = (r, yy, t) => [x + Math.sin(t) * r, y + yy, z + Math.cos(t) * r * sz];
          if (inside) this.face(P(r0, y0, b), P(r0, y0, a), P(r1, y1, a), P(r1, y1, b), 0, [i * R * arc / n, vacc]);
          else this.face(P(r0, y0, a), P(r0, y0, b), P(r1, y1, b), P(r1, y1, a), 0, [i * R * arc / n, vacc], cut);
        }
      } else {
        if (U) this.edge = [OPEN, OPEN, OPEN, OPEN];
        for (let i = 0; i <= n; i++) {
          const t = a0 + arc * i / n, s = Math.sin(t), c = Math.cos(t), u = (t - a0) * R;
          if (U) {
            const E = this.edge, k = r => Math.abs(nr) / Math.max(0.02, r * Math.min(1, sz) * U);
            this.shell[0] = k(r0); E[2] = lo ? 0 : OPEN; E[3] = hi ? L * U : OPEN;
            this.v(x + s * r0, y + y0, z + c * r0 * sz, s * nr, ny, c * nr, u, vacc);
            this.shell[0] = k(r1); E[2] = lo ? L * U : OPEN; E[3] = hi ? 0 : OPEN;
            this.v(x + s * r1, y + y1, z + c * r1 * sz, s * nr, ny, c * nr, u, vacc + L);
            continue;
          }
          this.v(x + s * r0, y + y0, z + c * r0 * sz, s * nr, ny, c * nr, u, vacc); this.v(x + s * r1, y + y1, z + c * r1 * sz, s * nr, ny, c * nr, u, vacc + L);
        }
        for (let i = 0; i < n; i++) { const k = base + i * 2; if (inside) this.quadI(k + 2, k, k + 1, k + 3); else this.quadI(k, k + 2, k + 3, k + 1); }
      }
      this.edge = null;
      vacc += L;
    }
    return this;
  }
  cyl(x, y, z, r, h, n = 12, r1 = r, cap = true) { return this.lathe(x, y, z, cap ? [[r, 0], [r1, h], [0, h]] : [[r, 0], [r1, h]], n); }
  // cylinder between two points
  beam(a, b, r, n = 8, r1 = r) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    this.M = this.M.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...a), q, new THREE.Vector3(1, 1, 1))); this.stack.push(this.M); this.sync();
    this.lathe(0, 0, 0, [[r, 0], [r1, L]], n); return this.pop();
  }
  // square beam between points
  strut(a, b, w, h = w) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), d.clone().negate(), Math.abs(d.y) > L * 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).setPosition(...a);
    this.M = this.M.clone().multiply(m); this.stack.push(this.M); this.sync();
    this.box(-w / 2, -h / 2, 0, w / 2, h / 2, L, ''); return this.pop();
  }
  tube(pts, r, n = 6, r1 = r) {
    if (this.solids && !this.flat && this.cur.kind === 's' && this.cur.mat.relief) return this.shaped(() => { const w = Math.min(r, r1) * this.unit; this.shell = [1 / w, 0, w * 0.2, 0]; this.tube(pts, r, n, r1); });
    const base = this.cur.count; let acc = 0; const T = new THREE.Vector3(), N = new THREE.Vector3(), Bn = new THREE.Vector3(), P = pts.map(p => new THREE.Vector3(...p));
    T.subVectors(P[1], P[0]).normalize(); N.set(0, 1, 0); if (Math.abs(T.y) > 0.9) N.set(1, 0, 0);
    for (let i = 0; i < P.length; i++) {
      if (i) acc += P[i].distanceTo(P[i - 1]);
      T.subVectors(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)]).normalize();
      N.addScaledVector(T, -N.dot(T)).normalize(); Bn.crossVectors(T, N);
      const rr = r + (r1 - r) * i / (P.length - 1);
      for (let j = 0; j <= n; j++) {
        const a = j / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), nx = N.x * c + Bn.x * s, ny = N.y * c + Bn.y * s, nz = N.z * c + Bn.z * s;
        this.v(P[i].x + nx * rr, P[i].y + ny * rr, P[i].z + nz * rr, nx, ny, nz, j / n * rr * 6.28, acc);
      }
    }
    for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < n; j++) { const k = base + i * (n + 1) + j; this.quadI(k, k + 1, k + n + 2, k + n + 1); }
    return this;
  }
  // Extrude a convex-or-simple XY polygon along Z.
  extrude(poly, z0, z1, caps = true) {
    let area = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; area += a[0] * b[1] - b[0] * a[1]; }
    if (area < 0) poly = [...poly].reverse();
    const np = poly.length, at = i => poly[(i + np) % np];
    if (this.solids && !this.flat) {
      const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
      const id = this.solids.add(this.M, Math.min(...xs), Math.min(...ys), z0, Math.max(...xs), Math.max(...ys), z1);
      if (this.cur.kind === 's' && this.cur.mat.relief) return this.shaped(() => { this.owner = id; this.extrude(poly, z0, z1, caps); });
    }
    const U = this.cur.shaped ? this.unit : 0;
    // turn at corner i, positive when convex
    const turn = i => { const a = at(i - 1), b = at(i), c = at(i + 1), ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1]; return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); };
    let u = 0;
    for (let i = 0; i < np; i++) {
      const a = at(i), b = at(i + 1), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (U) this.shell = [0, 0, Math.min(z1 - z0, L) * 0.3 * U, 0];
      this.face([a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], 0, [z0, u], U ? [caps, caps, turn(i) > 1.3, turn(i + 1) > 1.3] : null); u += L;
    }
    if (caps) {
      const tris = THREE.ShapeUtils.triangulateShape(poly.map(p => new THREE.Vector2(p[0], p[1])), []);
      const rim = (i, j) => (j - i + np) % np === 1 ? i : (i - j + np) % np === 1 ? j : -1;
      for (const [z, s] of [[z1, 1], [z0, -1]]) {
        if (U) {
          // each triangle learns the rim edges around it, nearest first
          this.shell = [0, 0, (z1 - z0) * 0.3 * U, 0];
          const N = this.dir([0, 0, s]);
          for (const t of tris) {
            const own = [rim(t[0], t[1]), rim(t[1], t[2]), rim(t[2], t[0])].filter(i => i >= 0), list = [...own];
            for (const i of own) for (const [k, corner] of [[(i + 1) % np, i + 1], [(i - 1 + np) % np, i]]) if (list.length < 4 && !list.includes(k) && turn(corner) > 0.05) list.push(k);
            const base = this.cur.count;
            const lines = list.map(i => { const a = at(i), b = at(i + 1), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [a, -(b[1] - a[1]) / L, (b[0] - a[0]) / L, b]; });
            lines.forEach(([a, nx, ny, b], k) => this.solids.edge(this.cur, base, base + 3, k, this.world([a[0], a[1], z]), this.world([b[0], b[1], z]), this.dir([-nx, -ny, 0]), N, this.owner));
            for (const i of t) {
              const p = poly[i]; this.edge = [0, 1, 2, 3].map(k => (lines[k] ? ((p[0] - lines[k][0][0]) * lines[k][1] + (p[1] - lines[k][0][1]) * lines[k][2]) * U : OPEN));
              this.v(p[0], p[1], z, 0, 0, s, p[0] * s, p[1]);
            }
            this.edge = null;
            const [a, b, c] = t, cr = (poly[b][0] - poly[a][0]) * (poly[c][1] - poly[a][1]) - (poly[b][1] - poly[a][1]) * (poly[c][0] - poly[a][0]);
            if (cr * s > 0) this.tri(base, base + 1, base + 2); else this.tri(base, base + 2, base + 1);
          }
          continue;
        }
        const base = this.cur.count; for (const p of poly) this.v(p[0], p[1], z, 0, 0, s, p[0] * s, p[1]);
        for (const [a, b, c] of tris) {
          const cr = (poly[b][0] - poly[a][0]) * (poly[c][1] - poly[a][1]) - (poly[b][1] - poly[a][1]) * (poly[c][0] - poly[a][0]);
          if (cr * s > 0) this.tri(base + a, base + b, base + c); else this.tri(base + a, base + c, base + b);
        }
      }
    }
    return this;
  }
  // Wall in XY (x across, thickness along z) pierced by an arched opening.
  archWall(w, h, d, ow, oh, { pointed = true, n = 8, sill = 0 } = {}) {
    const hw = w / 2, ho = ow / 2, rise = pointed ? ow * 0.75 : ho, spring = sill + oh - rise;
    const arc = [];
    for (let i = 0; i <= n * 2; i++) {
      const t = i / (n * 2); let x, y;
      if (pointed) { const side = t <= 0.5 ? -1 : 1, u = t <= 0.5 ? t * 2 : (1 - t) * 2, a = u * Math.PI / 3; x = side * (ow * Math.cos(a) - ho); y = spring + Math.sin(a) / Math.sin(Math.PI / 3) * rise; }
      else { const a = Math.PI * (1 - t); x = Math.cos(a) * ho; y = spring + Math.sin(a) * rise; }
      arc.push([x, y]);
    }
    const z0 = -d / 2, z1 = d / 2;
    if (hw > ho) {
      // the jambs' inner rims stop where the arch springs, so that no notch opens in the wall above
      if (this.solids && this.cur.mat.relief && spring < h) {
        this.solids.add(this.M, -ho, spring, z0, ho, h, z1);
        for (const [xa, xb, inner] of [[-hw, -ho, 'e'], [ho, hw, 'w']]) {
          if (spring > 0.05) { this.box(xa, 0, z0, xb, spring, z1, 'bt'); this.box(xa, spring, z0, xb, h, z1, 'b' + inner); }
          else this.box(xa, 0, z0, xb, h, z1, 'b');
        }
      } else { this.box(-hw, 0, z0, -ho, h, z1, 'b'); this.box(ho, 0, z0, hw, h, z1, 'b'); }
    }
    if (sill > 0) this.box(-ho, 0, z0, ho, sill, z1, 'bew');
    const seg = this.seg; this.seg = 0;
    for (let i = 0; i < arc.length - 1; i++) {
      const [ax, ay] = arc[i], [bx, by] = arc[i + 1];
      this.face([ax, ay, z1], [bx, by, z1], [bx, h, z1], [ax, h, z1], 0, [ax, ay]);
      this.face([bx, by, z0], [ax, ay, z0], [ax, h, z0], [bx, h, z0], 0, [-bx, by]);
      this.face([ax, ay, z0], [bx, by, z0], [bx, by, z1], [ax, ay, z1], 0, [i * 0.5, 0]);
    }
    // fix uvs of the spandrel so courses line up
    this.face([-ho, h, z1], [ho, h, z1], [ho, h, z0], [-ho, h, z0]);
    this.seg = seg;
    return { arc, spring };
  }
  // Heightfield.
  terrain(x0, z0, x1, z1, n, fn, colFn) {
    const base = this.cur.count, dx = (x1 - x0) / n, dz = (z1 - z0) / n, keep = this.tint, g = this.groundAO; this.groundAO = 0;
    if (this.cur.name && !this.floors.size) this.floors.set(this.cur.name, { area: 4000, tint: keep });
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const x = x0 + i * dx, z = z0 + j * dz, y = fn(x, z);
      const hx = fn(x + dx, z) - fn(x - dx, z), hz = fn(x, z + dz) - fn(x, z - dz);
      if (colFn) this.tint = colFn(x, y, z, keep);
      this.v(x, y, z, -hx / (2 * dx), 1, -hz / (2 * dz), x, -z);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = base + j * (n + 1) + i; this.quadI(k, k + n + 1, k + n + 2, k + 1); }
    this.tint = keep; this.groundAO = g; return this;
  }

  // ---- stamped models
  prop(kit, name, x, y, z, ry = 0, s = 1, tint = 0xffffff, o = {}) {
    const m = kit?.models[name]; if (!m) return this;
    const rel = m.relief && !!this.solids;
    const b = this.buf('k:' + kit.name + (m.cut ? 'c' : rel ? 'r' : ''), 'k', () => Object.assign(new Buf('k', propMat(kit, { cut: m.cut, relief: rel })), { cast: true, kit }));
    this.push(x, y, z, ry, s, o.rx || 0, o.rz || 0, o.sy ?? s, o.sz ?? s);
    this.tint = rgb(tint); this.metal = o.metal || 0; const g = this.groundAO; this.groundAO = 0.5;
    const base = b.count;
    for (let i = 0; i < m.n; i++) this.v(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2], m.nrm[i * 3], m.nrm[i * 3 + 1], m.nrm[i * 3 + 2], m.uv[i * 2], m.uv[i * 2 + 1]);
    if (rel) { const S = shapeOf(m), u = this.unit, D = Math.min(0.12, Math.max(...m.ext) * u * 0.02); for (let i = 0; i < m.n; i++) b.k.push(S[i * 2] / u, D); }
    for (let i = 0; i < m.index.length; i += 3) this.tri(base + m.index[i], base + m.index[i + 1], base + m.index[i + 2]);
    this.groundAO = g; this.metal = 0; return this.pop();
  }
  // Blender model merged into the static batch. tint recolours tintable classes.
  model(m, x, y, z, ry = 0, s = 1, o = {}) {
    if (!m) return this;
    const snow = o.snow ?? this.snow, key = 'm' + (o.double ? 'd' : '') + (this.cast ? '' : '!') + (snow ? 's' + snow : '');
    let b = this.bufs.get(key);
    if (!b) { b = { kind: 'm', key, mat: modelMat({ det: 0.8, double: !!o.double, world: true, snow }), p: [], n: [], c: [], a: [], s: [], i: [], count: 0, cast: this.cast }; this.bufs.set(key, b); }
    this.push(x, y, z, ry, s, o.rx || 0, o.rz || 0, o.sy ?? s, o.sz ?? s);
    const e = this.M.elements, n = this.N3.elements, base = b.count;
    const T = o.tint != null ? new THREE.Color(o.tint).convertLinearToSRGB() : null, Gc = o.glow != null ? new THREE.Color(o.glow).convertLinearToSRGB() : null;
    const mul = o.mul != null ? new THREE.Color(o.mul).convertLinearToSRGB() : null;
    const S = this.lite ? null : shapeOf(m), carve = o.double || !this.solids ? 0 : 1 / Math.max(1e-3, Math.cbrt(Math.abs(this.M.determinant())));
    for (let i = 0; i < m.n; i++) {
      if (S) b.s.push(S[i * 2] * carve, S[i * 2 + 1]);
      const px = m.pos[i * 3], py = m.pos[i * 3 + 1], pz = m.pos[i * 3 + 2], nx = m.nrm[i * 3], ny = m.nrm[i * 3 + 1], nz = m.nrm[i * 3 + 2];
      b.p.push(e[0] * px + e[4] * py + e[8] * pz + e[12], e[1] * px + e[5] * py + e[9] * pz + e[13], e[2] * px + e[6] * py + e[10] * pz + e[14]);
      const ax = n[0] * nx + n[3] * ny + n[6] * nz, ay = n[1] * nx + n[4] * ny + n[7] * nz, az = n[2] * nx + n[5] * ny + n[8] * nz, l = Math.hypot(ax, ay, az) || 1;
      b.n.push(ax / l, ay / l, az / l);
      let r = m.col[i * 4], g = m.col[i * 4 + 1], bl = m.col[i * 4 + 2], k = m.col[i * 4 + 3];
      if (k === 9 || k === 10 || k === 15) { if (T) { r *= T.r; g *= T.g; bl *= T.b; } k = k === 9 ? 12 : k === 10 ? 1 : 4; }
      else if (k === 13) { const c = Gc || { r: 1, g: 0.7, b: 0.4 }; r *= c.r; g *= c.g; bl *= c.b; k = 8; }
      else if (mul && k !== 8) { r *= mul.r; g *= mul.g; bl *= mul.b; }
      b.c.push(r, g, bl, k); b.a.push(m.attr[i * 4], m.attr[i * 4 + 1], m.attr[i * 4 + 2] * (o.emit ?? 1), m.attr[i * 4 + 3]);
    }
    for (let i = 0; i < m.index.length; i += 3) this.flip ? b.i.push(base + m.index[i], base + m.index[i + 2], base + m.index[i + 1]) : b.i.push(base + m.index[i], base + m.index[i + 1], base + m.index[i + 2]);
    b.count += m.n; return this.pop();
  }
  // Alpha card. rect = [u0, v0, u1, v1]; anchored at bottom centre.
  card(tex, rect, x, y, z, w, h, ry, { tint = 0xffffff, sway = 1, lean = 0, nrm = null, ao0 = 0.6 } = {}) {
    const b = this.buf('l:' + tex.uuid, 'l', () => Object.assign(new Buf('l', leafMat(tex)), { cast: true, tex }));
    this.tint = rgb(tint); const g = this.groundAO, ao = this.ao; this.groundAO = 0;
    const c = Math.cos(ry), s = Math.sin(ry), hw = w / 2, N = nrm || [s * 0.5, 0.85, c * 0.5];
    const lx = s * lean, lz = c * lean;
    this.sway = 0; this.ao = ao * ao0;
    const i0 = this.v(x - c * hw, y, z + s * hw, ...N, rect[0], rect[3]), i1 = this.v(x + c * hw, y, z - s * hw, ...N, rect[2], rect[3]);
    this.sway = sway; this.ao = ao;
    const i2 = this.v(x + c * hw + lx, y + h, z - s * hw + lz, ...N, rect[2], rect[1]), i3 = this.v(x - c * hw + lx, y + h, z + s * hw + lz, ...N, rect[0], rect[1]);
    this.quadI(i0, i1, i2, i3); this.groundAO = g; this.sway = 0; return b;
  }

  // Decal `cell` of a 4x4 atlas, centred on c and spanned by the half axes u (right) and v (up).
  // ground(x, z) drapes a floor decal over uneven terrain.
  decal(map, cell, c, u, v, { alpha = 1, tint = 0xffffff, ground = null } = {}) {
    const b = this.buf('d:' + map.uuid, 'd', () => Object.assign(new Buf('d', decalMat(map)), { cast: false }));
    const keep = this.cur; this.cur = b;
    const g = this.groundAO, sn = this.snow; this.groundAO = 0; this.snow = 0; this.tint = rgb(tint); this.sway = alpha;
    const U = new THREE.Vector3(...u), V = new THREE.Vector3(...v), N = new THREE.Vector3().crossVectors(U, V).normalize();
    const n = ground ? 4 : 1, base = b.count, cu = (cell % 4) / 4, cv = (cell >> 2) / 4, e = 0.004, w = 0.25 - 2 * e;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const s = i / n * 2 - 1, t = j / n * 2 - 1, x = c[0] + U.x * s + V.x * t, z = c[2] + U.z * s + V.z * t;
      const y = ground ? ground(x, z) + c[1] : c[1] + U.y * s + V.y * t;
      this.v(x, y, z, N.x, N.y, N.z, cu + e + i / n * w, cv + e + (1 - j / n) * w);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = base + j * (n + 1) + i; this.quadI(k, k + 1, k + n + 2, k + n + 1); }
    this.groundAO = g; this.snow = sn; this.sway = 0; this.cur = keep; return this;
  }

  lamp(x, y, z, color, power = 20, range = 12, o = {}) {
    _v.set(x, y, z).applyMatrix4(this.M);
    const l = { x: _v.x, y: _v.y, z: _v.z, c: new THREE.Color(color), p: power, r: range, ...o }; this.lamps.push(l); return l;
  }

  // Bake lamp light into the spare vertex channel so distant lamps still read.
  bake(gain = 1) {
    if (!this.lamps.length) return;
    for (const b of this.bufs.values()) {
      if (b.kind === 'p' || b.kind === 'm') continue;
      for (let i = 0; i < b.count; i++) {
        const x = b.p[i * 3], y = b.p[i * 3 + 1], z = b.p[i * 3 + 2], nx = b.n[i * 3], ny = b.n[i * 3 + 1], nz = b.n[i * 3 + 2]; let s = 0;
        for (const l of this.lamps) {
          const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz, R = l.r * 1.3;
          if (d2 > R * R) continue;
          const d = Math.sqrt(d2) + 1e-3, w = 1 - d2 / (R * R), nd = Math.max(0, ((dx * nx + dy * ny + dz * nz) / d) * 0.7 + 0.3);
          s += l.p * 0.02 * w * w * nd / (1 + d2 * 0.12);
        }
        b.x[i * 4 + 1] = Math.min(1, s * gain / 4);
      }
    }
  }

  build() {
    const grp = new THREE.Group();
    this.solids?.settle();
    for (const b of this.bufs.values()) {
      if (!b.count) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      if (b.kind === 'm') { g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(b.c), 4, true)); g.setAttribute('aAttr', new THREE.BufferAttribute(new Uint8Array(b.a), 4, true)); if (b.s.length) g.setAttribute('aS', new THREE.Float32BufferAttribute(b.s, 2)); }
      else {
        g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setAttribute('aTint', new THREE.Float32BufferAttribute(b.c, 3));
        g.setAttribute('aX', new THREE.BufferAttribute(Uint8Array.from(b.x, v => Math.max(0, Math.min(255, v * 255))), 4, true));
        if (b.kind === 'k' && b.k.length) g.setAttribute('aS', new THREE.Float32BufferAttribute(b.k, 2));
        if (b.shaped) { g.setAttribute('aE', new THREE.Float32BufferAttribute(b.e, 4)); g.setAttribute('aK', new THREE.Float32BufferAttribute(b.k, 4)); }
      }
      g.setIndex(b.count > 65535 ? new THREE.Uint32BufferAttribute(b.i, 1) : new THREE.Uint16BufferAttribute(b.i, 1));
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, b.mat); mesh.receiveShadow = true; mesh.castShadow = b.cast !== false && b.kind !== 'p';
      mesh.matrixAutoUpdate = false;
      if (b.kind === 'd') mesh.renderOrder = 1;
      const cutTex = b.kind === 'l' ? b.tex : b.kind === 'k' && b.key.endsWith('c') ? b.kit.map : null;
      if (cutTex) mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: cutTex, alphaTest: 0.45 });
      grp.add(mesh);
    }
    return grp;
  }
}

export function disposeTree(o) {
  o.traverse(c => { if (c.geometry && !c.userData.shared) c.geometry.dispose(); if (c.userData.own) c.material.dispose(); c.customDepthMaterial?.dispose(); });
  o.removeFromParent();
}
