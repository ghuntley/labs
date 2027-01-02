// Fracture in three dimensions. Pure geometry.
// A hull is a list of faces { v: [[x,y,z]...], n, inner, j } wound counter-clockwise seen from outside.
// `j` names the neighbour across an inner face.
import { Soup } from './fracture.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const frame = n => { const t = norm(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])); return [t, cross(n, t)]; };

export function boxHull(hx, hy, hz, c = [0, 0, 0]) {
  const p = (x, y, z) => [c[0] + x * hx, c[1] + y * hy, c[2] + z * hz];
  return [
    { n: [1, 0, 0], v: [p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), p(1, -1, 1)] },
    { n: [-1, 0, 0], v: [p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), p(-1, -1, -1)] },
    { n: [0, 1, 0], v: [p(-1, 1, -1), p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1)] },
    { n: [0, -1, 0], v: [p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1)] },
    { n: [0, 0, 1], v: [p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)] },
    { n: [0, 0, -1], v: [p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1)] },
  ];
}

// Keep the part of a hull where dot(n, p) <= d.
export function slice(hull, n, d, j = -1) {
  const out = [], cap = []; let cut = false, kept = false;
  for (const f of hull) {
    const v = f.v, res = [];
    for (let i = 0; i < v.length; i++) {
      const a = v[i], b = v[(i + 1) % v.length], da = dot(n, a) - d, db = dot(n, b) - d;
      if (da <= 0) { res.push(a); kept = true; } else cut = true;
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db), p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; res.push(p); cap.push(p); }
      else if (da === 0) cap.push(a);
    }
    if (res.length >= 3) out.push({ n: f.n, v: res, inner: f.inner, j: f.j });
  }
  if (!cut) return hull;
  if (!kept || !out.length) return null;
  if (cap.length >= 3) {
    const c = [0, 0, 0]; for (const p of cap) for (let k = 0; k < 3; k++) c[k] += p[k] / cap.length;
    const [t, b] = frame(n);
    const pts = cap.map(p => { const r = sub(p, c); return [Math.atan2(dot(r, b), dot(r, t)), p]; }).sort((p, q) => p[0] - q[0]);
    const same = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 1e-6;
    const ring = []; for (const [, p] of pts) if (!ring.length || !same(ring[ring.length - 1], p)) ring.push(p);
    if (ring.length > 2 && same(ring[0], ring[ring.length - 1])) ring.pop();
    if (ring.length >= 3) out.push({ n: [n[0], n[1], n[2]], v: ring, inner: true, j });
  }
  return out.length >= 4 ? out : null;
}

export function measure(hull) {
  const o = [0, 0, 0]; let k = 0;
  for (const f of hull) for (const p of f.v) { o[0] += p[0]; o[1] += p[1]; o[2] += p[2]; k++; }
  o[0] /= k; o[1] /= k; o[2] /= k;
  let vol = 0; const c = [0, 0, 0];
  for (const f of hull) for (let i = 1; i < f.v.length - 1; i++) {
    const a = sub(f.v[0], o), b = sub(f.v[i], o), d = sub(f.v[i + 1], o), v = Math.abs(dot(a, cross(b, d))) / 6; vol += v;
    for (let m = 0; m < 3; m++) c[m] += ((a[m] + b[m] + d[m]) / 4) * v;
  }
  return { vol, c: vol > 1e-12 ? c.map((v, m) => v / vol + o[m]) : o };
}

const scaleHull = (h, s) => h.map(f => ({ ...f, n: norm([f.n[0] / s[0], f.n[1] / s[1], f.n[2] / s[2]]), v: f.v.map(p => [p[0] * s[0], p[1] * s[1], p[2] * s[2]]) }));

// Voronoi cells of a hull, one per seed (null where a seed gets nothing). `stretch` > 1 draws cells out along that axis.
export function voronoi3(hull, seeds, stretch = [1, 1, 1]) {
  const aniso = stretch.some(s => s !== 1), inv = stretch.map(s => 1 / s);
  const H = aniso ? scaleHull(hull, inv) : hull, S = seeds.map(p => [p[0] * inv[0], p[1] * inv[1], p[2] * inv[2]]);
  return S.map((s, i) => {
    const order = [];
    for (let j = 0; j < S.length; j++) if (j !== i) { const d2 = (S[j][0] - s[0]) ** 2 + (S[j][1] - s[1]) ** 2 + (S[j][2] - s[2]) ** 2; if (d2 > 1e-10) order.push([j, d2]); }
    order.sort((a, b) => a[1] - b[1]);
    let cell = H, reach = Infinity;
    for (const [j, d2] of order) {
      if (d2 / 4 > reach) break;
      const n = norm(sub(S[j], s)), m = [(s[0] + S[j][0]) / 2, (s[1] + S[j][1]) / 2, (s[2] + S[j][2]) / 2];
      cell = slice(cell, n, dot(n, m), j); if (!cell) return null;
      reach = 0; for (const f of cell) for (const p of f.v) reach = Math.max(reach, (p[0] - s[0]) ** 2 + (p[1] - s[1]) ** 2 + (p[2] - s[2]) ** 2);
    }
    return aniso ? scaleHull(cell, stretch) : cell;
  });
}

// Seeds inside a box, crowded about the point of impact.
export function seedsIn(he, n, rand, focus = null, conc = 0.55) {
  const out = [], R = Math.max(...he);
  for (let i = 0; i < n; i++) {
    if (focus && rand() < conc) { const s = R * (0.1 + 0.7 * rand() ** 1.5), d = rand.ball(); out.push(he.map((h, k) => Math.max(-h * 0.97, Math.min(h * 0.97, focus[k] + d[k] * s)))); }
    else out.push(he.map(h => rand.s(h * 0.97)));
  }
  return out;
}

// Smooth value noise in space, shared by both sides of a break so that neighbours still fit.
export function grit3(x, y, z) {
  return Math.sin(x * 1.7 + Math.sin(y * 2.3) * 1.3) * Math.sin(y * 1.9 + Math.sin(z * 2.1) * 1.1) * 0.6 + Math.sin(z * 4.3 + x * 3.1 + Math.sin(y * 5.3)) * 0.3 + Math.sin(x * 9.1 - y * 7.7 + z * 8.3) * 0.15;
}

const uvOf = (p, n) => { const X = Math.abs(n[0]), Y = Math.abs(n[1]), Z = Math.abs(n[2]); return X > Y && X > Z ? [p[2], p[1]] : Y > Z ? [p[0], p[2]] : [p[0], p[1]]; };

// A broken face: rings of triangles pushed in and out, so that the break is not a flat cut.
function brokenFace(S, v, n, c, amp, freq, rings) {
  const m = [0, 0, 0]; for (const p of v) for (let k = 0; k < 3; k++) m[k] += p[k] / v.length;
  let rad = 0; for (const p of v) rad = Math.max(rad, Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2]));
  const A = Math.min(amp, rad * 0.35);
  // displacement along a fixed direction in space keeps both sides together
  const at = (p, f) => {
    const q = [p[0] + (m[0] - p[0]) * f, p[1] + (m[1] - p[1]) * f, p[2] + (m[2] - p[2]) * f];
    if (f > 0) { const w = A * Math.min(1, f * 2.5), x = q[0] * freq, y = q[1] * freq, z = q[2] * freq; q[0] += grit3(x, y, z) * w; q[1] += grit3(y + 7, z, x) * w; q[2] += grit3(z, x + 3, y) * w; }
    return q;
  };
  const L = q => [q[0] - c[0], q[1] - c[1], q[2] - c[2]];
  const tri = (a, b, d) => S.tri(L(a), L(b), L(d), uvOf(a, n), uvOf(b, n), uvOf(d, n), 1);
  let ring = [];
  for (let i = 0; i < v.length; i++) {
    const a = v[i], b = v[(i + 1) % v.length]; ring.push(a);
    if (rings > 1 && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > rad * 0.7) ring.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
  }
  const base = ring;
  for (let r = 1; r < rings; r++) {
    const next = base.map(p => at(p, r / rings));
    for (let i = 0; i < ring.length; i++) { const j = (i + 1) % ring.length; tri(ring[i], ring[j], next[j]); tri(ring[i], next[j], next[i]); }
    ring = next;
  }
  const mid = at(m, 1);
  for (let i = 0; i < ring.length; i++) tri(ring[i], ring[(i + 1) % ring.length], mid);
}

// Turn a hull into a soup about its centroid. Returns { soup, c, he, vol, pts }.
export function hullSoup(hull, { amp = 0, freq = 4, rings = 1, outer = true } = {}) {
  const { vol, c } = measure(hull), S = new Soup(), he = [0, 0, 0], pts = [];
  for (const f of hull) {
    for (const p of f.v) { const q = sub(p, c); pts.push(q); for (let k = 0; k < 3; k++) he[k] = Math.max(he[k], Math.abs(q[k])); }
    if (f.inner && amp > 0) { brokenFace(S, f.v, f.n, c, amp, freq, rings); continue; }
    if (!f.inner && !outer) continue;
    const v = f.v, L = v.map(p => sub(p, c)), U = v.map(p => uvOf(p, f.n));
    for (let i = 1; i < v.length - 1; i++) S.tri(L[0], L[i], L[i + 1], U[0], U[i], U[i + 1], f.inner ? 1 : 0);
  }
  return { soup: S, c, he, vol, pts: extremes(pts) };
}

const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], ...Array.from({ length: 8 }, (_, i) => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1])];
// The outermost points in fourteen directions, for meeting the ground.
export function extremes(pts) {
  const out = new Set();
  for (const d of DIRS) { let best = null, bv = -Infinity; for (const p of pts) { const v = dot(p, d); if (v > bv) { bv = v; best = p; } } if (best) out.add(best); }
  return Float32Array.from([...out].flat());
}

// An irregular lump of broken stone: a block with its corners and edges knocked off.
export function rubbleHull(hx, hy, hz, rand, cuts = 9, depth = 0.35) {
  let h = boxHull(hx, hy, hz);
  for (let i = 0; i < cuts; i++) {
    const d = rand.ball(), n = norm([d[0] / hx, d[1] / hy, d[2] / hz]);
    const reach = Math.abs(n[0]) * hx + Math.abs(n[1]) * hy + Math.abs(n[2]) * hz;
    const r = slice(h, n, reach * (1 - depth * rand.range(0.4, 1.3)));
    if (r) h = r;
  }
  return h;
}

// ---------------------------------------------------------------- cutting real meshes
// `tris` is a list of [a, b, c], each vertex an array whose first three values are its position.
// Triangles are split exactly along the faces of the cells. Returns per cell { tris, caps: [{ n, loops }] }.
export function cutMesh(tris, cells, seeds) {
  const out = cells.map(() => ({ tris: [], segs: new Map() }));
  const planes = cells.map(h => (h ? h.filter(f => f.inner).map(f => ({ n: f.n, d: dot(f.n, f.v[0]), j: f.j })) : null));
  const box = cells.map(h => {
    if (!h) return null; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const f of h) for (const p of f.v) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
    return [lo, hi];
  });
  const lerpV = (a, b, t) => { const o = new Float32Array(a.length); for (let k = 0; k < a.length; k++) o[k] = a[k] + (b[k] - a[k]) * t; return o; };
  const dist = (s, p) => (s[0] - p[0]) ** 2 + (s[1] - p[1]) ** 2 + (s[2] - p[2]) ** 2;
  const nearest = p => { let b = 0, bd = Infinity; for (let i = 0; i < seeds.length; i++) { const d = dist(seeds[i], p); if (d < bd) { bd = d; b = i; } } return b; };

  for (const T of tris) {
    const i0 = nearest(T[0]);
    if (planes[i0] && nearest(T[1]) === i0 && nearest(T[2]) === i0) { out[i0].tris.push(T); continue; }
    const lo = [0, 1, 2].map(k => Math.min(T[0][k], T[1][k], T[2][k])), hi = [0, 1, 2].map(k => Math.max(T[0][k], T[1][k], T[2][k]));
    for (let i = 0; i < cells.length; i++) {
      const B = box[i]; if (!B) continue;
      if (hi[0] < B[0][0] || lo[0] > B[1][0] || hi[1] < B[0][1] || lo[1] > B[1][1] || hi[2] < B[0][2] || lo[2] > B[1][2]) continue;
      let poly = T, tags = null; // tags[k]: the plane that made the edge from poly[k] to poly[k+1]
      for (const P of planes[i]) {
        let inside = 0; const ds = poly.map(v => { const d = dot(P.n, v) - P.d; if (d <= 0) inside++; return d; });
        if (inside === poly.length) continue;
        if (!inside) { poly = null; break; }
        const np = [], nt = [];
        for (let k = 0; k < poly.length; k++) {
          const k2 = (k + 1) % poly.length, a = poly[k], b = poly[k2], da = ds[k], db = ds[k2], tg = tags ? tags[k] : null;
          if (da <= 0) { np.push(a); nt.push(tg); if (db > 0) { np.push(lerpV(a, b, da / (da - db))); nt.push(P); } }
          else if (db <= 0) { np.push(lerpV(a, b, da / (da - db))); nt.push(tg); }
        }
        poly = np; tags = nt;
        if (poly.length < 3) { poly = null; break; }
      }
      if (!poly) continue;
      const O = out[i];
      for (let k = 1; k < poly.length - 1; k++) O.tris.push([poly[0], poly[k], poly[k + 1]]);
      if (tags) for (let k = 0; k < poly.length; k++) {
        const P = tags[k]; if (!P) continue;
        let L = O.segs.get(P); if (!L) O.segs.set(P, (L = []));
        L.push([poly[k], poly[(k + 1) % poly.length]]);
      }
    }
  }
  return out.map(O => ({ tris: O.tris, caps: [...O.segs].map(([P, L]) => ({ n: P.n, loops: chain(L) })).filter(c => c.loops.length) }));
}

// Join cut segments into closed loops. Open chains (open surfaces) are dropped.
function chain(segs) {
  const key = p => `${Math.round(p[0] * 2000)},${Math.round(p[1] * 2000)},${Math.round(p[2] * 2000)}`;
  const from = new Map(), list = [];
  for (const [a, b] of segs) { const ka = key(a), kb = key(b); if (ka === kb) continue; const s = { a, b, ka, kb, used: false }; list.push(s); if (!from.has(ka)) from.set(ka, []); from.get(ka).push(s); }
  const loops = [];
  for (const s0 of list) {
    if (s0.used) continue;
    s0.used = true; const loop = [s0.a]; let s = s0, closed = false;
    for (let g = 0; g < 4000; g++) {
      if (s.kb === s0.ka) { closed = true; break; }
      loop.push(s.b);
      const nx = from.get(s.kb)?.find(q => !q.used); if (!nx) break;
      nx.used = true; s = nx;
    }
    if (closed && loop.length >= 3) loops.push(loop);
  }
  return loops;
}

// Fill a cap. `triangulate(contour2d, holes2d)` returns index triples. Cap faces run against the surface's edges.
export function capTris(cap, triangulate) {
  const [t, b] = frame(cap.n), n = cap.n;
  const L = cap.loops.map(l => {
    const p = l.map(v => [dot(v, t), dot(v, b)]);
    let a = 0; for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length]; a += q[0] * r[1] - r[0] * q[1]; }
    return { l, p, a: a / 2 };
  }).sort((x, y) => Math.abs(y.a) - Math.abs(x.a));
  const out = [];
  const inside = (pt, p) => { let o = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > pt[1]) !== (p[j][1] > pt[1]) && pt[0] < ((p[j][0] - p[i][0]) * (pt[1] - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) o = !o; return o; };
  const groups = [];
  for (const l of L) {
    const host = groups.find(g => Math.sign(g.o.a) !== Math.sign(l.a) && inside(l.p[0], g.o.p));
    if (host) host.h.push(l); else groups.push({ o: l, h: [] });
  }
  for (const g of groups) {
    const all = [g.o, ...g.h], V = all.flatMap(x => x.l), P = all.flatMap(x => x.p);
    let idx; try { idx = triangulate(g.o.p, g.h.map(x => x.p)); } catch { continue; }
    for (const [i, j, k] of idx) {
      const A = P[i], B = P[j], C = P[k], ccw = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0;
      out.push(ccw ? [V[i], V[j], V[k], A, B, C] : [V[i], V[k], V[j], A, C, B]);
    }
  }
  return { tris: out, n };
}

// ---------------------------------------------------------------- brickwork
// Brickwork breaks along its joints. Lays a running bond over w x h and gathers the bricks into
// clumps about seeds crowded near the impact. Returns clumps of cells [{u, v, w, h}].
export function brickClumps(w, h, ix, iy, n, rand, bw = 0.23, bh = 0.076) {
  const total = (w * h) / (bw * bh), k = Math.max(1, Math.sqrt(total / Math.max(n * 5, 60)));
  const cw = bw * k, rows = Math.max(1, Math.round(h / (bh * k))), rh = h / rows;
  const cells = [];
  for (let r = 0; r < rows; r++) for (let x = -w / 2 - (r % 2 ? cw / 2 : 0); x < w / 2 - 1e-6; x += cw) {
    const a = Math.max(-w / 2, x), b = Math.min(w / 2, x + cw);
    if (b - a > 1e-4) cells.push({ u: (a + b) / 2, v: -h / 2 + (r + 0.5) * rh, w: b - a, h: rh, r });
  }
  if (cells.length <= n) return cells.map(c => [c]);
  const R = Math.hypot(w, h) * 0.6, seeds = [];
  for (let i = 0; i < n; i++) {
    if (i < n * 0.6) { const a = rand() * 6.283, r = R * rand() ** 1.4; seeds.push([Math.max(-w / 2, Math.min(w / 2, ix + Math.cos(a) * r)), Math.max(-h / 2, Math.min(h / 2, iy + Math.sin(a) * r))]); }
    else seeds.push([rand.s(w / 2), rand.s(h / 2)]);
  }
  const groups = seeds.map(() => []);
  for (const c of cells) {
    let best = 0, bd = Infinity;
    for (let i = 0; i < n; i++) { const d = ((c.u - seeds[i][0]) * 0.8) ** 2 + ((c.v - seeds[i][1]) * 1.2) ** 2; if (d < bd) { bd = d; best = i; } }
    groups[best].push(c);
  }
  return groups.filter(g => g.length);
}

// One clump as a solid: each course merged into runs, with a stepped, slightly uneven edge.
export function clumpSoup(S, cells, c, th, rand, { uvo = [0, 0], gap = 0.004, rough = 0.01 } = {}) {
  const rows = new Map();
  for (const q of cells) { if (!rows.has(q.r)) rows.set(q.r, []); rows.get(q.r).push(q); }
  const runs = [];
  for (const row of rows.values()) {
    row.sort((a, b) => a.u - b.u);
    let cur = null;
    for (const q of row) {
      if (cur && Math.abs(q.u - q.w / 2 - cur.b) < 1e-4) cur.b = q.u + q.w / 2;
      else runs.push((cur = { a: q.u - q.w / 2, b: q.u + q.w / 2, v: q.v, h: q.h, r: q.r }));
    }
  }
  const has = (r, u) => runs.some(o => o.r === r && u > o.a && u < o.b);
  for (const o of runs) {
    const x0 = o.a - c[0] + gap, x1 = o.b - c[0] - gap, y0 = o.v - o.h / 2 - c[1], y1 = o.v + o.h / 2 - c[1], z = th / 2;
    const j = () => rand.s(rough);
    const P = (x, y, s) => [x + (x === x0 || x === x1 ? j() : 0), y, s * z];
    const A = P(x0, y0, 1), B = P(x1, y0, 1), C = P(x1, y1, 1), D = P(x0, y1, 1), E = P(x0, y0, -1), F = P(x1, y0, -1), G = P(x1, y1, -1), H = P(x0, y1, -1);
    const uv = p => [p[0] + c[0] + uvo[0], p[1] + c[1] + uvo[1]], side = p => [p[2] + uvo[0], p[1] + c[1] + uvo[1]], flat = p => [p[0] + c[0] + uvo[0], p[2] + uvo[1]];
    const quad = (a, b, d, e, f, edge) => S.quad(a, b, d, e, f(a), f(b), f(d), f(e), edge);
    quad(A, B, C, D, uv, 0); quad(F, E, H, G, uv, 0);
    quad(B, F, G, C, side, 1); quad(E, A, D, H, side, 1);
    const m = (o.a + o.b) / 2, covered = r => has(r, o.a + 0.01) && has(r, m) && has(r, o.b - 0.01);
    if (!covered(o.r + 1)) quad(D, C, G, H, flat, 1);
    if (!covered(o.r - 1)) quad(E, F, B, A, flat, 1);
  }
  return S;
}
