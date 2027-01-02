// Geometry analysis for relief: finds convex and concave creases, bevels and curvature in an
// ordinary triangle mesh and lays the result out per vertex. Pure functions on typed arrays.
// Grown from games/the-matrix/relief/geom.js.
//
// Each output vertex carries signed distances (metres) to up to four convex and two concave
// edge lines of the flat region it lies in. A distance to a fixed line is linear over a
// triangle, so it interpolates exactly.

export const FAR = 30;     // distance where there is no edge
export const NOCUT = 8;    // slope marking an edge that is never cut

const cap2 = n => { let c = 16; while (c < n * 2) c <<= 1; return c; };

export function weld(P, nv, tol) {
  const id = new Int32Array(nv), rep = new Int32Array(nv), inv = 1 / tol;
  const c = cap2(nv), mask = c - 1, S = new Int32Array(c).fill(-1), q = new Int32Array(nv * 3);
  let n = 0;
  for (let i = 0; i < nv; i++) {
    const x = Math.round(P[i * 3] * inv), y = Math.round(P[i * 3 + 1] * inv), z = Math.round(P[i * 3 + 2] * inv);
    let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & mask;
    for (;;) {
      const s = S[h];
      if (s < 0) { S[h] = n; q[n * 3] = x; q[n * 3 + 1] = y; q[n * 3 + 2] = z; rep[n] = i; id[i] = n++; break; }
      if (q[s * 3] === x && q[s * 3 + 1] === y && q[s * 3 + 2] === z) { id[i] = s; break; }
      h = (h + 1) & mask;
    }
  }
  return { id, rep: rep.subarray(0, n), n };
}

const nxt = e => (e % 3 === 2 ? e - 2 : e + 1);
const prv = e => (e % 3 === 0 ? e + 2 : e - 1);

export const DEFAULTS = {
  tol: 0.0008,     // weld distance, metres
  flat: 0.9995,    // faces closer than this are one flat region
  crease: 0.9,     // hard creases gentler than about 26 degrees are ignored
  cutCos: 0.75,    // creases must turn at least about 41 degrees to be cut
  bevel: 0.04,     // widest strip read as a bevel between two faces
  reach: 0.3,      // how far from an edge its distance is needed
  minFace: 0.012,  // narrower faces carry no edge data
};

// Topology and flat regions of a mesh.
export function topology(pos, nrm, I, O = DEFAULTS) {
  const nv = pos.length / 3, nt = (I.length / 3) | 0, ne = nt * 3;
  const { id: W, rep, n: nw } = weld(pos, nv, O.tol);
  const WP = new Float32Array(nw * 3);
  for (let i = 0; i < nw; i++) { const r = rep[i] * 3; WP[i * 3] = pos[r]; WP[i * 3 + 1] = pos[r + 1]; WP[i * 3 + 2] = pos[r + 2]; }
  const FN = new Float32Array(nt * 3), FA = new Float32Array(nt);
  let vote = 0;
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z);
    if (l > 1e-11) { FA[t] = l * 0.5; FN[t * 3] = x / l; FN[t * 3 + 1] = y / l; FN[t * 3 + 2] = z / l; }
    if (nrm && (t & 7) === 0 && l > 1e-11) vote += x * nrm[a] + y * nrm[a + 1] + z * nrm[a + 2] < 0 ? -1 : 1;
  }
  const wind = vote < 0 ? -1 : 1;
  if (wind < 0) for (let i = 0; i < nt * 3; i++) FN[i] = -FN[i];

  // Group half-edges by their welded end points.
  const twin = new Int32Array(ne).fill(-1), odd = new Uint8Array(ne), chain = new Int32Array(ne).fill(-1);
  const c = cap2(ne), mask = c - 1, S = new Int32Array(c).fill(-1);
  const groups = [];
  for (let e = 0; e < ne; e++) {
    if (!FA[(e / 3) | 0]) { odd[e] = 1; continue; }
    const a = W[I[e]], b = W[I[nxt(e)]];
    if (a === b) { odd[e] = 1; continue; }
    const lo = a < b ? a : b, hi = a < b ? b : a;
    let h = (Math.imul(lo, 73856093) ^ Math.imul(hi, 19349663)) & mask;
    for (;;) {
      const s = S[h];
      if (s < 0) { S[h] = e; break; }
      const p = W[I[s]], q = W[I[nxt(s)]];
      if ((p === a && q === b) || (p === b && q === a)) { chain[e] = chain[s]; chain[s] = e; break; }
      h = (h + 1) & mask;
    }
  }
  const dotF = (s, t) => FN[s * 3] * FN[t * 3] + FN[s * 3 + 1] * FN[t * 3 + 1] + FN[s * 3 + 2] * FN[t * 3 + 2];
  // > 0 when the far corner of o's face lies behind e's face
  const bend = (e, o) => {
    const t = ((e / 3) | 0) * 3, a = W[I[e]] * 3, f = W[I[prv(o)]] * 3;
    return -((WP[f] - WP[a]) * FN[t] + (WP[f + 1] - WP[a + 1]) * FN[t + 1] + (WP[f + 2] - WP[a + 2]) * FN[t + 2]);
  };
  for (let i = 0; i < c; i++) {
    const s = S[i]; if (s < 0 || chain[s] < 0) continue;
    const o = chain[s];
    if (chain[o] < 0 && W[I[s]] !== W[I[o]]) { twin[s] = o; twin[o] = s; continue; }
    groups.length = 0; for (let e = s; e >= 0; e = chain[e]) { groups.push(e); odd[e] = 1; }
    if (groups.length > 8) continue;
    // Several faces meet here, as where two boxes touch. Continue flat if possible, else take
    // the face that closes the solid most tightly.
    for (const e of groups) {
      let best = -1, bs = -1e9; const t = (e / 3) | 0;
      for (const f of groups) {
        if (f === e || W[I[f]] === W[I[e]]) continue;
        const u = (f / 3) | 0, d = dotF(t, u);
        if (d < -0.95) continue;
        const sc = d > O.flat ? 10 : bend(e, f) > 0 ? -d : -5 + d;
        if (sc > bs) { bs = sc; best = f; }
      }
      twin[e] = best;
    }
  }

  // Flat regions.
  const chart = new Int32Array(nt).fill(-1), order = new Int32Array(nt), start = [];
  let nc = 0, fill = 0;
  const cArea = [];
  for (let s = 0; s < nt; s++) {
    if (chart[s] >= 0 || !FA[s]) continue;
    let r = fill, area = 0; start.push(fill); order[fill++] = s; chart[s] = nc;
    while (r < fill) {
      const t = order[r++]; area += FA[t];
      for (let k = 0; k < 3; k++) {
        const o = twin[t * 3 + k]; if (o < 0) continue;
        const u = (o / 3) | 0;
        if (chart[u] < 0 && dotF(s, u) > O.flat) { chart[u] = nc; order[fill++] = u; }
      }
    }
    cArea.push(area); nc++;
  }
  start.push(fill);
  return { pos, nrm, I, nv, nt, W, WP, nw, FN, FA, twin, odd, chart, nc, order, start, cArea, wind, dotF, bend };
}

const NONE = 0, CONVEX = 1, CONCAVE = 2, SMOOTH = 3, OPEN = 4;

/**
 * Analyse one mesh.
 * pos  Float32Array of xyz in metres along the object's axes
 * nrm  Float32Array of unit normals, or null
 * I    triangle indices
 * o.cut      prepare silhouette data          o.depth  relief depth in metres
 * o.open     also cut open borders            o.floor  floor height along `up`, or (x,y,z) => height
 * o.blocked  (ax,ay,az, bx,by,bz, n1x,n1y,n1z, n2x,n2y,n2z) => true where other geometry touches a convex edge
 * o.up       up axis in object space
 *
 * Returns null when there is nothing worth storing, else { src, index, count, r0, r1, r2, cut, stats }.
 * r2 = (distance to a concave edge, height above floor, depth below the top lip, face width).
 * Flat (r2.w > 0):   r0 = distances to four convex edges, r1 = slope of each exit plane or NOCUT.
 * Curved (r2.w < 0): the symmetric curvature tensor S (1/m, positive when convex), which has no sign to
 *   disagree on: r0 = (Sxx, Syy, Szz, Sxy), r1 = (Sxz, Syz, cut allowance, largest curvature),
 *   r2.w = -1 - distance to one set of convex rims, r2.x = distance to the opposing set.
 */
export function analyze(pos, nrm, I, o = {}) {
  const O = { ...DEFAULTS, ...o };
  const G = topology(pos, nrm, I, O);
  const { nv, nt, W, WP, nw, FN, FA, twin, odd, chart, nc, order, start, cArea, dotF, bend } = G;
  if (!nc) return null;
  const ne = nt * 3, depth = o.depth || 0.02;

  const sameN = (i, j) => i === j || nrm[i * 3] * nrm[j * 3] + nrm[i * 3 + 1] * nrm[j * 3 + 1] + nrm[i * 3 + 2] * nrm[j * 3 + 2] > 0.99;
  const elen = e => { const a = W[I[e]] * 3, b = W[I[nxt(e)]] * 3, x = WP[b] - WP[a], y = WP[b + 1] - WP[a + 1], z = WP[b + 2] - WP[a + 2]; return Math.sqrt(x * x + y * y + z * z); };

  const kind = new Uint8Array(ne), cPer = new Float32Array(nc), cSm = new Float32Array(nc);
  for (let e = 0; e < ne; e++) {
    const t = (e / 3) | 0, c = chart[t]; if (c < 0) continue;
    const f = twin[e];
    if (f >= 0 && chart[(f / 3) | 0] === c) continue;
    const l = elen(e); cPer[c] += l;
    if (f < 0) { kind[e] = OPEN; continue; }
    const d = dotF(t, (f / 3) | 0);
    if (nrm && d > 0.6 && sameN(I[e], I[nxt(f)]) && sameN(I[nxt(e)], I[f])) { kind[e] = SMOOTH; cSm[c] += l; continue; }
    kind[e] = bend(e, f) > 0 ? CONVEX : CONCAVE;
  }
  const cW = new Float32Array(nc);
  for (let c = 0; c < nc; c++) cW[c] = cPer[c] > 0 ? (2 * cArea[c]) / cPer[c] : 0;
  // The square-cut rim of a plate is a face of its own, however narrow; only oblique or very thin strips are bevels.
  const rim = new Uint8Array(nc);
  {
    const sq = new Float32Array(nc), ob = new Float32Array(nc);
    for (let e = 0; e < ne; e++) {
      const kd = kind[e]; if (kd !== CONVEX && kd !== CONCAVE && kd !== SMOOTH) continue;
      const t = (e / 3) | 0, c = chart[t]; if (cW[c] >= O.bevel) continue;
      if (kd !== SMOOTH && Math.abs(dotF(t, (twin[e] / 3) | 0)) < 0.35) sq[c] += elen(e); else ob[c] += elen(e);
    }
    for (let c = 0; c < nc; c++) if (cW[c] >= 0.012 && sq[c] > ob[c] * 2) rim[c] = 1;
  }
  const strip = c => cW[c] < O.bevel && !rim[c];
  // A flat face framed by smooth bevels is still flat. Faces shaded with their own normal are
  // flat too, however narrow: that is how bevels with weighted normals are built.
  const cFr = new Float32Array(nc), own = new Uint8Array(nc);
  if (nrm) for (let c = 0; c < nc; c++) {
    if (!cSm[c]) continue;
    let ok = 1;
    for (let r = start[c]; r < start[c + 1] && ok; r++) { const t = order[r]; for (let k = 0; k < 3; k++) { const v = I[t * 3 + k] * 3; if (nrm[v] * FN[t * 3] + nrm[v + 1] * FN[t * 3 + 1] + nrm[v + 2] * FN[t * 3 + 2] < 0.995) { ok = 0; break; } } }
    own[c] = ok;
  }
  for (let e = 0; e < ne; e++) if (kind[e] === SMOOTH) { const c = chart[(e / 3) | 0], u = chart[(twin[e] / 3) | 0]; if (strip(u) && (cW[c] >= O.bevel * 2 || (own[c] && !own[u]))) cFr[c] += elen(e); }
  const curved = c => cSm[c] - cFr[c] > cPer[c] * 0.3;
  // Narrow faces that are themselves flat sides between bevels.
  const side = c => strip(c) && own[c] === 1 && !curved(c) && cW[c] >= O.minFace;
  // Rough faceted models (rock, grown shapes) are mostly lone triangles. Creases between their
  // small facets are surface texture and are left unmarked.
  let lone = 0; for (let c = 0; c < nc; c++) if (start[c + 1] - start[c] === 1) lone++;
  const rough = nc > 300 && lone > nc * 0.6;

  // Extent of a chart behind a plane, for thickness.
  const cBox = new Float32Array(nc * 6);
  for (let c = 0; c < nc; c++) {
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let r = start[c]; r < start[c + 1]; r++) for (let k = 0; k < 3; k++) {
      const p = I[order[r] * 3 + k] * 3, x = pos[p], y = pos[p + 1], z = pos[p + 2];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    const b = c * 6; cBox[b] = x0; cBox[b + 1] = y0; cBox[b + 2] = z0; cBox[b + 3] = x1; cBox[b + 4] = y1; cBox[b + 5] = z1;
  }
  // How far chart c reaches along direction (dx,dy,dz) from point p, judged by its box.
  const extent = (c, px, py, pz, dx, dy, dz) => {
    const b = c * 6;
    return ((dx > 0 ? cBox[b + 3] : cBox[b]) - px) * dx + ((dy > 0 ? cBox[b + 4] : cBox[b + 1]) - py) * dy + ((dz > 0 ? cBox[b + 5] : cBox[b + 2]) - pz) * dz;
  };

  // Walk from half-edge e straight across narrow strips to the face beyond. Returns the
  // half-edge entered on that face, or -1.
  const path = [];
  const across = (e, want) => {
    let f = twin[e]; const c0 = chart[(e / 3) | 0];
    path.length = 0;
    if (f < 0) return -1;
    const a = W[I[e]] * 3, b = W[I[nxt(e)]] * 3;
    let mx = (WP[a] + WP[b]) / 2, my = (WP[a + 1] + WP[b + 1]) / 2, mz = (WP[a + 2] + WP[b + 2]) / 2;
    let ex = WP[b] - WP[a], ey = WP[b + 1] - WP[a + 1], ez = WP[b + 2] - WP[a + 2]; const el = Math.hypot(ex, ey, ez) || 1; ex /= el; ey /= el; ez /= el;
    let gone = 0;
    for (let hop = 0; hop < 24; hop++) {
      const t = (f / 3) | 0, c = chart[t];
      if (c === c0) return -1;
      if (!strip(c) || (hop > 0 && side(c))) return f;
      if (path[path.length - 1] !== c) path.push(c);
      // direction of travel over this face
      const nx = FN[t * 3], ny = FN[t * 3 + 1], nz = FN[t * 3 + 2];
      let wx = ny * ez - nz * ey, wy = nz * ex - nx * ez, wz = nx * ey - ny * ex;
      const q = W[I[prv(f)]] * 3, p0 = W[I[f]] * 3;
      if ((WP[q] - WP[p0]) * wx + (WP[q + 1] - WP[p0 + 1]) * wy + (WP[q + 2] - WP[p0 + 2]) * wz < 0) { wx = -wx; wy = -wy; wz = -wz; }
      let out = -1, far = -1e9, ox = 0, oy = 0, oz = 0;
      for (let k = 1; k < 3; k++) {
        const g = t * 3 + ((f + k) % 3), u = W[I[g]] * 3, v = W[I[nxt(g)]] * 3;
        const su = (WP[u] - mx) * ex + (WP[u + 1] - my) * ey + (WP[u + 2] - mz) * ez, sv = (WP[v] - mx) * ex + (WP[v + 1] - my) * ey + (WP[v + 2] - mz) * ez;
        const hit = (su <= 0) !== (sv <= 0), r = hit ? su / (su - sv) : 0.5;
        const hx = WP[u] + (WP[v] - WP[u]) * r, hy = WP[u + 1] + (WP[v + 1] - WP[u + 1]) * r, hz = WP[u + 2] + (WP[v + 2] - WP[u + 2]) * r;
        const d = (hx - mx) * wx + (hy - my) * wy + (hz - mz) * wz + (hit ? 1 : 0);
        if (d > far) { far = d; out = g; ox = hx; oy = hy; oz = hz; }
      }
      gone += Math.hypot(ox - mx, oy - my, oz - mz); if (gone > O.bevel * 4) return -1;
      mx = ox; my = oy; mz = oz;
      const kd = kind[out];
      if (kd === OPEN || (kd !== NONE && kd !== SMOOTH && kd !== want)) return -1;
      f = twin[out]; if (f < 0) return -1;
    }
    return -1;
  };

  // ---- feature lines per chart
  // line: {px,py,pz, ix,iy,iz (inward), dx,dy,dz, s0,s1, k (slope), cut, convex}
  const lines = new Array(nc);
  const stats = { charts: nc, convex: 0, concave: 0, cut: 0, blocked: 0, bevels: 0, curved: 0 };
  const thick = new Float32Array(nc).fill(FAR);
  const isBevel = new Uint8Array(nc), crossed = new Uint8Array(nc); // 1 convex bevel, 2 concave bevel
  // Bevels cut as one sharp edge: per strip, the two wide faces it joins.
  const joints = o.cut ? new Map() : null;
  const pairs = o.cut ? new Map() : null; // chart pair -> lines on both sides
  const bevelMax = depth * (o.bevelCut ?? 1.6);

  const pairUp = (a, b, L) => { const k = a < b ? a * 1048576 + b : b * 1048576 + a; let l = pairs.get(k); if (!l) pairs.set(k, (l = [])); l.push(L); };
  const addLine = (list, L) => {
    for (const M of list) {
      if (M.convex !== L.convex) continue;
      if (M.ix * L.ix + M.iy * L.iy + M.iz * L.iz < 0.9995) continue;
      const rx = L.px - M.px, ry = L.py - M.py, rz = L.pz - M.pz;
      if (Math.abs(rx * M.ix + ry * M.iy + rz * M.iz) > 0.003) continue;
      const sh = rx * M.dx + ry * M.dy + rz * M.dz, a = L.s0 + sh, b = L.s1 + sh;
      if (a > M.s1 + 0.01 || b < M.s0 - 0.01) continue;
      if (pairs && L.convex && (L.other !== M.other || L.cut !== M.cut)) continue;
      M.s0 = Math.min(M.s0, a); M.s1 = Math.max(M.s1, b);
      if (!L.cut || Math.abs(L.k - M.k) > 0.15) M.cut = false;
      if (L.other !== undefined && pairs) pairUp(L.own, L.other, M);
      return;
    }
    list.push(L);
  };

  // Wide faces go first, so the strips their walks cross need no walk of their own.
  const seq = new Int32Array(nc); { let a = 0, b = nc; for (let c = 0; c < nc; c++) if (strip(c)) seq[--b] = c; else seq[a++] = c; }
  const pending = [];
  for (let ci = 0; ci < nc; ci++) {
    const c = seq[ci], t0 = order[start[c]], nx = FN[t0 * 3], ny = FN[t0 * 3 + 1], nz = FN[t0 * 3 + 2];
    if (strip(c) && !side(c)) {
      // A narrow strip between two wider faces that turn the same way is a bevel.
      let cv = 0, cc = 0, any = 0;
      for (let r = start[c]; r < start[c + 1]; r++) for (let k = 0; k < 3; k++) {
        const e = order[r] * 3 + k, kd = kind[e]; if (kd === NONE || kd === OPEN) continue;
        const f = twin[e], l = elen(e);
        const b = bend(e, f); if (Math.abs(b) < 1e-7) continue;
        if (b > 0) cv += l; else cc += l; any += l;
      }
      if (!rough && (any > 0 && !curved(c) || (any > 0 && cW[c] < O.bevel * 0.6))) {
        // confirm it sits between wider faces
        let wide = crossed[c] === 1, tries = crossed[c] === 2 ? 2 : 0;
        for (let r = start[c]; r < start[c + 1] && !wide && tries < 2; r++) for (let k = 0; k < 3 && tries < 2; k++) {
          const e = order[r] * 3 + k, kd = kind[e]; if (kd === NONE || kd === OPEN) continue;
          tries++;
          const f = across(e, cv >= cc ? CONVEX : CONCAVE);
          if (f >= 0 && dotF(t0, (f / 3) | 0) < 0.97 && dotF(t0, (f / 3) | 0) > -0.2) { wide = true; break; }
        }
        if (wide) { isBevel[c] = cv >= cc * 2 ? 1 : cc >= cv * 2 ? 2 : 0; if (isBevel[c]) stats.bevels++; }
      }
      if (isBevel[c] || cW[c] < O.minFace) continue;
    }
    if (curved(c) && cW[c] < 0.5) continue;
    if (rough && cW[c] < 0.1) continue;
    let list = null;
    for (let r = start[c]; r < start[c + 1]; r++) {
      const t = order[r];
      for (let k = 0; k < 3; k++) {
        const e = t * 3 + k; let kd = kind[e];
        if (kd === OPEN && o.open && o.cut && !odd[e]) {
          const a = W[I[e]] * 3, b = W[I[nxt(e)]] * 3, q = W[I[prv(e)]] * 3;
          let dx = WP[b] - WP[a], dy = WP[b + 1] - WP[a + 1], dz = WP[b + 2] - WP[a + 2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
          let ix = ny * dz - nz * dy, iy = nz * dx - nx * dz, iz = nx * dy - ny * dx;
          if ((WP[q] - WP[a]) * ix + (WP[q + 1] - WP[a + 1]) * iy + (WP[q + 2] - WP[a + 2]) * iz < 0) { ix = -ix; iy = -iy; iz = -iz; }
          (list ||= []).push({ px: WP[a], py: WP[a + 1], pz: WP[a + 2], ix, iy, iz, dx, dy, dz, s0: 0, s1: l, k: 0, cut: true, convex: true, open: true });
          continue;
        }
        if (kd === NONE || kd === OPEN) continue;
        let f = twin[e], viaBevel = false;
        if (kd === SMOOTH) { const u = chart[(f / 3) | 0]; if (!strip(u) || (cW[c] < O.bevel * 2 && !(own[c] && !own[u]))) continue; kd = bend(e, f) > 0 ? CONVEX : CONCAVE; }
        let u = (f / 3) | 0, oddEdge = !!odd[e];
        if (rough && cW[chart[u]] < 0.1) continue;
        if (strip(chart[u]) && (!strip(c) || side(c))) {
          const g = across(e, kd);
          if (g < 0 && kind[e] === SMOOTH) continue;
          if (g >= 0) { f = g; u = (g / 3) | 0; viaBevel = true; oddEdge ||= !!odd[g]; if (dotF(t, u) < O.crease) for (const s of path) crossed[s] = 1; }
          else for (const s of path) if (!crossed[s]) crossed[s] = 2;
        }
        const d = dotF(t, u);
        if (d > O.crease || d < -0.9) continue;
        const mx = FN[u * 3], my = FN[u * 3 + 1], mz = FN[u * 3 + 2];
        const a = W[I[e]] * 3, b = W[I[nxt(e)]] * 3;
        let px = WP[a], py = WP[a + 1], pz = WP[a + 2];
        // inward direction in this face: away from the neighbour's normal for convex edges
        let ix = -(mx - nx * d), iy = -(my - ny * d), iz = -(mz - nz * d); const il = Math.hypot(ix, iy, iz); if (il < 1e-6) continue;
        ix /= il; iy /= il; iz /= il;
        const convex = kd === CONVEX;
        if (!convex) { ix = -ix; iy = -iy; iz = -iz; }
        // the face must lie on the inward side
        const q = W[I[prv(e)]] * 3;
        if ((WP[q] - px) * ix + (WP[q + 1] - py) * iy + (WP[q + 2] - pz) * iz < 0) continue;
        const dx = ny * iz - nz * iy, dy = nz * ix - nx * iz, dz = nx * iy - ny * ix;
        let setback = 0;
        if (viaBevel) {
          // move to where the two wide planes meet
          const g = W[I[f]] * 3, h = ((WP[g] - px) * mx + (WP[g + 1] - py) * my + (WP[g + 2] - pz) * mz);
          const den = ix * mx + iy * my + iz * mz; if (Math.abs(den) < 1e-4) continue;
          const s = h / den; if (Math.abs(s) > O.bevel * 3) continue;
          px += ix * s; py += iy * s; pz += iz * s; setback = Math.abs(s);
        }
        const sa = (WP[a] - px) * dx + (WP[a + 1] - py) * dy + (WP[a + 2] - pz) * dz, sb = (WP[b] - px) * dx + (WP[b + 1] - py) * dy + (WP[b + 2] - pz) * dz;
        const sin = il;
        const L = { px, py, pz, ix, iy, iz, dx, dy, dz, s0: Math.min(sa, sb), s1: Math.max(sa, sb), k: d / sin, cut: false, convex };
        if (convex) {
          const th = extent(chart[u], px, py, pz, -nx, -ny, -nz);
          if (th > 0 && d < 0.5 && th < thick[c]) thick[c] = th;
          if (o.cut) {
            const cu = chart[u];
            L.own = c; L.other = cu; pairUp(c, cu, L);
            if (d < O.cutCos && d > -0.6 && !oddEdge && setback <= bevelMax && !curved(cu) && !curved(c) && th > depth * 2.5 && cW[cu] > depth * 2.5 && cW[c] > depth * 2.5) {
              L.cut = true; L.m = [mx, my, mz];
              if (viaBevel) {
                const g = W[I[f]] * 3;
                const J = { a: c, b: cu, na: [nx, ny, nz], pa: [WP[a], WP[a + 1], WP[a + 2]], nb: [mx, my, mz], pb: [WP[g], WP[g + 1], WP[g + 2]] };
                for (const s of path) { const had = joints.get(s); if (!had) joints.set(s, J); else if (had !== false && !((had.a === c && had.b === cu) || (had.a === cu && had.b === c))) joints.set(s, false); }
              }
            }
          }
        }
        (list ||= []).push(L);
      }
    }
    if (list) {
      // merge collinear pieces, longest first after sorting along nothing in particular; two passes close gaps
      let out = [];
      list.sort((p, q) => (p.px * p.dx + p.py * p.dy + p.pz * p.dz + p.s0) - (q.px * q.dx + q.py * q.dy + q.pz * q.dz + q.s0));
      if (list.length > 600) list = list.sort((p, q) => (q.s1 - q.s0) - (p.s1 - p.s0)).slice(0, 600);
      for (const L of list) addLine(out, L);
      if (o.cut) for (const L of out) {
        if (!L.cut) continue;
        if (L.s1 - L.s0 < 0.08) { L.cut = false; continue; }
        if (o.blocked && !L.open) { L.n = [nx, ny, nz]; pending.push(L); }
      }
      lines[c] = out;
      for (const L of out) { if (L.convex) stats.convex++; else stats.concave++; }
    }
  }

  // Longest edges first, in case the caller's budget for contact tests runs out.
  pending.sort((p, q) => (q.s1 - q.s0) - (p.s1 - p.s0));
  for (const L of pending) {
    const k = L.own < L.other ? L.own * 1048576 + L.other : L.other * 1048576 + L.own, [nx, ny, nz] = L.n;
    let hit = false;
    for (const M of pairs.get(k)) if (M !== L && M.own !== L.own && M.tested && M.own === L.other && Math.abs((L.px - M.px) * L.ix + (L.py - M.py) * L.iy + (L.pz - M.pz) * L.iz) < 0.005 && Math.abs(M.dx * L.dx + M.dy * L.dy + M.dz * L.dz) > 0.999 && Math.abs((M.s1 - M.s0) - (L.s1 - L.s0)) < 0.02) { L.cut = M.cut; hit = true; break; }
    L.tested = true;
    if (hit) continue;
    if (o.blocked(L.px + L.dx * L.s0, L.py + L.dy * L.s0, L.pz + L.dz * L.s0, L.px + L.dx * L.s1, L.py + L.dy * L.s1, L.pz + L.dz * L.s1, nx, ny, nz, L.m[0], L.m[1], L.m[2])) { L.cut = false; stats.blocked++; }
  }

  // Both sides of an edge must agree, or one face would open a crack onto the other.
  const cutStrips = new Map();
  if (o.cut) {
    const live = new Set();
    for (let c = 0; c < nc; c++) if (lines[c]) for (const L of lines[c]) live.add(L);
    const open = new Set();
    for (const [k, l] of pairs) {
      const ls = [...new Set(l)].filter(L => live.has(L));
      if (!ls.some(L => L.cut)) continue;
      const off = [];
      for (const L of ls) {
        if (!L.cut) continue;
        let cover = 0;
        for (const M of ls) {
          if (M.own === L.own || !M.cut) continue;
          const sg = M.dx * L.dx + M.dy * L.dy + M.dz * L.dz; if (Math.abs(sg) < 0.999) continue;
          const rx = M.px - L.px, ry = M.py - L.py, rz = M.pz - L.pz;
          if (Math.abs(rx * L.ix + ry * L.iy + rz * L.iz) > 0.006) continue;
          const sh = rx * L.dx + ry * L.dy + rz * L.dz, a = sg > 0 ? sh + M.s0 : sh - M.s1, b = sg > 0 ? sh + M.s1 : sh - M.s0;
          cover += Math.max(0, Math.min(b, L.s1) - Math.max(a, L.s0));
        }
        if (cover < (L.s1 - L.s0) * 0.9) off.push(L);
      }
      for (const L of off) L.cut = false;
      if (off.length) for (const L of ls) L.cut = false;
      if (ls.some(L => L.cut)) open.add(k);
    }
    for (let c = 0; c < nc; c++) if (lines[c]) for (const L of lines[c]) if (L.cut) stats.cut++;
    const planes = new Map();
    for (const [s, J] of joints) {
      const k = J && (J.a < J.b ? J.a * 1048576 + J.b : J.b * 1048576 + J.a);
      if (J && open.has(k)) planes.set(s, new Map([[J.a, [J.na, J.pa]], [J.b, [J.nb, J.pb]]]));
    }
    // Corner patches between cut bevels take the planes of all three faces.
    if (planes.size) {
      const grown = new Map(planes);
      for (let it = 0; it < 6; it++) {
        const next = [];
        for (const [s, pl] of grown) for (let r = start[s]; r < start[s + 1]; r++) for (let k = 0; k < 3; k++) {
          const e = order[r] * 3 + k, f = twin[e]; if (f < 0 || kind[e] === NONE || kind[e] === CONCAVE) continue;
          const c = chart[(f / 3) | 0]; if (planes.has(c) || !strip(c) || cArea[c] > bevelMax * bevelMax * 6) continue;
          let g = grown.get(c); if (!g) { g = new Map(); grown.set(c, g); next.push(c); }
          for (const [id, v] of pl) g.set(id, v);
        }
        if (!next.length && it > 0) break;
      }
      for (const [c, pl] of grown) if (!planes.has(c) && pl.size === 3) planes.set(c, pl);
    }
    for (const [s, pl] of planes) {
      const t0 = order[start[s]], n = [FN[t0 * 3], FN[t0 * 3 + 1], FN[t0 * 3 + 2]];
      const q = I[t0 * 3] * 3, p0 = [pos[q], pos[q + 1], pos[q + 2]];
      const out = [];
      for (const [m, pm] of pl.values()) {
        const d = n[0] * m[0] + n[1] * m[1] + n[2] * m[2];
        let ix = -(m[0] - n[0] * d), iy = -(m[1] - n[1] * d), iz = -(m[2] - n[2] * d); const il = Math.hypot(ix, iy, iz);
        if (il < 0.12) continue; // nearly in that plane already
        ix /= il; iy /= il; iz /= il;
        const h = (pm[0] - p0[0]) * m[0] + (pm[1] - p0[1]) * m[1] + (pm[2] - p0[2]) * m[2], den = ix * m[0] + iy * m[1] + iz * m[2], t = h / den;
        out.push({ px: p0[0] + ix * t, py: p0[1] + iy * t, pz: p0[2] + iz * t, ix, iy, iz, k: d / il, ok: true, cut: true, convex: true });
      }
      if (out.length) cutStrips.set(s, out);
    }
  }

  // ---- curvature on smooth regions
  let K = null;
  if (nrm && o.curve !== false) K = curvature(G, kind, o, c => isBevel[c] !== 0 || (strip(c) && cW[c] < O.bevel * 0.6 && !curved(c)));

  // ---- lay out
  const up = o.up || [0, 1, 0];
  const maxV = nv + ne;
  let capV = Math.min(maxV, nv + 1024 + (nv >> 1));
  let src = new Int32Array(capV), R0 = new Float32Array(capV * 4), R1 = new Float32Array(capV * 4), R2 = new Float32Array(capV * 4);
  const grow = () => {
    capV = Math.min(maxV, capV * 2);
    const g = (a, n) => { const b = new a.constructor(capV * n); b.set(a); return b; };
    src = g(src, 1); R0 = g(R0, 4); R1 = g(R1, 4); R2 = g(R2, 4);
  };
  const index = new Uint32Array(ne);
  const first = new Int32Array(nv).fill(-1), tag = [];
  let count = 0, used = 0, setId = 3;
  const extra = new Map();
  const sel = [null, null, null, null, null];
  let topH = NaN, curvedSet = false, anyCut = false;

  const emit = (v, fl, width, bev) => {
    if (count >= capV) grow();
    const i = count++, p = v * 3, x = pos[p], y = pos[p + 1], z = pos[p + 2], j = i * 4;
    src[i] = v; tag.push(setId);
    const hgt = x * up[0] + y * up[1] + z * up[2];
    R2[j + 1] = fl === fl ? hgt - fl : FAR;
    R2[j + 2] = topH === topH ? topH - hgt : FAR;
    if (curvedSet) {
      const ax = K.a[v * 4], ay = K.a[v * 4 + 1], az = K.a[v * 4 + 2], k1 = K.a[v * 4 + 3], k2 = K.b[v * 2];
      const mx = nrm[p], my = nrm[p + 1], mz = nrm[p + 2];
      const bx = my * az - mz * ay, by = mz * ax - mx * az, bz = mx * ay - my * ax;
      R0[j] = k1 * ax * ax + k2 * bx * bx; R0[j + 1] = k1 * ay * ay + k2 * by * by; R0[j + 2] = k1 * az * az + k2 * bz * bz;
      R0[j + 3] = k1 * ax * ay + k2 * bx * by; R1[j] = k1 * ax * az + k2 * bx * bz; R1[j + 1] = k1 * ay * az + k2 * by * bz;
      R1[j + 2] = o.cut ? K.b[v * 2 + 1] : 0; R1[j + 3] = k1;
      if (R1[j + 2] > 0.5) anyCut = true;
      R2[j] = K.rim[v * 2 + 1]; R2[j + 3] = -1 - K.rim[v * 2];
      return i;
    }
    for (let k = 0; k < 4; k++) {
      const L = sel[k], dist = L ? (x - L.px) * L.ix + (y - L.py) * L.iy + (z - L.pz) * L.iz : FAR;
      R0[j + k] = bev === 3 ? (L ? dist : k === 3 ? 0 : FAR) : bev === 1 && k === 0 ? 0 : dist;
      const cut = L && L.ok && o.cut;
      R1[j + k] = cut ? L.k : NOCUT;
      if (cut) anyCut = true;
    }
    const L = sel[4];
    R2[j] = bev === 2 ? 0 : L ? (x - L.px) * L.ix + (y - L.py) * L.iy + (z - L.pz) * L.iz : FAR;
    R2[j + 3] = Math.max(width, 0.001);
    return i;
  };
  const vert = (v, fl, width, bev) => {
    const f = first[v];
    if (f < 0) return (first[v] = emit(v, fl, width, bev));
    if (tag[f] === setId) return f;
    const key = v * 4194304 + (setId & 4194303);
    let r = extra.get(key); if (r === undefined) { r = emit(v, fl, width, bev); extra.set(key, r); }
    return r;
  };

  const isCurved = t => {
    if (!K) return false;
    let n = 0; for (let k = 0; k < 3; k++) if (K.a[I[t * 3 + k] * 4 + 3] > 0) n++;
    return n >= 2;
  };
  const floorAt = (x, y, z, nx, ny, nz) => (typeof o.floor === 'number' ? o.floor : o.floor ? o.floor(x + nx * 0.05, y + ny * 0.05, z + nz * 0.05) : NaN);
  const cand = [], candD = [];
  const tri = new Float32Array(9);
  const load = t => { for (let k = 0; k < 3; k++) { const p = I[t * 3 + k] * 3; tri[k * 3] = pos[p]; tri[k * 3 + 1] = pos[p + 1]; tri[k * 3 + 2] = pos[p + 2]; } };

  const score = (L, reach) => {
    let dmin = 1e9, smin = 1e9, smax = -1e9;
    for (let k = 0; k < 9; k += 3) {
      const rx = tri[k] - L.px, ry = tri[k + 1] - L.py, rz = tri[k + 2] - L.pz;
      const d = rx * L.ix + ry * L.iy + rz * L.iz, s = rx * L.dx + ry * L.dy + rz * L.dz;
      if (d < dmin) dmin = d; if (s < smin) smin = s; if (s > smax) smax = s;
    }
    if (dmin > reach || dmin < -0.004) return -1;
    const over = Math.min(smax, L.s1) - Math.max(smin, L.s0), span = smax - smin;
    if (over < Math.min(span, L.s1 - L.s0) * 0.5 - 1e-4 || over < -0.002) return -1;
    if (span - over > Math.max(0.05, span * 0.35)) return -1;
    return Math.max(dmin, 0);
  };
  const hOf = p => pos[p] * up[0] + pos[p + 1] * up[1] + pos[p + 2] * up[2];

  // Top of each smooth upright patch, for streaks on columns and curved walls.
  let meshTop = -1e9; for (let i = 0; i < nv; i++) meshTop = Math.max(meshTop, hOf(i * 3));

  for (let c = 0; c < nc; c++) {
    const list = lines[c], r0 = start[c], r1 = start[c + 1], t0 = order[r0];
    const nx = FN[t0 * 3], ny = FN[t0 * 3 + 1], nz = FN[t0 * 3 + 2];
    const width = Math.min(cW[c] || 8, 8), bev = isBevel[c];
    const b = c * 6, cx = (cBox[b] + cBox[b + 3]) / 2, cy = (cBox[b + 1] + cBox[b + 4]) / 2, cz = (cBox[b + 2] + cBox[b + 5]) / 2;
    const upright = Math.abs(nx * up[0] + ny * up[1] + nz * up[2]);
    let fl = NaN; topH = NaN; curvedSet = false;
    const round = curved(c) && cW[c] < 0.5;
    if (upright < 0.7 && !bev) {
      let low = 1e9, high = -1e9, lp = 0;
      for (let r = r0; r < r1; r++) for (let k = 0; k < 3; k++) { const p = I[order[r] * 3 + k] * 3, h = hOf(p); if (h < low) { low = h; lp = p; } if (h > high) high = h; }
      if (o.floor != null) {
        const hc = cx * up[0] + cy * up[1] + cz * up[2], lift = low + 0.3 - hc;
        fl = floorAt(cx + up[0] * lift, cy + up[1] * lift, cz + up[2] * lift, nx, ny, nz);
        if (fl !== fl) fl = floorAt(pos[lp] + up[0] * 0.3 + (cx - pos[lp]) * 0.05, pos[lp + 1] + up[1] * 0.3 + (cy - pos[lp + 1]) * 0.05, pos[lp + 2] + up[2] * 0.3 + (cz - pos[lp + 2]) * 0.05, nx, ny, nz);
      }
      if (!round && cArea[c] > 0.3 && high - low > 0.4) {
        // streaks start only under a real top edge: a convex lip or an open border
        let lip = 0;
        for (let r = r0; r < r1 && lip < 0.2; r++) for (let k = 0; k < 3; k++) {
          const e = order[r] * 3 + k, kd = kind[e];
          if ((kd === CONVEX || kd === OPEN || kd === SMOOTH) && hOf(I[e] * 3) > high - 0.02 && hOf(I[nxt(e)] * 3) > high - 0.02) lip += elen(e);
        }
        if (lip >= 0.2) topH = high;
      }
    }
    const capW = Math.min(width, thick[c] * 4);
    sel.fill(null);
    const cs = cutStrips.get(c);
    if (cs) {
      used++; setId++;
      for (let i = 0; i < cs.length && i < 4; i++) sel[i] = cs[i];
      for (let r = r0; r < r1; r++) { const t = order[r] * 3; for (let k = 0; k < 3; k++) index[t + k] = vert(I[t + k], NaN, 8, 3); }
      continue;
    }
    if (K && !bev && (!list || round)) {
      let all = true;
      for (let r = r0; r < r1; r++) if (!isCurved(order[r])) { all = false; break; }
      if (all || !list) {
        const keep = ++setId;
        for (let r = r0; r < r1; r++) {
          const t = order[r]; curvedSet = isCurved(t);
          const saveTop = topH;
          if (curvedSet) { setId = 3 + 4000000; topH = upright < 0.7 && o.curveTop !== false ? (o.top ?? meshTop) : NaN; }
          else setId = fl === fl || topH === topH ? keep : 0;
          for (let k = 0; k < 3; k++) index[t * 3 + k] = vert(I[t * 3 + k], fl, 1.5, 0);
          topH = saveTop;
        }
        curvedSet = false; setId = keep;
        continue;
      }
    }
    let whole = true;
    if (list) {
      let n1 = 0, n2 = 0;
      for (const L of list) { if (L.convex) n1++; else n2++; L.ok = L.cut; }
      if (n1 > 4 || n2 > 1) whole = false;
      else for (let r = r0; r < r1 && whole; r++) { load(order[r]); for (const L of list) if (score(L, 1e9) < 0) { whole = false; break; } }
      if (whole) { let i = 0; for (const L of list) sel[L.convex ? i++ : 4] = L; used++; }
    } else if (bev || fl === fl || topH === topH) used++;
    if (whole) {
      const plain = !list && fl !== fl && topH !== topH;
      if (!plain) setId++;
      const keep = setId; if (plain) setId = bev;
      const w = plain ? (bev ? 0.02 : 1.5) : capW;
      for (let r = r0; r < r1; r++) { const t = order[r] * 3; for (let k = 0; k < 3; k++) index[t + k] = vert(I[t + k], fl, w, bev); }
      setId = keep;
      continue;
    }
    used++;
    const memo = new Map();
    for (let r = r0; r < r1; r++) {
      const t = order[r]; load(t);
      cand.length = candD.length = 0;
      for (let i = 0; i < list.length; i++) { const s = score(list[i], list[i].convex ? O.reach : 0.6); if (s >= 0) { cand.push(i); candD.push(s); } }
      if (cand.length > 1) { const ix = cand.map((_, i) => i).sort((p, q) => candD[p] - candD[q]); const cc = ix.map(i => cand[i]); for (let i = 0; i < cc.length; i++) cand[i] = cc[i]; }
      let i1 = 0, i2 = 0; const ids = [];
      for (const i of cand) { const L = list[i]; if (L.convex) { if (i1 < 4) { i1++; ids.push(i); } } else if (i2 < 1) { i2++; ids.push(i); } }
      ids.sort((p, q) => p - q);
      const key = ids.join(',');
      let id = memo.get(key); if (id === undefined) memo.set(key, (id = ++setId));
      const keep = setId; setId = id;
      sel.fill(null); i1 = 0; for (const i of ids) { const L = list[i]; sel[L.convex ? i1++ : 4] = L; }
      for (let k = 0; k < 3; k++) index[t * 3 + k] = vert(I[t * 3 + k], fl, capW, bev);
      setId = keep;
    }
  }
  if (!used && !K) return null;
  sel.fill(null); setId = 0; topH = NaN; curvedSet = false;
  for (let t = 0; t < nt; t++) if (chart[t] < 0) for (let k = 0; k < 3; k++) index[t * 3 + k] = vert(I[t * 3 + k], NaN, 1.5, 0);

  if (K) {
    // A lone vertex without curvature borrows its neighbour's.
    for (let t = 0; t < nt; t++) {
      const a = index[t * 3] * 4; if (R2[a + 3] >= 0) continue;
      const b = index[t * 3 + 1] * 4, c = index[t * 3 + 2] * 4;
      if (R1[a + 3] > 0 && R1[b + 3] > 0 && R1[c + 3] > 0) continue;
      const ref = R1[a + 3] > 0 ? a : R1[b + 3] > 0 ? b : c;
      for (const v of [a, b, c]) if (R1[v + 3] <= 0) { for (let k = 0; k < 4; k++) { R0[v + k] = R0[ref + k]; R1[v + k] = k === 2 ? 0 : R1[ref + k]; } }
    }
    stats.curved = K.n; stats.curvedCut = K.open;
  }
  stats.verts = count; stats.added = count - nv;
  return { src: src.subarray(0, count), index, count, r0: R0.slice(0, count * 4), r1: R1.slice(0, count * 4), r2: R2.slice(0, count * 4), cut: anyCut, stats, wind: G.wind };
}

// Principal curvatures per vertex from the change of normals over neighbouring vertices.
function curvature(G, kind, o, skip) {
  const { pos, nrm, I, nv, nt, W, nw, twin, FA, chart } = G;
  let any = false; for (let e = 0; e < kind.length; e++) if (kind[e] === SMOOTH && !skip(chart[(e / 3) | 0])) { any = true; break; }
  if (!any) return null;
  // group vertices that share position and normal
  const grp = new Int32Array(nv).fill(-1), head = new Int32Array(nw).fill(-1), link = new Int32Array(nv).fill(-1);
  let ng = 0; const grep = new Int32Array(nv);
  for (let e = 0; e < nt * 3; e++) {
    const v = I[e]; if (grp[v] >= 0) continue;
    const w = W[v]; let g = -1;
    for (let u = head[w]; u >= 0; u = link[u]) { const r = grep[u]; if (nrm[r * 3] * nrm[v * 3] + nrm[r * 3 + 1] * nrm[v * 3 + 1] + nrm[r * 3 + 2] * nrm[v * 3 + 2] > 0.99) { g = u; break; } }
    if (g < 0) { g = ng++; grep[g] = v; link[g] = head[w]; head[w] = g; }
    grp[v] = g;
  }
  // tangent frames and normal equations
  const F = new Float32Array(ng * 6), M = new Float64Array(ng * 9), bad = new Uint8Array(ng), live = new Uint8Array(ng), rim = new Int32Array(ng).fill(-1), off = new Uint8Array(ng);
  for (let g = 0; g < ng; g++) {
    const v = grep[g] * 3, x = nrm[v], y = nrm[v + 1], z = nrm[v + 2];
    let ax = 0, ay = 0, az = 0; if (Math.abs(x) < 0.8) ax = 1; else ay = 1;
    let tx = ay * z - az * y, ty = az * x - ax * z, tz = ax * y - ay * x; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    const f = g * 6; F[f] = tx; F[f + 1] = ty; F[f + 2] = tz; F[f + 3] = y * tz - z * ty; F[f + 4] = z * tx - x * tz; F[f + 5] = x * ty - y * tx;
  }
  for (let e = 0; e < nt * 3; e++) {
    if (!FA[(e / 3) | 0]) continue;
    const i = I[e], j = I[nxt(e)], gi = grp[i], gj = grp[j];
    if (skip(chart[(e / 3) | 0])) { off[gi] = off[gj] = 1; continue; }
    const kd = kind[e];
    if (kd === SMOOTH) { live[gi] = live[gj] = 1; if (skip(chart[(twin[e] / 3) | 0])) bad[gi] = bad[gj] = 1; }
    else if (kd === CONVEX && !G.odd[e]) { rim[gi] = e; rim[gj] = e; }
    else if (kd !== NONE) bad[gi] = bad[gj] = 1;
    for (let s = 0; s < 2; s++) {
      const a = s ? j : i, b = s ? i : j, g = s ? gj : gi, f = g * 6, m = g * 9;
      const dx = pos[b * 3] - pos[a * 3], dy = pos[b * 3 + 1] - pos[a * 3 + 1], dz = pos[b * 3 + 2] - pos[a * 3 + 2];
      const ex = nrm[b * 3] - nrm[a * 3], ey = nrm[b * 3 + 1] - nrm[a * 3 + 1], ez = nrm[b * 3 + 2] - nrm[a * 3 + 2];
      const u = dx * F[f] + dy * F[f + 1] + dz * F[f + 2], v = dx * F[f + 3] + dy * F[f + 4] + dz * F[f + 5];
      const p = ex * F[f] + ey * F[f + 1] + ez * F[f + 2], q = ex * F[f + 3] + ey * F[f + 4] + ez * F[f + 5];
      const l2 = u * u + v * v; if (l2 < 1e-10) continue;
      const w = 1 / l2;
      // [a b; b c] [u v] = [p q]
      M[m] += w * u * u; M[m + 1] += w * u * v; M[m + 3] += w * (u * u + v * v); M[m + 4] += w * u * v; M[m + 5] += w * v * v;
      M[m + 6] += w * u * p; M[m + 7] += w * (v * p + u * q); M[m + 8] += w * v * q;
    }
  }
  const res = new Float32Array(ng * 6), ok = new Float32Array(ng);
  let n = 0;
  for (let g = 0; g < ng; g++) {
    if (!live[g] || off[g]) continue;
    const m = g * 9, reg = 1e-3 * (M[m] + M[m + 5]) + 1e-9;
    const a11 = M[m] + reg, a12 = M[m + 1], a22 = M[m + 3] + reg, a23 = M[m + 4], a33 = M[m + 5] + reg;
    // symmetric 3x3 solve, a13 = 0
    const c11 = a22 * a33 - a23 * a23, c12 = -a12 * a33, c13 = a12 * a23, c22 = a11 * a33, c23 = -a11 * a23, c33 = a11 * a22 - a12 * a12;
    const det = a11 * c11 + a12 * c12; if (Math.abs(det) < 1e-20) continue;
    const r1 = M[m + 6], r2 = M[m + 7], r3 = M[m + 8];
    const A = (c11 * r1 + c12 * r2 + c13 * r3) / det, B = (c12 * r1 + c22 * r2 + c23 * r3) / det, C = (c13 * r1 + c23 * r2 + c33 * r3) / det;
    const mid = (A + C) / 2, rad = Math.hypot((A - C) / 2, B), k1 = mid + rad, k2 = mid - rad;
    if (!(k1 > 0.05)) continue;
    const th = 0.5 * Math.atan2(2 * B, A - C), cs = Math.cos(th), sn = Math.sin(th), f = g * 6;
    res[g * 6] = F[f] * cs + F[f + 3] * sn; res[g * 6 + 1] = F[f + 1] * cs + F[f + 4] * sn; res[g * 6 + 2] = F[f + 2] * cs + F[f + 5] * sn;
    res[g * 6 + 3] = k1; res[g * 6 + 4] = k2; ok[g] = 1; n++;
  }
  if (!n) return null;
  // Cutting is allowed inside a consistently convex patch, away from open borders, inner
  // corners and whatever touches the surface.
  let allow = new Float32Array(ng), any2 = 0;
  const depth = o.depth || 0.02;
  for (let g = 0; g < ng; g++) allow[g] = ok[g] && !bad[g] && res[g * 6 + 4] > -0.25 * res[g * 6 + 3] && res[g * 6 + 3] * depth < 0.5 ? 1 : 0;
  if (o.blockedAt) for (let g = 0; g < ng; g++) if (allow[g]) {
    const v = grep[g] * 3, e = rim[g];
    let m = null; if (e >= 0) { const u = ((twin[e] / 3) | 0) * 3; m = [G.FN[u], G.FN[u + 1], G.FN[u + 2]]; }
    if (o.blockedAt(pos[v], pos[v + 1], pos[v + 2], nrm[v], nrm[v + 1], nrm[v + 2], res[g * 6 + 3], m)) allow[g] = 0;
  }
  // Distance from the nearest blocked vertex, walked over a few rings.
  const clear = Math.max(0.05, depth * 5), dist = new Float32Array(ng);
  for (let e = 0; e < nt * 3; e++) {
    if (!FA[(e / 3) | 0]) continue;
    const a = grp[I[e]], b = grp[I[nxt(e)]];
    if (!allow[a] && !allow[b]) continue;
    const ka = res[a * 6 + 3], kb = res[b * 6 + 3];
    if (Math.abs(ka - kb) > 0.6 * Math.max(ka, kb) + 0.2) allow[a] = allow[b] = 0;
  }
  for (let g = 0; g < ng; g++) dist[g] = allow[g] ? clear : 0;
  for (let it = 0; it < 4; it++) {
    let moved = false;
    for (let e = 0; e < nt * 3; e++) {
      if (!FA[(e / 3) | 0]) continue;
      const i = I[e], j = I[nxt(e)], a = grp[i], b = grp[j];
      if (dist[a] === dist[b]) continue;
      const l = Math.hypot(pos[i * 3] - pos[j * 3], pos[i * 3 + 1] - pos[j * 3 + 1], pos[i * 3 + 2] - pos[j * 3 + 2]);
      if (dist[a] + l < dist[b] - 1e-4) { dist[b] = dist[a] + l; moved = true; } else if (dist[b] + l < dist[a] - 1e-4) { dist[a] = dist[b] + l; moved = true; }
    }
    if (!moved) break;
  }
  // Stored in units of the clearance, capped, so long triangles recover soon after the contact.
  for (let g = 0; g < ng; g++) allow[g] = dist[g] / clear;
  for (let e = 0; e < nt * 3; e++) {
    if (!FA[(e / 3) | 0]) continue;
    const i = I[e], j = I[nxt(e)], a = grp[i], b = grp[j];
    if ((dist[a] === 0) === (dist[b] === 0)) continue;
    const l = Math.hypot(pos[i * 3] - pos[j * 3], pos[i * 3 + 1] - pos[j * 3 + 1], pos[i * 3 + 2] - pos[j * 3 + 2]) / clear;
    const g = dist[a] === 0 ? b : a; if (dist[g] >= clear) allow[g] = Math.max(allow[g], Math.min(l, 12));
  }
  for (let g = 0; g < ng; g++) if (allow[g] > 0.5) any2++;
  // Distance over the surface to its convex rims, kept apart for rims facing opposite ways so that
  // it survives interpolation along a tube made of single quads.
  const RD = new Float32Array(ng * 2).fill(FAR);
  let anyRim = false;
  for (let e = 0; e < nt * 3; e++) {
    if (kind[e] !== CONVEX || G.odd[e]) continue;
    const t = (e / 3) | 0; if (skip(chart[t])) continue;
    const u = (twin[e] / 3) | 0; if (G.dotF(t, u) > 0.9) continue;
    const mx = -G.FN[u * 3], my = -G.FN[u * 3 + 1], mz = -G.FN[u * 3 + 2];
    const s = my * 1.3 + mx * 1.1 + mz * 0.9 >= 0 ? 0 : 1;
    RD[grp[I[e]] * 2 + s] = 0; RD[grp[I[nxt(e)]] * 2 + s] = 0; anyRim = true;
  }
  if (anyRim) for (let it = 0; it < 24; it++) {
    let moved = false;
    for (let q = 0; q < nt * 3; q++) {
      const e = it & 1 ? nt * 3 - 1 - q : q;
      if (!FA[(e / 3) | 0]) continue;
      const i = I[e], j = I[nxt(e)], a = grp[i] * 2, b = grp[j] * 2;
      if (RD[a] === RD[b] && RD[a + 1] === RD[b + 1]) continue;
      const l = Math.hypot(pos[i * 3] - pos[j * 3], pos[i * 3 + 1] - pos[j * 3 + 1], pos[i * 3 + 2] - pos[j * 3 + 2]);
      for (let s = 0; s < 2; s++) {
        if (RD[a + s] + l < RD[b + s] - 1e-4 && RD[a + s] < 4) { RD[b + s] = RD[a + s] + l; moved = true; }
        else if (RD[b + s] + l < RD[a + s] - 1e-4 && RD[b + s] < 4) { RD[a + s] = RD[b + s] + l; moved = true; }
      }
    }
    if (!moved) break;
  }
  const a = new Float32Array(nv * 4), b = new Float32Array(nv * 2), rims = new Float32Array(nv * 2).fill(FAR);
  for (let v = 0; v < nv; v++) {
    const g = grp[v]; if (g >= 0) { rims[v * 2] = Math.min(RD[g * 2], 20); rims[v * 2 + 1] = Math.min(RD[g * 2 + 1], 20); }
    if (g < 0 || !ok[g]) continue;
    a[v * 4] = res[g * 6]; a[v * 4 + 1] = res[g * 6 + 1]; a[v * 4 + 2] = res[g * 6 + 2]; a[v * 4 + 3] = res[g * 6 + 3];
    b[v * 2] = res[g * 6 + 4]; b[v * 2 + 1] = allow[g];
  }
  return { a, b, rim: rims, n, open: any2 };
}
