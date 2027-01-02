// Measures a triangle mesh for silhouette parallax occlusion and edge wear.
//
// Every output vertex carries:
//   uv    projected texture coordinates in metres, one projection per triangle
//   edge  metres to the four sides (-u, -v, +u, +v) of the flat face it lies on; FAR where no convex edge bounds it
//   form  [curvature along u, curvature along v, deepest relief the solid allows (negative: never cut the silhouette), wear]
//
// Box-like solids are measured in their own frame, so their bevels belong to a face and are cut with it.

export const FAR = 1000;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const neg = a => [-a[0], -a[1], -a[2]];

/** Projection axes (u, v) for a surface facing `n`: walls keep v pointing down, floors map x to u and z to v. */
export function projAxes(n) {
  const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
  if (ay > ax && ay > az) return 1; return ax > az ? 0 : 2;
}
const PROJ = [[[0, 0, 1], [0, -1, 0]], [[1, 0, 0], [0, 0, 1]], [[1, 0, 0], [0, -1, 0]]];

/** In-plane axes for an arbitrary flat face, following the same convention. */
function faceAxes(n) {
  const k = projAxes(n), [u0, v0] = PROJ[k];
  if (Math.abs(n[k]) > 0.999) return [u0, v0];
  if (k === 1) { const u = unit(sub(u0, n.map(c => c * dot(u0, n)))); let v = cross(n, u); if (dot(v, v0) < 0) v = neg(v); return [u, v]; }
  const v = unit(sub(v0, n.map(c => c * dot(v0, n)))); let u = cross(v, n); if (dot(u, u0) < 0) u = neg(u); return [u, v];
}

function solve3(m, r) {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return [0, 0, 0];
  return [(A * r[0] + (c * h - b * i) * r[1] + (b * f - c * e) * r[2]) / det, (B * r[0] + (a * i - c * g) * r[1] + (c * d - a * f) * r[2]) / det, (C * r[0] + (b * g - a * h) * r[1] + (a * e - b * d) * r[2]) / det];
}

/**
 * pos, nor: xyz per vertex. idx: triangles. group(i): vertices of different groups never join.
 * opts.skip(i): leave this vertex's triangles untouched.
 * opts.ground: y below which downward edges are buried and never cut.
 * Returns { src, uv, edge, form, idx } where src maps each output vertex to its input vertex.
 */
export function measure(pos, nor, idx, opts = {}) {
  const nv = pos.length / 3, nt = idx.length / 3;
  const group = opts.group || (() => 0), skip = opts.skip || (() => false);
  const P = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];

  // weld
  let ext = 0; for (let i = 0; i < pos.length; i++) ext = Math.max(ext, Math.abs(pos[i]));
  const q = 1 / Math.max(2e-4, ext * 4e-5), weld = new Int32Array(nv), seen = new Map(); let nw = 0;
  for (let i = 0; i < nv; i++) {
    const k = `${Math.round(pos[i * 3] * q)},${Math.round(pos[i * 3 + 1] * q)},${Math.round(pos[i * 3 + 2] * q)},${group(i)}`;
    let w = seen.get(k); if (w === undefined) { w = nw++; seen.set(k, w); } weld[i] = w;
  }
  const wp = new Float64Array(nw * 3);
  for (let i = 0; i < nv; i++) for (let c = 0; c < 3; c++) wp[weld[i] * 3 + c] = pos[i * 3 + c];
  const W = w => [wp[w * 3], wp[w * 3 + 1], wp[w * 3 + 2]];

  // faces
  const fn = new Float64Array(nt * 3), fa = new Float64Array(nt), tw = new Int32Array(nt * 3);
  for (let t = 0; t < nt; t++) {
    const a = P(idx[t * 3]), b = P(idx[t * 3 + 1]), c = P(idx[t * 3 + 2]), n = cross(sub(b, a), sub(c, a)), l = Math.hypot(n[0], n[1], n[2]);
    fa[t] = l / 2;
    for (let k = 0; k < 3; k++) { fn[t * 3 + k] = l > 1e-12 ? n[k] / l : 0; tw[t * 3 + k] = weld[idx[t * 3 + k]]; }
  }
  const FN = t => [fn[t * 3], fn[t * 3 + 1], fn[t * 3 + 2]];

  // adjacency
  const nb = new Int32Array(nt * 3).fill(-1), em = new Map();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = tw[t * 3 + k], b = tw[t * 3 + (k + 1) % 3]; if (a === b) continue;
    const key = a < b ? a * nw + b : b * nw + a, o = em.get(key);
    if (o === undefined) em.set(key, t * 3 + k); else if (o >= 0) { nb[o] = t; nb[t * 3 + k] = (o / 3) | 0; em.set(key, -1); }
  }

  const flood = (ok, seedOk = () => true, order = null) => {
    const id = new Int32Array(nt).fill(-1), sets = [];
    for (let s0 = 0; s0 < nt; s0++) {
      const s = order ? order[s0] : s0; if (id[s] >= 0 || !seedOk(s)) continue;
      const set = [s]; id[s] = sets.length;
      for (let i = 0; i < set.length; i++) for (let k = 0; k < 3; k++) { const o = nb[set[i] * 3 + k]; if (o >= 0 && id[o] < 0 && ok(set[i], o, s)) { id[o] = sets.length; set.push(o); } }
      sets.push(set);
    }
    return { id, sets };
  };
  const live = t => !skip(idx[t * 3]);
  const solids = flood(() => true, live);

  const frames = []; const frameOf = new Int32Array(nt).fill(-1);
  const addFrame = f => (frames.push(f), frames.length - 1);
  const solidLimit = new Float32Array(nt), closed = new Uint8Array(nt);
  const rest = new Uint8Array(nt), wrapOf = new Int32Array(nt).fill(-1), wraps = [];

  for (const set of solids.sets) {
    let area = 0, open = 0, big = set[0]; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const t of set) {
      area += fa[t]; if (fa[t] > fa[big]) big = t;
      for (let k = 0; k < 3; k++) { if (nb[t * 3 + k] < 0) open++; for (let c = 0; c < 3; c++) { const v = wp[tw[t * 3 + k] * 3 + c]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; } }
    }
    const dims = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]].sort((a, b) => a - b);
    const isClosed = open === 0 || (open <= set.length * 0.25 && dims[0] > 0.05);
    const box = set.length <= 400 && open === 0 ? fitBox(set, big, area) : null;
    if (box) {
      const { ax, c, h } = box;
      const limit = Math.min(h[0], h[1], h[2]) * 0.5;
      const ids = [];
      for (let f = 0; f < 6; f++) {
        const a = f >> 1, s = f & 1 ? -1 : 1, n = s > 0 ? ax[a] : neg(ax[a]);
        const [iu, su, iv, sv] = a === 0 ? [2, 1, 1, -1] : a === 1 ? [0, 1, 2, 1] : [0, 1, 1, -1];
        const u = su > 0 ? ax[iu] : neg(ax[iu]), v = sv > 0 ? ax[iv] : neg(ax[iv]);
        const cu = dot(c, u), cv = dot(c, v);
        const sides = [[neg(u), cu - h[iu]], [neg(v), cv - h[iv]], [u, cu + h[iu]], [v, cv + h[iv]]];
        const low = c[1] - Math.abs(ax[0][1]) * h[0] - Math.abs(ax[1][1]) * h[1] - Math.abs(ax[2][1]) * h[2];
        const cut = sides.map(([d]) => !(opts.ground !== undefined && d[1] < -0.7 && low < opts.ground + 0.05));
        ids.push(addFrame({ u, v, n, rect: sides.map(s2 => s2[1]), cut, limit }));
      }
      for (const t of set) {
        const n = FN(t); let best = 0, bd = -2;
        // Bevels lean to the upper or first face; a small bias keeps each strip whole.
        for (let f = 0; f < 6; f++) { const d = dot(n, frames[ids[f]].n) + (f >> 1 === 1 ? 0.02 : f >> 1 === 0 ? 0.01 : 0); if (d > bd) { bd = d; best = f; } }
        frameOf[t] = ids[best];
      }
      continue;
    }
    // Upright round solids take a cylindrical projection, so their texture runs unbroken around them.
    const ex = hi[0] - lo[0], ez = hi[2] - lo[2];
    if (set.length >= 16 && Math.abs(ex - ez) < 0.12 * Math.max(ex, ez) && hi[1] - lo[1] > 0.3 * ex) {
      const cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2; let side = 0, radial = 0, rs = 0;
      for (const t of set) {
        const n = FN(t); if (Math.abs(n[1]) > 0.7) continue; side += fa[t];
        const p = W(tw[t * 3]), r = [p[0] - cx, 0, p[2] - cz], l = Math.hypot(r[0], r[2]) || 1;
        if ((n[0] * r[0] + n[2] * r[2]) / l / (Math.hypot(n[0], n[2]) || 1) > 0.9) { radial += fa[t]; rs += l * fa[t]; }
      }
      if (side > area * 0.5 && radial > side * 0.9) { wraps.push([cx, cz, rs / radial]); for (const t of set) if (Math.abs(fn[t * 3 + 1]) <= 0.7) wrapOf[t] = wraps.length - 1; }
    }
    for (const t of set) { rest[t] = 1; solidLimit[t] = Math.max(dims[0], dims[1] * 0.15) * 0.25; closed[t] = isClosed ? 1 : 0; }
  }

  function fitBox(set, big, area) {
    if (area <= 0) return null;
    const a0 = FN(big); let a1 = null, b1 = 0;
    for (const t of set) { const n = FN(t); if (Math.abs(dot(n, a0)) < 0.02 && fa[t] > b1) { b1 = fa[t]; a1 = n; } }
    if (!a1) return null;
    a1 = unit(sub(a1, a0.map(c => c * dot(a0, a1))));
    let ax = [a0, a1, cross(a0, a1)];
    // order the axes like the world's, so textures keep their usual direction
    const pick = (list, k) => list.reduce((m, a) => (Math.abs(a[k]) > Math.abs(m[k]) ? a : m));
    const Y = pick(ax, 1), r2 = ax.filter(a => a !== Y), X = pick(r2, 0), Z = r2.find(a => a !== X);
    ax = [X[0] < 0 ? neg(X) : X, Y[1] < 0 ? neg(Y) : Y, Z[2] < 0 ? neg(Z) : Z];
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const t of set) for (let k = 0; k < 3; k++) { const p = W(tw[t * 3 + k]); for (let a = 0; a < 3; a++) { const d = dot(p, ax[a]); if (d < lo[a]) lo[a] = d; if (d > hi[a]) hi[a] = d; } }
    const h = [0, 1, 2].map(a => (hi[a] - lo[a]) / 2), m = [0, 1, 2].map(a => (hi[a] + lo[a]) / 2);
    if (Math.min(...h) < 1e-4) return null;
    const c = [0, 1, 2].map(i => ax[0][i] * m[0] + ax[1][i] * m[1] + ax[2][i] * m[2]);
    const tol = Math.max(1e-3, Math.max(...h) * 0.004); let flatA = 0;
    for (const t of set) {
      const n = FN(t);
      for (let a = 0; a < 3; a++) if (Math.abs(dot(n, ax[a])) > 0.995) { if (Math.abs(Math.abs(dot(sub(W(tw[t * 3]), c), ax[a])) - h[a]) < tol) flatA += fa[t]; break; }
    }
    const full = 8 * (h[0] * h[1] + h[1] * h[2] + h[0] * h[2]);
    if (flatA < full * 0.55 || area > full * 1.05) return null;
    // every corner must sit on the shell of the box
    const inset = Math.min(...h) * 0.95;
    for (const t of set) { const p = sub(W(tw[t * 3]), c); const gap = Math.min(...[0, 1, 2].map(a => h[a] - Math.abs(dot(p, ax[a])))); if (gap > inset) return null; }
    return { ax, c, h };
  }

  // Flat faces of everything else.
  const order = Array.from({ length: nt }, (_, i) => i).filter(t => rest[t]).sort((a, b) => fa[b] - fa[a]);
  const flats = flood((a, o, s) => rest[o] && dot(FN(o), FN(s)) > 0.998, t => rest[t] && fa[t] > 1e-7, order);
  const smoothVert = t => { for (let k = 0; k < 3; k++) { const i = idx[t * 3 + k]; if (nor[i * 3] * fn[t * 3] + nor[i * 3 + 1] * fn[t * 3 + 1] + nor[i * 3 + 2] * fn[t * 3 + 2] < 0.995) return true; } return false; };
  for (const set of flats.sets) {
    let area = 0; for (const t of set) area += fa[t];
    if (area < 0.002) continue;
    const n = FN(set[0]); let [u, v] = faceAxes(n);
    const bounds = (u, v) => { const r = [1e9, 1e9, -1e9, -1e9]; for (const t of set) for (let k = 0; k < 3; k++) { const p = W(tw[t * 3 + k]), a = dot(p, u), b = dot(p, v); r[0] = Math.min(r[0], a); r[1] = Math.min(r[1], b); r[2] = Math.max(r[2], a); r[3] = Math.max(r[3], b); } return r; };
    // boundary edges
    const edges = []; let hard = 0, per = 0;
    for (const t of set) for (let k = 0; k < 3; k++) {
      const o = nb[t * 3 + k]; if (o >= 0 && flats.id[o] === flats.id[t]) continue;
      const a = W(tw[t * 3 + k]), b = W(tw[t * 3 + (k + 1) % 3]), e = sub(b, a), l = Math.hypot(...e); if (l < 1e-6) continue;
      let convex = false, turn = 0, ext = 0;
      if (o >= 0) {
        turn = dot(FN(o), n);
        const third = [0, 1, 2].map(j => tw[o * 3 + j]).find(w => w !== tw[t * 3 + k] && w !== tw[t * 3 + (k + 1) % 3]);
        convex = third !== undefined && dot(sub(W(third), a), n) < 0;
        if (convex && turn > 0.5 && turn < 0.95) {
          // look across a bevel strip
          const os = flats.id[o] >= 0 ? flats.sets[flats.id[o]] : [o]; let oa = 0; for (const x of os) oa += fa[x];
          if (oa < area * 0.5) for (const x of os) for (let j = 0; j < 3; j++) { const y = nb[x * 3 + j]; if (y >= 0 && flats.id[y] !== flats.id[t] && flats.id[y] !== flats.id[o] && dot(FN(y), n) < 0.5) { turn = dot(FN(y), n); ext = Math.min(0.1, oa / l); } }
        }
      }
      per += l; if (convex && turn < 0.6) hard += l;
      edges.push({ a, b, e, l, convex: convex && turn < 0.6, ext });
    }
    if (hard < per * 0.3 && set.some(smoothVert)) continue;
    if (hard < per * 0.2) continue;
    let r = bounds(u, v);
    if (area / ((r[2] - r[0]) * (r[3] - r[1])) < 0.9) {
      const L = edges.reduce((m, e) => (e.l > m.l ? e : m)), d = unit(L.e);
      // keep whichever of the two directions runs closest to the usual u
      let u2 = d, v2 = cross(n, d); if (Math.abs(dot(v2, u)) > Math.abs(dot(u2, u))) [u2, v2] = [v2, u2];
      if (dot(u2, u) < 0) u2 = neg(u2); if (dot(v2, v) < 0) v2 = neg(v2);
      const r2 = bounds(u2, v2); if (area / ((r2[2] - r2[0]) * (r2[3] - r2[1])) > 0.9) { u = u2; v = v2; r = r2; }
    }
    const w = r[2] - r[0], h = r[3] - r[1], fill = area / (w * h || 1);
    if (fill < 0.9) continue;
    const tol = Math.max(0.004, Math.min(w, h) * 0.03), len = [0, 0, 0, 0], ext = [0, 0, 0, 0];
    for (const E of edges) {
      if (!E.convex) continue;
      const A = [dot(E.a, u), dot(E.a, v)], B = [dot(E.b, u), dot(E.b, v)];
      for (let s = 0; s < 4; s++) if (Math.abs(A[s & 1] - r[s]) < tol && Math.abs(B[s & 1] - r[s]) < tol) { len[s] += E.l; ext[s] = Math.max(ext[s], E.ext); }
    }
    const cut = len.map((l, s) => l > (s & 1 ? w : h) * 0.8);
    if (opts.ground !== undefined) for (let s = 0; s < 4; s++) { const d = s & 1 ? v : u, sg = s < 2 ? -1 : 1; if (d[1] * sg < -0.7 && Math.min(...edges.map(E => E.a[1])) < opts.ground + 0.05) cut[s] = false; }
    const id = addFrame({ u, v, n, rect: [r[0] - ext[0], r[1] - ext[1], r[2] + ext[2], r[3] + ext[3]], cut, limit: Math.min(solidLimit[set[0]], Math.min(w, h) * 0.2) });
    for (const t of set) frameOf[t] = id;
  }

  // Curvature of smooth surfaces. Neighbours across a hard edge are left out.
  const ring = new Map(), sn = new Map();
  const link = (a, b) => { let s = ring.get(a); if (!s) ring.set(a, (s = new Set())); s.add(b); };
  // Each welded vertex keeps one entry per smoothing group.
  const gid = new Int32Array(nv).fill(-1), gp = [], gn = [], groups = new Map();
  const grp = i => {
    if (gid[i] >= 0) return gid[i];
    const w = weld[i], n = unit([nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]]); let l = groups.get(w); if (!l) groups.set(w, (l = []));
    let g = l.find(g => dot(gn[g], n) > 0.9); if (g === undefined) { g = gp.length; gp.push(W(w)); gn.push(n); l.push(g); }
    return (gid[i] = g);
  };
  for (const t of order) if (frameOf[t] < 0) for (let k = 0; k < 3; k++) { const a = grp(idx[t * 3 + k]), b = grp(idx[t * 3 + (k + 1) % 3]); if (a !== b) { link(a, b); link(b, a); } }
  // Shape operator per group, as a symmetric 3x3 tensor fitted by least squares.
  const NG = gp.length, K = new Float64Array(NG * 6);
  for (let g = 0; g < NG; g++) {
    const n = gn[g], t1 = unit(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), t2 = cross(n, t1);
    const M = [0, 0, 0, 0, 0, 0, 0, 0, 0], r = [0, 0, 0];
    for (const o of ring.get(g) || []) {
      const e = sub(gp[o], gp[g]), dn = sub(gn[o], n), x = dot(e, t1), y = dot(e, t2), l2 = x * x + y * y; if (l2 < 1e-10) continue;
      const w = 1 / l2, dx = dot(dn, t1), dy = dot(dn, t2);
      // [a b; b c] (x,y) = (dx,dy)
      M[0] += x * x * w; M[1] += x * y * w; M[4] += (x * x + y * y) * w; M[5] += x * y * w; M[8] += y * y * w;
      r[0] += x * dx * w; r[1] += (y * dx + x * dy) * w; r[2] += y * dy * w;
    }
    M[3] = M[1]; M[7] = M[5]; const reg = 0.05 * (M[0] + M[8]) + 1e-6; M[0] += reg; M[4] += reg; M[8] += reg;
    const [a, b, c] = solve3(M, r);
    for (let i = 0, q = 0; i < 3; i++) for (let j = i; j < 3; j++, q++) K[g * 6 + q] = a * t1[i] * t1[j] + b * (t1[i] * t2[j] + t2[i] * t1[j]) + c * t2[i] * t2[j];
  }
  for (let it = 0; it < 2; it++) {
    const K2 = new Float64Array(NG * 6);
    for (let g = 0; g < NG; g++) { const R = ring.get(g); if (!R) continue; for (let q = 0; q < 6; q++) { let s = 0; for (const o of R) s += K[o * 6 + q]; K2[g * 6 + q] = 0.5 * K[g * 6 + q] + 0.5 * s / R.size; } }
    K.set(K2);
  }
  const along = (g, d) => { const o = g * 6, n = gn[g], e = sub(d, n.map(c => c * dot(d, n))), l2 = dot(e, e); if (l2 < 1e-4) return 0; const [x, y, z] = e; return (K[o] * x * x + 2 * K[o + 1] * x * y + 2 * K[o + 2] * x * z + K[o + 3] * y * y + 2 * K[o + 4] * y * z + K[o + 5] * z * z) / l2; };
  const curv = (i, k, axes) => {
    const g = grp(i), [u, v] = axes || PROJ[k], cl = x => Math.max(-50, Math.min(50, x));
    return [cl(along(g, u)), cl(along(g, v)), (K[g * 6] + K[g * 6 + 3] + K[g * 6 + 5]) / 2];
  };

  // Coherent projections over smooth surfaces: grow regions from the largest faces.
  const proj = new Int8Array(nt).fill(-1);
  for (const s of order) {
    if (frameOf[s] >= 0 || proj[s] >= 0) continue;
    const k = projAxes(FN(s)), st = [s]; proj[s] = k;
    while (st.length) { const t = st.pop(); for (let j = 0; j < 3; j++) { const o = nb[t * 3 + j]; if (o >= 0 && rest[o] && frameOf[o] < 0 && proj[o] < 0 && (projAxes(FN(o)) === k || Math.abs(fn[o * 3 + k]) > 0.5)) { proj[o] = k; st.push(o); } } }
  }

  // emit
  const src = [], uv = [], edge = [], form = [], out = new Uint32Array(nt * 3), remap = new Map();
  for (let t = 0; t < nt; t++) {
    const f = frameOf[t], F = f >= 0 ? frames[f] : null; let tag = F ? f + 3 : rest[t] ? proj[t] : -1;
    const C = !F && wrapOf[t] >= 0 ? wraps[wrapOf[t]] : null; let turn = 0;
    if (C) {
      // triangles straddling the seam get their own vertices on the far side
      const ang = [0, 1, 2].map(k => { const i = idx[t * 3 + k]; return Math.atan2(pos[i * 3 + 2] - C[1], pos[i * 3] - C[0]); });
      turn = Math.max(...ang) - Math.min(...ang) > Math.PI ? 1 : 0; tag = frames.length + 3 + wrapOf[t] * 2 + turn;
    }
    for (let k = 0; k < 3; k++) {
      const i = idx[t * 3 + k], key = i * (frames.length + wraps.length * 2 + 8) + tag + 1; let o = remap.get(key);
      if (o === undefined) {
        o = src.length; remap.set(key, o); src.push(i); const p = P(i);
        if (F) {
          const a = dot(p, F.u), b = dot(p, F.v), r = F.rect, d = [a - r[0], b - r[1], r[2] - a, r[3] - b];
          uv.push(a, b);
          for (let s = 0; s < 4; s++) edge.push(F.cut[s] ? Math.max(0, d[s]) : FAR);
          form.push(0, 0, F.limit, 0);
        } else if (C) {
          let a = Math.atan2(p[2] - C[1], p[0] - C[0]); if (turn && a < 0) a += Math.PI * 2;
          const [ku, kv, km] = curv(i, 0, [[-Math.sin(a), 0, Math.cos(a)], [0, -1, 0]]);
          uv.push(a * C[2], -p[1]); edge.push(FAR, FAR, FAR, FAR);
          const kmax = Math.max(ku, kv, 0), lim = Math.min(solidLimit[t], kmax > 0.01 ? 0.12 / kmax : 1e3);
          form.push(Math.max(ku, 0), Math.max(kv, 0), closed[t] ? lim : -Math.max(lim, 1e-4), Math.max(0, Math.min(1, (km - 4) / 16)));
        } else if (tag >= 0) {
          const [u, v] = PROJ[tag], [ku, kv, km] = curv(i, tag);
          uv.push(dot(p, u), dot(p, v)); edge.push(FAR, FAR, FAR, FAR);
          const kmax = Math.max(ku, kv, 0), lim = Math.min(solidLimit[t], kmax > 0.01 ? 0.12 / kmax : 1e3);
          form.push(Math.max(ku, 0), Math.max(kv, 0), closed[t] ? lim : -Math.max(lim, 1e-4), Math.max(0, Math.min(1, (km - 4) / 16)));
        } else { uv.push(0, 0); edge.push(FAR, FAR, FAR, FAR); form.push(0, 0, -1e-4, 0); }
      }
      out[t * 3 + k] = o;
    }
  }
  return { src: Uint32Array.from(src), uv: Float32Array.from(uv), edge: Float32Array.from(edge), form: Float32Array.from(form), idx: out };
}
