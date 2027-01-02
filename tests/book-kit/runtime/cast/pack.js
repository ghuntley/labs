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

// -> { meta, parts: [{ ...part, attributes: { name: { array, size, normalized } }, index, morphs: { name: { index, delta, normal } } }] }
export function decodeFigure(pack) {
  const { meta, arrays } = pack;
  if (meta.kind !== 'figure') throw new Error('not a figure pack');
  const parts = meta.parts.map(p => {
    const attributes = {}; let index = null;
    for (const [k, e] of Object.entries(p.attrs)) {
      const d = attr(pack, `${p.name}.${k}`, e);
      if (k === 'index') index = p.nv < 65536 ? Uint16Array.from(d.array) : Uint32Array.from(d.array); else attributes[k] = d;
    }
    const morphs = {};
    if (p.morphs) {
      const I = unplane(arrays[`${p.name}.mi`], p.morphs.n, 1, 4), D = arrays[`${p.name}.md`], N = arrays[`${p.name}.mn`];
      p.morphs.names.forEach((name, j) => {
        const [o, n, s] = p.morphs.table[j], delta = new Float32Array(n * 3), normal = N ? new Float32Array(n * 3) : null;
        for (let i = 0; i < n * 3; i++) { delta[i] = D[o * 3 + i] * s; if (N) normal[i] = N[o * 3 + i] / 127; }
        morphs[name] = { index: Uint32Array.from(I.subarray(o, o + n)), delta, normal };
      });
    }
    return { ...p, attributes, index, morphs };
  });
  return { meta, parts };
}
