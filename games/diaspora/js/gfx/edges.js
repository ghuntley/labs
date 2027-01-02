// Finds the flat, four-sided faces of a mesh and records each one's extent in texture space.
// The surface shader uses that extent to wear exposed edges and to clip the outline of
// parallax relief where a ray leaves the face.

// Returns a Float32Array of (u0, v0, u1, v1) per vertex, zero where a vertex lies on no such face.
export function faceRects(pos, nrm, uv, index) {
  const nv = pos.length / 3, out = new Float32Array(nv * 4);
  if (nv > 40000) return out;
  const par = new Int32Array(nv); for (let i = 0; i < nv; i++) par[i] = i;
  const find = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  const flat = new Uint8Array(nv).fill(1);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2];
    const same = (i, j) => nrm[i * 3] * nrm[j * 3] + nrm[i * 3 + 1] * nrm[j * 3 + 1] + nrm[i * 3 + 2] * nrm[j * 3 + 2] > 0.995;
    if (!same(a, b) || !same(a, c)) { flat[a] = flat[b] = flat[c] = 0; continue; }
    par[find(b)] = find(a); par[find(c)] = find(a);
  }
  const isl = new Map();
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2];
    if (!flat[a] || !flat[b] || !flat[c]) continue;
    const r = find(a); let s = isl.get(r);
    if (!s) isl.set(r, s = { u0: 1e9, v0: 1e9, u1: -1e9, v1: -1e9, area: 0, m: 0 });
    for (const i of [a, b, c]) { const u = uv[i * 2], v = uv[i * 2 + 1]; if (u < s.u0) s.u0 = u; if (u > s.u1) s.u1 = u; if (v < s.v0) s.v0 = v; if (v > s.v1) s.v1 = v; }
    s.area += Math.abs((uv[b * 2] - uv[a * 2]) * (uv[c * 2 + 1] - uv[a * 2 + 1]) - (uv[c * 2] - uv[a * 2]) * (uv[b * 2 + 1] - uv[a * 2 + 1])) / 2;
    const ex = pos[b * 3] - pos[a * 3], ey = pos[b * 3 + 1] - pos[a * 3 + 1], ez = pos[b * 3 + 2] - pos[a * 3 + 2], fx = pos[c * 3] - pos[a * 3], fy = pos[c * 3 + 1] - pos[a * 3 + 1], fz = pos[c * 3 + 2] - pos[a * 3 + 2];
    s.m += Math.hypot(ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx) / 2;
  }
  for (let i = 0; i < nv; i++) {
    if (!flat[i]) continue;
    const s = isl.get(find(i)); if (!s) continue;
    const w = s.u1 - s.u0, h = s.v1 - s.v0;
    // only true rectangles of a useful size
    if (w < 1e-3 || h < 1e-3 || s.m < 0.01 || Math.abs(s.area - w * h) > w * h * 0.03) continue;
    out[i * 4] = s.u0; out[i * 4 + 1] = s.v0; out[i * 4 + 2] = s.u1; out[i * 4 + 3] = s.v1;
  }
  return out;
}
