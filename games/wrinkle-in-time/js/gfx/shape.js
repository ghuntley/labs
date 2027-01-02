// Reads the shape of a mesh so that its surface shader can carve relief into it.
// For every vertex: the frame of the texture, how the surface curves, how deep relief may go,
// and the distance to up to four outside corners. Pure arithmetic, no rendering.

// Edge distances are stored in metres. Corners that only wear (and never cut the silhouette)
// carry an offset; an empty slot carries a larger one.
export const WEAR_ONLY = 1024, NO_EDGE = 4096;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const unit = a => { const l = len(a); return l > 1e-12 ? mul(a, 1 / l) : [0, 0, 0]; };
const madd = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const agree = (a, b) => dot(a, b) > 0.5 * Math.sqrt(dot(a, a) * dot(b, b));

function topology(pos, idx, eps) {
  const nv = pos.length / 3, nt = idx.length / 3, weld = new Int32Array(nv), seen = new Map(), Q = new Int32Array(nv * 3), rep = [];
  let nw = 0;
  for (let i = 0; i < nv; i++) {
    const x = Math.round(pos[i * 3] / eps), y = Math.round(pos[i * 3 + 1] / eps), z = Math.round(pos[i * 3 + 2] / eps);
    Q[i * 3] = x; Q[i * 3 + 1] = y; Q[i * 3 + 2] = z;
    const k = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
    let list = seen.get(k), w = -1;
    if (list === undefined) seen.set(k, list = []);
    else for (const c of list) { const j = rep[c] * 3; if (Q[j] === x && Q[j + 1] === y && Q[j + 2] === z) { w = c; break; } }
    if (w < 0) { w = nw++; list.push(w); rep.push(i); }
    weld[i] = w;
  }
  const P = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  const fn = new Float32Array(nt * 3), area = new Float32Array(nt), edges = new Map();
  const key = (a, b) => (a < b ? a * nw + b : b * nw + a);
  for (let t = 0; t < nt; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
    const n = cross(sub(P(b), P(a)), sub(P(c), P(a))), l = len(n);
    area[t] = l / 2;
    if (l > 1e-12) { fn[t * 3] = n[0] / l; fn[t * 3 + 1] = n[1] / l; fn[t * 3 + 2] = n[2] / l; }
    for (let e = 0; e < 3; e++) {
      const u = weld[idx[t * 3 + e]], v = weld[idx[t * 3 + (e + 1) % 3]];
      if (u === v || l <= 1e-12) continue;
      const k = key(u, v), list = edges.get(k);
      if (list) list.push(t * 3 + e); else edges.set(k, [t * 3 + e]);
    }
  }
  return { nv, nt, nw, weld, fn, area, edges, P, F: t => [fn[t * 3], fn[t * 3 + 1], fn[t * 3 + 2]] };
}

// Convex solids of a whole model, used to tell which corners are buried in a neighbour.
export function solids(pos, idx, eps = 1e-3) {
  const T = topology(pos, idx, eps), by = new Map();
  // solids are joined only across edges that two faces share, so boxes touching at a corner stay apart
  const root = Int32Array.from({ length: T.nt }, (_, i) => i);
  const find = i => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  for (const l of T.edges.values()) if (l.length === 2) root[find((l[1] / 3) | 0)] = find((l[0] / 3) | 0);
  for (let t = 0; t < T.nt; t++) {
    if (T.area[t] <= 1e-10) continue;
    const c = find(t); let s = by.get(c);
    if (!s) by.set(c, s = { tris: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], planes: [] });
    s.tris.push(t);
  }
  const out = [];
  for (const s of by.values()) {
    if (s.tris.length < 2 || s.tris.length > 400) continue;
    const pts = [];
    for (const t of s.tris) {
      const n = T.F(t), p = T.P(idx[t * 3]), d = dot(n, p);
      for (let e = 0; e < 3; e++) { const q = T.P(idx[t * 3 + e]); pts.push(q); for (let k = 0; k < 3; k++) { s.lo[k] = Math.min(s.lo[k], q[k]); s.hi[k] = Math.max(s.hi[k], q[k]); } }
      if (!s.planes.some(pl => dot(pl, n) > 0.999 && Math.abs(pl[3] - d) < 0.004)) s.planes.push([n[0], n[1], n[2], d]);
    }
    if (s.planes.length > 80) continue;
    if (s.planes.length < 6) { // faces left over where boxes touch: close the shape with its bounds
      if (s.planes.some(pl => Math.max(Math.abs(pl[0]), Math.abs(pl[1]), Math.abs(pl[2])) < 0.999)) continue;
      if ([0, 1, 2].some(k => s.hi[k] - s.lo[k] < 0.01)) continue;
      s.planes = [];
    }
    const tol = Math.max(0.004, eps * 3);
    if (s.planes.some(pl => pts.some(q => dot(pl, q) - pl[3] > tol))) continue;
    out.push({ lo: s.lo, hi: s.hi, planes: s.planes });
  }
  return ([x, y, z]) => {
    next: for (let i = 0; i < out.length; i++) {
      const { lo, hi, planes } = out[i];
      if (x <= lo[0] || x >= hi[0] || y <= lo[1] || y >= hi[1] || z <= lo[2] || z >= hi[2]) continue;
      for (const p of planes) if (p[0] * x + p[1] * y + p[2] * z >= p[3]) continue next;
      return true;
    }
    return false;
  };
}

// o.inside(q): is q buried in some other solid?  o.floor: height of the ground.  o.eps: welding tolerance.
// o.clip: may corners cut the silhouette at all?  o.limit: deepest relief allowed, in metres.  o.lite: skip curvature.
export function analyse({ pos, nrm, uv, idx }, o = {}) {
  const eps = o.eps || 1e-3, T = topology(pos, idx, eps), { nt, weld, area, P, F } = T;
  const N = i => [nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]];
  const vi = (t, e) => idx[t * 3 + (e % 3)];

  // neighbour across each half edge
  const nb = new Int32Array(nt * 3).fill(-1);
  for (const list of T.edges.values()) {
    if (list.length === 2) { nb[list[0]] = list[1]; nb[list[1]] = list[0]; continue; }
    if (list.length < 2) continue;
    // several solids meet along this edge: join faces that continue one another first,
    // then pair each face with the one that closes its own solid
    const pairs = [];
    for (const h of list) for (const g of list) {
      if (g < h || weld[idx[g]] === weld[idx[h]]) continue;
      const t = (h / 3) | 0, s = (g / 3) | 0, n = F(t), c = dot(n, F(s));
      const below = dot(sub(P(vi(s, (g % 3) + 2)), P(idx[h])), n) < 0;
      pairs.push([c > 0.999 ? 10 : below ? 2 + c : c - 2, h, g]);
    }
    pairs.sort((a, b) => b[0] - a[0]);
    for (const [, h, g] of pairs) if (nb[h] < 0 && nb[g] < 0) { nb[h] = g; nb[g] = h; }
  }
  const smoothAt = h => {
    const g = nb[h]; if (g < 0) return false;
    const t = (h / 3) | 0, e = h % 3, s = (g / 3) | 0, f = g % 3;
    return dot(N(vi(t, e)), N(vi(s, f + 1))) > 0.97 && dot(N(vi(t, e + 1)), N(vi(s, f))) > 0.97;
  };

  // patches: runs of triangles with no crease between them
  const patch = new Int32Array(nt).fill(-1), patches = [];
  for (let t0 = 0; t0 < nt; t0++) {
    if (patch[t0] >= 0) continue;
    const id = patches.length, tris = [t0]; patch[t0] = id;
    for (let i = 0; i < tris.length; i++) {
      const t = tris[i];
      for (let e = 0; e < 3; e++) {
        const h = t * 3 + e, g = nb[h]; if (g < 0) continue;
        const s = (g / 3) | 0; if (patch[s] >= 0) continue;
        const c = dot(F(t), F(s));
        if (c > 0.9995 || (c > 0.3 && smoothAt(h))) { patch[s] = id; tris.push(s); }
      }
    }
    let A = 0, n = [0, 0, 0];
    for (const t of tris) { A += area[t]; n = madd(n, F(t), area[t]); }
    n = unit(n);
    const flat = tris.every(t => area[t] <= 1e-10 || dot(F(t), n) > 0.999);
    patches.push({ id, tris, A, n, flat, lines: [], strip: false, limit: 1e3 });
  }

  // per-triangle texture frame and curvature
  const du = new Float32Array(nt * 3), dv = new Float32Array(nt * 3), S = new Float32Array(nt * 9), ok = new Uint8Array(nt);
  for (let t = 0; t < nt; t++) {
    if (area[t] <= 1e-10) continue;
    const a = vi(t, 0), b = vi(t, 1), c = vi(t, 2), p0 = P(a), e1 = sub(P(b), p0), e2 = sub(P(c), p0), n = F(t);
    const s1 = uv[b * 2] - uv[a * 2], t1 = uv[b * 2 + 1] - uv[a * 2 + 1], s2 = uv[c * 2] - uv[a * 2], t2 = uv[c * 2 + 1] - uv[a * 2 + 1], det = s1 * t2 - s2 * t1;
    if (Math.abs(det) > 1e-9) {
      du.set(mul(sub(mul(e1, t2), mul(e2, t1)), 1 / det), t * 3); dv.set(mul(sub(mul(e2, s1), mul(e1, s2)), 1 / det), t * 3); ok[t] = 1;
    }
    if (patches[patch[t]].flat || o.lite) continue;
    const x = unit(e1), y = cross(n, x), n0 = N(a), d1 = sub(N(b), n0), d2 = sub(N(c), n0);
    const ax = dot(e1, x), bx = dot(e2, x), by = dot(e2, y);
    if (Math.abs(by) < 1e-7) continue;
    const g1x = dot(d1, x), g1y = dot(d1, y), g2x = dot(d2, x), g2y = dot(d2, y);
    const kxx = g1x / ax, kyx = g1y / ax, kxy = (g2x - kxx * bx) / by, kyy = (g2y - kyx * bx) / by, k = (kxy + kyx) / 2;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) S[t * 9 + i * 3 + j] = kxx * x[i] * x[j] + k * (x[i] * y[j] + y[i] * x[j]) + kyy * y[i] * y[j];
  }

  // extent of a planar patch
  for (const pa of patches) {
    if (!pa.flat || pa.A <= 1e-10) continue;
    const pts = []; let longest = 0, dir = [1, 0, 0];
    for (const t of pa.tris) for (let e = 0; e < 3; e++) {
      const p = P(vi(t, e)); pts.push(p);
      const g = nb[t * 3 + e];
      if (g < 0 || patch[(g / 3) | 0] !== pa.id) { const d = sub(P(vi(t, e + 1)), p), l = len(d); if (l > longest) { longest = l; dir = mul(d, 1 / l); } }
    }
    const side = cross(pa.n, dir); let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const p of pts) { const a = dot(p, dir), b = dot(p, side); a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    pa.pts = pts; pa.width = Math.min(a1 - a0, b1 - b0); pa.length = Math.max(a1 - a0, b1 - b0);
  }
  // the face beyond a half edge, and how sharply the surface turns there
  const beyond = h => {
    const g = nb[h]; if (g < 0) return null;
    const t = (h / 3) | 0, e = h % 3, s = (g / 3) | 0, f = g % 3;
    const a = P(vi(t, e)), b = P(vi(t, e + 1)), n = patches[patch[t]].flat ? patches[patch[t]].n : F(t), m = patches[patch[s]].flat ? patches[patch[s]].n : F(s);
    const convex = dot(sub(P(vi(s, f + 2)), a), n) < -1e-6;
    return { a, b, n, m, s, convex, other: patches[patch[s]] };
  };
  // narrow chamfers between two broader faces
  for (const pa of patches) {
    if (!pa.flat || !pa.pts || pa.width > 0.12 || pa.length < pa.width * 2.5 && pa.length > 0.15) continue;
    let chamfer = 0, broad = 0;
    for (const t of pa.tris) for (let e = 0; e < 3; e++) {
      const h = t * 3 + e; if (nb[h] < 0 || patch[(nb[h] / 3) | 0] === pa.id) continue;
      const B = beyond(h), c = dot(B.n, B.m);
      if (B.convex && c > 0.45 && c < 0.995) { chamfer++; if (!B.other.flat || B.other.width > pa.width * 2.2) broad++; }
    }
    if (chamfer && (broad || pa.length <= 0.15)) pa.maybe = true;
  }
  for (let pass = 0; pass < 3; pass++) for (const pa of patches) {
    if (!pa.maybe || pa.strip) continue;
    for (const t of pa.tris) for (let e = 0; e < 3; e++) {
      const h = t * 3 + e; if (nb[h] < 0 || patch[(nb[h] / 3) | 0] === pa.id) continue;
      const B = beyond(h), c = dot(B.n, B.m);
      if (B.convex && c > 0.45 && (B.other.strip || (!B.other.maybe && (!B.other.flat || B.other.width > pa.width * 2.2)))) pa.strip = true;
    }
  }
  const across = (h, n0) => { // follow a chamfer to the face behind it
    let B = beyond(h), far = B.other, m = B.m;
    for (let hop = 0; hop < 4 && far.strip; hop++) {
      let next = null, best = dot(n0, m);
      for (const t of far.tris) for (let e = 0; e < 3; e++) {
        const k = t * 3 + e; if (nb[k] < 0 || patch[(nb[k] / 3) | 0] === far.id) continue;
        const C = beyond(k), c = dot(n0, C.m);
        if (C.convex && c < best - 0.02 && (C.other.strip || c > -0.5)) { best = c; next = C; }
      }
      if (!next) break;
      far = next.other; m = next.m;
    }
    return { far, m };
  };

  const buried = (a, b, out, n) => {
    for (const u of [0.04, 0.25, 0.5, 0.75, 0.96]) {
      const p = madd(a, sub(b, a), u), q = madd(madd(p, out, 0.02), n, -0.02);
      if (o.floor !== undefined && q[1] < o.floor) return true;
      if (o.inside?.(q)) return true;
    }
    return false;
  };

  for (const pa of patches) {
    if (pa.A <= 1e-10) continue;
    if (pa.strip) { pa.lines = [{ zero: true }]; pa.limit = 0; continue; }
    const cand = [];
    for (const t of pa.tris) for (let e = 0; e < 3; e++) {
      const h = t * 3 + e, g = nb[h];
      if (g < 0 || patch[(g / 3) | 0] === pa.id) continue;
      const B = beyond(h); if (!B.convex) continue;
      let { m, other: far } = B; const chamfer = far.strip;
      if (chamfer) ({ far, m } = across(h, B.n));
      const c = dot(B.n, m); if (c > 0.9) continue;
      const d = sub(B.b, B.a), l = len(d); if (l < 1e-6) continue;
      let inward;
      if (pa.flat) inward = unit(cross(pa.n, d));
      else { // on a curved wall only a rim lying in one plane can be measured
        if (!far.flat) continue;
        inward = mul(far.n, -1);
        if (Math.abs(dot(inward, B.n)) > 0.5) continue;
      }
      const off = dot(inward, B.a);
      const out = pa.flat ? mul(inward, -1) : unit(madd(inward, B.n, -dot(inward, B.n))).map(v => -v);
      const hidden = buried(B.a, B.b, out, B.n);
      const clip = o.clip !== false && !chamfer && !hidden && c < 0.35 && c > -0.5 && (!pa.flat || pa.width > 0.08);
      let depth = far.flat ? (far.width ?? 0) : 0.5;
      if (far.flat && far.pts) { let lo = 0; const q0 = dot(B.n, B.a); for (const q of far.pts) lo = Math.min(lo, dot(q, B.n) - q0); depth = -lo; }
      const same = cand.find(L => dot(L.inward, inward) > 0.995 && Math.abs(L.off - off) < Math.max(0.004, eps * 3));
      if (same) { same.len += l; same.clip &&= clip; same.hidden &&= hidden; same.depth = Math.min(same.depth, depth); }
      else cand.push({ inward, off, len: l, clip, hidden, depth, chamfer });
    }
    if (!cand.length) { if (pa.flat) pa.limit = Math.max(0.004, pa.width * 0.25); continue; }
    const pts = pa.pts || pa.tris.flatMap(t => [P(vi(t, 0)), P(vi(t, 1)), P(vi(t, 2))]);
    const tol = Math.max(0.006, eps * 3);
    const good = cand.filter(L => !L.hidden && pts.every(p => dot(L.inward, p) - L.off > -tol)).sort((a, b) => b.len - a.len);
    pa.lines = good.slice(0, 4);
    let lim = pa.flat ? pa.width * 0.3 : 1e3;
    for (const L of cand) if (!L.hidden && L.depth > 0) lim = Math.min(lim, L.depth * 0.45);
    pa.limit = lim;
  }

  // curvature gathered at each welded point of a patch
  const K = new Map(), slot = new Int32Array(nt * 3); let nk = 0, M = new Float64Array(0);
  if (!o.lite) {
    for (const pa of patches) if (!pa.flat) for (const t of pa.tris) for (let e = 0; e < 3; e++) {
      const k = pa.id * T.nw + weld[vi(t, e)]; let s = K.get(k); if (s === undefined) K.set(k, s = nk++); slot[t * 3 + e] = s;
    }
    M = new Float64Array(nk * 6); const W = new Float64Array(nk), U6 = [0, 1, 2, 4, 5, 8];
    for (const pa of patches) if (!pa.flat) for (const t of pa.tris) for (let e = 0; e < 3; e++) {
      const s = slot[t * 3 + e]; for (let i = 0; i < 6; i++) M[s * 6 + i] += S[t * 9 + U6[i]] * area[t]; W[s] += area[t];
    }
    for (let s = 0; s < nk; s++) if (W[s] > 0) for (let i = 0; i < 6; i++) M[s * 6 + i] /= W[s];
    for (let it = 0; it < 2 && nk; it++) { // even out the noise of coarse meshes
      const nx = M.slice(); W.fill(1);
      for (const pa of patches) if (!pa.flat) for (const t of pa.tris) for (let e = 0; e < 3; e++) {
        const a = slot[t * 3 + e], b = slot[t * 3 + (e + 1) % 3]; for (let i = 0; i < 6; i++) nx[b * 6 + i] += M[a * 6 + i]; W[b]++;
      }
      for (let s = 0; s < nk; s++) for (let i = 0; i < 6; i++) nx[s * 6 + i] /= W[s];
      M = nx;
    }
  }

  // output vertices, split wherever patches or texture directions part
  const src = [], out = new Uint32Array(nt * 3), slots = new Map(), acc = [];
  const V = (arr, t) => [arr[t * 3], arr[t * 3 + 1], arr[t * 3 + 2]];
  for (const pa of patches) {
    // one frame for a flat face whose mapping agrees
    let whole = null;
    if (pa.flat) {
      let u = [0, 0, 0], v = [0, 0, 0], w = 0, ref = null, agree = true;
      for (const t of pa.tris) if (ok[t]) {
        const a = V(du, t), b = V(dv, t);
        if (!ref) ref = [unit(a), unit(b)]; else if (dot(unit(a), ref[0]) < 0.8 || dot(unit(b), ref[1]) < 0.8) agree = false;
        u = madd(u, a, area[t]); v = madd(v, b, area[t]); w += area[t];
      }
      if (w > 0 && agree) whole = [mul(u, 1 / w), mul(v, 1 / w)];
    }
    for (const t of pa.tris) for (let e = 0; e < 3; e++) {
      const i = vi(t, e), k = i * patches.length + pa.id;
      let list = slots.get(k); if (!list) slots.set(k, list = []);
      const a = whole ? whole[0] : V(du, t), b = whole ? whole[1] : V(dv, t);
      let j = whole ? list[0] : list.find(j => !ok[t] || !acc[j].w || (agree(acc[j].u, a) && agree(acc[j].v, b)));
      if (j === undefined) { j = src.length; src.push(i); list.push(j); acc.push({ u: [0, 0, 0], v: [0, 0, 0], w: 0, pa }); }
      if (whole || ok[t]) { const c = acc[j], w = area[t]; for (let d = 0; d < 3; d++) { c.u[d] += a[d] * w; c.v[d] += b[d] * w; } c.w += w; }
      out[t * 3 + e] = j;
    }
  }
  const n = src.length, tan = new Float32Array(n * 4), bit = new Float32Array(n * 4), curv = new Float32Array(n * 4), edge = new Float32Array(n * 4).fill(NO_EDGE);
  let clips = false;
  // a fallback scale for faces too small to measure
  let fu = 0, fw = 0; for (let t = 0; t < nt; t++) if (ok[t]) { fu += len(V(du, t)) * area[t]; fw += area[t]; }
  const fallback = fw > 0 ? fu / fw : 1;
  for (let j = 0; j < n; j++) {
    const i = src[j], c = acc[j], pa = c.pa, p = P(i);
    let nn = unit(N(i)); if (!len(nn)) nn = [0, 1, 0];
    let u = c.w > 0 ? mul(c.u, 1 / c.w) : [0, 0, 0], v = c.w > 0 ? mul(c.v, 1 / c.w) : [0, 0, 0];
    let su = len(u), sv = len(v), valid = su > 1e-4 && sv > 1e-4 && su < fallback * 40 && sv < fallback * 40 && su > fallback / 40 && sv > fallback / 40;
    let t1 = unit(madd(u, nn, -dot(u, nn)));
    if (!valid || !len(t1)) { valid = false; t1 = unit(cross(Math.abs(nn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], nn)); su = sv = fallback; v = cross(nn, t1); }
    let t2 = cross(nn, t1); if (dot(t2, v) < 0) t2 = mul(t2, -1);
    tan.set([t1[0], t1[1], t1[2], su], j * 4); bit.set([t2[0], t2[1], t2[2], sv], j * 4);
    let lim = valid ? Math.min(pa.limit, o.limit ?? 100) : 0;
    const ks = pa.flat || o.lite ? undefined : K.get(pa.id * T.nw + weld[i]);
    if (ks !== undefined) {
      const m = ks * 6, q = (a, b) => a[0] * (M[m] * b[0] + M[m + 1] * b[1] + M[m + 2] * b[2]) + a[1] * (M[m + 1] * b[0] + M[m + 3] * b[1] + M[m + 4] * b[2]) + a[2] * (M[m + 2] * b[0] + M[m + 4] * b[1] + M[m + 5] * b[2]);
      let kuu = q(t1, t1), kuv = q(t1, t2), kvv = q(t2, t2);
      // averaging tensors that point different ways shrinks them; give back what leaked out of the plane
      const tr = M[m] + M[m + 3] + M[m + 5], inp = kuu + kvv, fix = Math.abs(inp) > 1e-6 && tr * inp > 0 ? Math.min(1.5, Math.max(1, tr / inp)) : 1;
      kuu *= fix; kuv *= fix; kvv *= fix;
      const mean = (kuu + kvv) / 2, kmax = mean + Math.sqrt(((kuu - kvv) / 2) ** 2 + kuv * kuv);
      curv[j * 4] = kuu; curv[j * 4 + 1] = kuv; curv[j * 4 + 2] = kvv;
      if (kmax > 1e-4) { lim = Math.min(lim, 0.3 / kmax); if (lim > 0.002 && o.clip !== false) clips = true; }
    }
    curv[j * 4 + 3] = lim;
    pa.lines.forEach((L, s) => {
      if (L.zero) { edge[j * 4 + s] = WEAR_ONLY; return; }
      const d = Math.min(1000, Math.max(0, dot(L.inward, p) - L.off)), clip = L.clip && lim > 0.002;
      if (clip) clips = true;
      edge[j * 4 + s] = d + (clip ? 0 : WEAR_ONLY);
    });
  }
  return { src: Uint32Array.from(src), idx: n > 65535 ? out : Uint16Array.from(out), tan, bit, curv, edge, clips };
}

// How readily light passes through each point: ears, fingers and noses are thin, and thin parts curve sharply.
export function thinness({ pos, nrm, tri, kind }) {
  const n = kind.length, acc = new Float32Array(n), w = new Float32Array(n), ns = nrm instanceof Int8Array ? 1 / 127 : 1;
  for (let i = 0; i < tri.length; i += 3) {
    const k = kind[tri[i]] & 31; if (k !== 0 && k !== 14 && k !== 12) continue;
    for (let e = 0; e < 3; e++) {
      const a = tri[i + e] * 3, b = tri[i + (e + 1) % 3] * 3;
      const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2], l2 = dx * dx + dy * dy + dz * dz;
      if (l2 < 1e-10) continue;
      const c = ((nrm[b] - nrm[a]) * dx + (nrm[b + 1] - nrm[a + 1]) * dy + (nrm[b + 2] - nrm[a + 2]) * dz) * ns / l2;
      acc[a / 3] += c; w[a / 3]++; acc[b / 3] += c; w[b / 3]++;
    }
  }
  for (let i = 0; i < n; i++) acc[i] = w[i] ? Math.min(1, Math.max(0, (acc[i] / w[i] - 15) / 70)) : 0;
  return acc;
}

// A box with its edges chamfered. Each face keeps its own flat mapping; `rows` splits the sides upright.
export function chamferBox(w, h, d, b, rows = 1) {
  const H = [w / 2, h / 2, d / 2], pos = [], nrm = [], idx = [];
  const quad = (pts, n) => {
    const o = pos.length / 3;
    for (const p of pts) { pos.push(...p); nrm.push(...n); }
    const flip = dot(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])), n) < 0;
    for (let i = 1; i < pts.length - 1; i++) idx.push(o, o + (flip ? i + 1 : i), o + (flip ? i : i + 1));
  };
  const at = (k, s, u, su, v, sv) => { const p = [0, 0, 0]; p[k] = s * H[k]; p[u] = su; p[v] = sv; return p; };
  const ys = Array.from({ length: rows + 1 }, (_, i) => -H[1] + b + (2 * (H[1] - b) * i) / rows);
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
    const u = (k + 1) % 3, v = (k + 2) % 3, n = [0, 0, 0]; n[k] = s;
    const U = u === 1 ? ys : [-(H[u] - b), H[u] - b], V = v === 1 ? ys : [-(H[v] - b), H[v] - b];
    for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < V.length - 1; j++) quad([at(k, s, u, U[i], v, V[j]), at(k, s, u, U[i + 1], v, V[j]), at(k, s, u, U[i + 1], v, V[j + 1]), at(k, s, u, U[i], v, V[j + 1])], n);
  }
  for (let k = 0; k < 3; k++) for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) { // edges running along k
    const u = (k + 1) % 3, v = (k + 2) % 3, n = [0, 0, 0]; n[u] = s1 * Math.SQRT1_2; n[v] = s2 * Math.SQRT1_2;
    const e = H[k] - b, A = (t, i) => { const p = [0, 0, 0]; p[k] = t; p[u] = s1 * (H[u] - (i ? b : 0)); p[v] = s2 * (H[v] - (i ? 0 : b)); return p; };
    quad([A(-e, 0), A(e, 0), A(e, 1), A(-e, 1)], n);
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    const s = [x, y, z], c = k => s.map((g, i) => g * (H[i] - (i === k ? 0 : b)));
    quad([c(0), c(1), c(2)], unit(s));
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), idx };
}
