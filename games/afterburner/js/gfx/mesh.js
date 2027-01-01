// Procedural hard-surface modelling kit. Aircraft point down -Z, +Y up, +X right.
// Vertex layout: pos(3) normal(3) attr(4: material, ao, part, param).

export const STRIDE = 10;
export const MAT = { paint: 0, paint2: 1, metal: 2, glass: 3, nozzle: 4, dark: 5, glow: 6, accent: 7, radome: 8, store: 9, burner: 10, concrete: 11, deck: 12, light: 13, hull: 14, foliage: 15 };

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp = (a, b, t) => a + (b - a) * t;
export const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// Catmull-Rom resample of a table of numeric rows.
export function spline(rows, n) {
  const out = [];
  const m = rows.length - 1;
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * m, k = Math.min(m - 1, Math.floor(t)), f = t - k;
    const p0 = rows[Math.max(0, k - 1)], p1 = rows[k], p2 = rows[k + 1], p3 = rows[Math.min(m, k + 2)];
    out.push(p1.map((_, c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * f + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * f * f + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * f * f * f)));
  }
  return out;
}

export class Builder {
  constructor(lod = 1) {
    this.v = []; this.i = []; this.lod = lod;
    this.mat = 0; this.part = 0; this.param = 0;
    this.xf = null; this.hinges = [];
  }
  get count() { return this.v.length / STRIDE; }
  seg(n, min = 3) { return Math.max(min, Math.round(n * this.lod)); }
  set(mat, param = 0) { this.mat = typeof mat === 'string' ? MAT[mat] : mat; this.param = param; return this; }
  vert(p, n, mat = this.mat) {
    if (this.xf) { p = this.xf.p(p); n = this.xf.n(n); }
    this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], mat, 1, this.part, this.param);
    return this.count - 1;
  }
  // Run fn in a transformed frame.
  frame(origin, ax, ay, az, fn) {
    const prev = this.xf;
    const P = p => [origin[0] + ax[0] * p[0] + ay[0] * p[1] + az[0] * p[2], origin[1] + ax[1] * p[0] + ay[1] * p[1] + az[1] * p[2], origin[2] + ax[2] * p[0] + ay[2] * p[1] + az[2] * p[2]];
    const N = p => [ax[0] * p[0] + ay[0] * p[1] + az[0] * p[2], ax[1] * p[0] + ay[1] * p[1] + az[1] * p[2], ax[2] * p[0] + ay[2] * p[1] + az[2] * p[2]];
    const flip = dot(cross(ax, ay), az) < 0;
    this.xf = prev ? { p: p => prev.p(P(p)), n: n => prev.n(N(n)), flip: flip !== prev.flip } : { p: P, n: N, flip };
    fn(this);
    this.xf = prev;
    return this;
  }
  at(o, fn, s = 1) { return this.frame(o, [s, 0, 0], [0, s, 0], [0, 0, s], fn); }
  mirror(fn) { fn(this, 1); this.frame([0, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], () => fn(this, -1)); return this; }
  // Movable part rotating about an axis through pivot (in model space).
  hinge(pivot, axis, fn) {
    let p = pivot, a = norm(axis);
    if (this.xf) { p = this.xf.p(p); a = this.xf.n(a); }
    this.hinges.push({ p, a, flip: !!this.xf?.flip });
    const prev = this.part; this.part = this.hinges.length;
    fn(this);
    this.part = prev;
    return this.hinges.length;
  }
  tri(a, b, c) { if (this.xf?.flip) this.i.push(a, c, b); else this.i.push(a, b, c); }

  // grid[r][c] = [x,y,z]. Faces are oriented away from `inside` (default: centroid).
  surface(grid, { closed = false, crease = 50, mat = null, inside = null, flip = false } = {}) {
    const R = grid.length, C = grid[0].length;
    const cw = closed ? C : C - 1;
    // face normals
    const fn = [];
    let cen = [0, 0, 0], cnt = 0;
    for (const row of grid) for (const p of row) { cen[0] += p[0]; cen[1] += p[1]; cen[2] += p[2]; cnt++; }
    cen = inside || cen.map(x => x / cnt);
    let vote = 0;
    for (let r = 0; r < R - 1; r++) {
      fn.push([]);
      for (let c = 0; c < cw; c++) {
        const a = grid[r][c], b = grid[r][(c + 1) % C], d = grid[r + 1][c], e = grid[r + 1][(c + 1) % C];
        const n = cross(sub(e, a), sub(d, b));
        fn[r].push(n);
        vote += dot(n, sub(lerp3(a, e, 0.5), cen));
      }
    }
    const sgn = (vote < 0) !== flip ? -1 : 1;
    const unit = fn.map(row => row.map(n => { const u = norm(n); return [u[0] * sgn, u[1] * sgn, u[2] * sgn]; }));
    const cosC = Math.cos((crease * Math.PI) / 180);
    const cache = new Map();
    const corner = (r, c, fr, fc) => {
      const ref = unit[fr][fc];
      let n = [0, 0, 0];
      for (let dr = -1; dr <= 0; dr++) for (let dc = -1; dc <= 0; dc++) {
        const rr = r + dr; let cc = c + dc;
        if (rr < 0 || rr >= R - 1) continue;
        if (closed) cc = (cc + cw) % cw; else if (cc < 0 || cc >= cw) continue;
        const u = unit[rr][cc];
        if (dot(u, ref) < cosC) continue;
        const w = fn[rr][cc], l = Math.hypot(w[0], w[1], w[2]) || 1, k = Math.sqrt(l);
        n[0] += u[0] * k; n[1] += u[1] * k; n[2] += u[2] * k;
      }
      n = norm(n);
      const m = mat ? mat(fr, fc) : this.mat;
      const cc = closed ? c % C : c;
      const key = `${r},${cc},${m},${Math.round(n[0] * 50)},${Math.round(n[1] * 50)},${Math.round(n[2] * 50)}`;
      let id = cache.get(key);
      if (id === undefined) { id = this.vert(grid[r][cc], n, m); cache.set(key, id); }
      return id;
    };
    for (let r = 0; r < R - 1; r++) for (let c = 0; c < cw; c++) {
      if (!unit[r][c][0] && !unit[r][c][1] && !unit[r][c][2]) continue;
      const a = corner(r, c, r, c), b = corner(r, c + 1, r, c), d = corner(r + 1, c, r, c), e = corner(r + 1, c + 1, r, c);
      const pa = grid[r][c], pb = grid[r][(c + 1) % C], pe = grid[r + 1][(c + 1) % C], pd = grid[r + 1][c];
      const w1 = cross(sub(pb, pa), sub(pe, pa)), w2 = cross(sub(pe, pa), sub(pd, pa));
      const s = dot([w1[0] + w2[0], w1[1] + w2[1], w1[2] + w2[2]], unit[r][c]);
      if (s >= 0) { this.tri(a, b, e); this.tri(a, e, d); } else { this.tri(a, e, b); this.tri(a, d, e); }
    }
    return this;
  }

  // Flat polygon cap (convex-ish), facing away from `inside`.
  cap(ring, inside) {
    const c = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length, s[2] + p[2] / ring.length], [0, 0, 0]);
    let n = [0, 0, 0];
    for (let k = 0; k < ring.length; k++) { const q = cross(sub(ring[k], c), sub(ring[(k + 1) % ring.length], c)); n = [n[0] + q[0], n[1] + q[1], n[2] + q[2]]; }
    n = norm(n);
    const flip = dot(n, sub(c, inside)) < 0;
    if (flip) n = n.map(x => -x);
    const ci = this.vert(c, n), ids = ring.map(p => this.vert(p, n));
    for (let k = 0; k < ids.length; k++) { const a = ids[k], b = ids[(k + 1) % ids.length]; flip ? this.tri(ci, b, a) : this.tri(ci, a, b); }
    return this;
  }

  // Hull through superellipse sections [{z, x, y, w, ht, hb, et, eb}] along Z.
  loft(sections, { seg = 24, closed = true, caps = [false, false], crease = 60, mat = null, arc = null, shape = null } = {}) {
    const S = this.seg(seg, 6);
    const grid = sections.map(s => {
      const row = [];
      const cnt = arc ? S + 1 : S;
      for (let k = 0; k < cnt; k++) {
        const a = arc ? lerp(arc[0], arc[1], k / S) : (k / S) * Math.PI * 2;
        row.push(shape ? shape(s, a) : sectionPoint(s, a));
      }
      return row;
    });
    const mid = sections[sections.length >> 1];
    const inside = [mid.x || 0, mid.y || 0, mid.z];
    this.surface(grid, { closed: closed && !arc, crease, mat, inside: arc ? [inside[0], inside[1] - 0.5, inside[2]] : inside });
    if (caps[0]) this.cap(grid[0], inside);
    if (caps[1]) this.cap(grid[grid.length - 1], inside);
    return grid;
  }

  // Surface of revolution about Z through (x,y). prof: [[z, r], ...]
  lathe(prof, { x = 0, y = 0, seg = 16, crease = 50, mat = null, sy = 1, inward = false } = {}) {
    const S = this.seg(seg, 5);
    const grid = prof.map(([z, r]) => Array.from({ length: S }, (_, k) => { const a = (k / S) * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r * sy, z]; }));
    const zc = prof.reduce((s, p) => s + p[0], 0) / prof.length;
    return this.surface(grid, { closed: true, crease, mat, inside: [x, y, zc], flip: inward });
  }

  // Lifting surface. st: [{p:[x,y,z] leading edge, c: chord, t: thickness ratio}]
  // `up` is the thickness direction. Chord runs along +Z (or `dir`).
  wing(st, { up = [0, 1, 0], dir = [0, 0, 1], n = 8, from = 0, to = 1, capTip = true, capRoot = false, mat = null, camber = 0, blunt = 0.004 } = {}) {
    const N = this.seg(n, 3);
    const ts = [];
    for (let k = 0; k <= N; k++) ts.push(from === 0 ? to * (0.5 - 0.5 * Math.cos((k / N) * Math.PI)) : lerp(from, to, k / N));
    const foil = u => 5 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);
    const grid = st.map(s => {
      const U = s.up || up, th = s.t * s.c;
      const pt = (u, side) => {
        const h = (foil(u) * th + blunt * s.c * (u > 0 ? 1 : 0) * 0.5) * side + camber * s.c * 4 * u * (1 - u);
        return [s.p[0] + dir[0] * u * s.c + U[0] * h, s.p[1] + dir[1] * u * s.c + U[1] * h, s.p[2] + dir[2] * u * s.c + U[2] * h];
      };
      const row = [];
      for (let k = N; k >= 0; k--) row.push(pt(ts[k], 1));
      for (let k = from === 0 ? 1 : 0; k <= N; k++) row.push(pt(ts[k], -1));
      return row;
    });
    const mid = st[0], mid2 = st[st.length - 1];
    const cen = s => { const u = (from + to) / 2 * s.c; return [s.p[0] + dir[0] * u, s.p[1] + dir[1] * u, s.p[2] + dir[2] * u]; };
    const inside = lerp3(cen(mid), cen(mid2), 0.5);
    const top = N;
    this.surface(grid, { closed: true, crease: 40, inside, mat: mat && ((r, c) => mat(r, c < top ? ts[N - c] : ts[Math.min(N, c - top + (from === 0 ? 1 : 0))], c < top)) });
    if (capTip) this.cap(grid[grid.length - 1], inside);
    if (capRoot) this.cap(grid[0], inside);
    return this;
  }

  // Box with optional chamfer; size = full extents.
  box(c, s, { ch = 0, taper = null, skew = 0 } = {}) {
    const [hx, hy, hz] = [s[0] / 2, s[1] / 2, s[2] / 2];
    const ring = (y, k, inset) => {
      const tx = (taper ? lerp(1, taper[0], k) : 1), tz = (taper ? lerp(1, taper[1], k) : 1);
      const X = hx * tx - inset, Z = hz * tz - inset, e = Math.min(ch, X * 0.9, Z * 0.9), oz = c[2] + skew * k;
      const pts = ch > 0 ? [[X, -Z + e], [X, Z - e], [X - e, Z], [-X + e, Z], [-X, Z - e], [-X, -Z + e], [-X + e, -Z], [X - e, -Z]] : [[X, -Z], [X, Z], [-X, Z], [-X, -Z]];
      return pts.map(([a, b]) => [c[0] + a, c[1] + y, oz + b]);
    };
    const g = ch > 0 ? [ring(-hy, 0, 0), ring(hy - ch, 1 - ch / s[1], 0), ring(hy, 1, ch)] : [ring(-hy, 0, 0), ring(hy, 1, 0)];
    this.surface(g, { closed: true, crease: 20, inside: c });
    this.cap(g[g.length - 1], c); this.cap(g[0], c);
    return this;
  }

  // Cylinder between two points.
  tube(a, b, r0, r1 = r0, { seg = 8, caps = true } = {}) {
    const d = sub(b, a), L = Math.hypot(...d), z = norm(d);
    const x = norm(cross(Math.abs(z[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], z)), y = cross(z, x);
    return this.frame(a, x, y, z, () => {
      const prof = caps ? [[0, 0], [0, r0], [L, r1], [L, 0]] : [[0, r0], [L, r1]];
      this.lathe(prof, { seg, crease: 40 });
    });
  }

  // Extrude a 2D outline in XZ (x,z) from y0 to y1.
  prism(outline, y0, y1, { inset = 0, bottom = true } = {}) {
    const c = outline.reduce((s, p) => [s[0] + p[0] / outline.length, s[1] + p[1] / outline.length], [0, 0]);
    const lo = outline.map(([x, z]) => [x, y0, z]);
    const hi = outline.map(([x, z]) => [lerp(x, c[0], inset), y1, lerp(z, c[1], inset)]);
    const inside = [c[0], (y0 + y1) / 2, c[1]];
    this.surface([lo, hi], { closed: true, crease: 30, inside });
    this.cap(hi, inside); if (bottom) this.cap(lo, inside);
    return this;
  }

  ellipsoid(c, r, seg = 12, rings = 8) {
    const S = this.seg(seg, 6), R = this.seg(rings, 4), g = [];
    for (let j = 0; j <= R; j++) {
      const v = (j / R) * Math.PI, row = [];
      for (let k = 0; k < S; k++) { const a = (k / S) * Math.PI * 2; row.push([c[0] + Math.sin(v) * Math.cos(a) * r[0], c[1] + Math.cos(v) * r[1], c[2] + Math.sin(v) * Math.sin(a) * r[2]]); }
      g.push(row);
    }
    return this.surface(g, { closed: true, crease: 80, inside: c });
  }

  build({ ao = true, aoRes = 48 } = {}) {
    const v = new Float32Array(this.v);
    const idx = this.count > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i);
    const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
    for (let i = 0; i < v.length; i += STRIDE) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], v[i + k]); max[k] = Math.max(max[k], v[i + k]); }
    if (ao) bakeAO(v, idx, min, max, aoRes);
    return { vertices: v, indices: idx, min, max, hinges: this.hinges };
  }
}

export function sectionPoint(s, a) {
  const ca = Math.cos(a), sa = Math.sin(a);
  const top = sa >= 0;
  const e = top ? (s.et ?? s.e ?? 2) : (s.eb ?? s.e ?? 2);
  const h = top ? (s.ht ?? s.h) : (s.hb ?? s.h);
  const px = Math.sign(ca) * Math.abs(ca) ** (2 / e), py = Math.sign(sa) * Math.abs(sa) ** (2 / e);
  let x = px * s.w, y = py * h;
  if (s.pinch) x *= 1 - s.pinch * Math.max(0, py);
  return [(s.x || 0) + x, (s.y || 0) + y, s.z + (s.rake || 0) * py + (s.sweep || 0) * px];
}

// Voxel ambient occlusion: splat triangles into a grid, march short rays.
function bakeAO(v, idx, min, max, res) {
  const ext = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  const cs = ext / res;
  const D = [0, 1, 2].map(k => Math.ceil((max[k] - min[k]) / cs) + 5);
  const o = min.map(m => m - 2 * cs);
  const G = new Uint8Array(D[0] * D[1] * D[2]);
  const cell = (x, y, z) => {
    const i = Math.floor((x - o[0]) / cs), j = Math.floor((y - o[1]) / cs), k = Math.floor((z - o[2]) / cs);
    return i < 0 || j < 0 || k < 0 || i >= D[0] || j >= D[1] || k >= D[2] ? -1 : (k * D[1] + j) * D[0] + i;
  };
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * STRIDE, b = idx[t + 1] * STRIDE, c = idx[t + 2] * STRIDE;
    if (v[a + 6] === MAT.glow || v[a + 6] === MAT.light) continue;
    const L = Math.max(Math.hypot(v[b] - v[a], v[b + 1] - v[a + 1], v[b + 2] - v[a + 2]), Math.hypot(v[c] - v[a], v[c + 1] - v[a + 1], v[c + 2] - v[a + 2]), Math.hypot(v[c] - v[b], v[c + 1] - v[b + 1], v[c + 2] - v[b + 2]));
    const n = Math.min(64, Math.ceil(L / (cs * 0.7)) || 1);
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = i / n, w = j / n;
      const id = cell(v[a] + (v[b] - v[a]) * u + (v[c] - v[a]) * w, v[a + 1] + (v[b + 1] - v[a + 1]) * u + (v[c + 1] - v[a + 1]) * w, v[a + 2] + (v[b + 2] - v[a + 2]) * u + (v[c + 2] - v[a + 2]) * w);
      if (id >= 0) G[id] = 1;
    }
  }
  const dirs = [];
  const K = 14;
  for (let i = 0; i < K; i++) {
    const r = Math.sqrt((i + 0.5) / K), th = i * 2.39996;
    dirs.push([r * Math.cos(th), r * Math.sin(th), Math.sqrt(1 - r * r)]);
  }
  const steps = 9;
  for (let i = 0; i < v.length; i += STRIDE) {
    const nx = v[i + 3], ny = v[i + 4], nz = v[i + 5];
    let tx = -ny, ty = nx, tz = 0;
    if (Math.abs(nz) > 0.9 || Math.hypot(tx, ty) < 0.1) { tx = 1; ty = 0; tz = 0; const d = nx; tx -= nx * d; ty -= ny * d; tz -= nz * d; }
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
    const px = v[i] + nx * cs * 1.2, py = v[i + 1] + ny * cs * 1.2, pz = v[i + 2] + nz * cs * 1.2;
    let occ = 0;
    for (const [a, b, c] of dirs) {
      const dx = tx * a + bx * b + nx * c, dy = ty * a + by * b + ny * c, dz = tz * a + bz * b + nz * c;
      for (let s = 1; s <= steps; s++) {
        const d = cs * (s * 0.8 + s * s * 0.12);
        const id = cell(px + dx * d, py + dy * d, pz + dz * d);
        if (id < 0) break;
        if (G[id]) { occ += 1 - (s - 1) / (steps * 1.3); break; }
      }
    }
    v[i + 7] = Math.max(0.15, 1 - (occ / K) * 1.25);
  }
}
