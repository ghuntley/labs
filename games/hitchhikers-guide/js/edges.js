// Finds the flat faces of a mesh and measures how far each vertex lies from that face's borders,
// in texture units: [-u, -v, +u, +v]. The surface shader wears and bevels those borders and lets
// parallax relief cut into the silhouette there. Adding JOINED marks a face that must not be cut.
export const FAR = 200, JOINED = 1000;

export function faceEdges(P, N, T, I, { cut = true, floor = 0.05 } = {}) {
  const n = P.length / 3, out = new Float32Array(n * 4).fill(FAR);
  const par = new Int32Array(n).map((_, i) => i);
  const find = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  for (let i = 0; i < I.length; i += 3) { const a = find(I[i]); par[find(I[i + 1])] = a; par[find(I[i + 2])] = a; }
  const isl = new Map();
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i], b = I[i + 1], c = I[i + 2], k = find(a);
    let s = isl.get(k);
    if (!s) isl.set(k, s = { u0: 1e9, v0: 1e9, u1: -1e9, v1: -1e9, area: 0, flat: true, nx: N[a * 3], ny: N[a * 3 + 1], nz: N[a * 3 + 2], low: 1e9, lowV: 0, vs: new Set() });
    if (!s.flat) continue;
    for (const v of [a, b, c]) {
      if (N[v * 3] * s.nx + N[v * 3 + 1] * s.ny + N[v * 3 + 2] * s.nz < 0.995) { s.flat = false; break; }
      const u = T[v * 2], w = T[v * 2 + 1];
      if (u < s.u0) s.u0 = u; if (u > s.u1) s.u1 = u; if (w < s.v0) s.v0 = w; if (w > s.v1) s.v1 = w;
      if (P[v * 3 + 1] < s.low) { s.low = P[v * 3 + 1]; s.lowV = v; }
      s.vs.add(v);
    }
    s.area += Math.abs((T[b * 2] - T[a * 2]) * (T[c * 2 + 1] - T[a * 2 + 1]) - (T[c * 2] - T[a * 2]) * (T[b * 2 + 1] - T[a * 2 + 1])) / 2;
    s.tri ||= [a, b, c];
  }
  for (const s of isl.values()) {
    const w = s.u1 - s.u0, h = s.v1 - s.v0;
    if (!s.flat || w < 1e-3 || h < 1e-3 || s.area < w * h * 0.9) continue; // only rectangles have borders along u and v
    // which way does v run in the world? A side standing on the floor keeps its foot.
    const [a, b, c] = s.tri;
    const e1u = T[b * 2] - T[a * 2], e1v = T[b * 2 + 1] - T[a * 2 + 1], e2u = T[c * 2] - T[a * 2], e2v = T[c * 2 + 1] - T[a * 2 + 1], det = e1u * e2v - e2u * e1v || 1e-9;
    const y1 = P[b * 3 + 1] - P[a * 3 + 1], y2 = P[c * 3 + 1] - P[a * 3 + 1];
    const uy = (y1 * e2v - y2 * e1v) / det, vy = (y2 * e1u - y1 * e2u) / det;
    const open = [false, false, false, false];
    if (s.low < floor && Math.abs(s.ny) < 0.7) {
      if (Math.abs(vy) >= Math.abs(uy)) open[vy > 0 ? 1 : 3] = true; else open[uy > 0 ? 0 : 2] = true;
    }
    if (s.ny < -0.7 && s.low < floor) open.fill(true);
    const add = cut ? 0 : JOINED, lim = d => Math.min(d, FAR);
    for (const v of s.vs) {
      const u = T[v * 2], t = T[v * 2 + 1], d = [u - s.u0, t - s.v0, s.u1 - u, s.v1 - t];
      for (let k = 0; k < 4; k++) out[v * 4 + k] = (open[k] ? FAR : lim(d[k])) + add;
    }
  }
  return out;
}
