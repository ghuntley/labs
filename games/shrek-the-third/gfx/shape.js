// Reads the shape of an arbitrary mesh so relief can carve its outline and wear can gather on its edges.
//   s3e (vec4): distance in metres from each vertex to up to four convex edges of its flat face (OPEN when none).
//   s3s (vec4): x curvature (1/m) on smooth convex shells, y edge exposure, z occlusion (0 = open), w 1 when s3e is valid
//               (w = 2 marks edges that wear but must not be carved).
// Pure array code; `prepareGeometry` wraps it for three.js.

export const OPEN = 1000;

function weld(pos, n, eps) {
  const key = new Map(), id = new Int32Array(n); let w = 0; const inv = 1 / eps;
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos[i * 3] * inv)},${Math.round(pos[i * 3 + 1] * inv)},${Math.round(pos[i * 3 + 2] * inv)}`;
    let j = key.get(k); if (j === undefined) { j = w++; key.set(k, j); } id[i] = j;
  }
  return { id, w };
}

// Returns { e, s } Float32Arrays, or null when the mesh is too large to analyse.
export function analyse(pos, nrm, index, o = {}) {
  const n = pos.length / 3, T = (index ? index.length : n) / 3 | 0;
  if (!T || T > (o.maxTris || 60000)) return null;
  const I = index || Uint32Array.from({ length: n }, (_, i) => i);
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { const v = pos[i * 3 + a]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-3);
  const { id, w } = weld(pos, n, Math.max(size / 20000, 1e-5));
  const fn = new Float32Array(T * 3), area = new Float32Array(T);
  for (let t = 0; t < T; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
    if (l > 1e-14) { fn[t * 3] = x / l; fn[t * 3 + 1] = y / l; fn[t * 3 + 2] = z / l; area[t] = l / 2; }
  }
  // adjacency over welded edges
  const edges = new Map(), nb = new Int32Array(T * 3).fill(-1);
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) {
    const a = id[I[t * 3 + k]], b = id[I[t * 3 + (k + 1) % 3]]; if (a === b) continue;
    const key = a < b ? a * w + b : b * w + a, prev = edges.get(key);
    if (prev === undefined) edges.set(key, t * 3 + k); else if (prev >= 0) { nb[t * 3 + k] = prev / 3 | 0; nb[prev] = t; edges.set(key, -1); }
  }
  const dotN = (s, t) => fn[s * 3] * fn[t * 3] + fn[s * 3 + 1] * fn[t * 3 + 1] + fn[s * 3 + 2] * fn[t * 3 + 2];
  // group coplanar triangles
  const grp = new Int32Array(T).fill(-1), groups = [];
  for (let t = 0; t < T; t++) {
    if (grp[t] >= 0 || !area[t]) continue;
    const g = { tris: [t], area: 0, smooth: false }; grp[t] = groups.length; groups.push(g);
    for (let q = 0; q < g.tris.length; q++) {
      const s = g.tris[q]; g.area += area[s];
      for (let k = 0; k < 3; k++) {
        const v = I[s * 3 + k] * 3;
        if (nrm && nrm[v] * fn[s * 3] + nrm[v + 1] * fn[s * 3 + 1] + nrm[v + 2] * fn[s * 3 + 2] < 0.995) g.smooth = true;
        const u = nb[s * 3 + k];
        if (u >= 0 && grp[u] < 0 && area[u] && dotN(t, u) > 0.9995) { grp[u] = grp[t]; g.tris.push(u); }
      }
    }
  }
  const E = new Float32Array(n * 4).fill(OPEN), S = new Float32Array(n * 4), owner = new Int32Array(n).fill(-1);
  // curvature on smooth regions
  const cs = new Float32Array(w), cc = new Float32Array(w);
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) {
    const i = I[t * 3 + k], j = I[t * 3 + (k + 1) % 3], a = i * 3, b = j * 3;
    if (!nrm) break;
    const ex = pos[b] - pos[a], ey = pos[b + 1] - pos[a + 1], ez = pos[b + 2] - pos[a + 2], l2 = ex * ex + ey * ey + ez * ez;
    if (l2 < 1e-12) continue;
    const c = ((nrm[b] - nrm[a]) * ex + (nrm[b + 1] - nrm[a + 1]) * ey + (nrm[b + 2] - nrm[a + 2]) * ez) / l2;
    if (c > cs[id[i]]) cs[id[i]] = c; cc[id[i]]++;
  }
  const floorY = o.floorY;
  groups.forEach((g, gi) => {
    if (g.smooth) {
      for (const t of g.tris) for (let k = 0; k < 3; k++) { const v = I[t * 3 + k], j = id[v], c = cc[j] ? cs[j] : 0; S[v * 4] = Math.max(0, c); }
      return;
    }
    // convex boundary edges of this flat face, merged into lines
    const t0 = g.tris[0], N = [fn[t0 * 3], fn[t0 * 3 + 1], fn[t0 * 3 + 2]], lines = [];
    let carve = true;
    for (const t of g.tris) for (let k = 0; k < 3; k++) {
      const u = nb[t * 3 + k]; if (u >= 0 && grp[u] === gi) continue;
      const a = I[t * 3 + k] * 3, b = I[t * 3 + (k + 1) % 3] * 3;
      let dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2]; const l = Math.hypot(dx, dy, dz); if (l < 1e-7) continue;
      dx /= l; dy /= l; dz /= l;
      // inward direction in the plane
      const ix = N[1] * dz - N[2] * dy, iy = N[2] * dx - N[0] * dz, iz = N[0] * dy - N[1] * dx;
      let convex = false, open = u < 0;
      if (u >= 0) {
        const d = dotN(t, u);
        // find a vertex of u off the edge
        for (let m = 0; m < 3; m++) {
          const c = I[u * 3 + m] * 3, s = (pos[c] - pos[a]) * N[0] + (pos[c + 1] - pos[a + 1]) * N[1] + (pos[c + 2] - pos[a + 2]) * N[2];
          if (Math.abs(s) > 1e-6 * size) { convex = s < 0 && d < 0.97; if (convex && d > 0.6) carve = false; break; }
        }
      } else if (o.openEdges) convex = true;
      if (!convex) continue;
      if (floorY !== undefined && iy > 0.7 && Math.abs(pos[a + 1] - floorY) < 0.05) continue; // resting on the floor
      const off = ix * pos[a] + iy * pos[a + 1] + iz * pos[a + 2];
      const L = lines.find(L => L.i[0] * ix + L.i[1] * iy + L.i[2] * iz > 0.999 && Math.abs(L.off - off) < 1e-3 * Math.max(1, size * 0.1));
      if (L) L.len += l; else lines.push({ i: [ix, iy, iz], off, len: l, open });
    }
    if (!lines.length) return;
    lines.sort((p, q) => q.len - p.len);
    const use = lines.slice(0, 4);
    // only carve convex faces: every vertex must lie inside every line
    if (lines.length > 4) carve = false;
    for (const t of g.tris) for (let k = 0; k < 3; k++) {
      const v = I[t * 3 + k];
      if (owner[v] >= 0 && owner[v] !== gi) { S[v * 4 + 3] = 0; owner[v] = -2; continue; }
      if (owner[v] === -2 || owner[v] === gi) continue;
      owner[v] = gi;
      for (let m = 0; m < 4; m++) {
        const L = use[m]; if (!L) { E[v * 4 + m] = OPEN; continue; }
        const d = L.i[0] * pos[v * 3] + L.i[1] * pos[v * 3 + 1] + L.i[2] * pos[v * 3 + 2] - L.off;
        if (d < -1e-3) carve = false;
        E[v * 4 + m] = d;
      }
      S[v * 4 + 3] = 1;
    }
    if (!carve || g.area < 0.002) for (const t of g.tris) for (let k = 0; k < 3; k++) { const v = I[t * 3 + k]; if (S[v * 4 + 3]) S[v * 4 + 3] = 2; }
  });
  // narrow chamfers between broad faces gather wear
  const narrow = Math.min(0.06, Math.max(0.003, size * 0.02));
  groups.forEach((g, gi) => {
    if (g.smooth) return;
    let per = 0, big = 0;
    for (const t of g.tris) for (let k = 0; k < 3; k++) {
      const u = nb[t * 3 + k]; if (u >= 0 && grp[u] === gi) continue;
      const a = I[t * 3 + k] * 3, b = I[t * 3 + (k + 1) % 3] * 3; per += Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]);
      if (u >= 0 && grp[u] >= 0) big = Math.max(big, groups[grp[u]].area);
    }
    const width = per ? 2 * g.area / per : 1;
    if (width < narrow && big > g.area * 3) for (const t of g.tris) for (let k = 0; k < 3; k++) S[I[t * 3 + k] * 4 + 1] = 1;
  });
  return { e: E, s: S };
}

// Metric box-projected UVs. +v runs up walls.
export function boxUV(pos, nrm, scale = [1, 1, 1]) {
  const n = pos.length / 3, uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3] * scale[0], y = pos[i * 3 + 1] * scale[1], z = pos[i * 3 + 2] * scale[2];
    const ax = Math.abs(nrm[i * 3]), ay = Math.abs(nrm[i * 3 + 1]), az = Math.abs(nrm[i * 3 + 2]);
    if (ay >= ax && ay >= az) { uv[i * 2] = x; uv[i * 2 + 1] = nrm[i * 3 + 1] > 0 ? -z : z; }
    else if (ax >= az) { uv[i * 2] = nrm[i * 3] > 0 ? -z : z; uv[i * 2 + 1] = y; }
    else { uv[i * 2] = nrm[i * 3 + 2] > 0 ? x : -x; uv[i * 2 + 1] = y; }
  }
  return uv;
}
