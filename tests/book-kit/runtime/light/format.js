// Decoders for the packs written by py/light/pipeline.py.
export const LOG = Float32Array.from({ length: 256 }, (_, i) => (2 ** (i / 255 * 14) - 1) / 256);
export const decodeLog = (c, scale = 1) => (2 ** (c * 14) - 1) / 256 * scale;

export function undelta8(a, n, k) {
  const o = new Uint8Array(n * k);
  for (let c = 0; c < k; c++) { let v = 0; for (let i = 0; i < n; i++) { v = (v + a[c * n + i]) & 255; o[i * k + c] = v; } }
  return o;
}
export function undelta32(a, n) {
  const o = new Int32Array(n); let v = 0;
  for (let i = 0; i < n; i++) { const z = (a[i] | (a[n + i] << 8) | (a[2 * n + i] << 16) | (a[3 * n + i] << 24)) >>> 0; v += (z >>> 1) ^ -(z & 1); o[i] = v; }
  return o;
}
const s8 = v => ((v << 24) >> 24) / 127;

export function decodeSH(A, name, n, scale) {
  const c = undelta8(A[name + '.c'], n, 3), d = undelta8(A[name + '.d'], n, 9), o = new Float32Array(n * 12);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const v = LOG[c[i * 3 + k]] * scale; o[i * 12 + k] = v;
    for (let j = 0; j < 3; j++) o[i * 12 + 3 + j * 3 + k] = s8(d[i * 9 + j * 3 + k]) * 2 * v;
  }
  return o;
}

export function decodeRGBE(a) {
  const n = a.length / 4, o = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const e = a[i * 4 + 3], f = e ? 2 ** (e - 136) : 0; for (let k = 0; k < 3; k++) o[i * 3 + k] = (a[i * 4 + k] + 0.5) * f; }
  return o;
}

// -> { n, light: Float32Array(n*4) E.rgb + sun, dir: Float32Array(n*3) }
export function decodeVertexLight(pk) {
  const m = pk.meta.vlight; if (!m) return null;
  const n = m.n, e = undelta8(pk.arrays['vl.e'], n, 3), d = undelta8(pk.arrays['vl.d'], n, 3), s = pk.arrays['vl.s'] ? undelta8(pk.arrays['vl.s'], n, 1) : null;
  const light = new Float32Array(n * 4), dir = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { light[i * 4 + k] = LOG[e[i * 3 + k]] * m.scale; dir[i * 3 + k] = s8(d[i * 3 + k]); }
    light[i * 4 + 3] = s ? s[i] / 255 : 1;
  }
  return { n, light, dir, hasSun: !!s };
}

export function decodeVolume(pk, v) {
  const n = v.dims[0] * v.dims[1] * v.dims[2], A = pk.arrays;
  const ind = decodeSH(A, v.name, n, v.scale), dir = v.direct ? decodeSH(A, v.name + 'x', n, v.scale) : new Float32Array(n * 12);
  const vis = undelta8(A[v.name + '.v'], n, 2), occ = undelta8(A[v.name + '.o'], n, 6);
  const sky = new Float32Array(n), sun = new Float32Array(n), sh = new Float32Array(n * 12);
  for (let i = 0; i < n; i++) { sky[i] = vis[i * 2] / 255; sun[i] = vis[i * 2 + 1] / 255; }
  for (let i = 0; i < n * 12; i++) sh[i] = ind[i] + dir[i];
  let kval = null;
  if (v.keys) { const q = A[v.name + '.kv']; kval = Float32Array.from(q, x => LOG[x] * v.kscale); }
  return { min: v.min, step: v.step, dims: v.dims, n, sh, ind, dir, hasDir: !!v.direct, sky, sun, occ, K: v.keys || 0, kid: v.keys ? A[v.name + '.k'] : null, kval };
}

export function decodeBind(pk) {
  const m = pk.meta, A = pk.arrays, out = new Map();
  let remap, index, uv;
  if (m.nv) {
    remap = undelta32(A.remap, m.nv); index = undelta32(A.index, m.ni);
    const u = undelta32(A.u, m.nv), v = undelta32(A.v, m.nv); uv = new Float32Array(m.nv * 2);
    for (let i = 0; i < m.nv; i++) { uv[i * 2] = u[i] / 65535; uv[i * 2 + 1] = v[i] / 65535; }
  }
  for (const e of m.entries) {
    if (e.lit === 'vertex') out.set(e.key, e);
    else out.set(e.key, { ...e, remap: remap.subarray(e.at, e.at + e.count), index: index.subarray(e.i0, e.i0 + e.ni), uv: uv.subarray(e.at * 2, (e.at + e.count) * 2) });
  }
  return out;
}
