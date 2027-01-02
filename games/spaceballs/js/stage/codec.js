// Decoders for the baked packs written by tests/spaceballs/stage/export.py.

export function d16(a, n, k = 1) {
  const o = new Int32Array(n * k);
  for (let c = 0; c < k; c++) { let v = 0; for (let i = 0; i < n; i++) { v = (v + a[c * n + i]) & 0xffff; o[i * k + c] = v; } }
  return o;
}
export function d32(a, n, k = 1) {
  const o = new Int32Array(n * k);
  for (let c = 0; c < k; c++) {
    let v = 0; const b = c * n * 4;
    for (let i = 0; i < n; i++) {
      const z = (a[b + i] | (a[b + n + i] << 8) | (a[b + 2 * n + i] << 16) | (a[b + 3 * n + i] << 24)) >>> 0;
      v += (z >>> 1) ^ -(z & 1); o[i * k + c] = v;
    }
  }
  return o;
}
export function d8(a, n, k = 1) {
  const o = new Uint8Array(n * k);
  for (let c = 0; c < k; c++) { let v = 0; for (let i = 0; i < n; i++) { v = (v + a[c * n + i]) & 255; o[i * k + c] = v; } }
  return o;
}
export function pl8(a, n, k) { const o = new a.constructor(n * k); for (let c = 0; c < k; c++) for (let i = 0; i < n; i++) o[i * k + c] = a[c * n + i]; return o; }

export const HDR = Float32Array.from({ length: 256 }, (_, i) => (2 ** (i / 255 * 14) - 1) / 256);
export const encHdr = x => Math.max(0, Math.min(255, Math.round(Math.log2(1 + Math.max(0, x) * 256) / 14 * 255)));

export function decodeGeo(pk, m) {
  const n = m.n, P = new Float32Array(n * 3), N = new Float32Array(n * 3);
  if (m.p32) { const q = d32(pk.u8(m.p32), n, 3); for (let i = 0; i < n * 3; i++) P[i] = m.lo[i % 3] + q[i] * 0.0005; }
  else { const q = d16(pk.u16(m.p), n, 3); for (let i = 0; i < n * 3; i++) P[i] = m.lo[i % 3] + q[i] / 65535 * m.ext[i % 3]; }
  const o = d16(pk.u16(m.nr), n, 2), K = 16 / 32767;
  for (let i = 0; i < n; i++) {
    let x = ((o[i * 2] << 16) >> 16) * K, y = ((o[i * 2 + 1] << 16) >> 16) * K; const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) { const ox = x; x = (1 - Math.abs(y)) * (ox >= 0 ? 1 : -1); y = (1 - Math.abs(ox)) * (y >= 0 ? 1 : -1); }
    const l = 1 / Math.hypot(x, y, z); N[i * 3] = x * l; N[i * 3 + 1] = y * l; N[i * 3 + 2] = z * l;
  }
  const UV = Float32Array.from(d32(pk.u8(m.uv), n, 2), v => v / 4096);
  const S = m.s16 ? Uint16Array.from(d16(pk.u16(m.s), n)) : pk.u8(m.s);
  const idx = (r, c) => Uint32Array.from(d32(pk.u8(r), c));
  const g = { n, P, N, UV, S, I: idx(m.i, m.ni), surfs: m.surfs, m };
  g.lods = [g.I, ...(m.lods || []).map(([r, c]) => idx(r, c)), ...(m.pre || []).map(c => g.I.subarray(0, c))];
  if (m.c) { const c = m.cd === 2 ? d8(pk.u8(m.c), n, 1) : (m.cd ? d8 : pl8)(pk.u8(m.c), n, 3); g.C = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) g.C[i] = (c[m.cd === 2 ? (i / 3) | 0 : i] / 255) ** 2 * 2; }
  if (m.ao) g.ao = pk.u8(m.ao);
  if (m.ra) g.ra = pk.u8(m.ra);
  if (m.la) { g.la = d32(pk.u8(m.la), n); const b = d32(pk.u8(m.lb), n); g.lb = b.map((v, i) => v + g.la[i]); g.lw = pk.u8(m.lw); }
  if (m.lm) g.lm = Uint16Array.from(d16(pk.u16(m.lm), n, 2));
  if (m.pb) { g.pb = Float32Array.from(d32(pk.u8(m.pb), n, 4), v => v / 4096); g.pf = pk.u8(m.pf); }
  if (m.g) g.grp = pk.u8(m.g);
  return g;
}

// -> { E: Float32Array rgb, D: Float32Array xyz, S: Float32Array | null }
export function decodeLight(pk, l) {
  if (!l) return null;
  const n = l.e[1] / 3, e = d8(pk.u8(l.e), n, 3), d = d8(pk.u8(l.d), n, 3);
  return { n, E: Float32Array.from(e, v => HDR[v]), D: Float32Array.from(d, v => ((v << 24) >> 24) / 127), S: l.s ? Float32Array.from(pk.u8(l.s), v => v / 255) : null };
}
// -> Float32Array of 12 per probe: c0, cx, cy, cz
export function decodeSH(pk, l) {
  if (!l) return null;
  const n = l.c[1] / 3, c = d8(pk.u8(l.c), n, 3), d = pl8(pk.i8(l.d), n, 9), o = new Float32Array(n * 12);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const v = HDR[c[i * 3 + k]]; o[i * 12 + k] = v;
    for (let j = 0; j < 3; j++) o[i * 12 + 3 + j * 3 + k] = d[i * 9 + j * 3 + k] / 127 * 2 * v;
  }
  return { n, sh: o, S: l.s ? Float32Array.from(pk.u8(l.s), v => v / 255) : null };
}
