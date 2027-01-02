// Decodes Ogg Opus with a bundled libopus, so every browser gets the same samples at the same offsets.
// Positions are in 48 kHz samples, as in the Ogg stream itself.

const PREROLL = 3840; // 80 ms of run-in before a clip cut from the middle of a stream
let lib = null, loading = null;

export function ready() {
  return (loading ||= import('./vendor/opus-wasm.js').then(async ({ default: b64 }) => {
    const s = atob(b64), bytes = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
    const stop = () => { throw new Error('opus decoder aborted'); };
    const { instance } = await WebAssembly.instantiate(bytes, { a: { a: Math.cos, b: stop, c() {}, d: stop, e: () => 0, f: () => 0 } });
    const e = instance.exports; e.h();
    const inp = e.j(8192), out = e.j(5760 * 8 * 4), map = e.j(8);
    lib = { e, inp, out, map, u8: new Uint8Array(e.g.buffer), f32: new Float32Array(e.g.buffer) };
  }).catch(err => { loading = null; throw err; }));
}

function samples(p) {
  const c = p[0] >> 3, n = p[0] & 3;
  const one = c < 12 ? [480, 960, 1920, 2880][c & 3] : c < 16 ? [480, 960][c & 1] : [120, 240, 480, 960][c & 3];
  return one * (n === 0 ? 1 : n < 3 ? 2 : p[1] & 63);
}

/** Reads the packet table of an Ogg Opus file. */
export function parse(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const packets = []; let i = 0, part = null, end = 0;
  while (i + 27 <= b.length && b[i] === 0x4f && b[i + 1] === 0x67) {
    const gran = v.getUint32(i + 6, true), n = b[i + 26]; let at = i + 27 + n, start = at;
    if (gran !== 0xffffffff) end = gran;
    for (let k = 0; k < n; k++) {
      const l = b[i + 27 + k]; at += l;
      if (l < 255) {
        let p = b.subarray(start, at);
        if (part) { const q = new Uint8Array(part.length + p.length); q.set(part); q.set(p, part.length); p = q; part = null; }
        packets.push(p); start = at;
      }
    }
    if (at > start) { const p = b.subarray(start, at); if (part) { const q = new Uint8Array(part.length + p.length); q.set(part); q.set(p, part.length); part = q; } else part = p; }
    i = at;
  }
  const h = packets[0];
  if (!h || String.fromCharCode(...h.subarray(0, 8)) !== 'OpusHead') throw new Error('not an Ogg Opus file');
  const ch = h[9], skip = h[10] | (h[11] << 8), fam = h[18];
  const frames = packets.slice(2), pos = new Int32Array(frames.length + 1);
  for (let k = 0; k < frames.length; k++) pos[k + 1] = pos[k] + samples(frames[k]);
  return { ch, skip, frames, pos, length: Math.max(0, end - skip),
    streams: fam ? h[19] : 1, coupled: fam ? h[20] : ch - 1, map: fam ? [...h.subarray(21, 21 + ch)] : ch === 2 ? [0, 1] : [0] };
}

function* run(S, rate, from, len) {
  const { e, inp, out, map, u8, f32 } = lib, div = 48000 / rate, ch = S.ch;
  len = Math.max(0, Math.min(len ?? S.length - from, S.length - from));
  const total = Math.floor(len / div), data = Array.from({ length: ch }, () => new Float32Array(total));
  const a = from + S.skip, z = a + len;
  let k = 0;
  if (a > PREROLL) { let lo = 0, hi = S.frames.length; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S.pos[m] <= a - PREROLL) lo = m; else hi = m - 1; } k = lo; }
  u8.set(S.map, map);
  const d = e.i(rate, ch, S.streams, S.coupled, map, 0, 0);
  if (!d) throw new Error('opus decoder failed to start');
  try {
    for (let n = 0; k < S.frames.length && S.pos[k] < z; k++) {
      const p = S.frames[k]; u8.set(p, inp);
      const got = e.k(d, inp, p.length, out); if (got <= 0) continue;
      const off = Math.round((S.pos[k] - a) / div), s0 = Math.max(0, -off), s1 = Math.min(got, total - off);
      if (s1 > s0) for (let c = 0; c < ch; c++) { const base = (out >> 2) + c * got; data[c].set(f32.subarray(base + s0, base + s1), off + s0); }
      if (++n % 150 === 0) yield;
    }
  } finally { e.l(d); e.m(d); }
  return { rate, data, length: total };
}

/** Decodes [from, from + len) at `rate` (24000 or 48000). -> { rate, data: [Float32Array], length } */
export function decode(S, rate = 48000, from = 0, len) { const g = run(S, rate, from, len); let r; while (!(r = g.next()).done); return r.value; }
/** The same in slices, leaving the page responsive. */
export async function decodeSlowly(S, rate = 48000, from = 0, len) {
  const g = run(S, rate, from, len); let r;
  while (!(r = g.next()).done) await new Promise(res => setTimeout(res, 0));
  return r.value;
}
