// Works out, once a district is built, what lies along every edge of every
// flat face: an outside corner, an inside corner, or more of the same surface.
// The surface shader reads the result to cut silhouettes out of its relief,
// round and wear arrises, gather grime in creases and fit panel seams.
import { FINISH, BASE, MAT, isCutout } from './materials.js';

export const OPEN = 0, CONVEX = 1, CONCAVE = 2, CHAMFER = 3, FREE = 4;
export const TEXELS = 6; // per face in the table
export const TABLE_W = 1020; // faces never straddle a row
const NAMES = Object.keys(MAT);
const OPAQUE = NAMES.map((k, i) => !isCutout(i) && ![5, 8, 12, 18].includes(BASE[k].mode));
const CELL = 4;

// Faces and solids noted while meshes are built.
export class Recorder {
  constructor() { this.faces = []; this.solids = []; this.rounds = []; this.cur = null; this.props = []; }
  solid(m, x0, y0, z0, x1, y1, z1, bevel = 0) {
    if (this.cur) return null;
    const M = m.m, hx = Math.abs(x1 - x0) / 2, hy = Math.abs(y1 - y0) / 2, hz = Math.abs(z1 - z0) / 2, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
    const s = { c: [cx, cy, cz], ax: [1, 0, 0, 0, 1, 0, 0, 0, 1], h: [hx, hy, hz], bevel, mat: m.mat, v0: m.n, m, aabb: true };
    if (M) {
      s.c = [M[0] * cx + M[1] * cy + M[2] * cz + M[3], M[4] * cx + M[5] * cy + M[6] * cz + M[7], M[8] * cx + M[9] * cy + M[10] * cz + M[11]];
      for (let i = 0; i < 3; i++) {
        const a = M[i], b = M[4 + i], c = M[8 + i], l = Math.hypot(a, b, c) || 1;
        s.ax[i * 3] = a / l; s.ax[i * 3 + 1] = b / l; s.ax[i * 3 + 2] = c / l; s.h[i] *= l;
        if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) / l < 0.9999) s.aabb = false;
      }
      s.bevel *= Math.hypot(M[0], M[4], M[8]);
    }
    const lo = [0, 0, 0], hi = [0, 0, 0];
    for (let k = 0; k < 3; k++) { const e = Math.abs(s.ax[k]) * s.h[0] + Math.abs(s.ax[3 + k]) * s.h[1] + Math.abs(s.ax[6 + k]) * s.h[2]; lo[k] = s.c[k] - e; hi[k] = s.c[k] + e; }
    s.lo = lo; s.hi = hi;
    this.solids.push(s); this.cur = s;
    return s;
  }
  close() { const s = this.cur; if (s) { s.v1 = s.m.n; this.cur = null; } }
  face(m, v0, nv, a, b, c, d) {
    if (!OPAQUE[m.mat]) return;
    const F = m.f, P = i => [F[i * 6], F[i * 6 + 1], F[i * 6 + 2]];
    this.faces.push({ m, v0, nv, p: d < 0 ? [P(a), P(b), P(c)] : [P(a), P(b), P(c), P(d)], s: this.cur, mat: m.mat });
  }
  // `wrap(j)` gives [turn 0..1, distance along the axis, girth radius] for laying a texture round it
  round(m, v0, nv, r, ax, ay, az, wrap = null, facet = false) {
    const M = m.m; let sc = 1;
    if (M) { const x = M[0] * ax + M[1] * ay + M[2] * az, y = M[4] * ax + M[5] * ay + M[6] * az, z = M[8] * ax + M[9] * ay + M[10] * az; ax = x; ay = y; az = z; sc = Math.hypot(M[0], M[4], M[8]); r *= sc; }
    this.rounds.push({ m, v0, nv, r, sc, ax, ay, az, mat: m.mat, wrap, facet });
  }
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);

function inSolid(s, x, y, z) {
  if (x < s.lo[0] || x > s.hi[0] || y < s.lo[1] || y > s.hi[1] || z < s.lo[2] || z > s.hi[2]) return false;
  if (s.aabb) return true;
  const dx = x - s.c[0], dy = y - s.c[1], dz = z - s.c[2], A = s.ax;
  return Math.abs(dx * A[0] + dy * A[1] + dz * A[2]) <= s.h[0] && Math.abs(dx * A[3] + dy * A[4] + dz * A[5]) <= s.h[1] && Math.abs(dx * A[6] + dy * A[7] + dz * A[8]) <= s.h[2];
}

// Spatial hash over the ground plane; very large things go in a short list.
class Hash {
  constructor() { this.cells = new Map(); this.big = []; }
  add(o, lo, hi) {
    const i0 = Math.floor(lo[0] / CELL), i1 = Math.floor(hi[0] / CELL), j0 = Math.floor(lo[2] / CELL), j1 = Math.floor(hi[2] / CELL);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 400) { this.big.push(o); return; }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = (i + 8192) * 16384 + j + 8192; let c = this.cells.get(k); if (!c) this.cells.set(k, c = []); c.push(o); }
  }
  at(x, z) { return this.cells.get((Math.floor(x / CELL) + 8192) * 16384 + Math.floor(z / CELL) + 8192) || EMPTY; }
}
const EMPTY = [];

function prepare(f) {
  const p = f.p, e1 = sub(p[1], p[0]), e2 = sub(p[p.length - 1], p[0]);
  let n = p.length === 4 ? cross(sub(p[2], p[0]), sub(p[3], p[1])) : cross(e1, e2);
  const area = len(n) / 2; if (area < 1e-5) return false;
  n = [n[0] / (area * 2), n[1] / (area * 2), n[2] / (area * 2)];
  f.n = n; f.area = area; f.d = dot(n, p[0]);
  const lo = [...p[0]], hi = [...p[0]];
  for (const q of p) for (let k = 0; k < 3; k++) { if (q[k] < lo[k]) lo[k] = q[k]; if (q[k] > hi[k]) hi[k] = q[k]; }
  f.lo = lo; f.hi = hi;
  // inward edge planes, needed only for loose sheets
  if (!f.s) f.ed = p.map((q, i) => { const t = sub(p[(i + 1) % p.length], q), w = cross(n, t), l = len(w) || 1; const g = [w[0] / l, w[1] / l, w[2] / l]; return [g[0], g[1], g[2], dot(g, q)]; });
  f.rect = false;
  if (p.length === 4) {
    const lu = len(e1), lv = len(e2);
    if (lu > 1e-4 && lv > 1e-4 && Math.abs(dot(e1, e2)) / (lu * lv) < 0.02 && len(sub(sub(p[2], p[1]), e2)) < 0.01 + 0.01 * Math.max(lu, lv)) {
      let U = [e1[0] / lu, e1[1] / lu, e1[2] / lu], o = p[0], su = lu, sv = lv;
      // keep v pointing up the face wherever it can
      if (Math.abs(U[1]) > Math.abs(e2[1] / lv) + 1e-3) { U = [e2[0] / lv, e2[1] / lv, e2[2] / lv]; o = p[1]; su = lv; sv = lu; }
      let V = cross(n, U);
      if (V[1] < -1e-3) { o = [o[0] + U[0] * su + V[0] * sv, o[1] + U[1] * su + V[1] * sv, o[2] + U[2] * su + V[2] * sv]; U = [-U[0], -U[1], -U[2]]; V = cross(n, U); }
      f.rect = true; f.o = o; f.U = U; f.V = V; f.su = su; f.sv = sv;
    }
  }
  return true;
}
function onFace(f, x, y, z, eps = 0) {
  for (const e of f.ed) if (e[0] * x + e[1] * y + e[2] * z - e[3] < -eps) return false;
  return true;
}

// ground height remembered on a half-metre lattice, since terrain can be costly
function lattice(G, q = 2) {
  const memo = new Map();
  return (x, z) => {
    const i = Math.round(x * q), j = Math.round(z * q), k = (i + 32768) * 65536 + j + 32768;
    let h = memo.get(k); if (h === undefined) memo.set(k, h = G(i / q, j / q)); return h;
  };
}

export class Survey {
  constructor(rec, ground = null, q = 2) {
    this.rec = rec; this.ground = ground && lattice(ground, q); this.cand = null; this.stamp = 0;
    this.S = new Hash(); this.H = new Hash(); this.faces = [];
    for (const s of rec.solids) if (OPAQUE[s.mat]) this.S.add(s, s.lo, s.hi);
    for (const f of rec.faces) {
      if (!prepare(f)) continue;
      this.faces.push(f);
      if (!f.s) this.H.add(f, [f.lo[0] - 0.1, 0, f.lo[2] - 0.1], [f.hi[0] + 0.1, 0, f.hi[2] + 0.1]);
    }
  }
  // gather the solids around one face so each probe tests only those
  focus(f) {
    const c = this.cand = [], st = ++this.stamp, m = 0.1, lo = f.lo, hi = f.hi;
    const take = L => { for (const s of L) { if (s.st === st) continue; s.st = st; if (s !== f.s && s.hi[0] > lo[0] - m && s.lo[0] < hi[0] + m && s.hi[1] > lo[1] - m && s.lo[1] < hi[1] + m && s.hi[2] > lo[2] - m && s.lo[2] < hi[2] + m) c.push(s); } };
    for (let i = Math.floor((lo[0] - m) / CELL); i <= Math.floor((hi[0] + m) / CELL); i++) for (let j = Math.floor((lo[2] - m) / CELL); j <= Math.floor((hi[2] + m) / CELL); j++) take(this.S.at(i * CELL + 1, j * CELL + 1));
    take(this.S.big);
    const c2 = this.loose = [];
    const take2 = L => { for (const s of L) { if (s.st === st) continue; s.st = st; if (s !== f && s.hi[0] > lo[0] - m && s.lo[0] < hi[0] + m && s.hi[1] > lo[1] - m && s.lo[1] < hi[1] + m && s.hi[2] > lo[2] - m && s.lo[2] < hi[2] + m) c2.push(s); } };
    for (let i = Math.floor((lo[0] - m) / CELL); i <= Math.floor((hi[0] + m) / CELL); i++) for (let j = Math.floor((lo[2] - m) / CELL); j <= Math.floor((hi[2] + m) / CELL); j++) take2(this.H.at(i * CELL + 1, j * CELL + 1));
    take2(this.H.big);
  }
  solidAt(x, y, z, skip) {
    if (this.cand) { const c = this.cand; for (let i = 0; i < c.length; i++) if (inSolid(c[i], x, y, z)) return c[i]; return null; }
    for (const s of this.S.at(x, z)) if (s !== skip && inSolid(s, x, y, z)) return s;
    for (const s of this.S.big) if (s !== skip && inSolid(s, x, y, z)) return s;
    return null;
  }
  // the first loose sheet crossed between a and b
  sheet(ax, ay, az, bx, by, bz, skip) {
    for (let pass = 0; pass < (this.loose ? 1 : 2); pass++) {
      const L = this.loose || (pass ? this.H.big : this.H.at((ax + bx) / 2, (az + bz) / 2));
      for (const f of L) {
        if (f === skip) continue;
        const n = f.n, da = n[0] * ax + n[1] * ay + n[2] * az - f.d, db = n[0] * bx + n[1] * by + n[2] * bz - f.d;
        if ((da > 0) === (db > 0)) continue;
        const t = da / (da - db);
        if (onFace(f, ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t, 0.002)) return f;
      }
    }
    return null;
  }

  // What lies beyond point E on an edge of face f, looking outward along O.
  probe(f, ex, ey, ez, ox, oy, oz, e) {
    const n = f.n, nx = n[0] * e, ny = n[1] * e, nz = n[2] * e, qx = ox * e, qy = oy * e, qz = oz * e, s = f.s;
    const own = s && s.bevel ? null : s;
    if (this.solidAt(ex - qx + nx, ey - qy + ny, ez - qz + nz, s)) return OPEN;
    const back = this.solidAt(ex + qx - nx, ey + qy - ny, ez + qz - nz, s);
    if (this.solidAt(ex + qx + nx, ey + qy + ny, ez + qz + nz, s)) return CONCAVE;
    if (this.ground && n[1] < 0.7) {
      const g = this.ground(ex + n[0] * 0.1, ez + n[2] * 0.1);
      if (ey > g - 3) {
        if (oy < -0.5 && ey - e < g + 0.02) return CONCAVE;
        if (ey < g - 0.05) return -1; // underground: whatever the rest of the edge is
      }
    }
    if (back) return OPEN;
    let g = this.sheet(ex - qx * 1.5 + nx, ey - qy * 1.5 + ny, ez - qz * 1.5 + nz, ex + qx * 1.5 + nx, ey + qy * 1.5 + ny, ez + qz * 1.5 + nz, f);
    if (g) return CONCAVE;
    g = this.sheet(ex + qx + nx, ey + qy + ny, ez + qz + nz, ex + qx - nx, ey + qy - ny, ez + qz - nz, f);
    if (g && dot(g.n, n) > 0.7) return OPEN;
    if (own) return CONVEX;
    if (s) return CHAMFER;
    g = this.sheet(ex - qx * 1.5 - nx, ey - qy * 1.5 - ny, ez - qz * 1.5 - nz, ex + qx * 1.5 - nx, ey + qy * 1.5 - ny, ez + qz * 1.5 - nz, f);
    if (g) { const c = g.n[0] * ox + g.n[1] * oy + g.n[2] * oz; return c > 0.8 ? CONVEX : c > 0.3 ? CHAMFER : OPEN; }
    return FREE;
  }

  // Classify one edge: [type, t0, t1] with the type holding between t0 and t1.
  edge(f, i) {
    const { o, U, V, su, sv } = f;
    // edges: 0 bottom (v=0), 1 right (u=su), 2 top (v=sv), 3 left (u=0)
    const along = i & 1 ? V : U, L = i & 1 ? sv : su, across = i & 1 ? su : sv;
    const out = i === 0 ? [-V[0], -V[1], -V[2]] : i === 1 ? U : i === 2 ? V : [-U[0], -U[1], -U[2]];
    const sx = o[0] + (i === 1 ? U[0] * su : i === 2 ? V[0] * sv : 0), sy = o[1] + (i === 1 ? U[1] * su : i === 2 ? V[1] * sv : 0), sz = o[2] + (i === 1 ? U[2] * su : i === 2 ? V[2] * sv : 0);
    const e = Math.min(0.03, Math.max(0.006, across * 0.3), f.s ? Math.max(0.004, f.thick * 0.4) : 1);
    const at = t => this.probe(f, sx + along[0] * t * L, sy + along[1] * t * L, sz + along[2] * t * L, out[0], out[1], out[2], e);
    const inset = Math.min(0.25, 0.02 / L);
    // cut the edge wherever a neighbour begins or ends, and probe between cuts
    const cuts = [0, 1];
    const n0 = Math.min(8, Math.ceil(L / 1.5));
    for (let k = 1; k < n0; k++) cuts.push(k / n0);
    const mark = (x, y, z) => { const t = ((x - sx) * along[0] + (y - sy) * along[1] + (z - sz) * along[2]) / L; if (t > 0.01 / L && t < 1 - 0.01 / L) cuts.push(t); };
    const mx = sx + along[0] * L / 2 + out[0] * e, my = sy + along[1] * L / 2 + out[1] * e, mz = sz + along[2] * L / 2 + out[2] * e;
    const hx = Math.abs(along[0]) * L / 2 + e * 2, hy = Math.abs(along[1]) * L / 2 + e * 2, hz = Math.abs(along[2]) * L / 2 + e * 2;
    const touches = b => b.hi[0] > mx - hx && b.lo[0] < mx + hx && b.hi[1] > my - hy && b.lo[1] < my + hy && b.hi[2] > mz - hz && b.lo[2] < mz + hz;
    if (this.cand) for (const b of this.cand) if (touches(b)) { mark(...b.lo); mark(...b.hi); }
    if (this.loose) for (const b of this.loose) if (touches(b)) { mark(...b.lo); mark(...b.hi); }
    if (this.ground && Math.abs(along[1]) > 0.5) mark(sx, this.ground(sx + f.n[0] * 0.1, sz + f.n[2] * 0.1), sz);
    cuts.sort((a, b) => a - b);
    const ts = [];
    for (let k = 0; k + 1 < cuts.length; k++) { const a = cuts[k], b = cuts[k + 1]; if ((b - a) * L > 0.008 || cuts.length === 2) ts.push(Math.min(1 - inset * 0.2, Math.max(inset * 0.2, (a + b) / 2))); }
    if (!ts.length) ts.push(0.5);
    const K = ts.length, T = k => ts[k];
    const C = []; let same = true, first = -1;
    for (let k = 0; k < K; k++) { const c = at(T(k)); C.push(c); if (c < 0) continue; if (first < 0) first = c; else if (c !== first) same = false; }
    if (same) return [Math.max(first, OPEN), 0, 1];
    for (let k = 1; k < K; k++) if (C[k] < 0) C[k] = C[k - 1];
    for (let k = K - 2; k >= 0; k--) if (C[k] < 0) C[k] = C[k + 1];
    const span = (k, j) => (j === K - 1 ? 1 : (T(j) + T(j + 1)) / 2) - (k === 0 ? 0 : (T(k) + T(k - 1)) / 2);
    // keep the longest run of one telling kind
    let best = null;
    for (let k = 0; k < K;) {
      let j = k; while (j + 1 < K && C[j + 1] === C[k]) j++;
      const kind = C[k];
      if (kind === CONVEX || kind === CONCAVE || kind === CHAMFER) { const score = span(k, j) * (kind === CONCAVE ? 0.8 : 1); if (!best || score > best.score) best = { k, j, kind, score }; }
      k = j + 1;
    }
    if (!best) return [OPEN, 0, 1];
    const refine = (a, b) => { for (let r = 0; r < 5; r++) { const m = (a + b) / 2, c = at(m); if (c === best.kind || c < 0) a = m; else b = m; } return a; };
    const t0 = best.k === 0 ? 0 : refine(T(best.k), T(best.k - 1)), t1 = best.j === K - 1 ? 1 : refine(T(best.j), T(best.j + 1));
    return [best.kind, t0, t1];
  }
}

// thickness of the solid behind a face
function thickness(f) {
  if (!f.s) return 1;
  let best = 0, t = 1;
  for (let i = 0; i < 3; i++) { const c = Math.abs(f.n[0] * f.s.ax[i * 3] + f.n[1] * f.s.ax[i * 3 + 1] + f.n[2] * f.s.ax[i * 3 + 2]); if (c > best) { best = c; t = f.s.h[i] * 2; } }
  return t;
}

export function extra(m) {
  if (!m.rel) { const b = new ArrayBuffer(m.n * 8); m.rel = { buf: b, id: new Float32Array(b), cv: new Int8Array(b) }; }
  return m.rel;
}
// radius of curvature, 2 cm to 80 m in one byte
export const packR = r => Math.max(1, Math.min(127, Math.round(1 + Math.log2(Math.max(r, 0.02) / 0.02) * 10.5)));

// Analyse everything recorded and write per-vertex references plus the face table.
// `near(x, z)` limits the work to places a player can get close to.
export function survey(rec, { ground = null, near = null, base = 0, table = [], budget = 1e9, q = 2 } = {}) {
  const S = new Survey(rec, ground, q); ground = S.ground;
  let count = base, pick = [];
  for (const f of S.faces) {
    if (!f.rect) continue;
    const F = FINISH[f.mat];
    if (!F.fam || Math.min(f.su, f.sv) < 0.025 || Math.max(f.su, f.sv) < 0.12) continue;
    const cx = (f.lo[0] + f.hi[0]) / 2, cz = (f.lo[2] + f.hi[2]) / 2;
    if (near && !near(cx, cz, Math.max(f.hi[0] - f.lo[0], f.hi[2] - f.lo[2]) / 2)) continue;
    if (ground) {
      const g0 = ground(cx, cz), up = g0 < -1e3 ? 0 : f.lo[1] - g0;
      if (up > 14) continue; // too far overhead for any of this to show
      f.rank = Math.min(f.area, 20) * (F.cut ? 3 : 1) / (1 + Math.max(0, up - 3) * 0.5);
    }
    pick.push(f);
  }
  if (pick.length > budget) pick = pick.sort((a, b) => (b.rank || 0) - (a.rank || 0)).slice(0, budget);
  for (const f of pick) {
    const cx = (f.lo[0] + f.hi[0]) / 2, cz = (f.lo[2] + f.hi[2]) / 2;
    f.thick = thickness(f); S.focus(f);
    const E = f.edges = [0, 1, 2, 3].map(i => S.edge(f, i));
    // how far up the face the ground reaches
    let foot = -1e4;
    if (ground && f.V[1] > 0.7) { const g = ground(f.o[0] + f.U[0] * f.su / 2 + f.n[0] * 0.2, f.o[2] + f.U[2] * f.su / 2 + f.n[2] * 0.2); foot = (g - f.o[1]) / f.V[1]; if (g - f.hi[1] > 3) foot = -1e4; else if (foot > f.sv) continue; }
    f.foot = foot;
    const lim = Math.min(f.thick * 0.3, Math.min(f.su, f.sv) * 0.25);
    const seed = ((Math.floor(cx * 13.7) * 31 + Math.floor(cz * 7.3) * 17 + Math.floor(f.o[1] * 3.1)) & 1023) / 1024;
    table.push(f.o[0], f.o[1], f.o[2], f.su, f.U[0], f.U[1], f.U[2], f.sv, f.n[0], f.n[1], f.n[2], lim);
    for (const [k, a] of E) table.push(k * 2 + a);
    for (const [, , b] of E) table.push(b);
    table.push(foot, seed, f.s ? f.s.bevel : 0, f.thick);
    const R = extra(f.m); count++;
    f.id = count;
    for (let i = f.v0; i < f.v0 + f.nv; i++) R.id[i * 2] = count;
  }
  S.cand = S.loose = null;
  // chamfer strips of bevelled boxes wear along their whole length
  for (const s of rec.solids) if (s.bevel && s.v1 > s.v0 && FINISH[s.mat].fam) {
    const R = extra(s.m);
    for (let i = s.v0; i < s.v1; i++) if (!R.id[i * 2]) { R.id[i * 2] = -1; R.cv[i * 8 + 4] = 100; }
  }
  for (const r of rec.rounds) {
    const F = FINISH[r.mat], d = BASE[F.name];
    if (F.depth < 0.012 || r.r < 0.06) continue;
    const tri = d.mode === 16 || d.mode === 20;
    if (!tri && (!r.wrap || d.uv > 1)) continue;
    const R = extra(r.m), l = Math.hypot(r.ax, r.ay, r.az) || 1, q = packR(r.r), m = r.m;
    if (!tri && !m.uv) m.uv = new Float32Array(m.cap * 2);
    for (let j = 0; j < r.nv; j++) {
      const i = r.v0 + j, o = i * 8;
      R.id[i * 2] = tri ? (r.facet ? -3 : 0) : -2;
      R.cv[o + 4] = r.ax / l * 127; R.cv[o + 5] = r.ay / l * 127; R.cv[o + 6] = r.az / l * 127; R.cv[o + 7] = q;
      if (!tri) { // a whole number of tiles round the girth hides the join
        const [a, v, g] = r.wrap(j), girth = Math.max(1, Math.round(g * r.sc * 2 * Math.PI / d.size)) * d.size;
        m.uv[i * 2] = a * girth; m.uv[i * 2 + 1] = v * r.sc;
      }
    }
  }
  for (const p of rec.props) { const R = extra(p.m); for (let i = p.v0; i < p.v0 + p.nv; i++) R.id[i * 2] = -4; }
  S.table = table; S.count = count;
  return S;
}

// Cut real chamfers, a centimetre or so wide, along the exposed arrises of
// joinery-sized boxes. Each face gives up a strip and lays half the chamfer,
// so the two halves meet on the diagonal. Returns how many edges were cut.
export function chamfer(S, budget = 6000) {
  const bySolid = new Map();
  for (const f of S.faces) if (f.s && !f.s.bevel) { let L = bySolid.get(f.s); if (!L) bySolid.set(f.s, L = []); L.push(f); }
  let cut = 0;
  const list = [];
  for (const [s, L] of bySolid) {
    const F = FINISH[s.mat], lo = Math.min(...s.h) * 2, hi = Math.max(...s.h) * 2;
    if (F.cut || !F.fam || F.fam === 5 || F.fam === 6 || F.fam === 7 || lo < 0.03 || hi > 8 || hi < 0.25) continue;
    if (L.some(f => !f.edges || f.nv !== 4 || f.m.u8[f.v0 * 24 + 21])) continue;
    list.push([s, L, lo]);
  }
  list.sort((a, b) => (b[1][0].rank || 0) - (a[1][0].rank || 0));
  for (const [s, L, lo] of list) {
    if (cut > budget) break;
    const e = Math.min(0.012, Math.max(0.004, lo * 0.12));
    const m = s.m, full = (f, i) => f.edges[i][0] === CONVEX && f.edges[i][1] === 0 && f.edges[i][2] === 1;
    const P = (f, a, b, d = 0) => [0, 1, 2].map(k => f.o[k] + f.U[k] * a + f.V[k] * b - f.n[k] * d);
    // an edge is cut only when the face across it agrees
    const mid = (f, i) => P(f, i === 1 ? f.su : i === 3 ? 0 : f.su / 2, i === 2 ? f.sv : i === 0 ? 0 : f.sv / 2);
    const mids = new Map(L.map(f => [f, [0, 1, 2, 3].map(i => mid(f, i))]));
    const on = new Map();
    for (const f of L) on.set(f, [0, 1, 2, 3].map(i => full(f, i) && L.some(g => g !== f && mids.get(g).some((q, j) => full(g, j) && Math.abs(q[0] - mids.get(f)[i][0]) + Math.abs(q[1] - mids.get(f)[i][1]) + Math.abs(q[2] - mids.get(f)[i][2]) < 0.004))));
    if (![...on.values()].some(c => c.some(Boolean))) continue;
    const add = [];
    const keep = [m.m, m.col, m.mat, m.em, m.aux, m.bone, m.ao, m.aoFn, m.rec];
    m.m = null; m.aoFn = null; m.rec = null; m.ao = 1;
    for (const f of L) {
      const c = on.get(f); if (!c.some(Boolean)) continue;
      const [b0, r0, t0, l0] = c.map(v => (v ? e : 0));
      const q = f.v0 * 24; m.col = [m.u8[q + 16], m.u8[q + 17], m.u8[q + 18]]; m.mat = f.mat; m.em = 0; m.aux = m.u8[q + 22]; m.bone = m.u8[q + 23];
      // pull the corners in
      const shade = [];
      for (let i = 0; i < 4; i++) {
        const v = (f.v0 + i) * 6, d = [m.f[v] - f.o[0], m.f[v + 1] - f.o[1], m.f[v + 2] - f.o[2]];
        const a = dot(d, f.U) > f.su / 2 ? f.su - r0 : l0, b = dot(d, f.V) > f.sv / 2 ? f.sv - t0 : b0, p = P(f, a, b);
        m.f[v] = p[0]; m.f[v + 1] = p[1]; m.f[v + 2] = p[2]; shade.push(m.u8[(f.v0 + i) * 24 + 19] / 255);
      }
      const sh = shade.reduce((x, y) => x + y) / 4;
      const A0 = l0, A1 = f.su - r0, B0 = b0, B1 = f.sv - t0, h = e / 2;
      const vert = (p, n) => { const i = m.v(p[0], p[1], p[2], n[0], n[1], n[2], sh); add.push(i); return i; };
      const tilt = (dir, k) => { const n = [0, 1, 2].map(j => f.n[j] * (1 - k) + dir[j] * k), l = len(n); return n.map(x => x / l); };
      const neg = v => v.map(x => -x);
      // [inner a, inner b] -> [outer a, outer b], counter-clockwise seen from outside
      const sides = [[[A0, B0], [A1, B0], [A0, h], [A1, h], neg(f.V)], [[A1, B0], [A1, B1], [f.su - h, B0], [f.su - h, B1], f.U], [[A1, B1], [A0, B1], [A1, f.sv - h], [A0, f.sv - h], f.V], [[A0, B1], [A0, B0], [h, B1], [h, B0], neg(f.U)]];
      sides.forEach(([i0, i1, o0, o1, dir], i) => {
        if (!c[i]) return; cut++;
        const n0 = tilt(dir, 0.1), n1 = tilt(dir, 0.5);
        const v = vert(P(f, ...i0), n0); vert(P(f, ...o0, h), n1); vert(P(f, ...o1, h), n1); vert(P(f, ...i1), n0);
        m.idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
      });
      // corners where two cut edges meet: a third of the corner each
      [[3, 0, A0, B0, 0, 0], [0, 1, A1, B0, f.su, 0], [1, 2, A1, B1, f.su, f.sv], [2, 3, A0, B1, 0, f.sv]].forEach(([i, j, a, b, ca, cb]) => {
        if (!c[i] || !c[j]) return;
        const dir = [0, 1, 2].map(k => sides[i][4][k] + sides[j][4][k]), n = tilt(dir, 0.5);
        const ctr = P(f, ca + (a - ca) * 2 / 3, cb + (b - cb) * 2 / 3, e * 2 / 3);
        const v = vert(P(f, a, b), tilt(dir, 0.2));
        vert(P(f, ...sides[i][3], h), n); vert(ctr, n); vert(P(f, ...sides[j][2], h), n);
        m.idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
      });
      // the table now describes the smaller face, its cut edges marked as chamfered
      const t = (f.id - 1) * TEXELS * 4, o = P(f, A0, B0);
      S.table[t] = o[0]; S.table[t + 1] = o[1]; S.table[t + 2] = o[2]; S.table[t + 3] = A1 - A0; S.table[t + 7] = B1 - B0;
      for (let i = 0; i < 4; i++) if (c[i]) S.table[t + 12 + i] = CHAMFER * 2;
      S.table[t + 20] -= b0; S.table[t + 22] = e;
    }
    [m.m, m.col, m.mat, m.em, m.aux, m.bone, m.ao, m.aoFn, m.rec] = keep;
    const R = m.rel;
    if (R.id.length < m.n * 2) { const b = new ArrayBuffer(Math.ceil(m.n * 1.3) * 8); new Uint8Array(b).set(new Uint8Array(R.buf)); m.rel = { buf: b, id: new Float32Array(b), cv: new Int8Array(b) }; }
    for (const i of add) { m.rel.id[i * 2] = -1; m.rel.cv[i * 8 + 4] = 90; }
  }
  return cut;
}

export function packTable(table) {
  const per = TABLE_W / TEXELS, n = Math.max(1, table.length / (TEXELS * 4)), rows = Math.ceil(n / per);
  const d = new Float32Array(TABLE_W * 4 * rows); d.set(table);
  return { d, w: TABLE_W, h: rows };
}

// Average colour of floors and of walls on a coarse lattice, for bounced light.
export function albedoField(meshes, cell = 6) {
  const G = new Map(), Wl = new Map();
  const add = (M, k, r, g, b, w) => { let a = M.get(k); if (!a) M.set(k, a = [0, 0, 0, 0]); a[0] += r * w; a[1] += g * w; a[2] += b * w; a[3] += w; };
  const all = [0, 0, 0, 0];
  for (const m of meshes) {
    if (m.layer > 1) continue;
    const I = m.idx, F = m.f, U = m.u8, stride = I.length > 30000 ? 15 : 6;
    for (let i = 0; i < I.length; i += stride) {
      const a = I[i], q = FINISH[U[a * 24 + 20]]; if (!q.fam) continue;
      const A = a * 6, B = I[i + 1] * 6, C = I[i + 2] * 6;
      const ux = F[B] - F[A], uy = F[B + 1] - F[A + 1], uz = F[B + 2] - F[A + 2], vx = F[C] - F[A], vy = F[C + 1] - F[A + 1], vz = F[C + 2] - F[A + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); if (l < 1e-6) continue;
      const o = a * 24, r = (U[o + 16] / 255) ** 2.2, g = (U[o + 17] / 255) ** 2.2, b = (U[o + 18] / 255) ** 2.2;
      const k = (Math.floor((F[A] + F[B] + F[C]) / 3 / cell) + 4096) * 8192 + Math.floor((F[A + 2] + F[B + 2] + F[C + 2]) / 3 / cell) + 4096;
      if (ny / l > 0.7) { add(G, k, r, g, b, l); all[0] += r * l; all[1] += g * l; all[2] += b * l; all[3] += l; } else if (Math.abs(ny / l) < 0.4) add(Wl, k, r, g, b, l);
    }
  }
  const def = all[3] ? [all[0] / all[3], all[1] / all[3], all[2] / all[3]] : [0.2, 0.2, 0.2];
  const get = (M, x, z, out) => {
    const ci = Math.floor(x / cell) + 4096, cj = Math.floor(z / cell) + 4096; let r = def[0], g = def[1], b = def[2], w = 1;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = M.get((ci + i) * 8192 + cj + j); if (a) { r += a[0]; g += a[1]; b += a[2]; w += a[3]; } }
    out[0] = r / w; out[1] = g / w; out[2] = b / w; return out;
  };
  return { ground: (x, z, o = [0, 0, 0]) => get(G, x, z, o), wall: (x, z, o = [0, 0, 0]) => get(Wl, x, z, o) };
}
