// Raw DEFLATE decoder, used where the browser has no DecompressionStream for it
// (Safari before 16.4).
const LBASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEXT = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DBASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DEXT = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

// A flat lookup table indexed by the next `bits` bits of the stream.
function table(lens) {
  let bits = 1; for (const l of lens) if (l > bits) bits = l;
  const count = new Uint16Array(16), next = new Uint16Array(16);
  for (const l of lens) count[l]++; count[0] = 0;
  for (let i = 1, c = 0; i < 16; i++) { c = (c + count[i - 1]) << 1; next[i] = c; }
  const t = new Int32Array(1 << bits);
  lens.forEach((l, s) => {
    if (!l) return; let c = next[l]++, r = 0;
    for (let i = 0; i < l; i++) { r = (r << 1) | (c & 1); c >>= 1; }
    for (let i = r; i < t.length; i += 1 << l) t[i] = (s << 4) | l;
  });
  return { t, mask: (1 << bits) - 1 };
}
let fixed;

export function inflate(src) {
  let out = new Uint8Array(src.length * 3 + 1024), o = 0, i = 0, buf = 0, n = 0;
  const room = k => { if (o + k > out.length) { const b = new Uint8Array(Math.max(out.length * 2, o + k)); b.set(out.subarray(0, o)); out = b; } };
  const fill = () => { while (n < 24) { buf |= (src[i++] || 0) << n; n += 8; } };
  const get = k => { if (!k) return 0; fill(); const v = buf & ((1 << k) - 1); buf >>>= k; n -= k; return v; };
  const sym = T => { fill(); const e = T.t[buf & T.mask], l = e & 15; if (!l) throw new Error('corrupt data'); buf >>>= l; n -= l; return e >> 4; };
  for (let last = 0; !last;) {
    if (i > src.length + 8) throw new Error('truncated data');
    last = get(1); const type = get(2);
    if (type === 0) {
      i -= n >> 3; buf = n = 0;
      const len = src[i] | (src[i + 1] << 8); i += 4; room(len); out.set(src.subarray(i, i + len), o); o += len; i += len; continue;
    }
    if (type === 3) throw new Error('corrupt data');
    let L, D;
    if (type === 1) {
      fixed ||= [table(Array.from({ length: 288 }, (_, s) => (s < 144 ? 8 : s < 256 ? 9 : s < 280 ? 7 : 8))), table(new Array(30).fill(5))];
      [L, D] = fixed;
    } else {
      const nl = get(5) + 257, nd = get(5) + 1, nc = get(4) + 4, cl = new Array(19).fill(0);
      for (let k = 0; k < nc; k++) cl[ORDER[k]] = get(3);
      const C = table(cl), lens = [];
      while (lens.length < nl + nd) {
        const s = sym(C);
        if (s < 16) lens.push(s);
        else { const v = s === 16 ? lens[lens.length - 1] : 0; for (let r = s === 16 ? get(2) + 3 : s === 17 ? get(3) + 3 : get(7) + 11; r--;) lens.push(v); }
      }
      L = table(lens.slice(0, nl)); D = table(lens.slice(nl, nl + nd));
    }
    for (;;) {
      const s = sym(L);
      if (s < 256) { if (o === out.length) room(1); out[o++] = s; continue; }
      if (s === 256) break;
      const len = LBASE[s - 257] + get(LEXT[s - 257]), d = sym(D), dist = DBASE[d] + get(DEXT[d]);
      if (dist > o || len === undefined) throw new Error('corrupt data');
      room(len); for (let k = 0; k < len; k++, o++) out[o] = out[o - dist];
    }
  }
  return out.slice(0, o);
}
