// Reads the shape of a mesh for relief shading. Pure, so it can be tested.
//
// Flat facets learn where their exposed outer edges lie, so that a ray marched
// into the relief can leave through one and cut the silhouette. Curved surfaces
// learn how tightly they bend, for the same reason. The same edges drive
// micro-bevels and edge wear.

// Depth of relief in metres for each surface.
export const DEPTH = {
  ashlar: 0.03, block: 0.07, flag: 0.02, cobble: 0.07, marble: 0.006, mosaic: 0.012, grass: 0.04, forest: 0.05, dirt: 0.05, sand: 0.04, snow: 0.05,
  rock: 0.16, basalt: 0.08, rubble: 0.1, planks: 0.014, wood: 0.006, slate: 0.03, tiles: 0.08, asphalt: 0.02, brick: 0.035, rust: 0.008,
  concrete: 0.015, plaster: 0.012, bark: 0.05, cloth: 0.004, gravel: 0.06, panel: 0.03, wall: 0.07, metal: 0.012,
};
const ORGANIC = new Set(['rock', 'basalt', 'rubble', 'gravel', 'bark', 'ice']);
export const FAR = 60; // stands for "no edge"
const REACH = 0.7;

// ---------------------------------------------------------------- a grid of triangles for short probes
export class Probes {
  constructor(cell = 1) { this.cell = cell; this.map = new Map(); this.t = []; this.owner = []; this.big = []; this.stamp = []; this.now = 0; }
  key(i, j, k) { return ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512); }
  add(P, a, b, c, owner = 0) {
    const id = this.owner.length, t = this.t;
    for (const v of [a, b, c]) t.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
    this.owner.push(owner); this.stamp.push(0);
    const o = id * 9, s = this.cell, L = k => Math.floor(Math.min(t[o + k], t[o + 3 + k], t[o + 6 + k]) / s), H = k => Math.floor(Math.max(t[o + k], t[o + 3 + k], t[o + 6 + k]) / s);
    const i0 = L(0), j0 = L(1), k0 = L(2), i1 = H(0), j1 = H(1), k1 = H(2);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) * (k1 - k0 + 1) > 600) { this.big.push(id); return; }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
      const key = this.key(i, j, k); let l = this.map.get(key); if (!l) this.map.set(key, l = []); l.push(id);
    }
  }
  // Nearest hit along a segment: { t, back, id } or null.
  cast(o, d, len, skip = -1) {
    const s = this.cell, t = this.t; let best = len, hit = -1, back = false; this.now++;
    const test = id => {
      if (this.stamp[id] === this.now) return; this.stamp[id] = this.now;
      if (this.owner[id] === skip) return;
      const q = id * 9, e1x = t[q + 3] - t[q], e1y = t[q + 4] - t[q + 1], e1z = t[q + 5] - t[q + 2], e2x = t[q + 6] - t[q], e2y = t[q + 7] - t[q + 1], e2z = t[q + 8] - t[q + 2];
      const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-12) return;
      const inv = 1 / det, sx = o[0] - t[q], sy = o[1] - t[q + 1], sz = o[2] - t[q + 2], u = (sx * px + sy * py + sz * pz) * inv;
      if (u < -1e-4 || u > 1.0001) return;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv;
      if (v < -1e-4 || u + v > 1.0001) return;
      const h = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (h >= 0 && h < best) { best = h; hit = id; back = det < 0; }
    };
    for (const id of this.big) test(id);
    const x1 = o[0] + d[0] * len, y1 = o[1] + d[1] * len, z1 = o[2] + d[2] * len, F = v => Math.floor(v / s);
    for (let i = F(Math.min(o[0], x1)); i <= F(Math.max(o[0], x1)); i++) for (let j = F(Math.min(o[1], y1)); j <= F(Math.max(o[1], y1)); j++) for (let k = F(Math.min(o[2], z1)); k <= F(Math.max(o[2], z1)); k++) { const l = this.map.get(this.key(i, j, k)); if (l) for (const id of l) test(id); }
    return hit < 0 ? null : { t: best, back, id: hit };
  }
}

// Is the space just beyond an outer edge taken by something else?
// m: point on the edge, n: facet normal, out: direction leading off the facet.
export function covered(G, m, n, out, depth, skip = -1) {
  const e = Math.max(0.03, depth), at = (a, b) => [m[0] + out[0] * a + n[0] * b, m[1] + out[1] * a + n[1] * b, m[2] + out[2] * a + n[2] * b];
  const down = [-n[0], -n[1], -n[2]], inward = [-out[0], -out[1], -out[2]];
  // the surface carries on, or something stands in front of the edge
  if (G.cast(at(e * 0.5 + 0.04, e * 2), down, e * 3.5, skip)) return true;
  if (G.cast(at(-e * 0.3, e * 0.5), out, e * 2, skip)) return true;
  // the point beyond lies inside another solid
  const q = at(e * 0.5 + 0.04, -e * 0.5), h = G.cast(q, inward, e * 1.5 + 0.04, skip);
  if (h && h.back) return true;
  const u = G.cast(q, out, 2.5, skip);
  return !!u && u.back;
}

// ---------------------------------------------------------------- analysis
// mesh: { pos, nrm, index, mat: array of material names per triangle }
// solid(name) says whether a material hides what is behind it.
export function analyse({ pos, nrm, index, mat }, { solid = () => true, ground = true } = {}) {
  const nt = index.length / 3, nv = pos.length / 3;
  // weld by position
  let ext = 0; for (let i = 0; i < pos.length; i++) ext = Math.max(ext, Math.abs(pos[i]));
  const q = 1 / Math.max(2e-4, ext * 4e-5), weld = new Int32Array(nv), seen = new Map(); let nw = 0;
  for (let v = 0; v < nv; v++) {
    const k = Math.round(pos[v * 3] * q) + ',' + Math.round(pos[v * 3 + 1] * q) + ',' + Math.round(pos[v * 3 + 2] * q);
    let w = seen.get(k); if (w === undefined) seen.set(k, w = nw++); weld[v] = w;
  }
  const W = new Float32Array(nw * 3); for (let v = 0; v < nv; v++) for (let k = 0; k < 3; k++) W[weld[v] * 3 + k] = pos[v * 3 + k];
  const T = new Int32Array(nt * 3), FN = new Float32Array(nt * 3), area = new Float32Array(nt), kind = new Uint8Array(nt);
  for (let t = 0; t < nt; t++) {
    for (let k = 0; k < 3; k++) T[t * 3 + k] = weld[index[t * 3 + k]];
    const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3;
    const ux = W[b] - W[a], uy = W[b + 1] - W[a + 1], uz = W[b + 2] - W[a + 2], vx = W[c] - W[a], vy = W[c + 1] - W[a + 1], vz = W[c + 2] - W[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
    area[t] = l / 2; if (l < 1e-9) continue;
    FN[t * 3] = x / l; FN[t * 3 + 1] = y / l; FN[t * 3 + 2] = z / l;
    let flat = true;
    for (let k = 0; k < 3; k++) { const v = index[t * 3 + k] * 3, nl = Math.hypot(nrm[v], nrm[v + 1], nrm[v + 2]) || 1; if ((nrm[v] * x + nrm[v + 1] * y + nrm[v + 2] * z) / (l * nl) < 0.995) flat = false; }
    kind[t] = flat ? 1 : 2;
  }
  // adjacency
  const half = new Map(), twin = new Int32Array(nt * 3).fill(-1);
  for (let h = 0; h < nt * 3; h++) {
    const t = (h / 3) | 0; if (!kind[t]) continue;
    const a = T[h], b = T[t * 3 + (h + 1) % 3], k = b * nw + a, o = half.get(k);
    if (o !== undefined && twin[o] < 0) { twin[h] = o; twin[o] = h; } else half.set(a * nw + b, h);
  }
  const dot = (s, t) => FN[s * 3] * FN[t * 3] + FN[s * 3 + 1] * FN[t * 3 + 1] + FN[s * 3 + 2] * FN[t * 3 + 2];
  // facets
  const facet = new Int32Array(nt).fill(-1), facets = [];
  for (let t = 0; t < nt; t++) {
    if (kind[t] !== 1 || facet[t] >= 0) continue;
    const f = { id: facets.length, tris: [t], area: 0, n: [FN[t * 3], FN[t * 3 + 1], FN[t * 3 + 2]], edges: [], thick: 0, rim: 0 };
    facet[t] = f.id; facets.push(f);
    for (let i = 0; i < f.tris.length; i++) {
      const s = f.tris[i]; f.area += area[s];
      for (let k = 0; k < 3; k++) { const o = twin[s * 3 + k]; if (o < 0) continue; const u = (o / 3) | 0; if (facet[u] < 0 && kind[u] === 1 && mat[u] === mat[t] && dot(t, u) > 0.9995) { facet[u] = f.id; f.tris.push(u); } }
    }
  }
  const P = w => [W[w * 3], W[w * 3 + 1], W[w * 3 + 2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], d3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  let G = null;
  const probes = () => {
    if (G) return G; G = new Probes(Math.max(0.25, Math.min(4, ext / 12)));
    for (let t = 0; t < nt; t++) if (kind[t] && solid(mat[t])) G.add(W, T[t * 3], T[t * 3 + 1], T[t * 3 + 2], t);
    return G;
  };
  let minY = 1e9; for (let w = 0; w < nw; w++) minY = Math.min(minY, W[w * 3 + 1]);

  const edges = [];
  for (const f of facets) {
    const depth = DEPTH[mat[f.tris[0]]] ?? 0.01, raw = [];
    for (const t of f.tris) for (let k = 0; k < 3; k++) {
      const h = t * 3 + k, o = twin[h], u = o < 0 ? -1 : (o / 3) | 0;
      if (u >= 0 && facet[u] === f.id) continue;
      const a = P(T[h]), b = P(T[t * 3 + (k + 1) % 3]), ab = sub(b, a), len = Math.hypot(...ab); if (len < 1e-5) continue;
      f.rim += len;
      if (u < 0 || !solid(mat[u])) continue;
      const c = P(T[u * 3 + (o + 2) % 3]), fold = dot(t, u), drop = -d3(sub(c, a), f.n);
      if (drop <= 1e-4 * Math.max(1, len) || fold > 0.9) continue; // flat or hollow
      const dir = unit(ab), inward = unit(cross(f.n, dir));
      // how far the neighbouring facet reaches behind this one
      let reach = drop;
      if (facet[u] >= 0) { const g = facets[facet[u]]; if (g.tris.length < 400) for (const s of g.tris) for (let j = 0; j < 3; j++) reach = Math.max(reach, -d3(sub(P(T[s * 3 + j]), a), f.n)); }
      let bend = fold, over = 0;
      // look through a narrow chamfer to the face behind it
      if (fold > 0.5 && facet[u] >= 0 && reach < 0.15) {
        const g = facets[facet[u]];
        for (const s of g.tris) for (let j = 0; j < 3; j++) {
          const o2 = twin[s * 3 + j]; if (o2 < 0) continue; const w = (o2 / 3) | 0;
          if (facet[w] < 0 || facet[w] === g.id || facet[w] === f.id || dot(t, w) > 0.5) continue;
          const h2 = facets[facet[w]];
          if (h2.tris.length < 400) for (const s2 of h2.tris) for (let i = 0; i < 3; i++) reach = Math.max(reach, -d3(sub(P(T[s2 * 3 + i]), a), f.n));
          if (dot(t, w) < bend) { bend = dot(t, w); over = Math.max(0, -d3(sub(P(T[w * 3]), a), inward)); }
        }
      }
      raw.push({ a, b, dir, inward, len, fold: bend, reach, t, u, over });
    }
    // join collinear pieces
    raw.sort((x, y) => y.len - x.len);
    const lines = [];
    for (const e of raw) {
      const L = lines.find(L => d3(L.inward, e.inward) > 0.999 && Math.abs(d3(sub(e.a, L.a), L.inward)) < 2e-3 * Math.max(1, ext / 20) &&
        Math.min(d3(sub(e.a, L.a), L.dir), d3(sub(e.b, L.a), L.dir)) < L.s1 + 0.01 && Math.max(d3(sub(e.a, L.a), L.dir), d3(sub(e.b, L.a), L.dir)) > L.s0 - 0.01);
      if (L) { for (const p of [e.a, e.b]) { const s = d3(sub(p, L.a), L.dir); L.s0 = Math.min(L.s0, s); L.s1 = Math.max(L.s1, s); } L.reach = Math.max(L.reach, e.reach); L.fold = Math.min(L.fold, e.fold); }
      else lines.push({ ...e, s0: 0, s1: e.len });
    }
    f.width = f.rim ? 2 * f.area / f.rim : 1; // about the width of a strip, or half the side of a square
    for (const L of lines) {
      const at = s => [L.a[0] + L.dir[0] * s, L.a[1] + L.dir[1] * s, L.a[2] + L.dir[2] * s];
      const a = at(L.s0), b = at(L.s1), len = L.s1 - L.s0, out = L.inward.map(v => -v);
      f.thick = Math.max(f.thick, L.reach);
      if (len < 0.02) continue;
      let open = L.fold < 0.6 && L.reach > depth * 0.8 && f.width > 0.09;
      if (open && ground && (out[1] < -0.7 || f.n[1] < -0.7) && Math.max(a[1], b[1]) < Math.max(minY, 0) + 0.05) open = false;
      const beyond = s => at(s).map((v, k) => v + out[k] * L.over);
      if (open && DEPTH[mat[L.t]] !== undefined) for (const s of [0.2, 0.5, 0.8]) if (covered(probes(), beyond(L.s0 + len * s), f.n, out, depth, L.u)) { open = false; break; }
      const e = { id: edges.length, a, b, pa: beyond(L.s0), pb: beyond(L.s1), dir: L.dir, inward: L.inward, out, n: f.n, len, open, facet: f.id };
      edges.push(e); f.edges.push(e);
    }
  }

  // Choose the edges that matter to each triangle.
  const pick = new Int32Array(nt * 4).fill(-1), limit = new Float32Array(nt);
  for (const f of facets) {
    const lim = Math.min(f.width * 0.5, f.thick ? f.thick * 0.35 : 1);
    for (const t of f.tris) {
      limit[t] = lim;
      if (!f.edges.length) continue;
      const V = [0, 1, 2].map(k => P(T[t * 3 + k])), cand = [];
      for (const e of f.edges) {
        let lo = 1e9, s0 = 1e9, s1 = -1e9;
        for (const v of V) { const r = sub(v, e.a); lo = Math.min(lo, d3(r, e.inward)); const s = d3(r, e.dir); s0 = Math.min(s0, s); s1 = Math.max(s1, s); }
        if (lo < -0.004 || lo > REACH) continue;
        const gap = Math.max(0, -s1, s0 - e.len);
        if (gap > 0.05 && !(e.open && gap < 0.3)) continue;
        // a line that runs on past its own end through the facet would cut a false notch
        let cut = e.open;
        if (cut && (s0 < -0.05 || s1 > e.len + 0.05) && !convexSide(f, e)) cut = false;
        cand.push({ e, d: Math.max(0, lo) + gap * 2 + (cut ? 0 : 0.15) - Math.min(e.len, 2) * 0.02, cut });
      }
      cand.sort((x, y) => x.d - y.d);
      for (let i = 0; i < 4 && i < cand.length; i++) pick[t * 4 + i] = cand[i].e.id * 2 + (cand[i].cut ? 1 : 0);
    }
  }
  function convexSide(f, e) {
    if (e.convex === undefined) e.convex = f.tris.every(t => [0, 1, 2].every(k => d3(sub(P(T[t * 3 + k]), e.a), e.inward) > -0.01));
    return e.convex;
  }

  // Curvature of smooth surfaces: principal axis and the two bendings.
  const curve = new Float32Array(nv * 5);
  const nb = new Map();
  for (let t = 0; t < nt; t++) if (kind[t] === 2) for (let k = 0; k < 3; k++) {
    const v = index[t * 3 + k], w = index[t * 3 + (k + 1) % 3];
    (nb.get(v) || nb.set(v, new Set()).get(v)).add(w); (nb.get(w) || nb.set(w, new Set()).get(w)).add(v);
  }
  for (const [v, set] of nb) {
    const p = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], n = unit([nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]]);
    const t1 = unit(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), t2 = cross(n, t1);
    let a11 = 0, a12 = 0, a13 = 0, a22 = 0, a23 = 0, a33 = 0, b1 = 0, b2 = 0, b3 = 0;
    for (const w of set) {
      const e = [pos[w * 3] - p[0], pos[w * 3 + 1] - p[1], pos[w * 3 + 2] - p[2]], m = unit([nrm[w * 3], nrm[w * 3 + 1], nrm[w * 3 + 2]]), dn = sub(m, n);
      const x = d3(e, t1), y = d3(e, t2), gx = d3(dn, t1), gy = d3(dn, t2), l2 = x * x + y * y; if (l2 < 1e-10) continue;
      const s = 1 / l2; // least squares for gx = A x + B y, gy = B x + C y
      a11 += x * x * s; a12 += x * y * s; b1 += x * gx * s;
      a22 += (x * x + y * y) * s; a23 += x * y * s; b2 += (y * gx + x * gy) * s;
      a33 += y * y * s; b3 += y * gy * s;
    }
    const r = 1e-3 * (a11 + a33) + 1e-6; a11 += r; a22 += r; a33 += r;
    const c11 = a22 * a33 - a23 * a23, c12 = a13 * a23 - a12 * a33, c13 = a12 * a23 - a13 * a22, det = a11 * c11 + a12 * c12 + a13 * c13;
    const c22 = a11 * a33 - a13 * a13, c23 = a12 * a13 - a11 * a23, c33 = a11 * a22 - a12 * a12;
    const A = (c11 * b1 + c12 * b2 + c13 * b3) / det, B = (c12 * b1 + c22 * b2 + c23 * b3) / det, C = (c13 * b1 + c23 * b2 + c33 * b3) / det;
    const mid = (A + C) / 2, rad = Math.hypot((A - C) / 2, B), th = 0.5 * Math.atan2(2 * B, A - C), cs = Math.cos(th), sn = Math.sin(th);
    for (let k = 0; k < 3; k++) curve[v * 5 + k] = t1[k] * cs + t2[k] * sn;
    curve[v * 5 + 3] = Math.min(40, Math.max(0, mid + rad)); curve[v * 5 + 4] = Math.min(40, Math.max(0, mid - rad));
  }
  // A ray that grazes a bumpy rock meets the next bump, so what counts for the outline is the
  // broad bend of the whole body. Spread the estimate widely and cap it by the body's size.
  const body = new Int32Array(nw).fill(-1), size = [];
  const adj = Array.from({ length: nw }, () => []);
  for (let t = 0; t < nt; t++) if (kind[t] === 2) for (let k = 0; k < 3; k++) { adj[T[t * 3 + k]].push(T[t * 3 + (k + 1) % 3]); adj[T[t * 3 + (k + 1) % 3]].push(T[t * 3 + k]); }
  for (let w = 0; w < nw; w++) {
    if (body[w] >= 0 || !adj[w].length) continue;
    const id = size.length, st = [w], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; body[w] = id;
    while (st.length) { const u = st.pop(); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], W[u * 3 + k]); hi[k] = Math.max(hi[k], W[u * 3 + k]); } for (const x of adj[u]) if (body[x] < 0) { body[x] = id; st.push(x); } }
    const d = [0, 1, 2].map(k => hi[k] - lo[k]).sort((x, y) => x - y);
    size.push({ r: Math.max(0.02, d[1] / 2), thin: Math.max(0.01, d[0] / 2), c: [0, 1, 2].map(k => (lo[k] + hi[k]) / 2), h: [0, 1, 2].map(k => Math.max(0.05, (hi[k] - lo[k]) / 2)) });
  }
  // gather per welded vertex so that seams in the texture do not show
  const K1 = new Float32Array(nw), K2 = new Float32Array(nw), cnt = new Float32Array(nw);
  for (const v of nb.keys()) { const w = weld[v]; K1[w] += curve[v * 5 + 3]; K2[w] += curve[v * 5 + 4]; cnt[w]++; }
  for (let w = 0; w < nw; w++) if (cnt[w]) { K1[w] /= cnt[w]; K2[w] /= cnt[w]; }
  for (let it = 0; it < 6; it++) for (const K of [K1, K2]) {
    const nx = K.slice();
    for (let w = 0; w < nw; w++) if (adj[w].length) { let s = K[w] * 2; for (const x of adj[w]) s += K[x]; nx[w] = s / (2 + adj[w].length); }
    K.set(nx);
  }
  const sm = curve, blob = new Uint8Array(nt);
  for (let t = 0; t < nt; t++) if (kind[t] === 2 && ORGANIC.has(mat[t]) && mat[t] !== 'bark') blob[t] = 1;
  const done = new Uint8Array(nv);
  for (let t = 0; t < nt; t++) if (kind[t] === 2) for (let j = 0; j < 3; j++) {
    const v = index[t * 3 + j]; if (done[v]) continue; done[v] = 1;
    const w = weld[v], S = size[body[w]];
    if (blob[t]) { // a lumpy body bends, broadly, like the ellipsoid around it
      const o = unit([0, 1, 2].map(k => (W[w * 3 + k] - S.c[k]) / (S.h[k] * S.h[k])));
      const kb = Math.min(0.6 / S.r, 0.5 / S.thin); sm.set([o[0], o[1], o[2], kb, kb], v * 5);
    } else { sm[v * 5 + 3] = Math.min(K1[w], 3 / Math.max(S.thin, 0.05) + 1 / S.r); sm[v * 5 + 4] = Math.min(K2[w], sm[v * 5 + 3]); }
  }
  for (let t = 0; t < nt; t++) if (kind[t] === 2) {
    let k = 0; for (let j = 0; j < 3; j++) k = Math.max(k, sm[index[t * 3 + j] * 5 + 3]);
    const S = size[body[T[t * 3]]];
    limit[t] = blob[t] ? S.thin * 0.3 : k > 1e-3 ? 0.2 / k : 1;
  }
  return { kind, facet, facets, edges, pick, limit, curve: sm, blob, nt };
}

// Fills eight floats for one corner of triangle t at local point p.
// off: set of edge ids hidden by neighbours in the scene.
//   flat    [d0 d1 d2 d3] [limit, 0, 0, clip mask]
//   curved  [ax ay az k1] [limit, k2, 1, 0]
//   lumpy   [outward xyz k] [limit, k, 2, 0]
export function corner(R, t, v, p, out, o, { scale = 1, off = null, ref = null } = {}) {
  const k = R.kind[t];
  if (k === 1) {
    let mask = 0;
    for (let i = 0; i < 4; i++) {
      const c = R.pick[t * 4 + i];
      if (c < 0) { out[o + i] = FAR; continue; }
      const id = c >> 1, e = R.edges[id];
      if (off?.has(id)) { out[o + i] = FAR; continue; }
      out[o + i] = Math.min(FAR, Math.max(0, ((p[0] - e.a[0]) * e.inward[0] + (p[1] - e.a[1]) * e.inward[1] + (p[2] - e.a[2]) * e.inward[2]) * scale));
      if (c & 1) mask |= 1 << i;
    }
    out[o + 4] = R.limit[t] * scale; out[o + 5] = 0; out[o + 6] = 0; out[o + 7] = mask;
  } else if (k === 2) {
    const C = R.curve; let ax = C[v * 5], ay = C[v * 5 + 1], az = C[v * 5 + 2];
    if (ref !== null && ax * C[ref * 5] + ay * C[ref * 5 + 1] + az * C[ref * 5 + 2] < 0) { ax = -ax; ay = -ay; az = -az; }
    out[o] = ax; out[o + 1] = ay; out[o + 2] = az; out[o + 3] = C[v * 5 + 3] / scale;
    out[o + 4] = R.limit[t] * scale; out[o + 5] = C[v * 5 + 4] / scale; out[o + 6] = R.blob[t] ? 2 : 1; out[o + 7] = 0;
  } else { out.fill(FAR, o, o + 4); out[o + 4] = 0; out[o + 5] = 0; out[o + 6] = 0; out[o + 7] = 0; }
}
