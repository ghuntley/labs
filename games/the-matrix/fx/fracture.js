// Runtime fracture. Pure geometry: convex polyhedra clipped into Voronoi cells, and radial glass patterns.
// A polyhedron is a list of faces {v: [[x,y,z]...], n: [x,y,z], inner: bool}, wound counter-clockwise seen from outside.

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export function boxHull(hx, hy, hz) {
  const F = [], c = (x, y, z) => [x * hx, y * hy, z * hz];
  F.push({ n: [1, 0, 0], v: [c(1, -1, -1), c(1, 1, -1), c(1, 1, 1), c(1, -1, 1)] });
  F.push({ n: [-1, 0, 0], v: [c(-1, -1, 1), c(-1, 1, 1), c(-1, 1, -1), c(-1, -1, -1)] });
  F.push({ n: [0, 1, 0], v: [c(-1, 1, -1), c(-1, 1, 1), c(1, 1, 1), c(1, 1, -1)] });
  F.push({ n: [0, -1, 0], v: [c(-1, -1, -1), c(1, -1, -1), c(1, -1, 1), c(-1, -1, 1)] });
  F.push({ n: [0, 0, 1], v: [c(-1, -1, 1), c(1, -1, 1), c(1, 1, 1), c(-1, 1, 1)] });
  F.push({ n: [0, 0, -1], v: [c(1, -1, -1), c(-1, -1, -1), c(-1, 1, -1), c(1, 1, -1)] });
  return F;
}
export function cylHull(rx, hy, rz, seg = 12) {
  const F = [], top = [], bot = [];
  for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2, x = Math.cos(a) * rx, z = -Math.sin(a) * rz; top.push([x, hy, z]); bot.push([x, -hy, z]); }
  F.push({ n: [0, 1, 0], v: top }, { n: [0, -1, 0], v: [...bot].reverse() });
  for (let i = 0; i < seg; i++) { const j = (i + 1) % seg, v = [bot[i], bot[j], top[j], top[i]]; F.push({ n: norm(cross(sub(v[1], v[0]), sub(v[2], v[0]))), v }); }
  return F;
}

// Keep the part of the hull where dot(n, p) <= d.
export function clip(hull, n, d) {
  const out = [], cap = []; let cut = false, kept = false;
  for (const f of hull) {
    const v = f.v, res = [];
    for (let i = 0; i < v.length; i++) {
      const a = v[i], b = v[(i + 1) % v.length], da = dot(n, a) - d, db = dot(n, b) - d;
      if (da <= 0) { res.push(a); kept = true; } else cut = true;
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db), p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; res.push(p); cap.push(p); }
      else if (da === 0) cap.push(a);
    }
    if (res.length >= 3) out.push({ n: f.n, v: res, inner: f.inner });
  }
  if (!cut) return hull;
  if (!kept || !out.length) return null;
  if (cap.length >= 3) {
    const c = [0, 0, 0]; for (const p of cap) { c[0] += p[0] / cap.length; c[1] += p[1] / cap.length; c[2] += p[2] / cap.length; }
    const t = norm(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), b = cross(n, t);
    const pts = cap.map(p => { const r = sub(p, c); return [Math.atan2(dot(r, b), dot(r, t)), p]; }).sort((p, q) => p[0] - q[0]);
    const ring = []; for (const [, p] of pts) { const l = ring[ring.length - 1]; if (!l || Math.abs(l[0] - p[0]) + Math.abs(l[1] - p[1]) + Math.abs(l[2] - p[2]) > 1e-6) ring.push(p); }
    if (ring.length > 2) { const f = ring[0], l = ring[ring.length - 1]; if (Math.abs(l[0] - f[0]) + Math.abs(l[1] - f[1]) + Math.abs(l[2] - f[2]) < 1e-6) ring.pop(); }
    if (ring.length >= 3) out.push({ n: [...n], v: ring, inner: true });
  }
  return out.length >= 4 ? out : null;
}

export function measure(hull) {
  // volume and centroid by tetrahedra from an interior point
  const o = [0, 0, 0]; let k = 0; for (const f of hull) for (const p of f.v) { o[0] += p[0]; o[1] += p[1]; o[2] += p[2]; k++; }
  o[0] /= k; o[1] /= k; o[2] /= k;
  let vol = 0; const c = [0, 0, 0];
  for (const f of hull) for (let i = 1; i < f.v.length - 1; i++) {
    const a = sub(f.v[0], o), b = sub(f.v[i], o), d = sub(f.v[i + 1], o), v = Math.abs(dot(a, cross(b, d))) / 6; vol += v;
    for (let j = 0; j < 3; j++) c[j] += (a[j] + b[j] + d[j]) / 4 * v;
  }
  if (vol > 1e-12) for (let j = 0; j < 3; j++) c[j] = c[j] / vol + o[j]; else c.splice(0, 3, ...o);
  return { vol, c };
}

const scaleHull = (h, s) => h.map(f => ({ n: norm([f.n[0] / s[0], f.n[1] / s[1], f.n[2] / s[2]]), v: f.v.map(p => [p[0] * s[0], p[1] * s[1], p[2] * s[2]]), inner: f.inner }));

// Voronoi fracture. stretch > 1 on an axis elongates cells along it (wood grain, plaster laths).
export function voronoi(hull, seeds, stretch = [1, 1, 1]) {
  const inv = stretch.map(s => 1 / s), aniso = stretch.some(s => s !== 1);
  const H = aniso ? scaleHull(hull, inv) : hull, S = seeds.map(p => [p[0] * inv[0], p[1] * inv[1], p[2] * inv[2]]);
  const cells = [];
  for (let i = 0; i < S.length; i++) {
    const order = S.map((s, j) => [j, (s[0] - S[i][0]) ** 2 + (s[1] - S[i][1]) ** 2 + (s[2] - S[i][2]) ** 2]).filter(e => e[0] !== i && e[1] > 1e-10).sort((a, b) => a[1] - b[1]);
    let cell = H, reach = Infinity;
    for (const [j, d2] of order) {
      if (d2 / 4 > reach) break;
      const n = norm(sub(S[j], S[i])), m = [(S[i][0] + S[j][0]) / 2, (S[i][1] + S[j][1]) / 2, (S[i][2] + S[j][2]) / 2];
      cell = clip(cell, n, dot(n, m)); if (!cell) break;
      reach = 0; for (const f of cell) for (const p of f.v) reach = Math.max(reach, (p[0] - S[i][0]) ** 2 + (p[1] - S[i][1]) ** 2 + (p[2] - S[i][2]) ** 2);
    }
    if (cell) cells.push(aniso ? scaleHull(cell, stretch) : cell);
  }
  return cells;
}

// Boards for a hollow wooden box (or a single panel when `thin` is an axis): each face splits into planks
// along its longer side, and planks snap across with a slanted break.
export function planks(he, rng, o = {}) {
  const out = [], th = o.thickness || Math.min(0.025, Math.min(...he) * 0.3), budget = o.max || 36;
  const faces = [];
  for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) if (o.only == null || (ax === o.only && sg > 0)) faces.push([ax, sg]);
  const per = Math.max(2, Math.floor(budget / faces.length));
  for (const [ax, sg] of faces) {
    let [u, v] = [0, 1, 2].filter(k => k !== ax); if (he[v] > he[u] * 1.2) [u, v] = [v, u];
    const rows = Math.max(1, Math.min(Math.ceil(per / 1.5), Math.round(he[v] * 2 / (o.width || 0.16)))), bw = he[v] / rows;
    for (let r = 0; r < rows; r++) {
      const h = [0, 0, 0], c = [0, 0, 0]; h[u] = he[u]; h[v] = bw * 0.98; h[ax] = o.only == null ? th / 2 : he[ax];
      c[v] = -he[v] + bw * (2 * r + 1); c[ax] = o.only == null ? sg * (he[ax] - th / 2) : 0;
      const board = boxHull(...h).map(f => ({ n: f.n, v: f.v.map(p => [p[0] + c[0], p[1] + c[1], p[2] + c[2]]), inner: o.only == null && f.n[ax] !== sg }));
      const cuts = he[u] > 0.2 && rng() < 0.75 ? 1 : 0;
      if (!cuts) { out.push(board); continue; }
      const n = [0, 0, 0]; n[u] = 1; n[v] = rng.sym(1.6); n[ax] = rng.sym(0.8); const N = norm(n), m = [...c]; m[u] = rng.sym(he[u] * 0.6);
      const d = dot(N, m), a = clip(board, N, d), b = clip(board, N.map(x => -x), -d);
      if (a) out.push(a); if (b) out.push(b);
    }
  }
  return out;
}

// Seeds concentrated around an impact point.
export function seedsIn(he, n, rng, focus, conc = 0.5) {
  const out = [];
  for (let i = 0; i < n; i++) {
    let p;
    if (focus && rng() < conc) { const s = Math.max(he[0], he[1], he[2]) * (0.15 + 0.5 * rng() * rng()); const d = rng.dir(); p = [0, 1, 2].map(k => Math.max(-he[k] * 0.98, Math.min(he[k] * 0.98, focus[k] + d[k] * s))); }
    else p = he.map(h => rng.sym(h * 0.97));
    out.push(p);
  }
  return out;
}

// Turn a hull into render arrays centred on its centroid.
export function hullMesh(hull, rng) {
  const { vol, c } = measure(hull);
  const pos = [], nor = [], uv = [], inner = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], pts = [];
  const outer = [], ins = [];
  for (const f of hull) (f.inner ? ins : outer).push(f);
  const emit = (f, flag) => {
    const n = f.n, ax = Math.abs(n[0]) > Math.abs(n[1]) ? (Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2) : (Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2);
    const [u, v] = ax === 0 ? [2, 1] : ax === 1 ? [0, 2] : [0, 1];
    const put = (p, nn = n) => { pos.push(p[0] - c[0], p[1] - c[1], p[2] - c[2]); nor.push(nn[0], nn[1], nn[2]); uv.push(p[u], p[v]); inner.push(flag); };
    for (const p of f.v) { const q = sub(p, c); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } pts.push(q); }
    if (flag && rng && f.v.length >= 4) {
      // a pushed-in or pulled-out centre gives broken faces a rough, faceted look
      const m = [0, 0, 0]; for (const p of f.v) for (let k = 0; k < 3; k++) m[k] += p[k] / f.v.length;
      const rad = Math.hypot(...sub(f.v[0], m)), j = (rng() - 0.6) * rad * 0.35; for (let k = 0; k < 3; k++) m[k] += n[k] * j;
      for (let i = 0; i < f.v.length; i++) { const a = f.v[i], b = f.v[(i + 1) % f.v.length], fn = norm(cross(sub(b, a), sub(m, a))); put(a, fn); put(b, fn); put(m, fn); }
    } else for (let i = 1; i < f.v.length - 1; i++) { put(f.v[0]); put(f.v[i]); put(f.v[i + 1]); }
  };
  for (const f of outer) emit(f, 0);
  const nOuter = pos.length / 3;
  for (const f of ins) emit(f, 1);
  return { pos, nor, uv, inner, nOuter, c, vol, he: [0, 1, 2].map(k => Math.max(Math.abs(lo[k]), Math.abs(hi[k]))), pts: extremes(pts) };
}
// Up to 14 well-spread hull points for collision.
export function extremes(pts) {
  const D = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  for (let i = 0; i < 8; i++) D.push([i & 1 ? 0.577 : -0.577, i & 2 ? 0.577 : -0.577, i & 4 ? 0.577 : -0.577]);
  const out = new Set();
  for (const d of D) { let best = null, bv = -Infinity; for (const p of pts) { const v = dot(p, d); if (v > bv) { bv = v; best = p; } } if (best) out.add(best); }
  return [...out];
}

// ------------------------------------------------------------------ 2D
function clip2(poly, nx, ny, d) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = a[0] * nx + a[1] * ny - d, db = b[0] * nx + b[1] * ny - d;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
export function area2(p) { let a = 0; for (let i = 0; i < p.length; i++) { const u = p[i], v = p[(i + 1) % p.length]; a += u[0] * v[1] - v[0] * u[1]; } return a / 2; }

// Spider-web fracture of a w x h rectangle centred on the origin, impact at (cx, cy).
export function glassPattern(w, h, cx, cy, rng, spokes = 12, rings = 5) {
  const hw = w / 2, hh = h / 2; cx = Math.max(-hw * 0.9, Math.min(hw * 0.9, cx)); cy = Math.max(-hh * 0.9, Math.min(hh * 0.9, cy));
  const R = Math.max(Math.hypot(hw - cx, hh - cy), Math.hypot(hw + cx, hh - cy), Math.hypot(hw - cx, hh + cy), Math.hypot(hw + cx, hh + cy)) * 1.05;
  const r0 = Math.min(w, h) * 0.06 + 0.01;
  const ang = []; for (let i = 0; i < spokes; i++) ang.push((i + rng.sym(0.35)) / spokes * Math.PI * 2);
  const grid = [];
  for (let k = 0; k <= rings; k++) {
    const base = k === rings ? R * 1.6 : r0 * (R / r0) ** (k / (rings - 0.3));
    grid.push(ang.map(a => { const rr = base * (k === rings ? 1 : 1 + rng.sym(0.18)), aa = a + rng.sym(0.06); return [cx + Math.cos(aa) * rr, cy + Math.sin(aa) * rr]; }));
  }
  const out = [];
  const keep = poly => {
    for (const [nx, ny, d] of [[1, 0, hw], [-1, 0, hw], [0, 1, hh], [0, -1, hh]]) { poly = clip2(poly, nx, ny, d); if (poly.length < 3) return; }
    if (area2(poly) > 1e-5) out.push(poly);
  };
  for (let i = 0; i < spokes; i++) {
    const j = (i + 1) % spokes;
    keep([[cx, cy], grid[0][i], grid[0][j]]);
    for (let k = 0; k < rings; k++) {
      const a = grid[k][i], b = grid[k][j], c = grid[k + 1][j], d = grid[k + 1][i];
      // split into triangles often, which keeps every shard convex and sharp
      if (rng() < 0.7 || k === rings - 1 || !convex([a, d, c, b])) { if (rng() < 0.5) { keep([a, d, c]); keep([a, c, b]); } else { keep([a, d, b]); keep([b, d, c]); } }
      else keep([a, d, c, b]);
    }
  }
  return out.map(p => (area2(p) < 0 ? p.reverse() : p));
}
function convex(p) { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], c = p[(i + 2) % p.length], z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (Math.abs(z) < 1e-12) continue; if (s && z * s < 0) return false; s = z; } return true; }
