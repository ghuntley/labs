// Reads the form of a mesh so the surface shader can carve silhouettes and wear edges.
// Per vertex it yields:
//   gEdge (vec4): distance in UV units to the -u, -v, +u, +v outer (convex) sides of a flat face, offset by BIAS;
//                 negative where a chamfer softens the side (wear only, no clipping).
//   gForm (vec2): x convex curvature (1/m) of smooth regions, y exposure of narrow chamfers 0..1.
export const BIAS = 64, FAR = 4096;

export function analyse(pos, nrm, uv, idx) {
  const nv = pos.length / 3, nt = (idx.length / 3) | 0;
  const edge = new Float32Array(nv * 4).fill(FAR), form = new Float32Array(nv * 2);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv * 3; i++) { const k = i % 3; if (pos[i] < lo[k]) lo[k] = pos[i]; if (pos[i] > hi[k]) hi[k] = pos[i]; }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-3), q = Math.min(2000, 100000 / size);

  // weld
  const id = new Int32Array(nv), map = new Map(); let nw = 0;
  for (let i = 0; i < nv; i++) {
    const x = Math.round((pos[i * 3] - lo[0]) * q), y = Math.round((pos[i * 3 + 1] - lo[1]) * q), z = Math.round((pos[i * 3 + 2] - lo[2]) * q);
    const key = (x * 131072 + y) * 131072 + z;
    let j = map.get(key); if (j === undefined) map.set(key, j = nw++); id[i] = j;
  }
  return finish(pos, nrm, uv, idx, nv, nt, id, nw, size, lo, edge, form);
}

function finish(pos, nrm, uv, idx, nv, nt, id, nw, size, lo, edge, form) {
  const fn = new Float32Array(nt * 3), width = new Float32Array(nt);
  const par = Int32Array.from({ length: nv }, (_, i) => i);
  const find = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  const half = new Map(), nb = new Int32Array(nt * 3).fill(-1);
  const csum = new Float32Array(nw), ccnt = new Float32Array(nw), nsum = new Float32Array(nw * 3), ncnt = new Float32Array(nw);
  for (let i = 0; i < nv; i++) { const j = id[i]; ncnt[j]++; nsum[j * 3] += nrm[i * 3]; nsum[j * 3 + 1] += nrm[i * 3 + 1]; nsum[j * 3 + 2] += nrm[i * 3 + 2]; }
  const M = nw + 1;
  for (let t = 0; t < nt; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
    const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2];
    const vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
    par[find(b)] = find(a); par[find(c)] = find(a);
    if (l < 1e-12) continue;
    fn[t * 3] = x / l; fn[t * 3 + 1] = y / l; fn[t * 3 + 2] = z / l;
    let longest = 0;
    for (let e = 0; e < 3; e++) {
      const i = idx[t * 3 + e], j = idx[t * 3 + (e + 1) % 3];
      const ex = pos[j * 3] - pos[i * 3], ey = pos[j * 3 + 1] - pos[i * 3 + 1], ez = pos[j * 3 + 2] - pos[i * 3 + 2], l2 = ex * ex + ey * ey + ez * ez;
      longest = Math.max(longest, l2);
      if (l2 > 1e-12) {
        const k = ((nrm[j * 3] - nrm[i * 3]) * ex + (nrm[j * 3 + 1] - nrm[i * 3 + 1]) * ey + (nrm[j * 3 + 2] - nrm[i * 3 + 2]) * ez) / l2;
        csum[id[i]] += k; ccnt[id[i]]++; csum[id[j]] += k; ccnt[id[j]]++;
      }
      const p = id[i], r = id[j], key = p < r ? p * M + r : r * M + p, o = half.get(key);
      if (o === undefined) half.set(key, t * 3 + e); else if (o >= 0) { nb[t * 3 + e] = (o / 3) | 0; nb[o] = t; half.set(key, -1); }
    }
    width[t] = l / Math.sqrt(longest);
  }
  const convex = (t, e, o) => {
    // how far the neighbour's far corner lies behind this triangle's plane
    const a = idx[t * 3 + e] * 3; let far = 0;
    for (let k = 0; k < 3; k++) { const v = idx[o * 3 + k] * 3, h = (pos[v] - pos[a]) * fn[t * 3] + (pos[v + 1] - pos[a + 1]) * fn[t * 3 + 1] + (pos[v + 2] - pos[a + 2]) * fn[t * 3 + 2]; if (Math.abs(h) > Math.abs(far)) far = h; }
    return far < -1e-5 * Math.max(1, size);
  };
  const dotn = (t, o) => fn[t * 3] * fn[o * 3] + fn[t * 3 + 1] * fn[o * 3 + 1] + fn[t * 3 + 2] * fn[o * 3 + 2];

  // flat islands bounded by convex creases
  let any = false;
  if (uv) {
    const isl = new Map();
    for (let t = 0; t < nt; t++) {
      if (!width[t]) continue;
      const r = find(idx[t * 3]); let s = isl.get(r);
      if (!s) isl.set(r, s = { t, u0: 1e9, v0: 1e9, u1: -1e9, v1: -1e9, flat: true, area: 0, side: [0, 0, 0, 0], soft: [0, 0, 0, 0], tris: [] });
      if (dotn(s.t, t) < 0.985) s.flat = false;
      s.tris.push(t);
      const a = idx[t * 3] * 2, b = idx[t * 3 + 1] * 2, c = idx[t * 3 + 2] * 2;
      s.area += Math.abs((uv[b] - uv[a]) * (uv[c + 1] - uv[a + 1]) - (uv[c] - uv[a]) * (uv[b + 1] - uv[a + 1])) / 2;
      for (const k of [a, b, c]) { s.u0 = Math.min(s.u0, uv[k]); s.v0 = Math.min(s.v0, uv[k + 1]); s.u1 = Math.max(s.u1, uv[k]); s.v1 = Math.max(s.v1, uv[k + 1]); }
    }
    for (const s of isl.values()) {
      const W = s.u1 - s.u0, H = s.v1 - s.v0;
      if (!s.flat || W < 1e-4 || H < 1e-4 || s.area < W * H * 0.85) continue;
      const eu = W * 0.01, ev = H * 0.01, r = find(idx[s.t * 3]);
      for (const t of s.tris) for (let e = 0; e < 3; e++) {
        const o = nb[t * 3 + e]; if (o < 0 || find(idx[o * 3]) === r || dotn(t, o) > 0.94 || !convex(t, e, o)) continue;
        const a = idx[t * 3 + e], b = idx[t * 3 + (e + 1) % 3];
        if (Math.abs(fn[t * 3 + 1]) < 0.5 && Math.max(pos[a * 3 + 1], pos[b * 3 + 1]) - lo[1] < 0.03 && size > 1.5) continue; // stands on the ground
        const au = uv[a * 2], av = uv[a * 2 + 1], bu = uv[b * 2], bv = uv[b * 2 + 1];
        const soft = dotn(t, o) > 0.5 ? 1 : 0, mark = (k, l) => { s.side[k] += l; s.soft[k] += l * soft; };
        if (Math.abs(au - s.u0) < eu && Math.abs(bu - s.u0) < eu) mark(0, Math.abs(av - bv));
        if (Math.abs(av - s.v0) < ev && Math.abs(bv - s.v0) < ev) mark(1, Math.abs(au - bu));
        if (Math.abs(au - s.u1) < eu && Math.abs(bu - s.u1) < eu) mark(2, Math.abs(av - bv));
        if (Math.abs(av - s.v1) < ev && Math.abs(bv - s.v1) < ev) mark(3, Math.abs(au - bu));
      }
      const R = [s.side[0] > H * 0.7, s.side[1] > W * 0.7, s.side[2] > H * 0.7, s.side[3] > W * 0.7];
      if (!R.some(Boolean)) continue;
      any = true;
      for (const t of s.tris) for (let e = 0; e < 3; e++) {
        const i = idx[t * 3 + e], u = uv[i * 2], v = uv[i * 2 + 1];
        const d = [u - s.u0, v - s.v0, s.u1 - u, s.v1 - v];
        for (let k = 0; k < 4; k++) if (R[k]) edge[i * 4 + k] = (Math.min(d[k], 1000) + BIAS) * (s.soft[k] > s.side[k] * 0.5 ? -1 : 1);
      }
    }
  }

  // exposure of chamfers: narrow facets on convex creases between wide faces
  const narrow = Math.min(0.06, Math.max(0.003, size * 0.02)), expo = new Float32Array(nv).fill(-1);
  const fall = x => 1 - Math.min(1, Math.max(0, x));
  for (let t = 0; t < nt; t++) {
    if (!width[t]) continue;
    let v = 0; const thin = fall((width[t] - narrow) / narrow);
    if (thin > 0) {
      let cvx = 0, cc = 0, beside = 0;
      for (let e = 0; e < 3; e++) { const o = nb[t * 3 + e]; if (o < 0 || dotn(t, o) > 0.97) continue; if (convex(t, e, o)) cvx++; else cc++; beside = Math.max(beside, width[o]); }
      if (cvx > cc) v = thin * (1 - fall((beside / width[t] - 1.5) / 2));
    }
    for (let e = 0; e < 3; e++) { const i = idx[t * 3 + e]; expo[i] = expo[i] < 0 ? v : Math.min(expo[i], v); }
  }
  for (let i = 0; i < nv; i++) {
    const j = id[i], k = ccnt[j] ? csum[j] / ccnt[j] : 0;
    const spread = 1 - Math.hypot(nsum[j * 3], nsum[j * 3 + 1], nsum[j * 3 + 2]) / ncnt[j];
    form[i * 2] = spread < 0.02 && k > 0.05 ? Math.min(k, 200) : 0;
    form[i * 2 + 1] = Math.max(expo[i], 0, spread < 0.02 ? Math.min(0.7, Math.max(0, (k - 25) / 60)) : 0);
    if (form[i * 2] || form[i * 2 + 1]) any = true;
  }
  return { edge, form, any };
}
