// Prepares meshes for silhouette parallax occlusion mapping (js/gfx/pbr.js).
//
// Each closed part of a mesh is the outer hull of a solid, and relief is carved
// inward from that hull. The solid behind every triangle is described once, in a
// table of "shells", so that all triangles of a part march the same field and
// meet without cracks or fins at its edges:
//   HULL  up to six bounding planes (boxes, wedges, prisms, chamfered slabs)
//   ROUND a cylinder or cone about an axis, with or without end caps
//   FREE  a single sheet, flat or curved, for terrain and organic shapes
// Thin bevel faces belong to the hull they round off.

export const SHELL_W = 8;
export const FREE = 0, HULL = 1, ROUND = 2;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const madd = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const reject = (a, n) => madd(a, n, -dot(a, n));

// Texture axes of a surface facing n. Mirrors tangentOf() in the shader.
export function axes(n) {
  const t = Math.abs(n[1]) > 0.8 ? norm(reject([1, 0, 0], n)) : norm(cross([0, 1, 0], n));
  return [t, cross(n, t)];
}

// ---------------------------------------------------------------- shell records
const rec = (kind, depth, n, seed) => { const r = new Float32Array(SHELL_W * 4); r.set([kind, depth, n, seed], 24); return r; };
export function hullShell(planes, depth, seed = 0) {
  const r = rec(HULL, depth, Math.min(6, planes.length), seed);
  for (let i = 0; i < 6; i++) r.set(i < planes.length ? [...planes[i].n, planes[i].d] : [0, 0, 0, 1e5], i * 4);
  return r;
}
// o: centre of the base. caps: 1 closes the base, 2 the top.
export function roundShell(o, axis, h, r0, r1, depth, caps = 3, seed = 0) {
  const r = rec(ROUND, depth, 0, seed), [e] = axes(axis);
  r.set([...o, h], 0); r.set([...axis, r0], 4); r.set([...e, r1], 8); r.set([caps & 1, caps & 2 ? 1 : 0, 0, 0], 12);
  return r;
}
export const freeShell = (depth, seed = 0) => rec(FREE, depth, 0, seed);

// ---------------------------------------------------------------- analysis
/**
 * mesh: { pos, nrm, idx, slot?, occ?, part?, hard? }
 * o.depth: number or slot -> deepest relief wanted (0 for none)
 * o.least: relief shallower than this is dropped
 * o.mode: slot -> 'auto' | 'free'
 */
export function prepare(mesh, o = {}) {
  const { pos, nrm, idx, slot, occ, part, hard } = mesh;
  const depthOf = typeof o.depth === 'function' ? o.depth : () => o.depth ?? 0.05;
  const modeOf = o.mode || (() => 'auto');
  const nf = (idx.length / 3) | 0;
  const P = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  const nv = pos.length / 3, NC = new Array(nv), N = i => NC[i] || (NC[i] = norm([nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]]));

  let ext = 1e-6; for (let i = 0; i < pos.length; i++) ext = Math.max(ext, Math.abs(pos[i]));
  const eps = ext * 5e-5, q = 1 / eps;

  const F = [];
  for (let f = 0; f < nf; f++) {
    const v = [idx[f * 3], idx[f * 3 + 1], idx[f * 3 + 2]], p = v.map(P);
    const x = cross(sub(p[1], p[0]), sub(p[2], p[0])), l = len(x);
    if (l < 1e-14) continue;
    F.push({ v, p, n: mul(x, 1 / l), a: l / 2, c: mul(add(add(p[0], p[1]), p[2]), 1 / 3), s: slot ? slot[v[0]] : 0, bev: false, nb: [null, null, null], w: [0, 0, 0], part: null, g: null });
  }
  const W = [], wid = new Int32Array(nv).fill(-1), buckets = new Map();
  for (const f of F) for (let e = 0; e < 3; e++) {
    const vi = f.v[e]; let w = wid[vi];
    if (w < 0) {
      const p = f.p[e], x = Math.round(p[0] * q), y = Math.round(p[1] * q), z = Math.round(p[2] * q), g = part ? part[vi] : 0;
      const k = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(g, 2654435761)) | 0;
      let list = buckets.get(k); if (!list) buckets.set(k, list = []);
      for (let i = 0; i < list.length; i += 5) if (list[i] === x && list[i + 1] === y && list[i + 2] === z && list[i + 3] === g) { w = list[i + 4]; break; }
      if (w < 0) { w = W.length; W.push(p); list.push(x, y, z, g, w); }
      wid[vi] = w;
    }
    f.w[e] = w;
  }
  const nw = W.length, E = new Map();
  for (const f of F) for (let e = 0; e < 3; e++) {
    const a = f.w[e], b = f.w[(e + 1) % 3]; if (a === b) continue;
    const k = a < b ? a * nw + b : b * nw + a, g = E.get(k);
    if (g === undefined) E.set(k, [f, e]);
    else if (g) { f.nb[e] = g[0]; g[0].nb[g[1]] = f; E.set(k, null); }
  }
  const nAt = (f, w) => N(f.v[f.w.indexOf(w)]);
  const smooth = (f, e) => {
    const g = f.nb[e]; if (!g || g.s !== f.s) return false;
    if (hard?.[f.v[0]]) return dot(f.n, g.n) > 0.9995 && f.bev === g.bev;
    return dot(N(f.v[e]), nAt(g, f.w[e])) > 0.99 && dot(N(f.v[(e + 1) % 3]), nAt(g, f.w[(e + 1) % 3])) > 0.99; };

  // Bevel faces are those of a hard part whose corner normals lean toward a neighbour.
  if (hard) for (const f of F) if (hard[f.v[0]]) f.bev = f.v.some(v => dot(N(v), f.n) < 0.995);

  const parts = [];
  for (const s of F) {
    if (s.part) continue;
    const C = { f: [s], open: false, vol: 0, area: 0 }; s.part = C; parts.push(C);
    const o0 = s.p[0];
    for (let i = 0; i < C.f.length; i++) {
      const f = C.f[i]; C.vol += dot(sub(f.p[0], o0), cross(sub(f.p[1], o0), sub(f.p[2], o0))) / 6; C.area += f.a;
      for (const g of f.nb) { if (!g) C.open = true; else if (!g.part) { g.part = C; C.f.push(g); } }
    }
    C.thick = C.area > 0 ? 2 * Math.abs(C.vol) / C.area : 0;
    if (C.vol <= 0) C.open = true;
  }

  const out = { pos: [], nrm: [], tan: [], uv: [], info: [], curv: [], idx: [] }, shells = [];
  const stats = { hull: 0, round: 0, free: 0, none: 0 };
  const shell = r => shells.push(r) - 1;
  const none = shell(freeShell(0));
  let count = 0;
  const vert = (vi, n, sh, t, uv, cv) => {
    out.pos.push(pos[vi * 3], pos[vi * 3 + 1], pos[vi * 3 + 2]); out.nrm.push(n[0], n[1], n[2]);
    if (t) { out.tan.push(t[0], t[1], t[2], 1); out.uv.push(uv[0], uv[1]); out.curv.push(cv[0], cv[1]); } else { out.tan.push(1, 0, 0, 1); out.uv.push(0, 0); out.curv.push(0, 0); }
    out.info.push(sh, slot ? slot[vi] : 0, occ ? occ[vi] : 1, 0);
    return count++;
  };
  const emitSolid = (faces, sh) => {
    const map = new Map();
    for (const f of faces) for (const vi of f.v) { let i = map.get(vi); if (i === undefined) map.set(vi, i = vert(vi, N(vi), sh)); out.idx.push(i); }
  };

  const group = faces => {
    const G = [];
    for (const s of faces) {
      if (s.g) continue;
      const g = { f: [s], n: [0, 0, 0], a: 0, c: [0, 0, 0], s: s.s, edges: [], per: 0, sh: -1, extra: [] }; s.g = g; G.push(g);
      for (let i = 0; i < g.f.length; i++) {
        const f = g.f[i]; g.n = madd(g.n, f.n, f.a); g.c = madd(g.c, f.c, f.a); g.a += f.a;
        for (let e = 0; e < 3; e++) { const h = f.nb[e]; if (h && !h.g && smooth(f, e)) { h.g = g; g.f.push(h); } }
      }
      g.n = norm(g.n); g.c = mul(g.c, 1 / g.a);
      g.flat = g.f.every(f => dot(f.n, g.n) > 0.999 || f.a < g.a * 1e-3);
      g.d = dot(g.n, g.c);
    }
    for (const g of G) {
      for (const f of g.f) for (let e = 0; e < 3; e++) {
        const h = f.nb[e]; if (h && h.g === g) continue;
        const a = f.p[e], b = f.p[(e + 1) % 3], l = len(sub(b, a)); g.edges.push({ a, b, l, h, f }); g.per += l;
      }
      g.width = g.per > 0 ? 2 * g.a / g.per : 0;
    }
    return G;
  };

  const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const emitFree = (g, depth, seed) => {
    if (depth <= 0) return emitPlain(g.f);
    const sh = shell(freeShell(depth, seed)); stats.free++;
    const loc = new Map(), V = [], VN = [], ring = [];
    const L = vi => { let i = loc.get(vi); if (i === undefined) { i = V.length; loc.set(vi, i); V.push(P(vi)); VN.push(N(vi)); ring.push([]); } return i; };
    const tri = g.f.map(f => f.v.map(L));
    const carve = !g.flat && depth > 0;
    if (carve) for (const [a, b, c] of tri) { ring[a].push(b, c); ring[b].push(a, c); ring[c].push(a, b); }
    const charts = [];
    if (g.flat || g.f.every(f => dot(f.n, g.n) > 0.6)) charts.push({ list: g.f.map((_, i) => i), n: g.n });
    else {
      const at = new Map(g.f.map((f, i) => [f, i])), own = new Uint8Array(g.f.length);
      const peak = f => Math.max(Math.abs(f.n[0]), Math.abs(f.n[1]), Math.abs(f.n[2]));
      for (const s of g.f.map((_, i) => i).sort((i, j) => peak(g.f[j]) - peak(g.f[i]))) {
        if (own[s]) continue;
        const dir = DIRS.reduce((b, d) => dot(d, g.f[s].n) > dot(b, g.f[s].n) ? d : b), ch = { list: [s], n: [0, 0, 0] }; own[s] = 1; charts.push(ch);
        for (let i = 0; i < ch.list.length; i++) { const f = g.f[ch.list[i]]; ch.n = madd(ch.n, f.n, f.a); for (const h of f.nb) { const j = at.get(h); if (j !== undefined && !own[j] && dot(h.n, dir) > 0.5) { own[j] = 1; ch.list.push(j); } } }
        ch.n = norm(ch.n);
      }
    }
    for (const ch of charts) {
      const [t, b] = axes(ch.n), map = new Map();
      for (const i of ch.list) for (let e = 0; e < 3; e++) {
        const v = tri[i][e]; let k = map.get(v);
        if (k === undefined) {
          const n = VN[v]; let T = reject(t, n); if (len(T) < 1e-3) T = cross(b, n); T = norm(T);
          const cv = [0, 0];
          if (carve) {
            const B = cross(n, T); let a11 = 1e-3, a12 = 0, a22 = 1e-3, r1 = 0, r2 = 0;
            for (const j of ring[v]) {
              const d = sub(V[j], V[v]), l2 = dot(d, d); if (l2 < 1e-14) continue;
              const kk = dot(sub(VN[j], n), d) / l2, x = dot(d, T), y = dot(d, B), s = x * x + y * y || 1, cu = x * x / s, cw = y * y / s;
              a11 += cu * cu; a12 += cu * cw; a22 += cw * cw; r1 += cu * kk; r2 += cw * kk;
            }
            const det = a11 * a22 - a12 * a12;
            if (det > 1e-9) { cv[0] = Math.max(0, (a22 * r1 - a12 * r2) / det); cv[1] = Math.max(0, (a11 * r2 - a12 * r1) / det); }
          }
          map.set(v, k = vert(g.f[i].v[e], n, sh, T, [dot(V[v], t), dot(V[v], b)], cv));
        }
        out.idx.push(k);
      }
    }
  };

  let seedN = o.seed || 0; const least = o.least || 0;
  // Parts with nothing to carve keep their vertices and take box-projected coordinates.
  const plainMap = new Map();
  const emitPlain = faces => {
    stats.none++;
    for (const f of faces) {
      const ax = Math.abs(f.n[0]), ay = Math.abs(f.n[1]), az = Math.abs(f.n[2]), b = ax >= ay && ax >= az ? (f.n[0] > 0 ? 0 : 1) : ay >= az ? (f.n[1] > 0 ? 2 : 3) : (f.n[2] > 0 ? 4 : 5);
      const [t, bt] = BOX[b];
      for (let e = 0; e < 3; e++) {
        const vi = f.v[e], key = vi * 6 + b; let k = plainMap.get(key);
        if (k === undefined) { const n = N(vi); let T = reject(t, n); if (len(T) < 1e-3) T = cross(bt, n); plainMap.set(key, k = vert(vi, n, none, norm(T), [dot(f.p[e], t), dot(f.p[e], bt)], ZERO)); }
        out.idx.push(k);
      }
    }
  };
  const BOX = DIRS.map(axes), ZERO = [0, 0];
  for (const C of parts) {
    const seed = (seedN++ * 0.618034) % 1;
    if (modeOf(C.f[0].s) !== 'free' && (C.open || C.thick * 0.28 < least || !C.f.some(f => depthOf(f.s) > 0))) { emitPlain(C.f); continue; }
    const G = group(C.f);
    const main = G.reduce((a, b) => (b.a > a.a ? b : a)), mode = modeOf(main.s);
    let cap = Math.min(depthOf(main.s), C.thick * 0.28); if (cap < least) cap = 0;
    if (mode === 'free') { for (const g of G) emitFree(g, depthOf(g.s), seed); continue; }
    if (cap <= 0) { emitPlain(C.f); continue; }

    const pts = [...new Set(C.f.flatMap(f => f.w))].map(w => W[w]);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const p of pts) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
    const size = len(sub(hi, lo)), tol = Math.max(eps * 4, size * 2e-3);

    for (const g of G) g.bevel = g.f[0].bev;
    let major = G.filter(g => !g.bevel);
    if (major.length < 2) { for (const g of G) g.bevel = false; major = G; }
    const curved = major.filter(g => !g.flat), flats = major.filter(g => g.flat);

    if (curved.length === 1 && flats.length <= 2 && G.every(g => g.s === main.s)) {
      const R = fitRound(curved[0], flats, pts, tol);
      if (R) {
        const d = Math.min(depthOf(main.s), (R.r0 + R.r1) * 0.15, R.h * 0.3);
        if (d > 0) { emitSolid(C.f, shell(roundShell(R.o, R.axis, R.h, R.r0, R.r1, d, R.caps, seed))); stats.round++; continue; }
      }
    }

    const planes = [];
    for (const g of flats) {
      let pl = planes.find(p => dot(p.n, g.n) > 0.9995 && Math.abs(p.d - g.d) < tol);
      if (!pl) planes.push(pl = { n: g.n, d: g.d });
      g.pl = pl;
    }
    const convex = !curved.length && planes.length >= 4 && planes.every(pl => pts.every(p => dot(pl.n, p) - pl.d < tol));
    if (convex && planes.length <= 6) { emitSolid(C.f, shell(hullShell(planes, cap, seed))); stats.hull++; continue; }

    // major faces reachable over a run of bevel strips
    const near = b => {
      if (b.near) return b.near;
      const seen = new Set([b]), st = [b], res = new Set();
      while (st.length) for (const e of st.pop().edges) { const k = e.h?.g; if (!k || seen.has(k)) continue; if (k.bevel) { if (seen.size < 48) { seen.add(k); st.push(k); } } else res.add(k); }
      return b.near = [...res];
    };
    for (const g of flats) {
      const around = new Map();
      for (const e of g.edges) {
        if (!e.h) continue;
        let h = e.h.g;
        if (h.bevel) {
          const outw = norm(cross(sub(e.b, e.a), g.n)), mid = mul(add(e.a, e.b), 0.5);
          let best = null, bs = 0.2;
          for (const k of near(h)) {
            if (k === g || !k.flat) continue;
            const dn = dot(k.n, g.n), s = dot(k.n, outw) - Math.max(0, k.d - dot(k.n, mid)) / (size * 0.05);
            if (dn < 0.97 && dn > -0.7 && s > bs) { bs = s; best = k; }
          }
          if (!best) continue; h = best;
        } else if (!h.flat || dot(sub(e.h.c, e.a), g.n) > -1e-9) continue;
        around.set(h, (around.get(h) || 0) + e.l);
      }
      const d = Math.min(depthOf(g.s), C.thick * 0.28, g.width * 0.4);
      if (d <= 0 || d < least) { emitPlain(g.f); continue; }
      const gp = [...new Set(g.f.flatMap(f => f.w))].map(w => W[w]), list = [g.pl];
      for (const [h] of [...around].sort((a, b) => b[1] - a[1])) {
        if (list.length < 6 && !list.includes(h.pl) && dot(h.n, g.n) < 0.985 && gp.every(p => dot(h.n, p) - h.d < tol)) list.push(h.pl);
      }
      g.sh = shell(hullShell(list, d, seed)); stats.hull++;
    }
    for (const g of G) if (g.bevel) {
      const hosts = near(g).filter(h => h.sh > 0);
      if (!hosts.length) { emitPlain(g.f); continue; }
      for (const f of g.f) {
        let best = hosts[0], bs = -1e9;
        for (const h of hosts) { const s = dot(h.n, f.n) - (h.d - dot(h.n, f.c)) / (size * 0.02) * 0.3 - len(sub(h.c, f.c)) / size; if (s > bs) { bs = s; best = h; } }
        best.extra.push(f);
      }
    }
    for (const g of flats) if (g.sh > 0) emitSolid(g.extra.length ? g.f.concat(g.extra) : g.f, g.sh);
    for (const g of curved) emitFree(g, Math.min(depthOf(g.s), C.thick * 0.28), seed);
  }

  const S = new Float32Array(shells.length * SHELL_W * 4); shells.forEach((r, i) => S.set(r, i * SHELL_W * 4));
  const f32 = a => Float32Array.from(a);
  return { pos: f32(out.pos), nrm: f32(out.nrm), tan: f32(out.tan), uv: f32(out.uv), info: f32(out.info), curv: f32(out.curv), idx: count > 65535 ? Uint32Array.from(out.idx) : Uint16Array.from(out.idx), shells: S, stats };
}

function principal(M) {
  const A = M.map(r => r.slice()), V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let it = 0; it < 32; it++) {
    let p = 0, q = 1;
    if (Math.abs(A[0][2]) > Math.abs(A[p][q])) { p = 0; q = 2; }
    if (Math.abs(A[1][2]) > Math.abs(A[p][q])) { p = 1; q = 2; }
    if (Math.abs(A[p][q]) < 1e-12) break;
    const th = 0.5 * Math.atan2(2 * A[p][q], A[q][q] - A[p][p]), c = Math.cos(th), s = Math.sin(th);
    for (let k = 0; k < 3; k++) { const a = A[k][p], b = A[k][q]; A[k][p] = c * a - s * b; A[k][q] = s * a + c * b; }
    for (let k = 0; k < 3; k++) { const a = A[p][k], b = A[q][k]; A[p][k] = c * a - s * b; A[q][k] = s * a + c * b; }
    for (let k = 0; k < 3; k++) { const a = V[k][p], b = V[k][q]; V[k][p] = c * a - s * b; V[k][q] = s * a + c * b; }
  }
  return [0, 1, 2].map(i => ({ v: norm([V[0][i], V[1][i], V[2][i]]), w: A[i][i] })).sort((a, b) => a.w - b.w);
}

// Fit a cylinder or truncated cone to one smooth band and its caps.
function fitRound(side, flats, pts, tol) {
  let cands;
  if (flats.length) { if (flats.length === 2 && dot(flats[0].n, flats[1].n) > -0.999) return null; cands = [flats[0].n]; }
  else {
    const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (const f of side.f) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) M[i][j] += f.n[i] * f.n[j] * f.a / side.a;
    cands = principal(M).map(a => a.v);
  }
  const sp = [...new Map(side.f.flatMap(f => f.w.map((w, e) => [w, f.p[e]]))).values()];
  for (let axis of cands) {
    if (axis[1] < -1e-6 || (Math.abs(axis[1]) < 1e-6 && axis[0] + axis[2] < 0)) axis = mul(axis, -1);
    let h0 = 1e9, h1 = -1e9; for (const p of pts) { const h = dot(p, axis); h0 = Math.min(h0, h); h1 = Math.max(h1, h); }
    const H = h1 - h0; if (H < tol) continue;
    const [e1, e2] = axes(axis);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of sp) { const x = dot(p, e1), y = dot(p, e2); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (Math.abs((x1 - x0) - (y1 - y0)) > 0.06 * (x1 - x0)) continue;
    const c = add(mul(e1, (x0 + x1) / 2), mul(e2, (y0 + y1) / 2));
    let sh = 0, sr = 0, shh = 0, shr = 0;
    const S = sp.map(p => { const h = dot(p, axis) - h0, r = len(reject(sub(p, c), axis)); sh += h; sr += r; shh += h * h; shr += h * r; return [h, r]; });
    const n = S.length, den = n * shh - sh * sh; if (den < 1e-12) continue;
    const k = (n * shr - sh * sr) / den, r0 = (sr - k * sh) / n, r1 = r0 + k * H, rm = Math.max(r0, r1);
    if (r0 < -tol * 2 || r1 < -tol * 2 || rm <= 0) continue;
    if (S.some(([h, r]) => Math.abs(r - (r0 + k * h)) > rm * 0.03 + tol)) continue;
    const f = side.f[0]; if (dot(f.n, reject(sub(f.c, c), axis)) <= 0) continue;
    if (side.a < 0.8 * Math.PI * (r0 + r1) * Math.hypot(H, r1 - r0)) continue;
    let caps = 0; for (const g of flats) caps |= dot(g.n, axis) < 0 ? 1 : 2;
    return { o: madd(c, axis, h0), axis, h: H, r0: Math.max(0, r0), r1: Math.max(0, r1), caps };
  }
  return null;
}

// Unpack models written by tests/foundation/art/mesh.py (already inflated).
export function unpack(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const ab = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
  const hl = new DataView(ab).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 4, hl)));
  const { nv, ni } = head; let o = 4 + hl;
  const take = (T, n) => { const a = new T(ab, o, n); o += n * T.BYTES_PER_ELEMENT; return a; };
  const qp = take(Uint16Array, nv * 3), qi = take(Uint16Array, ni), qg = take(Uint16Array, nv), qn = take(Int8Array, nv * 3), qs = take(Uint8Array, nv), qa = take(Uint8Array, nv);
  const models = {};
  for (const [name, m] of Object.entries(head.models)) {
    const n = m.nv, pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), occ = new Float32Array(n), part = new Uint16Array(n), hard = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const k = m.v + i;
      for (let c = 0; c < 3; c++) { pos[i * 3 + c] = m.q[c] + qp[c * nv + k] / 65535 * m.q[c + 3]; nrm[i * 3 + c] = qn[c * nv + k] / 127; }
      occ[i] = qa[k] / 255; part[i] = qg[k] & 0x7fff; hard[i] = qg[k] >> 15;
    }
    models[name] = { ...m, name, pos, nrm, occ, part, hard, slot: qs.slice(m.v, m.v + n), idx: qi.slice(m.i, m.i + m.n) };
  }
  return { slots: head.slots, models };
}
