// Works out the solid shell under each surface of a mesh, so that parallax occlusion mapping
// knows where a ray leaves the solid and the silhouette can be cut.
// Every length is in texture units, which keeps it right however the mesh is scaled.
//   edge[4]: distance to the open edge toward -u, -v, +u and +v (FAR where the surface goes on)
//   shell[4]: the deepest the relief may go, the curvature of the surface (1 / radius),
//             then in metres the height above the foot of the surface and its smaller side

export const FAR = 1e4;

export function shellOf(P, N, UV, I, foot) {
  const nv = P.length / 3, nt = I.length / 3;
  const edge = new Float32Array(nv * 4).fill(FAR), shell = new Float32Array(nv * 4);
  // weld by position
  const weld = new Int32Array(nv), seen = new Map();
  for (let i = 0; i < nv; i++) {
    const k = `${Math.round(P[i * 3] * 500)},${Math.round(P[i * 3 + 1] * 500)},${Math.round(P[i * 3 + 2] * 500)}`;
    let w = seen.get(k); if (w === undefined) seen.set(k, w = seen.size); weld[i] = w;
  }
  const fn = new Float32Array(nt * 3), area = new Float32Array(nt), scale = new Float32Array(nt), curved = new Uint8Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
    const ua = Math.abs((UV[b * 2] - UV[a * 2]) * (UV[c * 2 + 1] - UV[a * 2 + 1]) - (UV[c * 2] - UV[a * 2]) * (UV[b * 2 + 1] - UV[a * 2 + 1]));
    if (l < 1e-10 || ua < 1e-12) continue;
    fn[t * 3] = nx / l; fn[t * 3 + 1] = ny / l; fn[t * 3 + 2] = nz / l; area[t] = l / 2; scale[t] = Math.sqrt(l / ua);
    for (const i of [a, b, c]) if ((N[i * 3] * nx + N[i * 3 + 1] * ny + N[i * 3 + 2] * nz) / l < 0.995) curved[t] = 1;
  }
  const W = seen.size + 1, edges = new Map(), ek = (a, b) => (a < b ? a * W + b : b * W + a);
  for (let t = 0; t < nt; t++) {
    if (!area[t]) continue;
    for (let e = 0; e < 3; e++) { const k = ek(weld[I[t * 3 + e]], weld[I[t * 3 + (e + 1) % 3]]); const l = edges.get(k); if (l) l.push(t); else edges.set(k, [t]); }
  }
  const dotN = (s, t) => fn[s * 3] * fn[t * 3] + fn[s * 3 + 1] * fn[t * 3 + 1] + fn[s * 3 + 2] * fn[t * 3 + 2];
  const corner = (t, w) => { for (let e = 0; e < 3; e++) if (weld[I[t * 3 + e]] === w) return I[t * 3 + e]; return -1; };
  const sameUv = (i, j) => Math.abs(UV[i * 2] - UV[j * 2]) < 0.01 && Math.abs(UV[i * 2 + 1] - UV[j * 2 + 1]) < 0.01;
  const sameN = (i, j) => N[i * 3] * N[j * 3] + N[i * 3 + 1] * N[j * 3 + 1] + N[i * 3 + 2] * N[j * 3 + 2] > 0.98;

  const par = Int32Array.from({ length: nt }, (_, i) => i);
  const find = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  for (const [k, l] of edges) {
    if (l.length !== 2) continue;
    const [s, t] = l, w0 = Math.floor(k / W), w1 = k % W;
    const a = corner(s, w0), b = corner(t, w0), c = corner(s, w1), d = corner(t, w1);
    if (!sameUv(a, b) || !sameUv(c, d)) continue;
    if (dotN(s, t) > 0.999 || (sameN(a, b) && sameN(c, d) && (curved[s] || curved[t]))) par[find(s)] = find(t);
  }
  const groups = new Map();
  for (let t = 0; t < nt; t++) if (area[t]) { const r = find(t); let g = groups.get(r); if (!g) groups.set(r, g = []); g.push(t); }

  const owner = new Int32Array(nv).fill(-1);
  for (const [r, g] of groups) {
    let A = 0, C = 0, u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity, sc = 0;
    const verts = new Set();
    for (const t of g) {
      A += area[t]; sc += scale[t] * area[t]; if (curved[t]) C += area[t];
      for (let e = 0; e < 3; e++) { const i = I[t * 3 + e]; verts.add(i); const u = UV[i * 2], v = UV[i * 2 + 1]; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
    }
    sc /= A;
    const du = u1 - u0, dv = v1 - v0;
    let y0 = Infinity; for (const i of verts) y0 = Math.min(y0, P[i * 3 + 1]);
    if (foot !== undefined) y0 = foot;
    for (const i of verts) if (owner[i] < 0) { shell[i * 4 + 2] = P[i * 3 + 1] - y0; shell[i * 4 + 3] = Math.min(du, dv) * sc; }
    if (C > A * 0.3) {
      // curvature from how fast the normal turns along each edge
      const acc = new Map();
      for (const t of g) for (let e = 0; e < 3; e++) {
        const i = I[t * 3 + e], j = I[t * 3 + (e + 1) % 3];
        const dx = P[j * 3] - P[i * 3], dy = P[j * 3 + 1] - P[i * 3 + 1], dz = P[j * 3 + 2] - P[i * 3 + 2], l2 = dx * dx + dy * dy + dz * dz;
        if (l2 < 1e-10) continue;
        const k = ((N[j * 3] - N[i * 3]) * dx + (N[j * 3 + 1] - N[i * 3 + 1]) * dy + (N[j * 3 + 2] - N[i * 3 + 2]) * dz) / l2;
        for (const q of [i, j]) { let o = acc.get(q); if (!o) acc.set(q, o = [0, 0, 0]); o[0] += k; o[1]++; if (k > o[2]) o[2] = k; }
      }
      for (const [i, [sum, n, mx]] of acc) {
        if (owner[i] >= 0 && owner[i] !== r) continue; owner[i] = r;
        // lean toward the sharpest bend, since a cylinder bends one way only
        const k = Math.max(0, sum / n * 0.3 + mx * 0.7) * sc;
        shell[i * 4] = k > 1e-4 ? Math.min(0.35 / k, 0.3 * Math.max(du, dv)) : 0.3 * Math.max(du, dv);
        shell[i * 4 + 1] = k;
      }
      continue;
    }
    const open = [0, 0, 0, 0], tol = Math.max(du, dv) * 0.01 + 1e-4;
    const rect = A / (sc * sc) > 0.9 * du * dv;
    if (rect) for (const t of g) for (let e = 0; e < 3; e++) {
      const i = I[t * 3 + e], j = I[t * 3 + (e + 1) % 3], l = edges.get(ek(weld[i], weld[j]));
      if (l.length !== 2) continue;
      const o = l[0] === t ? l[1] : l[0]; if (find(o) === r || dotN(t, o) > 0.9) continue;
      let q = -1; for (let f = 0; f < 3; f++) { const c = I[o * 3 + f]; if (weld[c] !== weld[i] && weld[c] !== weld[j]) q = c; }
      if (q < 0 || (P[q * 3] - P[i * 3]) * fn[t * 3] + (P[q * 3 + 1] - P[i * 3 + 1]) * fn[t * 3 + 1] + (P[q * 3 + 2] - P[i * 3 + 2]) * fn[t * 3 + 2] > -1e-4) continue;
      const a = UV[i * 2], b = UV[i * 2 + 1], c = UV[j * 2], d = UV[j * 2 + 1];
      if (Math.abs(a - u0) < tol && Math.abs(c - u0) < tol) open[0] += Math.abs(d - b);
      if (Math.abs(b - v0) < tol && Math.abs(d - v0) < tol) open[1] += Math.abs(c - a);
      if (Math.abs(a - u1) < tol && Math.abs(c - u1) < tol) open[2] += Math.abs(d - b);
      if (Math.abs(b - v1) < tol && Math.abs(d - v1) < tol) open[3] += Math.abs(c - a);
    }
    const on = [open[0] > dv * 0.8, open[1] > du * 0.8, open[2] > dv * 0.8, open[3] > du * 0.8];
    const lim = 0.25 * Math.min(du, dv);
    for (const i of verts) {
      if (owner[i] >= 0 && owner[i] !== r) continue; owner[i] = r;
      const u = UV[i * 2], v = UV[i * 2 + 1];
      if (on[0]) edge[i * 4] = u - u0; if (on[1]) edge[i * 4 + 1] = v - v0; if (on[2]) edge[i * 4 + 2] = u1 - u; if (on[3]) edge[i * 4 + 3] = v1 - v;
      shell[i * 4] = lim; shell[i * 4 + 1] = 0;
    }
  }
  return { edge, shell };
}
