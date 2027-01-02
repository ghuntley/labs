// Breaking shapes into pieces. Pure geometry, no rendering.
// A piece is a convex-ish prism: polygon `pts` [[u,v],...] in a plane, extruded by `th`.

// Clip a convex polygon to the half plane dot(p - o, n) <= 0.
export function clip(poly, ox, oy, nx, ny) {
  const out = [];
  for (let i = 0, n = poly.length; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    const da = (a[0] - ox) * nx + (a[1] - oy) * ny, db = (b[0] - ox) * nx + (b[1] - oy) * ny;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
export function area(p) { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
export function centroid(p) {
  let x = 0, y = 0, s = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], c = a[0] * b[1] - b[0] * a[1]; s += c; x += (a[0] + b[0]) * c; y += (a[1] + b[1]) * c; }
  if (Math.abs(s) < 1e-12) return [p[0][0], p[0][1]];
  return [x / (3 * s), y / (3 * s)];
}
const rect = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];

// Voronoi cells of `seeds` inside a w x h rectangle centred on the origin.
export function voronoi(w, h, seeds) {
  const out = [];
  for (let i = 0; i < seeds.length; i++) {
    let p = rect(w, h); const a = seeds[i];
    for (let j = 0; j < seeds.length && p.length > 2; j++) {
      if (i === j) continue; const b = seeds[j];
      p = clip(p, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, b[0] - a[0], b[1] - a[1]);
    }
    if (p.length > 2 && Math.abs(area(p)) > 1e-7) out.push(p);
  }
  return out;
}

// Glass: spokes running out from the impact, crossed by rings, giving long wedges.
export function glassPattern(w, h, ix, iy, n, rand) {
  ix = Math.max(-w * 0.45, Math.min(w * 0.45, ix)); iy = Math.max(-h * 0.45, Math.min(h * 0.45, iy));
  const R = Math.hypot(Math.max(w / 2 - ix, w / 2 + ix), Math.max(h / 2 - iy, h / 2 + iy)) * 1.05 + 1e-3;
  const spokes = Math.max(5, Math.min(14, Math.round(Math.sqrt(n) * 1.7)));
  const rings = Math.max(1, Math.round(n / spokes));
  const ang = []; for (let i = 0; i < spokes; i++) ang.push(((i + rand.s(0.3)) / spokes) * Math.PI * 2);
  const box = rect(w, h), out = [];
  const rad = []; for (let k = 0; k <= rings; k++) rad.push(k === rings ? R * 1.5 : R * ((k / rings) ** 1.5) * 0.85);
  const jit = ang.map(() => rad.map((r, k) => (k === 0 || k === rings ? r : r * rand.range(0.8, 1.2))));
  const P = (i, k) => { const a = ang[i % spokes], r = jit[i % spokes][k]; return [ix + Math.cos(a) * r, iy + Math.sin(a) * r]; };
  for (let i = 0; i < spokes; i++) for (let k = 0; k < rings; k++) {
    let p = k === 0 ? [[ix, iy], P(i, 1), P(i + 1, 1)] : [P(i, k), P(i, k + 1), P(i + 1, k + 1), P(i + 1, k)];
    for (let e = 0; e < 4 && p.length > 2; e++) { const a = box[e], b = box[(e + 1) % 4]; p = clip(p, a[0], a[1], b[1] - a[1], -(b[0] - a[0])); }
    if (p.length > 2 && Math.abs(area(p)) > w * h * 2e-4) out.push(p);
  }
  return out;
}

// Stone and plaster: irregular cells, smaller near the impact.
export function stonePattern(w, h, ix, iy, n, rand) {
  const seeds = [], R = Math.hypot(w, h) * 0.6;
  for (let i = 0; i < n; i++) {
    if (i < n * 0.6) { const a = rand() * 6.283, r = R * rand() ** 1.3; seeds.push([Math.max(-w / 2, Math.min(w / 2, ix + Math.cos(a) * r)), Math.max(-h / 2, Math.min(h / 2, iy + Math.sin(a) * r))]); }
    else seeds.push([rand.s(w / 2), rand.s(h / 2)]);
  }
  return voronoi(w, h, seeds);
}

// Running bond. Returns cells {u, v, w, h}; bricks merge into clumps to respect the budget.
export function brickPattern(w, h, n, rand, bw = 0.23, bh = 0.076) {
  let k = Math.max(1, Math.sqrt((w * h) / (bw * bh) / n));
  const cw = bw * k, ch = Math.min(h, bh * k * (k > 1.5 ? 1.3 : 1));
  const rows = Math.max(1, Math.round(h / ch)), rh = h / rows, out = [];
  for (let r = 0; r < rows; r++) {
    let x = -w / 2 - (r % 2 ? cw / 2 : 0);
    while (x < w / 2 - 1e-6) {
      const len = cw * (k > 1.5 ? rand.range(0.7, 1.4) : 1);
      const a = Math.max(-w / 2, x), b = Math.min(w / 2, x + len);
      if (b - a > cw * 0.15) out.push({ u: (a + b) / 2, v: -h / 2 + (r + 0.5) * rh, w: b - a, h: rh });
      else if (out.length && b > a) { const l = out[out.length - 1]; if (Math.abs(l.u + l.w / 2 - a) < 1e-6) { l.w += b - a; l.u += (b - a) / 2; } }
      x += len;
    }
  }
  return out;
}

// Boards along u, each snapped into lengths with splintered ends.
// Returns { left, right, poly }: two matching edge chains and their outline.
export function woodPattern(w, h, ix, iy, n, rand) {
  const along = w >= h; const L = along ? w : h, Wd = along ? h : w, il = along ? ix : iy;
  const boards = Math.max(1, Math.min(Math.round(n / 2) || 1, Math.max(1, Math.round(Wd / 0.14))));
  const bw = Wd / boards, cuts = Math.max(1, Math.min(4, Math.round(n / boards) - 1)), out = [];
  for (let b = 0; b < boards; b++) {
    const v0 = -Wd / 2 + b * bw, v1 = v0 + bw;
    const at = [];
    for (let c = 0; c < cuts; c++) at.push(c === 0 ? il + rand.s(L * 0.08) : rand.s(L * 0.42));
    at.sort((p, q) => p - q);
    const teeth = 4, edge = (x, amp) => Array.from({ length: teeth + 1 }, (_, i) => [x + (amp ? rand.s(amp) + (i % 2 ? amp * 0.6 : -amp * 0.4) : 0), v0 + (bw * i) / teeth]);
    let prev = edge(-L / 2, 0);
    const amp = Math.min(L * 0.12, Math.max(bw * 1.2, 0.05));
    const ends = at.map(x => Math.max(-L / 2 + L * 0.1, Math.min(L / 2 - L * 0.1, x))).filter((x, i, a) => i === 0 || x - a[i - 1] > amp * 2.5);
    for (let c = 0; c <= ends.length; c++) {
      const next = c < ends.length ? edge(ends[c], amp) : edge(L / 2, 0);
      const poly = [...next, ...prev.slice().reverse()];
      out.push({ left: prev.map(p => (along ? p : [p[1], p[0]])), right: next.map(p => (along ? p : [p[1], p[0]])), poly: along ? poly : poly.map(p => [p[1], p[0]]).reverse() });
      prev = next;
    }
  }
  return out;
}

// ---------------------------------------------------------------- meshes
// Growable triangle soup with the attributes library materials expect.
export class Soup {
  constructor() { this.p = []; this.n = []; this.uv = []; this.e = []; }
  get count() { return this.p.length / 3; }
  tri(a, b, c, ua, ub, uc, edge = 0) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz);
    if (l < 1e-14) return; nx /= l; ny /= l; nz /= l;
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (let i = 0; i < 3; i++) { this.n.push(nx, ny, nz); this.e.push(edge); }
    this.uv.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  }
  quad(a, b, c, d, ua, ub, uc, ud, edge) { this.tri(a, b, c, ua, ub, uc, edge); this.tri(a, c, d, ua, uc, ud, edge); }
}

// Extrude a convex polygon (in xy) to thickness th along z, around centre c.
// `rough` pushes the mid ring of the rim about, for broken stone.
export function prism(S, poly, th, c = [0, 0], { rough = 0, rand = null, uvo = [0, 0], inset = 0 } = {}) {
  if (area(poly) < 0) poly = poly.slice().reverse();
  const n = poly.length, z = th / 2;
  const P = (p, zz, k = 1) => [(p[0] - c[0]) * k, (p[1] - c[1]) * k, zz];
  const uv = p => [p[0] + uvo[0], p[1] + uvo[1]];
  const top = poly.map(p => P(p, z, 1 - inset)), bot = poly.map(p => P(p, -z, 1 - inset));
  const mid = rough ? poly.map(p => P(p, rand.s(z * 0.5), 1 + rand.s(rough))) : null;
  for (let i = 1; i < n - 1; i++) { S.tri(top[0], top[i], top[i + 1], uv(poly[0]), uv(poly[i]), uv(poly[i + 1])); S.tri(bot[0], bot[i + 1], bot[i], uv(poly[0]), uv(poly[i + 1]), uv(poly[i])); }
  let s = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, l = Math.hypot(poly[j][0] - poly[i][0], poly[j][1] - poly[i][1]);
    const a = [s, 0], b = [s + l, 0], cc = [s + l, th], d = [s, th];
    if (mid) {
      const m0 = [s, z], m1 = [s + l, z];
      S.quad(bot[i], bot[j], mid[j], mid[i], a, b, m1, m0, 1); S.quad(mid[i], mid[j], top[j], top[i], m0, m1, cc, d, 1);
    } else S.quad(bot[i], bot[j], top[j], top[i], a, b, cc, d, 1);
    s += l;
  }
}

// Extrude a strip between two matching edge chains (splintered boards).
export function strip(S, left, right, th, c = [0, 0], uvo = [0, 0]) {
  const z = th / 2, n = left.length;
  // ensure counter-clockwise
  const o = [left[0], right[0], right[n - 1], left[n - 1]];
  if (area(o) < 0) { left = left.slice().reverse(); right = right.slice().reverse(); }
  const P = (p, zz) => [p[0] - c[0], p[1] - c[1], zz], uv = p => [p[0] + uvo[0], p[1] + uvo[1]];
  for (let i = 0; i < n - 1; i++) {
    const a = left[i], b = right[i], d = right[i + 1], e = left[i + 1];
    S.quad(P(a, z), P(b, z), P(d, z), P(e, z), uv(a), uv(b), uv(d), uv(e));
    S.quad(P(a, -z), P(e, -z), P(d, -z), P(b, -z), uv(a), uv(e), uv(d), uv(b));
  }
  const ring = [...right, ...left.slice().reverse()];
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    S.quad(P(a, -z), P(b, -z), P(b, z), P(a, z), [s, 0], [s + l, 0], [s + l, th], [s, th], 1); s += l;
  }
}

// A box with chamfered edges; `chip` knocks corners in.
export function chamferBox(S, hx, hy, hz, bev, { chip = 0, rand = null, uvo = [0, 0] } = {}) {
  const H = [hx, hy, hz], b = Math.min(bev, hx * 0.5, hy * 0.5, hz * 0.5);
  const cut = Array.from({ length: 8 }, () => (chip && rand() < 0.45 ? [rand() * chip * hx, rand() * chip * hy, rand() * chip * hz] : [0, 0, 0]));
  // vertex of corner (sx,sy,sz) lying on the face of axis `ax`
  const V = (s, ax) => {
    const ci = (s[0] > 0 ? 1 : 0) | (s[1] > 0 ? 2 : 0) | (s[2] > 0 ? 4 : 0);
    return [0, 1, 2].map(i => s[i] * (H[i] - (i === ax ? 0 : b) - cut[ci][i] * (i === ax ? 0.5 : 1)));
  };
  const UV = (p, ax) => (ax === 0 ? [p[2] + uvo[0], p[1] + uvo[1]] : ax === 1 ? [p[0] + uvo[0], p[2] + uvo[1]] : [p[0] + uvo[0], p[1] + uvo[1]]);
  const face = (pts, ax, edge) => {
    // orient outward
    const [a, bb, c] = pts; const u = [bb[0] - a[0], bb[1] - a[1], bb[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (n[0] * a[0] + n[1] * a[1] + n[2] * a[2] < 0) pts = pts.slice().reverse();
    const t = pts.map(p => UV(p, ax));
    if (pts.length === 4) S.quad(pts[0], pts[1], pts[2], pts[3], t[0], t[1], t[2], t[3], edge); else S.tri(pts[0], pts[1], pts[2], t[0], t[1], t[2], edge);
  };
  const sg = (ax, s, i, j) => { const r = [0, 0, 0]; r[ax] = s; r[(ax + 1) % 3] = i; r[(ax + 2) % 3] = j; return r; };
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    face([V(sg(ax, s, -1, -1), ax), V(sg(ax, s, 1, -1), ax), V(sg(ax, s, 1, 1), ax), V(sg(ax, s, -1, 1), ax)], ax, 0);
    if (b <= 0) continue;
    const o = (ax + 1) % 3;
    for (const t of [-1, 1]) face([V(sg(ax, s, t, -1), ax), V(sg(ax, s, t, 1), ax), V(sg(ax, s, t, 1), o), V(sg(ax, s, t, -1), o)], ax, 1);
  }
  if (b > 0) for (let i = 0; i < 8; i++) { const s = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]; face([V(s, 0), V(s, 1), V(s, 2)], 0, 1); }
}

// An irregular lump: a subdivided octahedron pushed about and sliced by a few planes.
export function lump(S, rx, ry, rz, rand, detail = 1) {
  let F = [];
  const v = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  for (const [a, b, c] of [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]]) F.push([v[a], v[b], v[c]]);
  const nz = p => { const l = Math.hypot(...p); return p.map(x => x / l); };
  const mid = (a, b) => nz([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
  for (let d = 0; d < detail; d++) F = F.flatMap(([a, b, c]) => { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); return [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]; });
  const planes = Array.from({ length: 7 }, () => [rand.ball(), rand.range(0.62, 0.9)]);
  const cache = new Map();
  const P = p => {
    const k = p.map(x => x.toFixed(3)).join();
    if (!cache.has(k)) {
      let r = 1.15 + rand.s(0.12);
      for (const [n, d] of planes) { const c = n[0] * p[0] + n[1] * p[1] + n[2] * p[2]; if (c > 0.05) r = Math.min(r, d / c); }
      cache.set(k, [p[0] * r * rx * 1.2, p[1] * r * ry * 1.2, p[2] * r * rz * 1.2]);
    }
    return cache.get(k);
  };
  const o = rand() * 10;
  for (const f of F) {
    const [a, b, c] = f.map(P);
    const n = [Math.abs(f[0][0] + f[1][0] + f[2][0]), Math.abs(f[0][1] + f[1][1] + f[2][1]), Math.abs(f[0][2] + f[1][2] + f[2][2])];
    const ax = n[0] > n[1] && n[0] > n[2] ? 0 : n[1] > n[2] ? 1 : 2;
    const uv = p => [p[(ax + 1) % 3] + o, p[(ax + 2) % 3] + o];
    S.tri(a, b, c, uv(a), uv(b), uv(c), 0.5);
  }
}
