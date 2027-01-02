// Signed-distance sculpting: smooth unions of primitives, each tagged with a bone.
// Used to shape heads (projected onto clean topology) and organic bodies (surface nets).
import { rot, ap, apT, norm, sub, len, cross, dot, clamp } from './geo.js';

const smin = (a, b, k) => { if (k <= 0) return a < b ? a : b; const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

export class Sculpt {
  constructor() { this.ops = []; this.lo = [1e9, 1e9, 1e9]; this.hi = [-1e9, -1e9, -1e9]; }
  _add(f, c, r, o = {}) {
    const op = { f, c, cx: c[0], cy: c[1], cz: c[2], r, k: o.k ?? 0.02, sub: !!o.sub, int: !!o.int, bone: o.bone, tag: o.tag, wb: o.wb ?? 1, paint: o.paint };
    this.ops.push(op);
    if (!op.sub && !op.int) for (let i = 0; i < 3; i++) { this.lo[i] = Math.min(this.lo[i], c[i] - r); this.hi[i] = Math.max(this.hi[i], c[i] + r); }
    return this;
  }
  // Ellipsoid. o.rot = [x,y,z] euler or matrix.
  ell(c, r, o = {}) {
    if (typeof r === 'number') r = [r, r, r];
    const R = o.rot ? (o.rot.length === 9 ? o.rot : rot(...o.rot)) : null, [cx, cy, cz] = c, [rx, ry, rz] = r;
    const ix = 1 / rx, iy = 1 / ry, iz = 1 / rz, jx = ix * ix, jy = iy * iy, jz = iz * iz, mr = Math.min(rx, ry, rz);
    const f = R ? (x, y, z) => {
      x -= cx; y -= cy; z -= cz; const a = R[0] * x + R[3] * y + R[6] * z, b = R[1] * x + R[4] * y + R[7] * z, d = R[2] * x + R[5] * y + R[8] * z;
      const k0 = Math.sqrt(a * a * jx + b * b * jy + d * d * jz), k1 = Math.sqrt(a * a * jx * jx + b * b * jy * jy + d * d * jz * jz); return k1 < 1e-9 ? -mr : k0 * (k0 - 1) / k1;
    } : (x, y, z) => {
      x -= cx; y -= cy; z -= cz;
      const k0 = Math.sqrt(x * x * jx + y * y * jy + z * z * jz), k1 = Math.sqrt(x * x * jx * jx + y * y * jy * jy + z * z * jz * jz); return k1 < 1e-9 ? -mr : k0 * (k0 - 1) / k1;
    };
    return this._add(f, c, Math.max(rx, ry, rz), o);
  }
  // Tapered capsule. o.flat = [sx, sy, sz] squashes the cross-section in world axes.
  cap(a, b, ra, rb = ra, o = {}) {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], L2 = bx * bx + by * by + bz * bz || 1e-12, [ax, ay, az] = a;
    let f;
    if (o.flat) {
      const [fx, fy, fz] = o.flat, m = Math.min(fx, fy, fz);
      f = (x, y, z) => { x -= ax; y -= ay; z -= az; let h = (x * bx + y * by + z * bz) / L2; h = h < 0 ? 0 : h > 1 ? 1 : h; const dx = (x - bx * h) / fx, dy = (y - by * h) / fy, dz = (z - bz * h) / fz; return (Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h)) * m; };
    } else f = (x, y, z) => { x -= ax; y -= ay; z -= az; let h = (x * bx + y * by + z * bz) / L2; h = h < 0 ? 0 : h > 1 ? 1 : h; const dx = x - bx * h, dy = y - by * h, dz = z - bz * h; return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * h); };
    const fl = o.flat ? Math.max(...o.flat) : 1;
    return this._add(f, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], Math.sqrt(L2) / 2 + Math.max(ra, rb) * fl, o);
  }
  // Ellipsoid spanning a to b, with half-width w and half-depth d. up hints the d axis.
  limb(a, b, w, d = w, o = {}) {
    const z = norm(sub(b, a)), L = len(sub(b, a)) / 2 + (o.ext ?? 0); let x = cross(o.up || [0, 0, 1], z); if (len(x) < 1e-4) x = cross([0, 1, 0], z); x = norm(x); const y = cross(z, x);
    return this.ell([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [w, d, L], { ...o, rot: [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]] });
  }
  box(c, h, r = 0.01, o = {}) {
    const R = o.rot ? (o.rot.length === 9 ? o.rot : rot(...o.rot)) : null;
    const f = (x, y, z) => {
      x -= c[0]; y -= c[1]; z -= c[2]; if (R) { const a = R[0] * x + R[3] * y + R[6] * z, b = R[1] * x + R[4] * y + R[7] * z; z = R[2] * x + R[5] * y + R[8] * z; x = a; y = b; }
      const qx = Math.abs(x) - h[0] + r, qy = Math.abs(y) - h[1] + r, qz = Math.abs(z) - h[2] + r;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
    };
    return this._add(f, c, Math.hypot(...h), o);
  }
  // Superellipsoid-ish rounded form: exponent e (2 = ellipsoid, 4 = boxy).
  sup(c, r, e = 3, o = {}) {
    const R = o.rot ? (o.rot.length === 9 ? o.rot : rot(...o.rot)) : null, m = Math.min(...r);
    const f = (x, y, z) => {
      x -= c[0]; y -= c[1]; z -= c[2]; if (R) { const a = R[0] * x + R[3] * y + R[6] * z, b = R[1] * x + R[4] * y + R[7] * z; z = R[2] * x + R[5] * y + R[8] * z; x = a; y = b; }
      const k = (Math.abs(x / r[0]) ** e + Math.abs(y / r[1]) ** e + Math.abs(z / r[2]) ** e) ** (1 / e); return (k - 1) * m;
    };
    return this._add(f, c, Math.max(...r) * 1.3, o);
  }
  chain(pts, radii, o = {}) {
    for (let i = 0; i < pts.length - 1; i++) this.cap(pts[i], pts[i + 1], radii[i], radii[i + 1], { ...o, k: i ? (o.k2 ?? o.k ?? 0.01) : o.k, bone: Array.isArray(o.bone) ? o.bone[Math.min(i, o.bone.length - 1)] : o.bone });
    return this;
  }
  fn(f, c, r, o) { return this._add(f, c, r, o); }
  // Mirror helper: s.sym(k => s.ell([0.1*k, ...]))
  sym(fn) { fn(1, 'L'); fn(-1, 'R'); return this; }
  both(c, r, o = {}) { for (const k of [1, -1]) { const q = { ...o }; if (o.rot) q.rot = o.rot.length === 3 ? [o.rot[0], o.rot[1] * k, o.rot[2] * k] : o.rot; if (typeof o.bone === 'string' && o.bone.endsWith('*')) q.bone = o.bone.slice(0, -1) + (k > 0 ? 'L' : 'R'); this.ell([c[0] * k, c[1], c[2]], r, q); } return this; }
  bothCap(a, b, ra, rb, o = {}) { for (const k of [1, -1]) { const q = { ...o }; if (typeof o.bone === 'string' && o.bone.endsWith('*')) q.bone = o.bone.slice(0, -1) + (k > 0 ? 'L' : 'R'); this.cap([a[0] * k, a[1], a[2]], [b[0] * k, b[1], b[2]], ra, rb, q); } return this; }

  d(x, y, z) {
    let d = 1e3; const ops = this.ops;
    for (let i = 0; i < ops.length; i++) {
      const o = ops[i], dx = x - o.cx, dy = y - o.cy, dz = z - o.cz, lim = o.r + o.k + (o.sub || o.int ? 0 : Math.max(d, 0));
      const q = dx * dx + dy * dy + dz * dz;
      if (q > lim * lim) { if (o.int) d = Math.max(d, Math.sqrt(q) - o.r); continue; }
      const e = o.f(x, y, z);
      d = o.sub ? smax(d, -e, o.k) : o.int ? smax(d, e, o.k) : smin(d, e, o.k);
    }
    return d;
  }
  n(x, y, z, e = 0.001) {
    const a = this.d(x + e, y - e, z - e), b = this.d(x - e, y - e, z + e), c = this.d(x - e, y + e, z - e), f = this.d(x + e, y + e, z + e);
    return norm([a - b - c + f, -a - b + c + f, -a + b - c + f]);
  }
  // Distance from an interior origin to the surface along dir (outermost crossing within max).
  cast(o, dir, max = 1, from = 0) {
    // march inward from outside to find the outermost surface
    let t = max, d = this.d(o[0] + dir[0] * t, o[1] + dir[1] * t, o[2] + dir[2] * t), i = 0;
    const eps = max * 2e-4;
    while (d > eps && t > from && i++ < 200) { t -= Math.max(d * 0.9, eps); d = this.d(o[0] + dir[0] * t, o[1] + dir[1] * t, o[2] + dir[2] * t); }
    if (t <= from) return from;
    let lo = t, hi = t + Math.max(eps * 4, max * 0.004);
    for (let k = 0; k < 8 && d < -eps; k++) { const m = (lo + hi) / 2; if (this.d(o[0] + dir[0] * m, o[1] + dir[1] * m, o[2] + dir[2] * m) > 0) hi = m; else lo = m; t = (lo + hi) / 2; }
    return t;
  }
  // March outward from inside: first exit.
  exit(o, dir, max = 1) {
    let t = 0, d = this.d(o[0], o[1], o[2]), i = 0; const eps = max * 3e-4;
    while (d < -eps && t < max && i++ < 200) { t += Math.max(-d * 0.8, eps); d = this.d(o[0] + dir[0] * t, o[1] + dir[1] * t, o[2] + dir[2] * t); }
    return t;
  }
  ao(p, n, s = 0.05) {
    let occ = 0, w = 1;
    for (let i = 1; i <= 5; i++) { const h = s * i / 5, d = this.d(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h); occ += Math.max(0, h - d) * w; w *= 0.7; }
    return clamp(1 - occ / s * 0.9, 0, 1);
  }
  // Skin weights from proximity to tagged primitives.
  weights(p, bi, soft = 0.03, filter) {
    let best = 1e9; const ops = this.ops, ds = this._ds ||= new Float64Array(ops.length);
    for (let i = 0; i < ops.length; i++) { const o = ops[i]; if (o.sub || o.int || o.bone === undefined || (filter && !filter(o))) { ds[i] = NaN; continue; } const d = ds[i] = o.f(p[0], p[1], p[2]); if (d < best) best = d; }
    const out = [];
    for (let i = 0; i < ops.length; i++) { const d = ds[i]; if (d !== d) continue; const o = ops[i], e = (d - best) / (soft * o.wb); if (e > 4.7) continue; const k = Math.exp(-e); if (k < 0.01) continue;
      const b = typeof o.bone === 'number' ? o.bone : bi[o.bone]; let j = 0; for (; j < out.length; j += 2) if (out[j] === b) { if (k > out[j + 1]) out[j + 1] = k; break; } if (j >= out.length) out.push(b, k); }
    let tot = 0; for (let j = 1; j < out.length; j += 2) tot += out[j]; for (let j = 1; j < out.length; j += 2) out[j] /= tot;
    return out.length ? out : [0, 1];
  }
  nearest(p) { let best = 1e9, bo = null; for (const o of this.ops) { if (o.sub || o.int) continue; const d = o.f(p[0], p[1], p[2]); if (d < best) { best = d; bo = o; } } return bo; }

  // Surface nets. Returns {v: Float32Array, t: Uint32Array}.
  mesh(cell, bounds) {
    const pad = cell * 2, lo = (bounds?.[0] || this.lo).map(v => v - pad), hi = (bounds?.[1] || this.hi).map(v => v + pad);
    const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1;
    const F = new Float32Array(nx * ny * nz).fill(1e3);
    // Splat each op into its bounding region for speed.
    for (const o of this.ops) {
      const R = o.r + o.k + cell * 2;
      let i0 = Math.max(0, Math.floor((o.c[0] - R - lo[0]) / cell)), i1 = Math.min(nx - 1, Math.ceil((o.c[0] + R - lo[0]) / cell));
      let j0 = Math.max(0, Math.floor((o.c[1] - R - lo[1]) / cell)), j1 = Math.min(ny - 1, Math.ceil((o.c[1] + R - lo[1]) / cell));
      let k0 = Math.max(0, Math.floor((o.c[2] - R - lo[2]) / cell)), k1 = Math.min(nz - 1, Math.ceil((o.c[2] + R - lo[2]) / cell));
      if (o.int) { i0 = j0 = k0 = 0; i1 = nx - 1; j1 = ny - 1; k1 = nz - 1; }
      for (let k = k0; k <= k1; k++) { const z = lo[2] + k * cell; for (let j = j0; j <= j1; j++) { const y = lo[1] + j * cell; let id = i0 + nx * (j + ny * k);
        for (let i = i0; i <= i1; i++, id++) { const e = o.f(lo[0] + i * cell, y, z), d = F[id]; F[id] = o.sub ? smax(d, -e, o.k) : o.int ? smax(d, e, o.k) : smin(d, e, o.k); } } }
    }
    return surfaceNets(F, nx, ny, nz, lo, cell);
  }
}

export function surfaceNets(F, nx, ny, nz, lo, cell) {
  const sxy = nx * ny, vid = new Int32Array(nx * ny * nz).fill(-1), V = [], T = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const O = [0, 1, nx, nx + 1, sxy, sxy + 1, sxy + nx, sxy + nx + 1], g = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const id = i + nx * j + sxy * k; let m = 0;
    const f0 = F[id] < 0; if ((F[id + 1] < 0) === f0 && (F[id + nx] < 0) === f0 && (F[id + nx + 1] < 0) === f0 && (F[id + sxy] < 0) === f0 && (F[id + sxy + 1] < 0) === f0 && (F[id + sxy + nx] < 0) === f0 && (F[id + sxy + nx + 1] < 0) === f0) continue;
    for (let c = 0; c < 8; c++) { g[c] = F[id + O[c]]; if (g[c] < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let e = 0; e < 12; e++) { const a = E[e][0], b = E[e][1]; if ((g[a] < 0) === (g[b] < 0)) continue; const t = g[a] / (g[a] - g[b]);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t; n++; }
    vid[id] = V.length / 3; V.push(lo[0] + (i + sx / n) * cell, lo[1] + (j + sy / n) * cell, lo[2] + (k + sz / n) * cell);
    const inside = g[0] < 0;
    const q = (a, b, c, d) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (inside) T.push(a, b, c, a, c, d); else T.push(a, c, b, a, d, c); };
    const me = vid[id];
    if (i >= 0 && j > 0 && k > 0 && inside !== g[1] < 0) q(me, vid[id - nx], vid[id - nx - sxy], vid[id - sxy]);
    if (i > 0 && k > 0 && inside !== g[2] < 0) q(me, vid[id - sxy], vid[id - 1 - sxy], vid[id - 1]);
    if (i > 0 && j > 0 && inside !== g[4] < 0) q(me, vid[id - 1], vid[id - 1 - nx], vid[id - nx]);
  }
  return { v: V, t: T };
}

// Laplacian smoothing of an indexed mesh (in place on a flat array).
export function adjacency(n, T) { const A = Array.from({ length: n }, () => []); for (let i = 0; i < T.length; i += 3) { const a = T[i], b = T[i + 1], c = T[i + 2]; A[a].push(b, c); A[b].push(a, c); A[c].push(a, b); } return A; }
export function relax(V, A, it = 2, k = 0.5, lock) {
  const n = A.length; let cur = Float64Array.from(V), nxt = new Float64Array(cur.length);
  for (let s = 0; s < it; s++) {
    const kk = s % 2 ? -k * 1.04 : k;
    for (let i = 0; i < n; i++) { const a = A[i]; if (!a.length || lock?.(i)) { nxt[i * 3] = cur[i * 3]; nxt[i * 3 + 1] = cur[i * 3 + 1]; nxt[i * 3 + 2] = cur[i * 3 + 2]; continue; }
      let x = 0, y = 0, z = 0; for (let q = 0; q < a.length; q++) { const j = a[q]; x += cur[j * 3]; y += cur[j * 3 + 1]; z += cur[j * 3 + 2]; }
      nxt[i * 3] = cur[i * 3] + (x / a.length - cur[i * 3]) * kk; nxt[i * 3 + 1] = cur[i * 3 + 1] + (y / a.length - cur[i * 3 + 1]) * kk; nxt[i * 3 + 2] = cur[i * 3 + 2] + (z / a.length - cur[i * 3 + 2]) * kk; }
    [cur, nxt] = [nxt, cur];
  }
  return Array.from(cur);
}
export function vnormals(V, T) {
  const N = new Float64Array(V.length);
  for (let i = 0; i < T.length; i += 3) { const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3;
    const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    N[a] += x; N[a + 1] += y; N[a + 2] += z; N[b] += x; N[b + 1] += y; N[b + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z; }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return N;
}
// Smooth sparse weights over the mesh.
export function smoothW(W, A, it = 3) {
  const acc = new Float64Array(512), ids = new Int32Array(512); let n = 0;
  const addw = (q, k) => { for (let j = 0; j < q.length; j += 2) { const b = q[j]; if (acc[b] === 0) { ids[n++] = b; acc[b] = q[j + 1] * k + 1e-300; } else acc[b] += q[j + 1] * k; } };
  for (let s = 0; s < it; s++) {
    const out = new Array(W.length);
    for (let i = 0; i < W.length; i++) {
      n = 0; addw(W[i], 1); const a = A[i], k = 1.5 / a.length; for (let j = 0; j < a.length; j++) addw(W[a[j]], k);
      // keep the four strongest, strongest first
      const m = Math.min(4, n), r = []; let t = 0;
      for (let q = 0; q < m; q++) { let bi = q; for (let j = q + 1; j < n; j++) if (acc[ids[j]] > acc[ids[bi]]) bi = j; if (bi !== q) { const b = ids[bi]; for (let j = bi; j > q; j--) ids[j] = ids[j - 1]; ids[q] = b; } t += acc[ids[q]]; }
      for (let q = 0; q < m; q++) r.push(ids[q], acc[ids[q]] / t);
      for (let q = 0; q < n; q++) acc[ids[q]] = 0;
      out[i] = r;
    }
    W = out;
  }
  return W;
}
