// Works out, for each vertex of a surface, where that surface ends, so parallax
// occlusion mapping can cut a true silhouette.
//   E: distance in texture units to the edge of the face on each side (-u, -v, +u, +v).
//      A sharp outward corner is stored as is, one already rounded off by a bevel is offset by ROUND,
//      and any other edge by SOFT.
//   K: curvature along u and v (per texture unit, positive when bulging) and a cap on relief depth
// Pure arithmetic, so it can be tested without a renderer.

export const OPEN = 1e4, SOFT = 1000, ROUND = 500;
export const offsetOf = d => (d >= SOFT - 1 ? SOFT : d >= ROUND - 1 ? ROUND : 0);

// hidden(x, y, z): optional test for corners buried in other geometry, such as the joins of a room's walls.
export function edges(P, N, T, I, depth, hidden) {
  const nv = P.length / 3, nt = I.length / 3;
  const E = new Float32Array(nv * 4).fill(OPEN), K = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) K[i * 3 + 2] = 1;

  // weld split vertices
  const weld = new Int32Array(nv), seen = new Map();
  for (let i = 0; i < nv; i++) {
    const k = `${Math.round(P[i * 3] * 500)},${Math.round(P[i * 3 + 1] * 500)},${Math.round(P[i * 3 + 2] * 500)}`;
    let w = seen.get(k); if (w === undefined) { w = seen.size; seen.set(k, w); } weld[i] = w;
  }
  const nw = seen.size;
  // face normals, doubled areas, and the texture frame of each face
  const FN = new Float32Array(nt * 3), FA = new Float32Array(nt), FT = new Float32Array(nt * 6), FS = new Float32Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    const e1 = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]], e2 = [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]];
    const x = e1[1] * e2[2] - e1[2] * e2[1], y = e1[2] * e2[0] - e1[0] * e2[2], z = e1[0] * e2[1] - e1[1] * e2[0], l = Math.hypot(x, y, z);
    FA[t] = l; if (l < 1e-10) continue;
    FN[t * 3] = x / l; FN[t * 3 + 1] = y / l; FN[t * 3 + 2] = z / l;
    const u1 = T[b * 2] - T[a * 2], v1 = T[b * 2 + 1] - T[a * 2 + 1], u2 = T[c * 2] - T[a * 2], v2 = T[c * 2 + 1] - T[a * 2 + 1], det = u1 * v2 - u2 * v1;
    if (Math.abs(det) < 1e-9) continue;
    for (let k = 0; k < 3; k++) { FT[t * 6 + k] = (e1[k] * v2 - e2[k] * v1) / det; FT[t * 6 + 3 + k] = (e2[k] * u1 - e1[k] * u2) / det; }
    FS[t] = Math.sqrt(l / Math.abs(det)); // metres per texture unit
  }

  // islands of shared vertices
  const up = Int32Array.from({ length: nv }, (_, i) => i);
  const find = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  for (let t = 0; t < nt; t++) { const a = find(I[t * 3]); up[find(I[t * 3 + 1])] = a; up[find(I[t * 3 + 2])] = a; }

  const key = (a, b) => (a < b ? a * 4194304 + b : b * 4194304 + a);
  const byWeld = new Map(), byIndex = new Map();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = I[t * 3 + k], b = I[t * 3 + (k + 1) % 3];
    const ki = key(a, b); byIndex.set(ki, (byIndex.get(ki) || 0) + 1);
    const kw = key(weld[a], weld[b]), l = byWeld.get(kw);
    if (l) l.push(t * 3 + k); else byWeld.set(kw, [t * 3 + k]);
  }

  const isl = new Map();
  const get = r => { let o = isl.get(r); if (!o) isl.set(r, o = { u0: 1e9, v0: 1e9, u1: -1e9, v1: -1e9, tris: [], s: 0, area: 0, bent: false }); return o; };
  for (let t = 0; t < nt; t++) {
    const o = get(find(I[t * 3])); o.tris.push(t); o.s += FS[t] * FA[t]; o.area += FS[t] ? FA[t] : 0;
    for (let k = 0; k < 3; k++) {
      const i = I[t * 3 + k], u = T[i * 2], v = T[i * 2 + 1];
      if (u < o.u0) o.u0 = u; if (u > o.u1) o.u1 = u; if (v < o.v0) o.v0 = v; if (v > o.v1) o.v1 = v;
      if (N[i * 3] * FN[t * 3] + N[i * 3 + 1] * FN[t * 3 + 1] + N[i * 3 + 2] * FN[t * 3 + 2] < 0.995) o.bent = true;
    }
    const f = o.tris[0];
    if (!o.bent && FN[f * 3] * FN[t * 3] + FN[f * 3 + 1] * FN[t * 3 + 1] + FN[f * 3 + 2] * FN[t * 3 + 2] < 0.99) o.bent = true;
  }

  // curvature per welded vertex, gathered along each face's own texture axes
  const acc = new Float32Array(nw * 4);
  const across = (t, k) => {
    const a = I[t * 3 + k], b = I[t * 3 + (k + 1) % 3], l = byWeld.get(key(weld[a], weld[b]));
    if (!l || l.length !== 2) return -1;
    return (l[0] / 3 | 0) === t ? l[1] : l[0];
  };
  const below = (t, i) => { const a = I[t * 3]; return -((P[i * 3] - P[a * 3]) * FN[t * 3] + (P[i * 3 + 1] - P[a * 3 + 1]) * FN[t * 3 + 1] + (P[i * 3 + 2] - P[a * 3 + 2]) * FN[t * 3 + 2]); };

  const facingOf = (t, n) => FN[t * 3] * FN[n * 3] + FN[t * 3 + 1] * FN[n * 3 + 1] + FN[t * 3 + 2] * FN[n * 3 + 2];
  // Follow a narrow chamfer from face t across half-edge x to the face it leads to.
  const through = (t, x) => {
    for (let step = 0; step < 8; step++) {
      const n = x / 3 | 0, k0 = x % 3;
      let best = -1, bd = -1;
      for (let k = 1; k < 3; k++) {
        const kk = (k0 + k) % 3, d = (below(t, I[n * 3 + kk]) + below(t, I[n * 3 + (kk + 1) % 3])) / 2;
        if (d > bd) { bd = d; best = kk; }
      }
      if (bd > 0.12) return -1;
      x = across(n, best); if (x < 0) return -1;
      const f = facingOf(t, x / 3 | 0);
      if (f < 0.5) return f > -0.5 ? x : -1;
    }
    return -1;
  };

  for (const o of isl.values()) {
    const s = o.area ? o.s / o.area : 0;
    if (!s) { for (const t of o.tris) for (let k = 0; k < 3; k++) K[I[t * 3 + k] * 3 + 2] = 0; continue; }
    const W = o.u1 - o.u0, H = o.v1 - o.v0;
    let cap = Math.min(1, Math.min(W, H) * 0.25 / depth);
    o.flat = !o.bent && W < 200 && H < 200;
    const clip = [0, 0, 0, 0];
    if (!o.bent) {
      const good = [0, 0, 0, 0], round = [0, 0, 0, 0], all = [0, 0, 0, 0], eps = Math.max(0.006, Math.max(W, H) * 0.01);
      let thick = 1e9;
      for (const t of o.tris) for (let k = 0; k < 3; k++) {
        const a = I[t * 3 + k], b = I[t * 3 + (k + 1) % 3];
        if (byIndex.get(key(a, b)) > 1) continue;
        const au = T[a * 2], av = T[a * 2 + 1], bu = T[b * 2], bv = T[b * 2 + 1], len = Math.hypot(au - bu, av - bv);
        const on = [Math.abs(au - o.u0) < eps && Math.abs(bu - o.u0) < eps, Math.abs(av - o.v0) < eps && Math.abs(bv - o.v0) < eps, Math.abs(au - o.u1) < eps && Math.abs(bu - o.u1) < eps, Math.abs(av - o.v1) < eps && Math.abs(bv - o.v1) < eps];
        const side = on.indexOf(true); if (side < 0) continue;
        all[side] += len;
        let x = across(t, k); if (x < 0) continue;
        let n = x / 3 | 0, far = I[n * 3 + (x + 2) % 3], d = below(t, far);
        const facing = facingOf(t, n);
        if (d <= 1e-4 || facing > 0.97) continue;
        let bev = false;
        if (facing >= 0.5) {
          const y = through(t, x);
          if (y >= 0) { x = y; n = x / 3 | 0; far = I[n * 3 + (x + 2) % 3]; d = below(t, far); bev = true; }
          else if (facing > 0.8) continue;
        }
        // how deep the solid runs behind this face
        let deep = d; const nb = isl.get(find(I[n * 3]));
        if (nb && nb.tris.length < 400) for (const q of nb.tris) for (let j = 0; j < 3; j++) deep = Math.max(deep, below(t, I[q * 3 + j]));
        thick = Math.min(thick, deep);
        if (hidden && hidden((P[a * 3] + P[b * 3]) / 2, (P[a * 3 + 1] + P[b * 3 + 1]) / 2, (P[a * 3 + 2] + P[b * 3 + 2]) / 2)) continue;
        if (facing < 0.5) good[side] += len; else if (bev) round[side] += len;
      }
      for (let i = 0; i < 4; i++) clip[i] = !all[i] ? 0 : good[i] > all[i] * 0.9 ? 1 : good[i] + round[i] > all[i] * 0.9 ? 2 : 0;
      if (thick < 1e9) cap = Math.min(cap, thick * 0.3 / (depth * s));
    } else {
      for (const t of o.tris) {
        if (!FS[t]) continue;
        const tu = Math.hypot(FT[t * 6], FT[t * 6 + 1], FT[t * 6 + 2]) || 1, tv = Math.hypot(FT[t * 6 + 3], FT[t * 6 + 4], FT[t * 6 + 5]) || 1;
        for (let k = 0; k < 3; k++) {
          const a = I[t * 3 + k], b = I[t * 3 + (k + 1) % 3];
          const dx = P[b * 3] - P[a * 3], dy = P[b * 3 + 1] - P[a * 3 + 1], dz = P[b * 3 + 2] - P[a * 3 + 2], l2 = dx * dx + dy * dy + dz * dz;
          if (l2 < 1e-10) continue;
          const c = ((N[b * 3] - N[a * 3]) * dx + (N[b * 3 + 1] - N[a * 3 + 1]) * dy + (N[b * 3 + 2] - N[a * 3 + 2]) * dz) / l2 * s;
          const cu = ((dx * FT[t * 6] + dy * FT[t * 6 + 1] + dz * FT[t * 6 + 2]) / tu) ** 2 / l2, cv = ((dx * FT[t * 6 + 3] + dy * FT[t * 6 + 4] + dz * FT[t * 6 + 5]) / tv) ** 2 / l2;
          for (const w of [weld[a], weld[b]]) { acc[w * 4] += c * cu * cu; acc[w * 4 + 1] += cu * cu; acc[w * 4 + 2] += c * cv * cv; acc[w * 4 + 3] += cv * cv; }
        }
      }
      cap = 1;
    }
    o.clip = clip; o.cap = Math.max(0, cap);
  }
  for (const o of isl.values()) {
    if (!o.clip) continue;
    for (const t of o.tris) for (let k = 0; k < 3; k++) {
      const i = I[t * 3 + k], u = T[i * 2], v = T[i * 2 + 1];
      if (o.bent) {
        const w = weld[i] * 4, ku = acc[w + 1] > 1e-3 ? acc[w] / acc[w + 1] : 0, kv = acc[w + 3] > 1e-3 ? acc[w + 2] / acc[w + 3] : 0;
        K[i * 3] = Math.max(0, Math.min(20, ku)); K[i * 3 + 1] = Math.max(0, Math.min(20, kv));
        K[i * 3 + 2] = Math.min(1, 0.3 / (Math.max(ku, kv, 1e-3) * depth));
      } else {
        if (o.flat) {
          const off = j => (o.clip[j] === 1 ? 0 : o.clip[j] === 2 ? ROUND : SOFT);
          E[i * 4] = u - o.u0 + off(0); E[i * 4 + 1] = v - o.v0 + off(1); E[i * 4 + 2] = o.u1 - u + off(2); E[i * 4 + 3] = o.v1 - v + off(3);
        }
        K[i * 3 + 2] = o.cap;
      }
    }
  }
  return { E, K };
}
