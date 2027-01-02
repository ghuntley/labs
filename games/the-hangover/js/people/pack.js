// Reads the packed models and motion written by tests/the-hangover/people/lib.py:
// zlib('HGP1', u32 length, JSON header, typed views).
const TYPES = { f32: Float32Array, i16: Int16Array, u16: Uint16Array, u8: Uint8Array, i8: Int8Array, u32: Uint32Array };

export async function unpack(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return decode(await inflate(bytes));
}

export function decode(raw) {
  if (raw.byteOffset % 4) raw = raw.slice();
  const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  if (dv.getUint32(0) !== 0x48475031) throw new Error('people: not a packed file');
  const n = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(raw.subarray(8, 8 + n))), base = raw.byteOffset + 8 + n;
  const v = {};
  for (const k in head.v) {
    const [t, off, count, d, codec] = head.v[k];
    if (codec) { v[k] = expand(new TYPES[t](count), raw, base + off, d, codec); continue; }
    const a = new TYPES[t](raw.buffer, base + off, count);
    if (d) for (let i = d; i < count; i++) a[i] += a[i - d];
    v[k] = a;
  }
  head.v = v;
  return head;
}

// 1: zigzag deltas stored one component at a time, low bytes first. 2: indices counted back from the next unused one.
function expand(a, raw, off, d, codec) {
  const n = a.length, size = a.BYTES_PER_ELEMENT, rows = n / d;
  const get = size === 1 ? i => raw[off + i] : size === 2 ? i => raw[off + i] | (raw[off + n + i] << 8) : i => (raw[off + i] | (raw[off + n + i] << 8) | (raw[off + 2 * n + i] << 16) | (raw[off + 3 * n + i] << 24)) >>> 0;
  if (codec === 2) { let hi = 0; for (let i = 0; i < n; i++) { const x = hi - get(i); a[i] = x; if (x >= hi) hi = x + 1; } return a; }
  for (let c = 0; c < d; c++) { let acc = 0; for (let r = 0, i = c * rows; r < rows; r++, i++) { const z = get(i); acc += (z >>> 1) ^ -(z & 1); a[r * d + c] = acc; } }
  return a;
}

async function inflate(bytes) {
  if (typeof DecompressionStream !== 'undefined') {
    try {
      const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
      return new Uint8Array(await new Response(s).arrayBuffer());
    } catch (e) { /* older engines: fall through */ }
  }
  return inflateJS(bytes);
}

// Small inflater for browsers without DecompressionStream (Safari before 16.4).
export function inflateJS(src) {
  let pos = 2, bit = 0, out = new Uint8Array(src.length * 4 + 1024), o = 0;
  const need = n => { if (o + n > out.length) { const b = new Uint8Array(Math.max(out.length * 2, o + n)); b.set(out); out = b; } };
  const bits = n => { let v = 0; for (let i = 0; i < n; i++) { v |= ((src[pos] >> bit) & 1) << i; if (++bit === 8) { bit = 0; pos++; } } return v; };
  const tree = lens => {
    const count = new Uint16Array(16), offs = new Uint16Array(16), sym = new Uint16Array(lens.length);
    for (const l of lens) count[l]++; count[0] = 0;
    for (let i = 1; i < 16; i++) offs[i] = offs[i - 1] + count[i - 1];
    lens.forEach((l, i) => { if (l) sym[offs[l]++] = i; });
    return { count, sym };
  };
  const read = t => { let code = 0, first = 0, idx = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const c = t.count[l]; if (code - c < first) return t.sym[idx + code - first]; idx += c; first = (first + c) << 1; code <<= 1; } throw new Error('inflate'); };
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  const ORD = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  let fixedL, fixedD, last;
  do {
    last = bits(1); const type = bits(2);
    if (type === 0) {
      if (bit) { bit = 0; pos++; }
      const n = src[pos] | (src[pos + 1] << 8); pos += 4; need(n); out.set(src.subarray(pos, pos + n), o); o += n; pos += n; continue;
    }
    let L, D;
    if (type === 1) {
      if (!fixedL) { fixedL = tree(Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8))); fixedD = tree(new Array(30).fill(5)); }
      L = fixedL; D = fixedD;
    } else {
      const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = new Array(19).fill(0);
      for (let i = 0; i < nc; i++) cl[ORD[i]] = bits(3);
      const C = tree(cl), lens = [];
      while (lens.length < nl + nd) {
        const s = read(C);
        if (s < 16) lens.push(s);
        else { const [v, r] = s === 16 ? [lens[lens.length - 1], 3 + bits(2)] : s === 17 ? [0, 3 + bits(3)] : [0, 11 + bits(7)]; for (let i = 0; i < r; i++) lens.push(v); }
      }
      L = tree(lens.slice(0, nl)); D = tree(lens.slice(nl));
    }
    for (;;) {
      const s = read(L);
      if (s < 256) { need(1); out[o++] = s; continue; }
      if (s === 256) break;
      const len = LB[s - 257] + bits(LE[s - 257]), ds = read(D), dist = DB[ds] + bits(DE[ds]);
      need(len); for (let i = 0; i < len; i++, o++) out[o] = out[o - dist];
    }
  } while (!last);
  return out.slice(0, o);
}
