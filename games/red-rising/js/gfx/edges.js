// Finds the convex outer edges of every flat face in a mesh. Each vertex gets its
// distance, in texture space, to the four sides of the face it belongs to; sides that
// are not outer edges are pushed far away. Distances carry an offset so that a mesh
// without this data reads as having no edges. The surface shader uses it to clip
// relief at silhouettes, round off hard corners and wear the edges.
export const FAR = 1e4, BIAS = 100;

export function faceEdges(pos, nrm, uv, idx) {
  const nv = pos.length / 3, nt = idx.length / 3, out = new Float32Array(nv * 4);
  out.fill(FAR);
  // weld by position to learn what lies across each edge
  const weld = new Int32Array(nv), ids = new Map(), Q = Int32Array.from(pos, v => Math.round(v * 500));
  for (let i = 0; i < nv; i++) {
    const x = Q[i * 3], y = Q[i * 3 + 1], z = Q[i * 3 + 2];
    let k = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791), w;
    while ((w = ids.get(k)) !== undefined && (Q[w * 3] !== x || Q[w * 3 + 1] !== y || Q[w * 3 + 2] !== z)) k = (k + 1) | 0;
    if (w === undefined) ids.set(k, w = i);
    weld[i] = w;
  }
  const par = Int32Array.from({ length: nv }, (_, i) => i);
  const find = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  const fn = new Float32Array(nt * 3), edges = new Map(), key = (a, b) => (a < b ? a * 4194304 + b : b * 4194304 + a);
  for (let t = 0; t < nt; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
    const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2];
    const vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1;
    fn[t * 3] = x / l; fn[t * 3 + 1] = y / l; fn[t * 3 + 2] = z / l;
    par[find(b)] = find(a); par[find(c)] = find(a);
    for (let e = 0; e < 3; e++) {
      const k = key(weld[idx[t * 3 + e]], weld[idx[t * 3 + (e + 1) % 3]]), o = edges.get(k);
      if (o === undefined) edges.set(k, t); else if (typeof o === 'number') edges.set(k, [o, t]); else o.push(t);
    }
  }
  const isl = new Map();
  for (let t = 0; t < nt; t++) {
    const r = find(idx[t * 3]); let s = isl.get(r);
    if (!s) isl.set(r, s = { t, u0: 1e9, v0: 1e9, u1: -1e9, v1: -1e9, flat: true, area: 0, side: [0, 0, 0, 0], tris: [] });
    const o = s.t * 3;
    if (fn[o] * fn[t * 3] + fn[o + 1] * fn[t * 3 + 1] + fn[o + 2] * fn[t * 3 + 2] < 0.98) s.flat = false;
    s.tris.push(t);
    const a = idx[t * 3] * 2, b = idx[t * 3 + 1] * 2, c = idx[t * 3 + 2] * 2;
    s.area += Math.abs((uv[b] - uv[a]) * (uv[c + 1] - uv[a + 1]) - (uv[c] - uv[a]) * (uv[b + 1] - uv[a + 1])) / 2;
    for (const q of [a, b, c]) { s.u0 = Math.min(s.u0, uv[q]); s.v0 = Math.min(s.v0, uv[q + 1]); s.u1 = Math.max(s.u1, uv[q]); s.v1 = Math.max(s.v1, uv[q + 1]); }
  }
  for (const s of isl.values()) {
    const W = s.u1 - s.u0, H = s.v1 - s.v0;
    if (!s.flat || W < 1e-3 || H < 1e-3 || s.area < W * H * 0.8) continue;
    const eps = 0.01;
    for (const t of s.tris) for (let e = 0; e < 3; e++) {
      const a = idx[t * 3 + e], b = idx[t * 3 + (e + 1) % 3], o = edges.get(key(weld[a], weld[b]));
      if (!Array.isArray(o)) continue;
      const n = o.find(q => q !== t && find(idx[q * 3]) !== find(a)); if (n === undefined) continue;
      const d = fn[t * 3] * fn[n * 3] + fn[t * 3 + 1] * fn[n * 3 + 1] + fn[t * 3 + 2] * fn[n * 3 + 2];
      if (d > 0.9) continue;
      // convex when the far corner of the neighbour lies behind this face
      let far = 0;
      for (let k = 0; k < 3; k++) { const q = idx[n * 3 + k] * 3; const h = (pos[q] - pos[a * 3]) * fn[t * 3] + (pos[q + 1] - pos[a * 3 + 1]) * fn[t * 3 + 1] + (pos[q + 2] - pos[a * 3 + 2]) * fn[t * 3 + 2]; if (Math.abs(h) > Math.abs(far)) far = h; }
      if (far > -1e-4) continue;
      // the foot of a wall stands on the ground and is no silhouette
      if (Math.abs(fn[t * 3 + 1]) < 0.5 && Math.max(pos[a * 3 + 1], pos[b * 3 + 1]) < 0.06) continue;
      const au = uv[a * 2], av = uv[a * 2 + 1], bu = uv[b * 2], bv = uv[b * 2 + 1];
      if (Math.abs(au - s.u0) < eps && Math.abs(bu - s.u0) < eps) s.side[0] += Math.abs(av - bv);
      if (Math.abs(av - s.v0) < eps && Math.abs(bv - s.v0) < eps) s.side[1] += Math.abs(au - bu);
      if (Math.abs(au - s.u1) < eps && Math.abs(bu - s.u1) < eps) s.side[2] += Math.abs(av - bv);
      if (Math.abs(av - s.v1) < eps && Math.abs(bv - s.v1) < eps) s.side[3] += Math.abs(au - bu);
    }
    const R = [s.side[0] > H * 0.7, s.side[1] > W * 0.7, s.side[2] > H * 0.7, s.side[3] > W * 0.7];
    for (const t of s.tris) for (let e = 0; e < 3; e++) {
      const i = idx[t * 3 + e], u = uv[i * 2], v = uv[i * 2 + 1];
      if (R[0]) out[i * 4] = u - s.u0 + BIAS; if (R[1]) out[i * 4 + 1] = v - s.v0 + BIAS;
      if (R[2]) out[i * 4 + 2] = s.u1 - u + BIAS; if (R[3]) out[i * 4 + 3] = s.v1 - v + BIAS;
    }
  }
  return out;
}
