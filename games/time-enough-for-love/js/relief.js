// Works out, for every vertex of a model, where its surface ends. Parallax occlusion mapping
// carves the silhouette there, and the same distances round and wear the edges. Pure data.
//
// edge[4]  metres to the outside corner lying toward -u, -v, +u, +v (FAR if none)
// shell[3] curvature of a rounded surface (1/m, 0 when flat), the deepest relief the part can take (m),
//          and what may be done there: 1 the silhouette may be carved, 2 decals may be laid, 3 both
// faces    the larger flat patches, as places to stick decals: { c, n, u, v, hw, hh, at }

export const FAR = 60;
const CREASE = 0.75; // cos of the angle past which an edge counts as a corner
const FLAT = 0.9985;

// parts: [{ pos, nrm, uv, idx, on, wild, still }]. Fills part.edge, part.shell and part.faces for those that are on.
// `wild` parts (bark, rock) are treated as rounded even where their facets are flat shaded.
export function reliefOf(parts, maxArea = Infinity) {
  // weld positions across the whole model
  let total = 0, tris = 0; for (const p of parts) total += p.pos.length / 3;
  let size = 1024; while (size < total * 2) size *= 2;
  const table = new Int32Array(size).fill(-1), Q = new Int32Array(total * 3), W = new Float32Array(total * 3); let NW = 0;
  for (const p of parts) {
    const n = p.pos.length / 3; p.w = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const x = p.pos[i * 3], y = p.pos[i * 3 + 1], z = p.pos[i * 3 + 2], a = Math.round(x * 500), b = Math.round(y * 500), c = Math.round(z * 500);
      let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & (size - 1), id;
      for (;; h = (h + 1) & (size - 1)) {
        id = table[h];
        if (id < 0) { id = table[h] = NW++; Q[id * 3] = a; Q[id * 3 + 1] = b; Q[id * 3 + 2] = c; W[id * 3] = x; W[id * 3 + 1] = y; W[id * 3 + 2] = z; break; }
        if (Q[id * 3] === a && Q[id * 3 + 1] === b && Q[id * 3 + 2] === c) break;
      }
      p.w[i] = id;
    }
    p.t0 = tris; tris += p.idx.length / 3;
  }
  const FN = new Float32Array(tris * 3), FA = new Float32Array(tris), FC = new Float32Array(tris * 3), TV = new Int32Array(tris * 3), TP = new Int32Array(tris);
  const edges = new Map(); // edge -> first triangle side, then linked
  const next = new Int32Array(tris * 3).fill(-1), head = [];
  parts.forEach((p, pi) => {
    const P = p.pos, I = p.idx;
    for (let t = 0; t < I.length / 3; t++) {
      const g = p.t0 + t, a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3; TP[g] = pi;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
      FA[g] = l / 2; if (l > 1e-12) { FN[g * 3] = nx / l; FN[g * 3 + 1] = ny / l; FN[g * 3 + 2] = nz / l; }
      for (let k = 0; k < 3; k++) { FC[g * 3 + k] = (P[a + k] + P[b + k] + P[c + k]) / 3; TV[g * 3 + k] = p.w[I[t * 3 + k]]; }
      if (l <= 1e-12) continue;
      for (let k = 0; k < 3; k++) {
        const i = TV[g * 3 + k], j = TV[g * 3 + (k + 1) % 3]; if (i === j) continue;
        const key = i < j ? i * NW + j : j * NW + i, h = edges.get(key);
        if (h === undefined) edges.set(key, g * 3 + k);
        else { next[g * 3 + k] = next[h]; next[h] = g * 3 + k; }
      }
    }
  });
  const dot = (a, b) => FN[a * 3] * FN[b * 3] + FN[a * 3 + 1] * FN[b * 3 + 1] + FN[a * 3 + 2] * FN[b * 3 + 2];
  // neighbour across each side
  const NB = new Int32Array(tris * 3).fill(-1);
  for (const h of edges.values()) {
    if (next[h] < 0) continue;
    head.length = 0; for (let s = h; s >= 0; s = next[s]) head.push(s);
    for (const s of head) {
      const g = (s / 3) | 0; let best = -1, bd = -2;
      for (const o of head) { const q = (o / 3) | 0; if (q === g) continue; const d = dot(g, q) + (TP[q] === TP[g] ? 0.01 : 0); if (d > bd && d > -0.95) { bd = d; best = o; } }
      NB[s] = best;
    }
  }
  const convex = (g, q) => (FC[q * 3] - FC[g * 3]) * FN[g * 3] + (FC[q * 3 + 1] - FC[g * 3 + 1]) * FN[g * 3 + 1] + (FC[q * 3 + 2] - FC[g * 3 + 2]) * FN[g * 3 + 2] < 0;

  // Smooth normals and curvature over welded positions, so relief does not tear along seams.
  const SN = new Float32Array(NW * 3), CV = new Float32Array(NW), CW = new Float32Array(NW), CM = new Float32Array(NW);
  for (let g = 0; g < tris; g++) for (let k = 0; k < 3; k++) { const v = TV[g * 3 + k] * 3; for (let i = 0; i < 3; i++) SN[v + i] += FN[g * 3 + i] * FA[g]; }
  for (let v = 0; v < NW * 3; v += 3) { const l = Math.hypot(SN[v], SN[v + 1], SN[v + 2]) || 1; SN[v] /= l; SN[v + 1] /= l; SN[v + 2] /= l; }
  for (let g = 0; g < tris; g++) {
    if (!parts[TP[g]].on) continue;
    for (let k = 0; k < 3; k++) {
      const a = TV[g * 3 + k], b = TV[g * 3 + (k + 1) % 3], A = a * 3, B = b * 3;
      const dx = W[B] - W[A], dy = W[B + 1] - W[A + 1], dz = W[B + 2] - W[A + 2], l2 = dx * dx + dy * dy + dz * dz;
      if (l2 < 1e-8) continue;
      const c = ((SN[B] - SN[A]) * dx + (SN[B + 1] - SN[A + 1]) * dy + (SN[B + 2] - SN[A + 2]) * dz) / l2;
      CV[a] += c; CV[b] += c; CW[a]++; CW[b]++;
      if (c > CM[a]) CM[a] = c; if (c > CM[b]) CM[b] = c;
    }
  }
  // a column bends one way only, so lean on the sharper bend; hollows count for nothing
  for (let v = 0; v < NW; v++) CV[v] = CW[v] && CV[v] > 0 ? Math.min(40, Math.max(CV[v] / CW[v], Math.min(CM[v], CV[v] / CW[v] * 3.2))) : 0;
  for (let it = 0; it < 2; it++) {
    const S = new Float32Array(NW), C = new Float32Array(NW);
    for (let g = 0; g < tris; g++) { const a = TV[g * 3], b = TV[g * 3 + 1], c = TV[g * 3 + 2], m = (CV[a] + CV[b] + CV[c]) / 3; S[a] += m; S[b] += m; S[c] += m; C[a]++; C[b]++; C[c]++; }
    for (let v = 0; v < NW; v++) if (C[v]) CV[v] = S[v] / C[v];
  }

  parts.forEach((p, pi) => {
    if (!p.on) return;
    const n = p.pos.length / 3, T = p.idx.length / 3, I = p.idx, U = p.uv, P = p.pos, N = p.nrm;
    const edge = p.edge = new Float32Array(n * 4).fill(FAR), shell = p.shell = new Float32Array(n * 3), faces = p.faces = [];
    const flat = new Uint8Array(T);
    for (let t = 0; t < T; t++) {
      const g = p.t0 + t; let f = FA[g] > 1e-10 && !p.wild ? 1 : 0;
      for (let k = 0; k < 3 && f; k++) { const v = I[t * 3 + k] * 3; if (N[v] * FN[g * 3] + N[v + 1] * FN[g * 3 + 1] + N[v + 2] * FN[g * 3 + 2] < 0.995) f = 0; }
      flat[t] = f;
    }
    const uvSame = (s, o) => {
      const t = ((s / 3) | 0) - p.t0, k = s % 3, t2 = ((o / 3) | 0) - p.t0, k2 = o % 3;
      const a = I[t * 3 + k], b = I[t * 3 + (k + 1) % 3]; let c = I[t2 * 3 + k2], d = I[t2 * 3 + (k2 + 1) % 3];
      if (p.w[a] !== p.w[c]) [c, d] = [d, c];
      return Math.abs(U[a * 2] - U[c * 2]) + Math.abs(U[a * 2 + 1] - U[c * 2 + 1]) + Math.abs(U[b * 2] - U[d * 2]) + Math.abs(U[b * 2 + 1] - U[d * 2 + 1]) < 0.02;
    };
    // how far the solid runs back behind this plane, walking over the faces round the corner
    const reach = (g, o) => {
      let q = (o / 3) | 0, m = 0;
      const below = v => -((W[v * 3] - FC[g * 3]) * FN[g * 3] + (W[v * 3 + 1] - FC[g * 3 + 1]) * FN[g * 3 + 1] + (W[v * 3 + 2] - FC[g * 3 + 2]) * FN[g * 3 + 2]);
      for (let hop = 0; hop < 6 && m < 0.5; hop++) {
        for (let k = 0; k < 3; k++) m = Math.max(m, below(TV[q * 3 + k]));
        let go = -1, deep = m;
        for (let k = 0; k < 3; k++) {
          const s = NB[q * 3 + k]; if (s < 0) continue;
          const r = (s / 3) | 0; if (dot(g, r) < -0.5) continue;
          for (let j = 0; j < 3; j++) { const d = below(TV[r * 3 + j]); if (d > deep + 1e-4) { deep = d; go = r; } }
        }
        if (go < 0) break; q = go;
      }
      return m;
    };

    // ---- flat patches
    const seen = new Int32Array(T).fill(-1), list = [];
    for (let t0 = 0; t0 < T; t0++) {
      if (!flat[t0] || seen[t0] >= 0) continue;
      list.length = 0; list.push(t0); seen[t0] = t0;
      let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9, area = 0, uvArea = 0;
      for (let i = 0; i < list.length; i++) {
        const t = list[i], g = p.t0 + t; area += FA[g];
        const a = I[t * 3] * 2, b = I[t * 3 + 1] * 2, c = I[t * 3 + 2] * 2;
        uvArea += Math.abs((U[b] - U[a]) * (U[c + 1] - U[a + 1]) - (U[c] - U[a]) * (U[b + 1] - U[a + 1])) / 2;
        for (let k = 0; k < 3; k++) {
          const v = I[t * 3 + k] * 2; u0 = Math.min(u0, U[v]); u1 = Math.max(u1, U[v]); v0 = Math.min(v0, U[v + 1]); v1 = Math.max(v1, U[v + 1]);
          const o = NB[g * 3 + k]; if (o < 0) continue;
          const q = (o / 3) | 0, t2 = q - p.t0;
          if (TP[q] === pi && seen[t2] < 0 && flat[t2] && dot(p.t0 + t0, q) > FLAT && uvSame(g * 3 + k, o)) { seen[t2] = t0; list.push(t2); }
        }
      }
      if (uvArea < 1e-9) continue;
      const perM = Math.sqrt(uvArea / area), wu = u1 - u0, wv = v1 - v0;
      let cap = Math.min(wu, wv) / perM * 0.2;
      const good = [0, 0, 0, 0], bad = [0, 0, 0, 0], tol = Math.max(0.004 * perM, 0.01);
      let thick = 0;
      for (const t of list) for (let k = 0; k < 3; k++) {
        const g = p.t0 + t, o = NB[g * 3 + k], q = o < 0 ? -1 : (o / 3) | 0;
        if (q >= 0 && TP[q] === pi && seen[q - p.t0] === t0) continue;
        const a = I[t * 3 + k] * 2, b = I[t * 3 + (k + 1) % 3] * 2;
        const du = Math.abs(U[a] - U[b]), dv = Math.abs(U[a + 1] - U[b + 1]);
        const side = du < tol && Math.abs(U[a] - u0) < tol ? 0 : dv < tol && Math.abs(U[a + 1] - v0) < tol ? 1 : du < tol && Math.abs(U[a] - u1) < tol ? 2 : dv < tol && Math.abs(U[a + 1] - v1) < tol ? 3 : -1;
        const corner = q >= 0 && dot(g, q) < CREASE && convex(g, q);
        if (corner && thick < 0.5) thick = Math.max(thick, reach(g, o));
        if (side >= 0) (corner ? good : bad)[side] += du + dv;
      }
      if (thick > 0) cap = Math.min(cap, Math.max(thick, 0.01) * 0.4);
      const len = [wv, wu, wv, wu], cut = good.map((l, s) => l > len[s] * 0.6 && bad[s] < len[s] * 0.1), m = 1 / perM;
      const big = Math.min(wu, wv) * m > 0.9, mode = (area < maxArea ? 1 : 0) + (big && p.still !== false ? 2 : 0);
      for (const t of list) for (let k = 0; k < 3; k++) {
        const v = I[t * 3 + k], u = U[v * 2], w = U[v * 2 + 1];
        if (cut[0]) edge[v * 4] = (u - u0) * m; if (cut[1]) edge[v * 4 + 1] = (w - v0) * m; if (cut[2]) edge[v * 4 + 2] = (u1 - u) * m; if (cut[3]) edge[v * 4 + 3] = (v1 - w) * m;
        shell[v * 3] = 0; shell[v * 3 + 1] = cap; shell[v * 3 + 2] = mode;
      }
      if (big && area > uvArea / perM / perM * 0.98 && area > wu * wv * m * m * 0.9) {
        // map the patch back from texture space to find its middle and axes
        let t = list[0]; for (const q of list) if (FA[p.t0 + q] > FA[p.t0 + t]) t = q;
        const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
        const du1 = U[b * 2] - U[a * 2], dv1 = U[b * 2 + 1] - U[a * 2 + 1], du2 = U[c * 2] - U[a * 2], dv2 = U[c * 2 + 1] - U[a * 2 + 1], det = du1 * dv2 - du2 * dv1;
        if (Math.abs(det) > 1e-9) {
          const au = [0, 0, 0], av = [0, 0, 0], mid = [0, 0, 0], g = (p.t0 + t) * 3;
          for (let i = 0; i < 3; i++) {
            const e1 = P[b * 3 + i] - P[a * 3 + i], e2 = P[c * 3 + i] - P[a * 3 + i];
            au[i] = (e1 * dv2 - e2 * dv1) / det; av[i] = (e2 * du1 - e1 * du2) / det;
            mid[i] = P[a * 3 + i] + au[i] * ((u0 + u1) / 2 - U[a * 2]) + av[i] * ((v0 + v1) / 2 - U[a * 2 + 1]);
          }
          const lu = Math.hypot(...au), lv = Math.hypot(...av);
          faces.push({ c: mid, n: [FN[g], FN[g + 1], FN[g + 2]], u: au.map(x => x / lu), v: av.map(x => x / lv), hw: wu * lu / 2, hh: wv * lv / 2, at: a });
        }
      }
    }

    // ---- rounded surfaces
    for (let t = 0; t < T; t++) {
      if (flat[t]) continue;
      for (let k = 0; k < 3; k++) {
        const v = I[t * 3 + k], c = CV[p.w[v]];
        shell[v * 3] = Math.max(c, 0.06); shell[v * 3 + 1] = Math.min(0.5, 0.12 / Math.max(c, 0.2)); shell[v * 3 + 2] = 1;
      }
    }
  });
  for (const p of parts) delete p.w;
  return parts;
}
