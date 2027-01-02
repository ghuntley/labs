// Decodes the arrays written by tests/blindsight/cast/codec.py.

export function get(pk, name) {
  const e = pk.enc?.[name], a = pk.v[name];
  if (!e) return a;
  if (e[0] === 'b') {
    const k = e[1], n = a.length / k, o = new a.constructor(a.length);
    for (let c = 0; c < k; c++) for (let i = 0; i < n; i++) o[i * k + c] = a[c * n + i];
    return o;
  }
  if (e[0] === 'i') {
    const n = a.length / 2, o = new Uint16Array(n); let v = 0;
    for (let i = 0; i < n; i++) { v = (v + (a[i] | (a[n + i] << 8))) & 0xffff; o[i] = v; }
    return o;
  }
  const [, k, step, lo] = e, n = a.length / (2 * k), o = new Float32Array(n * k), hi = n * k;
  for (let c = 0; c < k; c++) {
    let v = 0;
    for (let i = 0; i < n; i++) { const j = c * n + i; v = (v + (a[j] | (a[hi + j] << 8))) & 0xffff; o[i * k + c] = lo[c] + v * step; }
  }
  return o;
}

// { name: { idx, d } } sparse deltas.
export function morphs(pk, prefix, table) {
  const out = {};
  for (const [name, i, sc] of table || []) {
    const idx = get(pk, `${prefix}${i}i`), q = get(pk, `${prefix}${i}d`), d = new Float32Array(q.length);
    for (let j = 0; j < q.length; j++) d[j] = q[j] * sc;
    out[name] = { idx, d };
  }
  return out;
}

// Smooth vertex normals over shared vertices.
export function normals(P, T, out = new Float32Array(P.length)) {
  out.fill(0);
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    out[a] += x; out[a + 1] += y; out[a + 2] += z; out[b] += x; out[b + 1] += y; out[b + 2] += z; out[c] += x; out[c + 1] += y; out[c + 2] += z;
  }
  for (let i = 0; i < out.length; i += 3) { const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1; out[i] /= l; out[i + 1] /= l; out[i + 2] /= l; }
  return out;
}
