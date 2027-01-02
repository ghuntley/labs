// Decodes the compact arrays written by CPack in tests/blindsight/alien/alib.py.
export function get(pk, name) {
  const e = pk.enc?.[name], a = pk.v[name];
  if (!e || !a) return a;
  if (e[0] === 'b' || e[0] === 's') {
    const k = e[1], n = a.length / k, o = e[0] === 's' ? new Int8Array(a.length) : new Uint8Array(a.length);
    for (let c = 0; c < k; c++) { let v = 0; for (let i = 0; i < n; i++) { v = (v + a[c * n + i]) & 255; o[i * k + c] = v; } }
    return o;
  }
  if (e[0] === 'i') {
    const n = a.length / 2, o = new Uint32Array(n); let hi = 0;
    for (let i = 0; i < n; i++) { const v = hi - (a[i] | (a[n + i] << 8)); o[i] = v; if (v >= hi) hi = v + 1; }
    return o;
  }
  const [, k, step, lo] = e, n = a.length / (2 * k), o = new Float32Array(n * k), hi = n * k;
  for (let c = 0; c < k; c++) {
    let v = 0;
    for (let i = 0; i < n; i++) { const j = c * n + i; v = (v + (a[j] | (a[hi + j] << 8))) & 0xffff; o[i * k + c] = lo[c] + v * step; }
  }
  return o;
}

export function normals(P, T) {
  const o = new Float32Array(P.length);
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    o[a] += x; o[a + 1] += y; o[a + 2] += z; o[b] += x; o[b + 1] += y; o[b + 2] += z; o[c] += x; o[c + 1] += y; o[c + 2] += z;
  }
  for (let i = 0; i < o.length; i += 3) { const l = Math.hypot(o[i], o[i + 1], o[i + 2]); if (l > 1e-12) { o[i] /= l; o[i + 1] /= l; o[i + 2] /= l; } else o[i + 1] = 1; }
  return o;
}
