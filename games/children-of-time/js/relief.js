// Reads the shape of a mesh so its materials can carve relief into it.
// Curved parts get principal curvatures, which bend the view ray for silhouette clipping.
// Flat rectangular panels get the distances to their convex edges, for edge wear, bevel shading and edge clipping.
// Pure arithmetic on typed arrays, so it runs in tests as well as in the browser.

export const CURVED = 0, PANEL = 1, CHAMFER = 2;

// How far a view ray sinks below a surface of curvature k (1/radius) before it leaves again.
// c is the cosine between the surface normal and the direction to the eye.
export function sinkDepth(c, k) {
  if (k <= 1e-6) return Infinity;
  const s = Math.sqrt(Math.max(0, 1 - c * c));
  return (1 - s) / k;
}
// Relief depth in world units: a share of one texture tile, held within limits and within a share of the radius.
export function reliefDepth(tile, { depth = 0.03, max = 1, bend = 0.12 } = {}, k = 0) {
  let d = Math.min(tile * depth, max);
  if (k > 1e-6) d = Math.min(d, bend / k);
  return d;
}

function weld(P, n, eps, lo) {
  const id = new Int32Array(n), map = new Map(); let m = 0;
  for (let i = 0; i < n; i++) {
    const x = Math.round((P[i * 3] - lo[0]) / eps), y = Math.round((P[i * 3 + 1] - lo[1]) / eps), z = Math.round((P[i * 3 + 2] - lo[2]) / eps);
    const key = (x * 32768 + y) * 32768 + z; let w = map.get(key);
    if (w === undefined) { w = m++; map.set(key, w); }
    id[i] = w;
  }
  return { id, m };
}

// Finds connected shells and keeps those whose faces look outward from their own middle.
function enclosure(wp, E, W, index, nt, curved, FN, FA, nw) {
  const up = new Int32Array(nw); for (let i = 0; i < nw; i++) up[i] = i;
  const find = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  for (let i = 0; i < E.length; i += 2) { const a = find(E[i]), b = find(E[i + 1]); if (a !== b) up[a] = b; }
  const acc = new Float64Array(nw * 5);
  const each = f => { for (let t = 0; t < nt; t++) { if (!curved(t)) continue; const a = W[index[t * 3]], b = W[index[t * 3 + 1]], c = W[index[t * 3 + 2]];
    f(t, find(a) * 5, (wp[a * 3] + wp[b * 3] + wp[c * 3]) / 3, (wp[a * 3 + 1] + wp[b * 3 + 1] + wp[c * 3 + 1]) / 3, (wp[a * 3 + 2] + wp[b * 3 + 2] + wp[c * 3 + 2]) / 3); } };
  each((t, o, x, y, z) => { const w = FA[t]; acc[o] += x * w; acc[o + 1] += y * w; acc[o + 2] += z * w; acc[o + 3] += w; });
  each((t, o, x, y, z) => { const w = acc[o + 3]; acc[o + 4] += ((x - acc[o] / w) * FN[t * 3] + (y - acc[o + 1] / w) * FN[t * 3 + 1] + (z - acc[o + 2] / w) * FN[t * 3 + 2]) * FA[t]; });
  const out = new Uint8Array(nw); for (let i = 0; i < nw; i++) out[i] = acc[find(i) * 5 + 4] > 0 ? 1 : 0;
  return out;
}

/**
 * pos, nor: 3 floats per vertex. uv: 2 floats. index: triangles. groups: [{start, count}] ranges of index to analyse.
 * Returns two vec4 arrays per vertex.
 *  curved:  A = (axis xyz, k1)  B = (k2, tile, 1 if the shell faces outward, CURVED)
 *  panel:   A = (s, t, width, height)  B = (convex side bits, tile, thickness, PANEL)
 *  chamfer: A = 0  B = (0, tile, 0, CHAMFER)
 * tile is the size of one texture repeat in object units; 0 means no relief.
 * bevel optionally marks the vertices the modeller placed on rounded edges.
 */
export function analyse(pos, nor, uv, index, groups = [{ start: 0, count: index.length }], { panels = true, bevel = null } = {}) {
  const n = pos.length / 3, A = new Float32Array(n * 4), B = new Float32Array(n * 4);
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n * 3; i++) { const a = i % 3; if (pos[i] < lo[a]) lo[a] = pos[i]; if (pos[i] > hi[a]) hi[a] = pos[i]; }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-6);
  const { id: W, m: nw } = weld(pos, n, size / 20000, lo);

  const nt = index.length / 3;
  const FN = new Float32Array(nt * 3), FA = new Float32Array(nt), UA = new Float32Array(nt), use = new Uint8Array(nt), flat = new Uint8Array(nt);
  for (const g of groups) for (let t = g.start / 3; t < (g.start + g.count) / 3; t++) use[t] = 1;
  const wp = new Float32Array(nw * 3);
  for (let i = 0; i < n; i++) { wp[W[i] * 3] = pos[i * 3]; wp[W[i] * 3 + 1] = pos[i * 3 + 1]; wp[W[i] * 3 + 2] = pos[i * 3 + 2]; }

  for (let t = 0; t < nt; t++) {
    const a = index[t * 3], b = index[t * 3 + 1], c = index[t * 3 + 2];
    const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2];
    const vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z);
    if (l < size * size * 1e-12) { use[t] = 0; continue; }
    x /= l; y /= l; z /= l; FN[t * 3] = x; FN[t * 3 + 1] = y; FN[t * 3 + 2] = z; FA[t] = l / 2;
    UA[t] = Math.abs((uv[b * 2] - uv[a * 2]) * (uv[c * 2 + 1] - uv[a * 2 + 1]) - (uv[b * 2 + 1] - uv[a * 2 + 1]) * (uv[c * 2] - uv[a * 2])) / 2;
    let f = 1;
    for (const v of [a, b, c]) { const nl = Math.hypot(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]) || 1; if ((nor[v * 3] * x + nor[v * 3 + 1] * y + nor[v * 3 + 2] * z) / nl < 0.9985) { f = 0; break; } }
    flat[t] = f;
  }
  const dotF = (s, t) => FN[s * 3] * FN[t * 3] + FN[s * 3 + 1] * FN[t * 3 + 1] + FN[s * 3 + 2] * FN[t * 3 + 2];

  // ---- flat panels
  const region = new Int32Array(nt).fill(-1);
  const taken = new Uint8Array(n);
  if (bevel) for (let i = 0; i < n; i++) if (bevel[i]) { taken[i] = 1; B[i * 4 + 3] = CHAMFER; }
  if (panels) {
    const edges = new Map();
    const ekey = (p, q) => (p < q ? p * nw + q : q * nw + p);
    for (let t = 0; t < nt; t++) {
      if (!FA[t]) continue;
      for (let e = 0; e < 3; e++) {
        const k = ekey(W[index[t * 3 + e]], W[index[t * 3 + (e + 1) % 3]]); const l = edges.get(k);
        if (l) l.push(t); else edges.set(k, [t]);
      }
    }
    const across = (t, e) => edges.get(ekey(W[index[t * 3 + e]], W[index[t * 3 + (e + 1) % 3]]));
    const regions = [];
    for (let t0 = 0; t0 < nt; t0++) {
      if (!use[t0] || !flat[t0] || region[t0] >= 0 || taken[index[t0 * 3]]) continue;
      const r = regions.length, tris = [t0]; region[t0] = r; let area = 0, uarea = 0;
      const bound = [];
      for (let i = 0; i < tris.length; i++) {
        const t = tris[i]; area += FA[t]; uarea += UA[t];
        for (let e = 0; e < 3; e++) {
          let inner = false; const others = [];
          for (const o of across(t, e)) {
            if (o === t) continue;
            if (use[o] && flat[o] && !taken[index[o * 3]] && dotF(t0, o) > 0.9995) { inner = true; if (region[o] < 0) { region[o] = r; tris.push(o); } }
            else others.push(o);
          }
          if (!inner) bound.push([t, e, others]);
        }
      }
      regions.push({ tris, area, uarea, bound, t0 });
    }
    // a vertex shared with anything outside its region cannot carry that region's frame
    const owner = new Int32Array(n).fill(-2);
    for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) { const v = index[t * 3 + e]; owner[v] = owner[v] === -2 || owner[v] === region[t] ? region[t] : -1; }
    for (const R of regions) {
      const t0 = R.t0, nx = FN[t0 * 3], ny = FN[t0 * 3 + 1], nz = FN[t0 * 3 + 2];
      let best = 0, U = null;
      for (const [t, e] of R.bound) {
        const a = index[t * 3 + e], b = index[t * 3 + (e + 1) % 3];
        const dx = pos[b * 3] - pos[a * 3], dy = pos[b * 3 + 1] - pos[a * 3 + 1], dz = pos[b * 3 + 2] - pos[a * 3 + 2], l = Math.hypot(dx, dy, dz);
        if (l > best * 1.001) { best = l; U = [dx / l, dy / l, dz / l]; }
      }
      if (!U) continue;
      const Vv = [ny * U[2] - nz * U[1], nz * U[0] - nx * U[2], nx * U[1] - ny * U[0]];
      const su = v => pos[v * 3] * U[0] + pos[v * 3 + 1] * U[1] + pos[v * 3 + 2] * U[2];
      const sv = v => pos[v * 3] * Vv[0] + pos[v * 3 + 1] * Vv[1] + pos[v * 3 + 2] * Vv[2];
      let s0 = Infinity, s1 = -Infinity, r0 = Infinity, r1 = -Infinity;
      const verts = new Set();
      for (const t of R.tris) for (let e = 0; e < 3; e++) { const v = index[t * 3 + e]; verts.add(v); const s = su(v), q = sv(v); if (s < s0) s0 = s; if (s > s1) s1 = s; if (q < r0) r0 = q; if (q > r1) r1 = q; }
      const w = s1 - s0, h = r1 - r0; if (w <= 0 || h <= 0) continue;
      R.w = w; R.h = h;
      const conv = [0, 0, 0, 0], tol = Math.max(w, h) * 0.02; let thick = 0, slant = 0, total = 0;
      for (const [t, e, others] of R.bound) {
        const a = index[t * 3 + e], b = index[t * 3 + (e + 1) % 3];
        const l = Math.hypot(pos[b * 3] - pos[a * 3], pos[b * 3 + 1] - pos[a * 3 + 1], pos[b * 3 + 2] - pos[a * 3 + 2]); total += l;
        let convex = false;
        for (const o of others) {
          const d = dotF(t0, o); if (d > 0.95 || d < -0.5) continue;
          for (let k = 0; k < 3; k++) {
            const v = index[o * 3 + k]; if (W[v] === W[a] || W[v] === W[b]) continue;
            const behind = -((pos[v * 3] - pos[a * 3]) * nx + (pos[v * 3 + 1] - pos[a * 3 + 1]) * ny + (pos[v * 3 + 2] - pos[a * 3 + 2]) * nz);
            if (behind > size * 1e-5) { convex = true; thick = Math.max(thick, behind); if (d > 0.5) slant += l; }
          }
          if (convex) break;
        }
        if (!convex) continue;
        const ms = (su(a) + su(b)) / 2, mq = (sv(a) + sv(b)) / 2, alongS = Math.abs(su(a) - su(b)) > Math.abs(sv(a) - sv(b));
        if (!alongS && Math.abs(ms - s0) < tol) conv[0] += l; else if (!alongS && Math.abs(ms - s1) < tol) conv[1] += l;
        else if (alongS && Math.abs(mq - r0) < tol) conv[2] += l; else if (alongS && Math.abs(mq - r1) < tol) conv[3] += l;
      }
      const tile = R.uarea > 1e-12 ? Math.sqrt(R.area / R.uarea) : 0;
      let free = true; for (const v of verts) if (owner[v] !== region[t0]) { free = false; break; }
      if (!free) continue;
      const short = Math.min(w, h), long = Math.max(w, h);
      // a narrow strip folded between two faces is a chamfer: all edge
      if (!bevel && slant > total * 0.4 && short < long * 0.2 && short < size * 0.03) {
        for (const v of verts) { taken[v] = 1; B[v * 4 + 1] = tile; B[v * 4 + 3] = CHAMFER; }
        continue;
      }
      let bits = 0;
      if (R.area / (w * h) > 0.9) { if (conv[0] > h * 0.6) bits |= 1; if (conv[1] > h * 0.6) bits |= 2; if (conv[2] > w * 0.6) bits |= 4; if (conv[3] > w * 0.6) bits |= 8; }
      // a chamfer is shallow, so the panel's own size also speaks for its thickness
      const th = Math.max(thick, slant > 0 ? Math.min(short * 0.5, thick * 8) : 0);
      for (const v of verts) {
        taken[v] = 1;
        A[v * 4] = su(v) - s0; A[v * 4 + 1] = sv(v) - r0; A[v * 4 + 2] = w; A[v * 4 + 3] = h;
        B[v * 4] = bits; B[v * 4 + 1] = tile; B[v * 4 + 2] = th; B[v * 4 + 3] = PANEL;
      }
    }
  }

  // ---- curved parts: fit a shape operator at each welded vertex
  const WN = new Float32Array(nw * 3), TA = new Float32Array(nw), TU = new Float32Array(nw), live = new Uint8Array(nw);
  const curved = t => use[t] && !(taken[index[t * 3]] || taken[index[t * 3 + 1]] || taken[index[t * 3 + 2]]);
  const E = [];
  for (let t = 0; t < nt; t++) {
    if (!curved(t)) continue;
    for (let e = 0; e < 3; e++) {
      const v = index[t * 3 + e], w = W[v]; live[w] = 1;
      WN[w * 3] += nor[v * 3] * FA[t]; WN[w * 3 + 1] += nor[v * 3 + 1] * FA[t]; WN[w * 3 + 2] += nor[v * 3 + 2] * FA[t];
      TA[w] += FA[t]; TU[w] += UA[t];
      E.push(w, W[index[t * 3 + (e + 1) % 3]]);
    }
  }
  const F1 = new Float32Array(nw * 3), F2 = new Float32Array(nw * 3);
  for (let w = 0; w < nw; w++) {
    if (!live[w]) continue;
    let x = WN[w * 3], y = WN[w * 3 + 1], z = WN[w * 3 + 2]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; WN[w * 3] = x; WN[w * 3 + 1] = y; WN[w * 3 + 2] = z;
    let ax = Math.abs(x) < 0.8 ? 1 : 0, ay = ax ? 0 : 1;
    let ux = ay * z, uy = -ax * z, uz = ax * y - ay * x; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    F1[w * 3] = ux; F1[w * 3 + 1] = uy; F1[w * 3 + 2] = uz;
    F2[w * 3] = y * uz - z * uy; F2[w * 3 + 1] = z * ux - x * uz; F2[w * 3 + 2] = x * uy - y * ux;
  }
  const M = new Float64Array(nw * 9); // normal equations for (a, b, c)
  const d3 = (X, i, x, y, z) => X[i * 3] * x + X[i * 3 + 1] * y + X[i * 3 + 2] * z;
  const fit = (p, q) => {
    const ex = wp[q * 3] - wp[p * 3], ey = wp[q * 3 + 1] - wp[p * 3 + 1], ez = wp[q * 3 + 2] - wp[p * 3 + 2];
    if (d3(WN, p, WN[q * 3], WN[q * 3 + 1], WN[q * 3 + 2]) < 0.3) return;
    const gx = WN[q * 3] - WN[p * 3], gy = WN[q * 3 + 1] - WN[p * 3 + 1], gz = WN[q * 3 + 2] - WN[p * 3 + 2];
    const u = d3(F1, p, ex, ey, ez), v = d3(F2, p, ex, ey, ez), l2 = u * u + v * v; if (l2 < 1e-16) return;
    const du = d3(F1, p, gx, gy, gz), dv = d3(F2, p, gx, gy, gz), k = 1 / l2, o = p * 9;
    // rows [u v 0] -> du and [0 u v] -> dv, each weighted so long and short edges count alike
    M[o] += u * u * k; M[o + 1] += u * v * k; M[o + 2] += (u * u + v * v) * k; M[o + 3] += u * v * k; M[o + 4] += v * v * k;
    M[o + 5] += u * du * k; M[o + 6] += (v * du + u * dv) * k; M[o + 7] += v * dv * k; M[o + 8] += 1;
  };
  for (let i = 0; i < E.length; i += 2) { fit(E[i], E[i + 1]); fit(E[i + 1], E[i]); }
  // symmetric 3x3 tensor per vertex: xx yy zz xy xz yz
  let S = new Float32Array(nw * 6);
  for (let w = 0; w < nw; w++) {
    if (!live[w]) continue;
    const o = w * 9, reg = 0.02 * M[o + 8] + 1e-9;
    const m00 = M[o] + reg, m01 = M[o + 1], m11 = M[o + 2] + reg, m12 = M[o + 3], m22 = M[o + 4] + reg;
    const c00 = m11 * m22 - m12 * m12, c01 = -m01 * m22, c02 = m01 * m12, c11 = m00 * m22, c12 = -m00 * m12, c22 = m00 * m11 - m01 * m01;
    const det = m00 * c00 + m01 * c01; if (Math.abs(det) < 1e-20) continue;
    const r0 = M[o + 5], r1 = M[o + 6], r2 = M[o + 7];
    const a = (c00 * r0 + c01 * r1 + c02 * r2) / det, b = (c01 * r0 + c11 * r1 + c12 * r2) / det, c = (c02 * r0 + c12 * r1 + c22 * r2) / det;
    const T = (i, j) => a * F1[w * 3 + i] * F1[w * 3 + j] + b * (F1[w * 3 + i] * F2[w * 3 + j] + F2[w * 3 + i] * F1[w * 3 + j]) + c * F2[w * 3 + i] * F2[w * 3 + j];
    S.set([T(0, 0), T(1, 1), T(2, 2), T(0, 1), T(0, 2), T(1, 2)], w * 6);
  }
  for (let pass = 0; pass < 2; pass++) { // even out the noise of single vertices
    const acc = new Float32Array(nw * 6), cnt = new Float32Array(nw);
    for (let i = 0; i < E.length; i += 2) for (let s = 0; s < 2; s++) {
      const p = E[i + s], q = E[i + 1 - s]; cnt[p]++;
      for (let k = 0; k < 6; k++) acc[p * 6 + k] += S[q * 6 + k];
    }
    for (let w = 0; w < nw; w++) if (cnt[w]) for (let k = 0; k < 6; k++) S[w * 6 + k] = 0.5 * S[w * 6 + k] + 0.5 * acc[w * 6 + k] / cnt[w];
  }
  // Open or hollow shells, such as the inside of a cave, must never be cut through.
  const closed = enclosure(wp, E, W, index, nt, curved, FN, FA, nw);
  const out = new Float32Array(nw * 6);
  for (let w = 0; w < nw; w++) {
    if (!live[w]) continue;
    const o = w * 6, mul = (X) => { const x = X[w * 3], y = X[w * 3 + 1], z = X[w * 3 + 2]; return [S[o] * x + S[o + 3] * y + S[o + 4] * z, S[o + 3] * x + S[o + 1] * y + S[o + 5] * z, S[o + 4] * x + S[o + 5] * y + S[o + 2] * z]; };
    const p = mul(F1), q = mul(F2), a = d3(F1, w, ...p), b = d3(F2, w, ...p), c = d3(F2, w, ...q);
    const mid = (a + c) / 2, rad = Math.hypot((a - c) / 2, b), th = 0.5 * Math.atan2(2 * b, a - c), cs = Math.cos(th), sn = Math.sin(th);
    for (let k = 0; k < 3; k++) out[o + k] = cs * F1[w * 3 + k] + sn * F2[w * 3 + k];
    out[o + 3] = mid + rad; out[o + 4] = mid - rad; out[o + 5] = TU[w] > 1e-12 ? Math.sqrt(TA[w] / TU[w]) : 0;
  }
  for (let t = 0; t < nt; t++) {
    if (!curved(t)) continue;
    for (let e = 0; e < 3; e++) {
      const v = index[t * 3 + e], o = W[v] * 6;
      A[v * 4] = out[o]; A[v * 4 + 1] = out[o + 1]; A[v * 4 + 2] = out[o + 2]; A[v * 4 + 3] = out[o + 3];
      B[v * 4] = out[o + 4]; B[v * 4 + 1] = out[o + 5]; B[v * 4 + 2] = closed[W[v]]; B[v * 4 + 3] = CURVED;
    }
  }
  return { A, B };
}
