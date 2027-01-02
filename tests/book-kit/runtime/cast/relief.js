// A coarse depth map of one head seen from the front, in bind space. The skin shader marches through it
// so that the nose, brow and lips cast soft shadows from any light, with or without a shadow map.

export const RELIEF_N = 128;

// parts: decoded parts ({ attributes, index, lods }). eye: [x, y, z] of the left eye in bind space.
// Returns { data: Float32Array (N*N*2: depth, blurred depth, relative to z), box: [x0, y0, 1/size, scale], z } or null.
export function faceRelief(parts, eye, n = RELIEF_N) {
  if (!eye || !(eye[0] > 0.005)) return null;
  const s = eye[0] / 0.031, size = 0.26 * s, x0 = -size / 2, y0 = eye[1] - 0.17 * s, floor = eye[2] - 0.16 * s;
  const H = new Float32Array(n * n).fill(floor), k = n / size;
  let any = false;
  for (const p of parts) {
    const P = p.attributes?.position?.array, I = p.index; if (!P || !I || !p.lods?.length) continue;
    const [st, cnt] = p.lods[0];
    for (let t = st; t < st + cnt; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      if (P[a + 1] < y0 && P[b + 1] < y0 && P[c + 1] < y0) continue;
      const ax = (P[a] - x0) * k - 0.5, ay = (P[a + 1] - y0) * k - 0.5, bx = (P[b] - x0) * k - 0.5, by = (P[b + 1] - y0) * k - 0.5, cx = (P[c] - x0) * k - 0.5, cy = (P[c + 1] - y0) * k - 0.5;
      const i0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), i1 = Math.min(n - 1, Math.floor(Math.max(ax, bx, cx)));
      const j0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))), j1 = Math.min(n - 1, Math.floor(Math.max(ay, by, cy)));
      if (i0 > i1 || j0 > j1) continue;
      const d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(d) < 1e-9) continue;
      const inv = 1 / d;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const u = ((i - ax) * (cy - ay) - (cx - ax) * (j - ay)) * inv, v = ((bx - ax) * (j - ay) - (i - ax) * (by - ay)) * inv;
        if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
        const z = P[a + 2] + u * (P[b + 2] - P[a + 2]) + v * (P[c + 2] - P[a + 2]), o = j * n + i;
        if (z > H[o]) { H[o] = z; any = true; }
      }
    }
  }
  if (!any) return null;
  // fill pinholes left by cracks
  const G = H.slice();
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const o = j * n + i; if (H[o] > floor) continue;
    const m = Math.min(Math.max(H[o - 1], H[o + 1]), Math.max(H[o - n], H[o + n])); if (m > floor) G[o] = m;
  }
  const blur = (src, r, passes) => {
    let A = src.slice(), B = new Float32Array(n * n);
    for (let q = 0; q < passes; q++) for (const [st1, st2] of [[1, n], [n, 1]]) {
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        let acc = 0; for (let e = -r; e <= r; e++) acc += A[j * st2 + Math.min(n - 1, Math.max(0, i + e)) * st1];
        B[j * st2 + i * st1] = acc / (2 * r + 1);
      }
      [A, B] = [B, A];
    }
    return A;
  };
  const fine = blur(G, 1, 1), wide = blur(G, 3, 2), data = new Float32Array(n * n * 2);
  for (let i = 0; i < n * n; i++) { data[i * 2] = fine[i] - eye[2]; data[i * 2 + 1] = wide[i] - eye[2]; }
  return { data, n, box: [x0, y0, 1 / size, s], z: eye[2] };
}
