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
  const one = !!A[name + '.l'], c = undelta8(A[name + '.c'], n, 3), d = undelta8(A[name + (one ? '.l' : '.d')], n, one ? 3 : 9), o = new Float32Array(n * 12);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const v = LOG[c[i * 3 + k]] * scale; o[i * 12 + k] = v;
    for (let j = 0; j < 3; j++) o[i * 12 + 3 + j * 3 + k] = s8(d[one ? i * 3 + j : i * 9 + j * 3 + k]) * 2 * v;
  }
  return o;
}

export function decodeRGBE(a) {
  const n = a.length / 4, o = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const e = a[i * 4 + 3], f = e ? 2 ** (e - 136) : 0; for (let k = 0; k < 3; k++) o[i * 3 + k] = (a[i * 4 + k] + 0.5) * f; }
  return o;
}

// Per-vertex references into the sample table, stored beside the geometry.
export function decodeRefs(pk) {
  const m = pk.meta.vrefs; if (!m) return null;
  const a = undelta32(pk.arrays['vl.a'], m.n), b = undelta32(pk.arrays['vl.b'], m.n);
  for (let i = 0; i < m.n; i++) b[i] += a[i];
  return { n: m.n, a, b, w: pk.arrays['vl.w'] };
}

// -> { n, light: Float32Array(n*4) E.rgb + sun, dir: Float32Array(n*3) } per vertex when refs are given.
export function decodeVertexLight(pk, refs) {
  const S = decodeSamples(pk);
  if (!S || !refs) return S;
  const n = refs.n, light = new Float32Array(n * 4), dir = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = refs.a[i], b = refs.b[i], t = (refs.w[i] >> 4) / 15, k = (refs.w[i] & 15) / 8;
    for (let c = 0; c < 3; c++) {
      light[i * 4 + c] = (S.light[a * 4 + c] * (1 - t) + S.light[b * 4 + c] * t) * k;
      dir[i * 3 + c] = S.dir[a * 3 + c] * (1 - t) + S.dir[b * 3 + c] * t;
    }
    light[i * 4 + 3] = S.light[a * 4 + 3] * (1 - t) + S.light[b * 4 + 3] * t;
  }
  return { n, light, dir, hasSun: S.hasSun };
}

function decodeSamples(pk) {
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
  let kval = null, kid = v.keys ? A[v.name + '.k'] : null;
  if (v.keys) { const q = A[v.name + '.kv']; kval = Float32Array.from(q, x => LOG[x] * v.kscale); }
  if (kid instanceof Uint8Array) kid = Uint16Array.from(kid, x => x === 255 ? 65535 : x);
  let shares = null;
  if (v.shares?.length) {
    const G = v.shares.length, q = undelta8(A[v.name + '.g'], n, G); shares = {};
    v.shares.forEach((g, j) => { const a = shares[g] = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = q[i * G + j] / 252; });
  }
  return { min: v.min, step: v.step, dims: v.dims, n, sh, ind, dir, hasDir: !!v.direct, sky, sun, occ, K: v.keys || 0, kid, kval, shares };
}

// Does an entry limited to some variants exist in this one?
export const present = (e, v) => (!e.variants || [].concat(e.variants).includes(v)) && !(e.notIn && [].concat(e.notIn).includes(v));

// Bindings by host key. With a variant, only those that exist in it.
export function decodeBind(pk, variant) {
  const m = pk.meta, A = pk.arrays, out = new Map();
  let remap, index, uv;
  if (m.nv) {
    remap = undelta32(A.remap, m.nv); index = undelta32(A.index, m.ni);
    const u = undelta32(A.u, m.nv), v = undelta32(A.v, m.nv); uv = new Float32Array(m.nv * 2);
    for (let i = 0; i < m.nv; i++) { uv[i * 2] = u[i] / 65535; uv[i * 2 + 1] = v[i] / 65535; }
  }
  for (const e of m.entries) {
    if (variant !== undefined && !present(e, variant)) continue;
    const key = variant !== undefined && e.host ? e.host : e.key;
    if (e.lit === 'vertex') out.set(key, e);
    else out.set(key, { ...e, remap: remap.subarray(e.at, e.at + e.count), index: index.subarray(e.i0, e.i0 + e.ni), uv: uv.subarray(e.at * 2, (e.at + e.count) * 2) });
  }
  return out;
}
