// Ogg Opus helpers. Safari before 18.4 cannot read Ogg but decodes the same
// Opus packets inside a CAF container, so failed decodes are retried remuxed.

export function oggPackets(buf) {
  const b = new Uint8Array(buf), dv = new DataView(buf), packets = [];
  let p = 0, parts = [], len = 0, granule = 0;
  while (p + 27 <= b.length && b[p] === 0x4f && b[p + 1] === 0x67) {
    const n = b[p + 26], g = dv.getUint32(p + 6, true) + dv.getUint32(p + 10, true) * 2 ** 32;
    let q = p + 27 + n;
    for (let i = 0; i < n; i++) {
      const s = b[p + 27 + i]; parts.push(b.subarray(q, q + s)); q += s; len += s;
      if (s < 255) {
        let pk = parts[0];
        if (parts.length > 1) { pk = new Uint8Array(len); let o = 0; for (const x of parts) { pk.set(x, o); o += x.length; } }
        packets.push(pk); parts = []; len = 0;
      }
    }
    if (g < 2 ** 52) granule = g;
    p = q;
  }
  return { packets, granule };
}

function opusFrames(pk) {
  const c = pk[0] >> 3, ms = c < 12 ? [10, 20, 40, 60][c & 3] : c < 16 ? [10, 20][c & 1] : [2.5, 5, 10, 20][c & 3];
  const code = pk[0] & 3, n = code === 0 ? 1 : code < 3 ? 2 : pk[1] & 63;
  return Math.round(ms * 48) * n;
}

export function oggToCaf(buf) {
  const { packets, granule } = oggPackets(buf);
  const head = packets[0];
  if (!head || String.fromCharCode(...head.subarray(0, 8)) !== 'OpusHead') throw new Error('not ogg opus');
  const ch = head[9], pre = head[10] | (head[11] << 8), audio = packets.slice(2).filter(k => k.length);
  const fpp = opusFrames(audio[0]);
  const table = []; let bytes = 0;
  for (const k of audio) { bytes += k.length; const v = []; let n = k.length; v.push(n & 127); while ((n >>= 7)) v.push((n & 127) | 128); table.push(...v.reverse()); }
  const total = audio.length * fpp, valid = Math.max(0, Math.min(total - pre, granule - pre));
  const size = 8 + 44 + 24 + 12 + 24 + table.length + 16 + bytes;
  const out = new ArrayBuffer(size), dv = new DataView(out), u8 = new Uint8Array(out);
  let o = 0;
  const str = s => { for (const c of s) u8[o++] = c.charCodeAt(0); };
  const u32 = v => { dv.setUint32(o, v); o += 4; }, u64 = v => { u32(Math.floor(v / 2 ** 32)); u32(v >>> 0); };
  str('caff'); u32(0x10000);
  str('desc'); u64(32); dv.setFloat64(o, 48000); o += 8; str('opus'); u32(0); u32(0); u32(fpp); u32(ch); u32(0);
  str('chan'); u64(12); u32(((ch === 1 ? 100 : 101) << 16) | ch); u32(0); u32(0);
  str('pakt'); u64(24 + table.length); u64(audio.length); u64(valid); u32(pre); u32(total - pre - valid); u8.set(table, o); o += table.length;
  str('data'); u64(4 + bytes); u32(0);
  for (const k of audio) { u8.set(k, o); o += k.length; }
  return out;
}

let caf = false;
const raw = (ctx, buf) => new Promise((res, rej) => { const p = ctx.decodeAudioData(buf, res, rej); if (p?.catch) p.catch(rej); });

// Decode without detaching the caller's buffer.
export async function decode(ctx, buf) {
  if (caf) return raw(ctx, oggToCaf(buf));
  try { return await raw(ctx, buf.slice(0)); }
  catch (e) {
    let alt; try { alt = oggToCaf(buf); } catch { throw e; }
    const r = await raw(ctx, alt); caf = true; return r;
  }
}
