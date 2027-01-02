// Emits sculpted (SDF) bodies as smooth skinned meshes.
import { adjacency, relax, vnormals, smoothW } from './sdf.js';
import { simplify } from './simplify.js';
import { clamp, lerp, col, shade } from './geo.js';

// o: {cell, mat, paint(p,n,c)->col, w(p)->weights, soft, smooth, ao, uv(p,n), aux(p,n), skip(p)->bool, xf}
export function sculptMesh(M, sc, o = {}) {
  const cell = o.tris ? o.cell * (M.detail < 0.6 ? 1.5 : 1) : o.cell / Math.max(0.45, Math.min(1.3, M.detail));
  let { v, t } = sc.mesh(cell, o.bounds);
  let n = v.length / 3; if (!n) return null;
  let A = adjacency(n, t);
  v = relax(v, A, o.relax ?? 4, 0.5);
  if (o.tris) { const target = Math.round(o.tris * Math.min(1.3, M.detail * M.detail * 0.6 + M.detail * 0.4)); let wt; if (o.keep) { wt = new Float32Array(n); for (let i = 0; i < n; i++) wt[i] = o.keep([v[i * 3], v[i * 3 + 1], v[i * 3 + 2]]); }
    ({ v, t } = simplify(v, t, target, { weight: wt, scale: cell * 20, maxLen: o.maxLen || cell * 8 })); n = v.length / 3; A = adjacency(n, t); }
  // re-project lightly onto the surface
  if (o.project !== false) for (let i = 0; i < n; i++) { const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2], d = sc.d(x, y, z); if (Math.abs(d) < cell) { const g = sc.n(x, y, z, cell * 0.3); v[i * 3] -= g[0] * d * 0.7; v[i * 3 + 1] -= g[1] * d * 0.7; v[i * 3 + 2] -= g[2] * d * 0.7; } }
  if (o.warp) for (let i = 0; i < n; i++) { const p = o.warp([v[i * 3], v[i * 3 + 1], v[i * 3 + 2]]); v[i * 3] = p[0]; v[i * 3 + 1] = p[1]; v[i * 3 + 2] = p[2]; }
  const N = vnormals(v, t);
  let W = []; for (let i = 0; i < n; i++) { const p = [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]]; W.push(o.w ? o.w(p) : sc.weights(p, M.bi, o.soft ?? cell * 3, o.filter)); }
  if ((o.smooth ?? 3) > 0) W = smoothW(W, A, o.smooth ?? 3);
  if (o.post) W = W.map((w, i) => o.post([v[i * 3], v[i * 3 + 1], v[i * 3 + 2]], w));
  M.use(o.mat); M.X ||= []; M.Y ||= [];
  const base = M.nv, aoR = o.aoR ?? cell * 8, aoK = o.ao ?? 0.8;
  for (let i = 0; i < n; i++) {
    const p = [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]], nn = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]];
    const c = o.paint ? o.paint(p, nn, o.mat.c) || o.mat.c : o.mat.c;
    const ao = aoK ? lerp(1, sc.ao(p, nn, aoR), aoK) : 1;
    const uv = o.uv ? o.uv(p, nn) : [p[0] * 0.7 + p[2], p[1] + p[0] * 0.3];
    const id = M.v(p, uv[0], uv[1], W[i], c, ao, nn);
    if (o.aux) M.X[id] = o.aux(p, nn); if (o.aux2) M.Y[id] = o.aux2(p, nn);
  }
  for (let i = 0; i < t.length; i += 3) { if (o.skip) { const k = t[i] * 3; if (o.skip([v[k], v[k + 1], v[k + 2]])) continue; } M.tri(base + t[i], base + t[i + 1], base + t[i + 2]); }
  return { base, n, v, t, N, W };
}
