// Decodes arrays written by py/attire/pack.py.
export function decode(pack, name) {
  const a = pack.arrays[name], e = pack.meta.enc?.[name];
  if (!a) return null;
  if (!e) return a;
  const [bits, k, n, lo, sc] = e, nb = bits >> 3, total = n * k, mod = 2 ** bits;
  const out = lo ? new Float32Array(total) : bits > 16 ? new Uint32Array(total) : bits > 8 ? new Uint16Array(total) : new Uint8Array(total);
  for (let c = 0; c < k; c++) {
    let v = 0; const l = lo ? lo[c] : 0, s = sc ? sc[c] : 1;
    for (let i = 0; i < n; i++) {
      let z = 0;
      for (let b = 0; b < nb; b++) z += a[(b * k + c) * n + i] * (b === 3 ? 16777216 : 1 << (8 * b));
      const d = z % 2 ? -(z + 1) / 2 : z / 2;
      v = (v + d + mod) % mod;
      out[i * k + c] = lo ? l + v * s : v;
    }
  }
  return out;
}

export function octDecode(q, max = 4095) {
  const n = q.length / 2, o = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    let x = q[i * 2] / max * 2 - 1, y = q[i * 2 + 1] / max * 2 - 1; const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) { const t = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = t; }
    const l = Math.hypot(x, y, z) || 1; o[i * 3] = x / l; o[i * 3 + 1] = y / l; o[i * 3 + 2] = z / l;
  }
  return o;
}
