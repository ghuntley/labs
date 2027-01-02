// Decodes figure packs written by py/cast/pack.py.
function unplane(bytes, n, k, size) {
  const out = new Int32Array(n * k), m = n * k;
  for (let c = 0; c < k; c++) {
    let acc = 0; const base = c * n;
    for (let i = 0; i < n; i++) {
      let z = bytes[base + i] | (bytes[m + base + i] << 8);
      if (size === 4) z |= (bytes[2 * m + base + i] << 16) | (bytes[3 * m + base + i] << 24);
      acc += (z >>> 1) ^ -(z & 1); if (size === 2) acc &= 0xffff;
      out[i * k + c] = acc;
    }
  }
  return out;
}

function attr(pack, name, e) {
  const a = pack.arrays[name];
  if (e.e === 'q') {
    const q = unplane(a, e.n, e.k, e.b / 8), out = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) { const c = i % e.k; out[i] = e.o[c] + q[i] * e.s[c]; }
    return { array: out, size: e.k, normalized: false };
  }
  if (e.e === 'i') return { array: unplane(a, e.n, 1, 4), size: 1 };
  return { array: a, size: pack.stride[name], normalized: !!e.norm };
}

function morphs(arrays, name, M) {
  const out = {}; if (!M) return out;
  const I = unplane(arrays[`${name}.mi`], M.n, 1, 4), D = arrays[`${name}.md`], N = arrays[`${name}.mn`];
  M.names.forEach((k, j) => {
    const [o, n, s] = M.table[j], delta = new Float32Array(n * 3), normal = N ? new Float32Array(n * 3) : null;
    for (let i = 0; i < n * 3; i++) { delta[i] = D[o * 3 + i] * s; if (N) normal[i] = N[o * 3 + i] / 127; }
    out[k] = { index: Uint32Array.from(I.subarray(o, o + n)), delta, normal };
  });
  return out;
}

const bit = (a, i) => (a[i >> 3] >> (i & 7)) & 1;
const rigs = new WeakMap();
// Decodes a shared rig pack (topology, weights and face shapes common to every figure).
export function decodeRig(pack) {
  if (rigs.has(pack)) return rigs.get(pack);
  const r = { sets: pack.meta.sets || {}, parts: {} };
  for (const p of pack.meta.parts) {
    const attributes = {}; let index = null;
    for (const [k, e] of Object.entries(p.attrs)) { const d = attr(pack, `${p.name}.${k}`, e); if (k === 'index') index = d.array; else attributes[k] = d; }
    r.parts[p.name] = { ...p, attributes, index, morphs: morphs(pack.arrays, p.name, p.morphs), cache: {} };
  }
  rigs.set(pack, r); return r;
}

// Shared files a figure pack needs before it can be decoded.
export const needs = pack => [...new Set(pack.meta.parts.filter(p => p.ref).map(p => p.ref.file))];

function expand(pack, p, attributes, own, rig) {
  const R = rig.parts[p.ref.key], { lod, scale = 1, set, cut, relabel } = p.ref;
  if (!R || lod < R.first) throw new Error(`cast: rig lacks ${p.ref.key} at level ${lod}`);
  const n0 = R.prefix[lod], start = R.lods[lod][0], Idx = p.nv < 65536 ? Uint16Array : Uint32Array;
  let map = null, index, lods, regions;
  if (!cut) {
    const c = R.cache[lod] || (R.cache[lod] = {
      attributes: Object.fromEntries(Object.entries(R.attributes).map(([k, a]) => [k, { ...a, array: a.array.subarray(0, n0 * a.size) }])),
      index: Idx.from(R.index.subarray(start)), lods: R.lods.slice(lod).map(([s, n]) => [s - start, n]),
      regions: R.regions?.slice(lod).map(t => t.map(([r, s, n]) => [r, s - start, n])),
    });
    Object.assign(attributes, c.attributes); ({ index, lods, regions } = c);
  } else {
    const keep = pack.arrays[`${p.name}.keep`], drop = pack.arrays[`${p.name}.cut`];
    map = new Int32Array(n0).fill(-1); let m = 0; for (let i = 0; i < n0; i++) if (bit(keep, i)) map[i] = m++;
    for (const [k, a] of Object.entries(R.attributes)) {
      const o = new a.array.constructor(p.nv * a.size);
      for (let i = 0; i < n0; i++) if (map[i] >= 0) for (let c = 0; c < a.size; c++) o[map[i] * a.size + c] = a.array[i * a.size + c];
      attributes[k] = { ...a, array: o };
    }
    const total = R.index.length - start, at = new Int32Array(total / 3 + 1); let w = 0;
    for (let t = 0; t < total / 3; t++) { at[t] = w; if (!bit(drop, t)) w += 3; } at[total / 3] = w;
    index = new Idx(w);
    for (let t = 0; t < total / 3; t++) if (!bit(drop, t)) for (let c = 0; c < 3; c++) index[at[t] + c] = map[R.index[start + t * 3 + c]];
    const span = (s, n) => { const a = at[(s - start) / 3]; return [a, at[(s - start + n) / 3] - a]; };
    lods = R.lods.slice(lod).map(([s, n]) => span(s, n));
    regions = R.regions?.slice(lod).map(t => t.map(([r, s, n]) => [r, ...span(s, n)]).filter(x => x[2] > 0));
  }
  if (relabel && regions) regions = regions.map(t => t.map(([r, s, n]) => [relabel[r] || r, s, n]));
  const out = {};
  if (set) for (const k of rig.sets[set] || Object.keys(R.morphs)) {
    const M = R.morphs[k]; if (!M || own[k]) continue;
    let n = 0; while (n < M.index.length && M.index[n] < n0) n++;
    if (!n) continue;
    let I = M.index.subarray(0, n), D = M.delta.subarray(0, n * 3), N = M.normal && M.normal.subarray(0, n * 3);
    if (map) {
      const I2 = [], pick = []; for (let i = 0; i < n; i++) if (map[I[i]] >= 0) { I2.push(map[I[i]]); pick.push(i); }
      const take = A => { const o = new Float32Array(pick.length * 3); pick.forEach((i, j) => { o[j * 3] = A[i * 3]; o[j * 3 + 1] = A[i * 3 + 1]; o[j * 3 + 2] = A[i * 3 + 2]; }); return o; };
      I = Uint32Array.from(I2); D = take(D); N = N && take(N);
    }
    out[k] = { index: I, delta: D, normal: N, scale };
  }
  return { attributes, index, lods, regions, morphs: Object.assign(out, own) };
}

// -> { meta, parts: [{ ...part, attributes: { name: { array, size, normalized } }, index, morphs: { name: { index, delta, normal, scale? } } }] }
// shared: { file: pack } for the files needs(pack) lists.
export function decodeFigure(pack, shared = {}) {
  const { meta, arrays } = pack;
  if (meta.kind !== 'figure') throw new Error('not a figure pack');
  const parts = meta.parts.map(p => {
    const attributes = {}; let index = null;
    for (const [k, e] of Object.entries(p.attrs)) {
      const d = attr(pack, `${p.name}.${k}`, e);
      if (k === 'index') index = p.nv < 65536 ? Uint16Array.from(d.array) : Uint32Array.from(d.array); else attributes[k] = d;
    }
    const own = morphs(arrays, p.name, p.morphs);
    let out;
    if (p.ref) {
      const s = shared[p.ref.file]; if (!s) throw new Error(`cast: ${meta.id} needs ${p.ref.file}`);
      out = { ...p, ...expand(pack, p, attributes, own, decodeRig(s)) };
    } else out = { ...p, attributes, index, morphs: own };
    if (p.under) { const b = arrays[`${p.name}.under`]; out.underMask = new Uint8Array(p.nv); for (let i = 0; i < p.nv; i++) out.underMask[i] = bit(b, i); }
    return out;
  });
  return { meta, parts };
}
