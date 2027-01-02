// Geometry for built scenery. Every face knows its own frame and how far each
// of its edges lies, so the shader can march relief through it, cut the
// silhouette at free edges, wear those edges and lay out panel seams.
// Pure arrays: no renderer needed.

// How each scanned surface behaves.
//   d     relief depth as a share of one texture tile (0 = smooth)
//   wear  how readily free edges chip or polish
//   seam  panel size in metres for manufactured cladding
//   metal share of the scanned metalness to use
//   dirt  how much grime gathers
//   chip  how much free edges crumble
const S = (d, o = {}) => ({ d, wear: 0.5, seam: 0, metal: 0, dirt: 1, chip: 0, gloss: 0.5, ...o });
export const SURFACES = {
  stone: S(0.034, { wear: 0.6, chip: 1, gloss: 0.1 }), ashlar: S(0.012, { wear: 0.5, chip: 0.5, gloss: 0.15 }), brick: S(0.016, { wear: 0.5, chip: 0.7, gloss: 0.1 }), cobble: S(0.022, { gloss: 0.2 }),
  rock: S(0.03, { chip: 1, gloss: 0.1 }), cliff: S(0.03, { chip: 1 }), basalt: S(0.026, { chip: 1 }), moss: S(0.022, { gloss: 0.1 }), scree: S(0.022), gravel: S(0.012),
  bark: S(0.035, { wear: 0, dirt: 0.3, gloss: 0.1 }), soil: S(0.014, { gloss: 0 }), dirt: S(0.01, { gloss: 0 }), mud: S(0.014, { gloss: 0.3 }), burnt: S(0.014, { gloss: 0 }),
  regolith: S(0.012, { gloss: 0 }), snow: S(0.01, { gloss: 0.2 }), slush: S(0.01), sand: S(0.008, { gloss: 0 }), dune: S(0.008, { gloss: 0 }),
  grass: S(0.008, { gloss: 0 }), meadow: S(0.01, { gloss: 0 }), forest: S(0.012, { gloss: 0 }), leaves: S(0.012, { gloss: 0 }),
  asphalt: S(0.006, { gloss: 0.2 }), paving: S(0.008, { wear: 0.5, chip: 0.3 }), concrete: S(0.005, { wear: 0.7, chip: 0.4, gloss: 0.3 }),
  slab: S(0.008, { wear: 0.7, chip: 0.4 }), facade: S(0.012), wall: S(0, { wear: 0.6, chip: 0.3, gloss: 0.3 }),
  planks: S(0.008, { wear: 0.8, gloss: 0.3 }), floor: S(0.003, { wear: 0.6, gloss: 0.8 }),
  iron: S(0.016, { metal: 0.4, wear: 0.8, gloss: 0.6 }), plate: S(0.008, { metal: 0.5, wear: 0.9, gloss: 0.8 }), tread: S(0.005, { metal: 0.35, wear: 0.8, gloss: 0.6, dirt: 0.7 }),
  paint: S(0.004, { wear: 1, seam: 1.6, gloss: 0.8, dirt: 0.7 }), rubber: S(0.004, { gloss: 0.4 }),
  plaster: S(0, { wear: 0.6, dirt: 0.6, gloss: 0.3 }), tiles: S(0, { wear: 0.4, dirt: 0.5, gloss: 1 }), terrazzo: S(0, { wear: 0.3, dirt: 0.4, gloss: 1 }),
  marble: S(0, { wear: 0.3, dirt: 0.3, gloss: 1 }), carpet: S(0, { wear: 0.2, dirt: 0.5, gloss: 0 }), hessian: S(0, { wear: 0.2, gloss: 0 }),
  plain: S(0, { wear: 0.8, dirt: 0.5, gloss: 0.8 }),
};
export const surfaceOf = m => SURFACES[m] || S(0);
export const hasRelief = m => surfaceOf(m).d > 0;

export const FLAT = 0, ROUND = 1, LOOSE = 2;

// ---------------------------------------------------------------- vectors
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// Column-major 4x4 helpers.
export const point = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
export const axes = m => [[m[0], m[1], m[2]], [m[4], m[5], m[6]], [m[8], m[9], m[10]]];
export const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

// ---------------------------------------------------------------- neighbours
// The solid shapes of a scene, to tell free edges from joined ones.
export class Solids {
  constructor(ground = null) { this.list = []; this.ground = ground; }
  // A box standing on the origin of matrix m.
  box(m, w, h, d) {
    const A = axes(m), c = point(m, [0, h / 2, 0]), e = [w / 2, h / 2, d / 2];
    const r = [0, 1, 2].map(i => Math.abs(A[0][i]) * e[0] + Math.abs(A[1][i]) * e[1] + Math.abs(A[2][i]) * e[2]);
    const s = { A, c, e, lo: add(c, r, -1), hi: add(c, r), round: false }; this.list.push(s); return s;
  }
  cyl(m, rad, h, top = rad) { const s = this.box(m, rad * 2, h, rad * 2); s.round = true; s.top = top / rad; return s; }
  near(s, pad = 0.2) { return this.list.filter(o => o !== s && o.lo[0] < s.hi[0] + pad && o.hi[0] > s.lo[0] - pad && o.lo[1] < s.hi[1] + pad && o.hi[1] > s.lo[1] - pad && o.lo[2] < s.hi[2] + pad && o.hi[2] > s.lo[2] - pad); }
  static holds(o, p) {
    const d = [p[0] - o.c[0], p[1] - o.c[1], p[2] - o.c[2]], x = dot(d, o.A[0]), y = dot(d, o.A[1]), z = dot(d, o.A[2]);
    if (Math.abs(y) > o.e[1]) return false;
    if (o.round) { const r = o.e[0] * (1 + (o.top - 1) * (y / o.e[1] * 0.5 + 0.5)); return x * x + z * z < r * r; }
    return Math.abs(x) < o.e[0] && Math.abs(z) < o.e[2];
  }
  filled(near, p) { return (this.ground && p[1] < this.ground(p[0], p[2]) + 0.01) || near.some(o => Solids.holds(o, p)); }
  // Is the edge from a to b, between faces facing n1 and n2, open to the air?
  free(near, a, b, n1, n2, eps = 0.03) {
    for (const t of [0.1, 0.5, 0.9]) {
      const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      if (this.filled(near, add(add(p, n1, eps), n2, -eps)) || this.filled(near, add(add(p, n2, eps), n1, -eps))) return false;
    }
    return true;
  }
}

// ---------------------------------------------------------------- batch
export class SolidBatch {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.a = []; this.b = []; this.e = []; this.f = []; this.x = []; this.cut = false; }
  get count() { return this.p.length / 3; }
  v(p, n, u, col, A, B, E, F, X) {
    this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.u.push(u[0], u[1]); this.c.push(col[0], col[1], col[2]);
    this.a.push(A[0], A[1], A[2], A[3]); this.b.push(B[0], B[1], B[2], B[3]); this.e.push(E[0], E[1], E[2], E[3]); this.f.push(F[0], F[1], F[2], F[3]);
    if (X) this.x.push(X[0], X[1], X[2], X[3]);
    return this.count - 1;
  }
  // Triangle wound to face along n.
  tri(i, j, k, n) {
    const P = this.p, a = [P[j * 3] - P[i * 3], P[j * 3 + 1] - P[i * 3 + 1], P[j * 3 + 2] - P[i * 3 + 2]], b = [P[k * 3] - P[i * 3], P[k * 3 + 1] - P[i * 3 + 1], P[k * 3 + 2] - P[i * 3 + 2]];
    const c = cross(a, b); if (dot(c, c) < 1e-14) return;
    if (dot(c, n) < 0) this.i.push(i, k, j); else this.i.push(i, j, k);
  }
  quad(i, j, k, l, n) { this.tri(i, j, k, n); this.tri(i, k, l, n); }

  // A box standing on the origin of m.
  // o: { tile, depth, bevel, solids, self, base, local, extra }
  box(m, w, h, d, col, o = {}) {
    const A = axes(m), c = point(m, [0, h / 2, 0]), E = [w / 2, h / 2, d / 2], tile = o.tile || 3;
    const near = o.solids && o.self ? o.solids.near(o.self) : [];
    const corner = s => add(add(add(c, A[0], s[0] * E[0]), A[1], s[1] * E[1]), A[2], s[2] * E[2]);
    // open[k][i][j]: the edge running along axis k on side i, j of the other two axes
    const open = {};
    const key = (k, s) => `${k}${s[(k + 1) % 3] > 0 ? 1 : 0}${s[(k + 2) % 3] > 0 ? 1 : 0}`;
    for (let k = 0; k < 3; k++) for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const s = [0, 0, 0]; s[(k + 1) % 3] = i; s[(k + 2) % 3] = j;
      const s0 = s.slice(), s1 = s.slice(); s0[k] = -1; s1[k] = 1;
      open[key(k, s)] = o.solids ? o.solids.free(near, corner(s0), corner(s1), mul(A[(k + 1) % 3], i), mul(A[(k + 2) % 3], j), Math.min(0.04, Math.max(0.012, Math.min(w, h, d) * 0.3))) : o.open !== false;
    }
    const least = Math.min(w, h, d), bev = Math.min(o.bevel || 0, least * 0.2);
    const width = (k, s) => (open[key(k, s)] ? bev : 0);
    const base = o.base ?? 0;

    // frame of each face
    const faces = [];
    for (let f = 0; f < 3; f++) for (const sg of [-1, 1]) {
      const N = mul(A[f], sg), g = (f + 1) % 3, q = (f + 2) % 3;
      // keep textures upright and continuous across neighbouring boxes
      const ax = Math.abs(N[0]), ay = Math.abs(N[1]), az = Math.abs(N[2]);
      let T, B;
      if (o.local) { T = A[f === 0 ? 2 : 0]; B = A[f === 1 ? 2 : 1]; }
      else {
        const wt = ay > ax && ay > az ? [1, 0, 0] : ax > az ? [0, 0, 1] : [1, 0, 0], wb = ay > ax && ay > az ? [0, 0, 1] : [0, -1, 0];
        const ta = Math.abs(dot(A[g], wt)) >= Math.abs(dot(A[q], wt)) ? g : q, tb = ta === g ? q : g;
        T = mul(A[ta], dot(A[ta], wt) < 0 ? -1 : 1); B = mul(A[tb], dot(A[tb], wb) < 0 ? -1 : 1);
      }
      const ta = Math.abs(dot(A[g], T)) > 0.5 ? g : q, tb = ta === g ? q : g, st = dot(A[ta], T) < 0 ? -1 : 1, sb = dot(A[tb], B) < 0 ? -1 : 1;
      const isOpen = (axis, side) => { const s = [0, 0, 0]; s[f] = sg; s[axis] = side; return open[key(axis === ta ? tb : ta, s)]; };
      const flags = (isOpen(ta, -st) ? 1 : 0) | (isOpen(ta, st) ? 2 : 0) | (isOpen(tb, -sb) ? 4 : 0) | (isOpen(tb, sb) ? 8 : 0);
      const depth = Math.min(o.depth || 0, E[f] * 0.8, Math.min(E[ta], E[tb]) * 0.5);
      if (flags && depth > 0) this.cut = true;
      const off = o.local ? (f === 0 ? E[2] : E[0]) : 0, offv = o.local ? E[tb] : 0;
      const FA = [...T, 1 / tile], FB = [...B, depth];
      const vert = (p, n, bevelled) => {
        const r = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], x = dot(r, T), y = dot(r, B);
        const uv = o.local ? [(x + off) / tile, (y + offv) / tile] : [dot(p, T) / tile, dot(p, B) / tile];
        return this.v(p, n, uv, col, FA, bevelled ? [...B, 0] : FB, [x + E[ta], E[ta] - x, y + E[tb], E[tb] - y], [FLAT, flags, bevelled ? 1 : 0, p[1] - base], o.extra);
      };
      faces[f * 2 + (sg > 0 ? 1 : 0)] = { N, vert, f, sg };
    }
    // position of the vertex of face f at corner s
    const at = (f, s) => {
      const p = [0, 0, 0];
      for (let k = 0; k < 3; k++) p[k] = k === f ? s[k] * E[k] : s[k] * (E[k] - width(3 - f - k, s));
      return add(add(add(c, A[0], p[0]), A[1], p[1]), A[2], p[2]);
    };
    const face = (f, sg) => faces[f * 2 + (sg > 0 ? 1 : 0)];
    for (const F of faces) {
      const g = (F.f + 1) % 3, q = (F.f + 2) % 3;
      const id = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const s = [0, 0, 0]; s[F.f] = F.sg; s[g] = i; s[q] = j; return F.vert(at(F.f, s), F.N, false); });
      this.quad(...id, F.N);
    }
    if (bev <= 0) return;
    for (let k = 0; k < 3; k++) for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const g = (k + 1) % 3, q = (k + 2) % 3, s = [0, 0, 0]; s[g] = i; s[q] = j;
      if (!width(k, s)) continue;
      const F1 = face(g, i), F2 = face(q, j), n = unit(add(F1.N, F2.N)), s0 = s.slice(), s1 = s.slice(); s0[k] = -1; s1[k] = 1;
      this.quad(F1.vert(at(g, s0), F1.N, true), F1.vert(at(g, s1), F1.N, true), F1.vert(at(q, s1), F2.N, true), F1.vert(at(q, s0), F2.N, true), n);
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      const s = [x, y, z], F = [0, 1, 2].map(f => face(f, s[f]));
      this.tri(...[0, 1, 2].map(f => F[0].vert(at(f, s), F[f].N, true)), unit(add(add(F[0].N, F[1].N), F[2].N)));
    }
  }

  // A tapered tube from a to b with radii r0 and r1.
  // o: { tile, depth, seg, caps, open0, open1, base, v0 }
  tube(a, b, r0, r1, col, o = {}) {
    const ax = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...ax); if (L < 1e-5) return;
    const Y = mul(ax, 1 / L), X = unit(cross(Math.abs(Y[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], Y)), Z = cross(X, Y);
    const tile = o.tile || 3, seg = o.seg || 16, rm = (r0 + r1) / 2, reps = Math.max(1, Math.round(Math.PI * 2 * rm / tile));
    const depth = Math.min(o.depth || 0, Math.min(r0, r1) * 0.3, L * 0.4), base = o.base ?? 0, v0 = o.v0 || 0;
    const B = mul(Y, -1), flags = (o.open1 ? 4 : 0) | (o.open0 ? 8 : 0); // v runs down the tube
    if (depth > 0) this.cut = true;
    const slope = (r0 - r1) / L, first = this.count;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg * Math.PI * 2, dir = add(mul(X, Math.cos(t)), Z, Math.sin(t)), n = unit(add(dir, Y, slope));
      for (const [e, r, y] of [[a, r0, 0], [b, r1, L]]) {
        const rad = mul(dir, r), p = add(e, rad);
        // u grows with the angle, whose direction is cross(dir, Y)
        this.v(p, n, [i / seg * reps, (v0 - y) / tile], col, [...rad, reps / (Math.PI * 2)], [...B, depth], [1e3, 1e3, L - y, y], [ROUND, flags, 1 / tile, p[1] - base], o.extra);
      }
    }
    for (let i = 0; i < seg; i++) {
      const k = first + i * 2, t = (i + 0.5) / seg * Math.PI * 2;
      this.quad(k, k + 2, k + 3, k + 1, add(mul(X, Math.cos(t)), Z, Math.sin(t)));
    }
    if (o.caps === false) return;
    for (const [e, r, sg, isOpen] of [[a, r0, -1, o.open0], [b, r1, 1, o.open1]]) {
      if (r < 1e-4) continue;
      const N = mul(Y, sg), cd = Math.min(o.depth || 0, L * 0.4, r * 0.4), FA = [...X, 1 / tile], FB = [...Z, cd];
      const vert = (x, z) => { const p = add(add(e, X, x), Z, z); return this.v(p, N, [dot(p, X) / tile, dot(p, Z) / tile], col, FA, FB, [x + r, r - x, z + r, r - z], [FLAT, isOpen ? 16 : 0, 0, p[1] - base], o.extra); };
      const mid = vert(0, 0), ring = [];
      for (let i = 0; i < seg; i++) { const t = i / seg * Math.PI * 2; ring.push(vert(Math.cos(t) * r, Math.sin(t) * r)); }
      for (let i = 0; i < seg; i++) this.tri(mid, ring[i], ring[(i + 1) % seg], N);
    }
  }
  cyl(m, rad, h, top, col, o = {}) {
    const a = point(m, [0, 0, 0]), b = point(m, [0, h, 0]), A = axes(m);
    let open0 = true, open1 = true;
    if (o.solids && o.self) {
      const near = o.solids.near(o.self), shut = (e, r, sg) => [0, 1, 2, 3].some(i => { const d = mul(A[i < 2 ? 0 : 2], (i % 2 ? -1 : 1) * r * 0.7); return o.solids.filled(near, add(add(e, d), A[1], sg * 0.04)); });
      open0 = !shut(a, rad, -1); open1 = !shut(b, top, 1);
    }
    this.tube(a, b, rad, top, col, { open0, open1, ...o });
  }

  // A turned shape standing on the origin of m: `pts` runs up its outline as
  // [radius, height]. `lump(angle, t)` scales the radius for soft, uneven bodies.
  // o: { tile, seg, lump, base, depth }
  turned(m, pts, col, o = {}) {
    const A = axes(m), seg = o.seg || 12, tile = o.tile || 1, base = o.base ?? 0, first = this.count, rows = pts.length;
    const H = pts[rows - 1][1] || 1, rmax = Math.max(...pts.map(p => p[0])), reps = Math.max(1, Math.round(Math.PI * 2 * rmax / tile));
    const at = (i, j) => {
      const a = (i % seg) / seg * Math.PI * 2, [r, y] = pts[j], k = o.lump ? o.lump(a, y / H) : 1;
      return [Math.cos(a) * r * k, y, Math.sin(a) * r * k];
    };
    const G = []; for (let j = 0; j < rows; j++) { G.push([]); for (let i = 0; i < seg; i++) G[j].push(at(i, j)); }
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    for (let j = 0; j < rows; j++) for (let i = 0; i <= seg; i++) {
      const q = i % seg, up = sub(G[Math.min(rows - 1, j + 1)][q], G[Math.max(0, j - 1)][q]);
      let side = sub(G[j][(q + 1) % seg], G[j][(q + seg - 1) % seg]);
      if (dot(side, side) < 1e-12) { const a = q / seg * Math.PI * 2; side = [-Math.sin(a), 0, Math.cos(a)]; }
      const n = unit(cross(up, side)), p = point(m, G[j][q]);
      const wn = unit(add(add(mul(A[0], n[0]), A[1], n[1]), A[2], n[2]));
      this.v(p, wn, [i / seg * reps, -pts[j][1] / tile], col, [0, 0, 0, 1 / tile], [0, 0, 0, o.depth || 0], [1e3, 1e3, 1e3, 1e3], [LOOSE, 0, 0, p[1] - base], o.extra);
    }
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < seg; i++) {
      const k = first + j * (seg + 1) + i, l = k + seg + 1;
      const n = [this.n[k * 3] + this.n[l * 3 + 3], this.n[k * 3 + 1] + this.n[l * 3 + 4], this.n[k * 3 + 2] + this.n[l * 3 + 5]];
      this.quad(k, k + 1, l + 1, l, n);
    }
  }

  // Any other mesh, projected along its dominant axis. Relief stays inside the outline.
  loose(P, N, I, m, col, o = {}) {
    const A = axes(m), tile = o.tile || 3, first = this.count, base = o.base ?? 0, depth = o.depth || 0;
    for (let i = 0; i < P.length / 3; i++) {
      const p = point(m, [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
      const n = unit(add(add(mul(A[0], N[i * 3]), A[1], N[i * 3 + 1]), A[2], N[i * 3 + 2]));
      const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
      const uv = ay > ax && ay > az ? [p[0] / tile, p[2] / tile] : ax > az ? [p[2] / tile, -p[1] / tile] : [p[0] / tile, -p[1] / tile];
      this.v(p, n, uv, col, [0, 0, 0, 1 / tile], [0, 0, 0, depth], [1e3, 1e3, 1e3, 1e3], [LOOSE, 0, 0, p[1] - base], o.extra);
    }
    if (I) for (let i = 0; i < I.length; i++) this.i.push(first + I[i]); else for (let i = 0; i < P.length / 3; i++) this.i.push(first + i);
  }
}

// Convex curvature (1/m) at each vertex of a mesh, from how fast the normals
// turn along its edges. Vertices split at UV seams share one value.
export function curvature(P, N, I, count = I.length) {
  const n = P.length / 3, id = new Int32Array(n), seen = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(P[i * 3] * 500)},${Math.round(P[i * 3 + 1] * 500)},${Math.round(P[i * 3 + 2] * 500)}`;
    let v = seen.get(k); if (v === undefined) seen.set(k, v = seen.size); id[i] = v;
  }
  const sum = new Float32Array(seen.size), w = new Float32Array(seen.size);
  for (let t = 0; t < count; t += 3) for (let e = 0; e < 3; e++) {
    const a = I[t + e] * 3, b = I[t + (e + 1) % 3] * 3;
    const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], l2 = dx * dx + dy * dy + dz * dz;
    if (l2 < 1e-10) continue;
    const k = ((N[b] - N[a]) * dx + (N[b + 1] - N[a + 1]) * dy + (N[b + 2] - N[a + 2]) * dz) / l2, l = Math.sqrt(l2);
    for (const v of [id[a / 3], id[b / 3]]) { sum[v] += Math.max(-20, Math.min(20, k)) * l; w[v] += l; }
  }
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = w[id[i]] ? Math.max(0, sum[id[i]] / w[id[i]]) : 0;
  return out;
}
