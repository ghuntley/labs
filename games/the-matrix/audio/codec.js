// Ogg Opus demuxing and random-access decoding.
// Every browser decodes through the bundled libopus build (assets/audio/opus.wasm), so output is sample-exact
// and identical on iOS Safari, Android and desktop, and any slice of a file decodes on its own.
// Where WebAssembly is unavailable the browser's own decoder is used on the same slices.

export const RATE = 48000;
const PREROLL = 9600;   // 200 ms decoded and discarded before a seek point, so the decoder has converged

export function opusFrames(pk) {
  const c = pk[0] >> 3, ms = c < 12 ? [10, 20, 40, 60][c & 3] : c < 16 ? [10, 20][c & 1] : [2.5, 5, 10, 20][c & 3];
  const code = pk[0] & 3, n = code === 0 ? 1 : code < 3 ? 2 : pk[1] & 63;
  return Math.round(ms * 48) * n;
}

// -> {bytes, ch, pre, packets, at (first decoded sample of each packet, before pre-skip), length}
export function demux(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf), dv = new DataView(b.buffer, b.byteOffset, b.byteLength), all = [];
  let p = 0, parts = [], len = 0, granule = 0;
  while (p + 27 <= b.length && b[p] === 0x4f && b[p + 1] === 0x67) {
    const n = b[p + 26], g = dv.getUint32(p + 6, true) + dv.getUint32(p + 10, true) * 2 ** 32;
    let q = p + 27 + n;
    for (let i = 0; i < n; i++) {
      const s = b[p + 27 + i]; parts.push(b.subarray(q, q + s)); q += s; len += s;
      if (s < 255) {
        let pk = parts[0];
        if (parts.length > 1) { pk = new Uint8Array(len); let o = 0; for (const x of parts) { pk.set(x, o); o += x.length; } }
        all.push(pk); parts = []; len = 0;
      }
    }
    if (g < 2 ** 52) granule = g;
    p = q;
  }
  const head = all[0];
  if (!head || String.fromCharCode.apply(null, head.subarray(0, 8)) !== 'OpusHead') throw new Error('not ogg opus');
  const ch = head[9], pre = head[10] | (head[11] << 8), packets = all.slice(2).filter(k => k.length);
  const at = new Float64Array(packets.length + 1);
  for (let i = 0; i < packets.length; i++) at[i + 1] = at[i] + opusFrames(packets[i]);
  return { ch, pre, head, tags: all[1], packets, at, length: Math.max(0, Math.min(at[packets.length], granule || at[packets.length]) - pre), size: b.length };
}

function find(S, s) {   // packet holding raw sample s
  let lo = 0, hi = S.packets.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S.at[m] <= s) lo = m; else hi = m - 1; }
  return lo;
}

// ---------------------------------------------------------------- libopus in WebAssembly
export async function wasmCodec(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, { wasi_snapshot_preview1: { random_get: () => 0 } });
  const X = instance.exports; X._initialize?.();
  const IN = 8192, MAX = 5760, pin = X.alloc(IN), pout = X.alloc(MAX * 2 * 4);
  let u8, f32;
  const view = () => { if (!u8 || u8.buffer !== X.memory.buffer) { u8 = new Uint8Array(X.memory.buffer); f32 = new Float32Array(X.memory.buffer); } };
  const pool = { 1: [], 2: [] };
  const take = ch => { const d = pool[ch].pop(); if (d) { X.reset(d); return d; } const n = X.create(RATE, ch); if (!n) throw new Error('opus init'); return n; };

  // A cursor reads forward through one stream.
  function cursor(S, start = 0) {
    if (S.ch !== 1 && S.ch !== 2) throw new Error('unsupported channels');
    const d = take(S.ch), raw = start + S.pre;
    let i = find(S, Math.max(0, raw - PREROLL)), pos = 0, held = 0, live = true, drop = raw - S.at[i];
    const hold = new Float32Array(MAX * S.ch);
    const C = {
      ch: S.ch,
      // Fill out[c][off .. off+n) and return the samples written.
      read(out, off, n) {
        let w = 0;
        while (w < n && live) {
          if (!held) {
            if (i >= S.packets.length) break;
            const pk = S.packets[i++]; view();
            if (pk.length > IN) break;
            u8.set(pk, pin);
            const k = X.decode(d, pin, pk.length, pout, MAX);
            if (k <= 0) break;
            held = k; pos = 0;
            if (drop) { const s = Math.min(drop, k); drop -= s; pos = s; held -= s; if (!held) continue; }
            view(); hold.set(f32.subarray(pout >> 2, (pout >> 2) + k * S.ch));
          }
          const k = Math.min(held, n - w);
          if (S.ch === 1) out[0].set(hold.subarray(pos, pos + k), off + w);
          else { const L = out[0], R = out[1]; for (let j = 0, s = pos * 2, o = off + w; j < k; j++, s += 2, o++) { L[o] = hold[s]; R[o] = hold[s + 1]; } }
          pos += k; held -= k; w += k;
        }
        return w;
      },
      close() { if (live) { live = false; pool[S.ch].push(d); } },
    };
    return C;
  }
  return {
    kind: 'wasm', cursor,
    // Synchronous decode of [start, start+n) samples at 48 kHz -> [Float32Array per channel]
    slice(S, start, n) {
      const out = []; for (let c = 0; c < S.ch; c++) out.push(new Float32Array(n));
      const C = cursor(S, start); C.read(out, 0, n); C.close(); return out;
    },
  };
}

// ---------------------------------------------------------------- fallback: the browser's decoder on re-muxed slices
let CRC;
function crc(b) {
  if (!CRC) { CRC = new Uint32Array(256); for (let i = 0; i < 256; i++) { let r = i << 24; for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1; CRC[i] = r >>> 0; } }
  let c = 0; for (let i = 0; i < b.length; i++) c = ((c << 8) ^ CRC[((c >>> 24) ^ b[i]) & 255]) >>> 0; return c;
}
export function mux(head, tags, packets, pre, length) {
  const pages = []; let seq = 0;
  const page = (pks, flags, gran) => {
    const lace = []; let n = 0;
    for (const k of pks) { let l = k.length; n += l; while (l >= 255) { lace.push(255); l -= 255; } lace.push(l); }
    const b = new Uint8Array(27 + lace.length + n), dv = new DataView(b.buffer);
    b.set([0x4f, 0x67, 0x67, 0x53, 0, flags]); dv.setUint32(6, gran, true); dv.setUint32(14, 1, true); dv.setUint32(18, seq++, true);
    b[26] = lace.length; b.set(lace, 27); let o = 27 + lace.length; for (const k of pks) { b.set(k, o); o += k.length; }
    dv.setUint32(22, crc(b), true); pages.push(b);
  };
  const h = head.slice(); h[10] = pre & 255; h[11] = pre >> 8;
  page([h], 2, 0); page([tags], 0, 0);
  let g = 0, grp = [], segs = 0;
  packets.forEach((k, i) => {
    grp.push(k); segs += Math.floor(k.length / 255) + 1; g += opusFrames(k);
    if (i === packets.length - 1) page(grp, 4, Math.min(g, pre + length));
    else if (segs > 200) { page(grp, 0, g); grp = []; segs = 0; }
  });
  const out = new Uint8Array(pages.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of pages) { out.set(p, o); o += p.length; }
  return out.buffer;
}

// The same packets in a CAF container, which Safari before 18.4 reads when it cannot read Ogg.
export function caf(ch, packets) {
  const fpp = opusFrames(packets[0]), table = []; let bytes = 0;
  for (const k of packets) { bytes += k.length; const v = [k.length & 127]; let n = k.length; while ((n >>= 7)) v.push((n & 127) | 128); for (let i = v.length - 1; i >= 0; i--) table.push(v[i]); }
  const out = new ArrayBuffer(8 + 44 + 24 + 12 + 24 + table.length + 16 + bytes), dv = new DataView(out), u8 = new Uint8Array(out);
  let o = 0;
  const str = s => { for (let i = 0; i < s.length; i++) u8[o++] = s.charCodeAt(i); };
  const u32 = v => { dv.setUint32(o, v); o += 4; }, u64 = v => { u32(Math.floor(v / 2 ** 32)); u32(v >>> 0); };
  str('caff'); u32(0x10000);
  str('desc'); u64(32); dv.setFloat64(o, RATE); o += 8; str('opus'); u32(0); u32(0); u32(fpp); u32(ch); u32(0);
  str('chan'); u64(12); u32(((ch === 1 ? 100 : 101) << 16) | ch); u32(0); u32(0);
  str('pakt'); u64(24 + table.length); u64(packets.length); u64(packets.length * fpp); u32(0); u32(0); u8.set(table, o); o += table.length;
  str('data'); u64(4 + bytes); u32(0);
  for (const k of packets) { u8.set(k, o); o += k.length; }
  return out;
}

export function nativeCodec(ctx) {
  const raw = buf => new Promise((res, rej) => { const p = ctx.decodeAudioData(buf, res, rej); if (p && p.catch) p.catch(rej); });
  let useCaf = false;
  const decode = async (S, pks, len) => {
    if (useCaf) return raw(caf(S.ch, pks));
    try { return await raw(mux(S.head, S.tags, pks, 0, len)); }
    catch (e) { let b; try { b = await raw(caf(S.ch, pks)); } catch { throw e; } useCaf = true; return b; }
  };
  return {
    kind: 'native',
    async slice(S, start, n) {
      const r = start + S.pre, i = find(S, Math.max(0, r - PREROLL)), j = find(S, r + n);
      const pre = r - S.at[i];
      // Decoders differ on how much pre-skip they honour, so decode the lead-in and cut it here.
      const buf = await decode(S, S.packets.slice(i, j + 1), pre + n);
      const out = [];
      for (let c = 0; c < S.ch; c++) { const d = buf.getChannelData(Math.min(c, buf.numberOfChannels - 1)); out.push(new Float32Array(n)); out[c].set(d.subarray(pre, pre + n)); }
      return out;
    },
  };
}

// A cursor over fully decoded audio, for the fallback path.
export function pcmCursor(chans, start = 0) {
  let p = start;
  return { ch: chans.length, close() {}, read(out, off, n) {
    const k = Math.max(0, Math.min(n, chans[0].length - p));
    for (let c = 0; c < chans.length; c++) out[c].set(chans[c].subarray(p, p + k), off);
    p += k; return k;
  } };
}

// ---------------------------------------------------------------- continuous resampling for streamed chunks
// Windowed-sinc interpolation that carries state from one chunk to the next, so chunk joins stay seamless.
const TAPS = 6, PHASES = 256, tables = {};
function table(ratio) {
  const key = ratio.toFixed(5); if (tables[key]) return tables[key];
  const t = new Float32Array(PHASES * TAPS * 2), cut = Math.min(1, 1 / ratio) * 0.95;
  for (let p = 0; p < PHASES; p++) {
    let sum = 0;
    for (let k = 0; k < TAPS * 2; k++) {
      const x = k - TAPS + 1 - p / PHASES, a = Math.PI * x * cut;
      const w = 0.5 + 0.5 * Math.cos(Math.PI * x / TAPS), v = (Math.abs(x) < 1e-9 ? 1 : Math.sin(a) / a) * w;
      t[p * TAPS * 2 + k] = v; sum += v;
    }
    for (let k = 0; k < TAPS * 2; k++) t[p * TAPS * 2 + k] /= sum;
  }
  return (tables[key] = t);
}
// pull(n) -> [Float32Array] of n input samples. Returns next(m) -> [Float32Array] of m output samples.
export function resampler(pull, ch, from, to) {
  if (from === to) return pull;
  const ratio = from / to, t = table(ratio), W = TAPS * 2;
  let buf = []; for (let c = 0; c < ch; c++) buf.push(new Float32Array(TAPS - 1));
  let pos = 0;
  return m => {
    const need = Math.floor(pos + m * ratio) + W + 1 - buf[0].length;
    if (need > 0) { const add = pull(need); buf = buf.map((b, c) => { const y = new Float32Array(b.length + need); y.set(b); y.set(add[c], b.length); return y; }); }
    const out = []; for (let c = 0; c < ch; c++) out.push(new Float32Array(m));
    for (let i = 0; i < m; i++) {
      const x = pos + i * ratio, s = Math.floor(x), o = Math.floor((x - s) * PHASES) * W;
      for (let c = 0; c < ch; c++) { const b = buf[c]; let v = 0; for (let k = 0; k < W; k++) v += b[s + k] * t[o + k]; out[c][i] = v; }
    }
    pos += m * ratio; const adv = Math.floor(pos); pos -= adv;
    buf = buf.map(b => b.slice(adv));
    return out;
  };
}
