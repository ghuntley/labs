// Voice packs: one file per chapter holding every spoken line as its own clip.
// Layout: 'ESV1', u32 header length, JSON header { line id: [offset, bytes, ms] }, then the clips.
export const VOICE_MAGIC = 0x31565345;

export function parseVoicePack(buf) {
  const dv = new DataView(buf);
  if (buf.byteLength < 8 || dv.getUint32(0, true) !== VOICE_MAGIC) throw new Error('bad voice pack');
  const n = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), base = 8 + n;
  const clips = new Map();
  for (const k in head) { const [o, len, ms] = head[k]; clips.set(k, { at: base + o, len, sec: ms / 1000 }); }
  const bytes = k => { const c = clips.get(k); return c && buf.slice(c.at, c.at + c.len); };
  return { clips, bytes, when: k => Promise.resolve(bytes(k)) };
}

// Reads a pack as it arrives, so that early lines can be heard before the rest is in.
// push(Uint8Array) returns the pack once its header is complete; end() settles whatever never came.
export function streamVoicePack() {
  let buf = new Uint8Array(65536), got = 0, pack = null, over = false; const waiting = new Map();
  const grow = n => { if (n <= buf.length) return; const b = new Uint8Array(Math.max(n, buf.length * 2)); b.set(buf.subarray(0, got)); buf = b; };
  const has = c => c && c.at + c.len <= got;
  const bytes = k => { const c = pack.clips.get(k); return has(c) ? buf.buffer.slice(c.at, c.at + c.len) : undefined; };
  const settle = () => { for (const [k, list] of waiting) if (over || has(pack.clips.get(k))) { waiting.delete(k); for (const f of list) f(bytes(k)); } };
  return {
    push(chunk) {
      grow(got + chunk.length); buf.set(chunk, got); got += chunk.length;
      if (!pack && got >= 8) {
        const dv = new DataView(buf.buffer);
        if (dv.getUint32(0, true) !== VOICE_MAGIC) throw new Error('bad voice pack');
        const n = dv.getUint32(4, true);
        if (got >= 8 + n) {
          const { clips } = parseVoicePack(buf.buffer.slice(0, 8 + n));
          let size = 8 + n; for (const c of clips.values()) size = Math.max(size, c.at + c.len);
          grow(size);
          pack = { clips, bytes, when: k => has(clips.get(k)) || over || !clips.has(k) ? Promise.resolve(bytes(k)) : new Promise(r => { if (!waiting.has(k)) waiting.set(k, []); waiting.get(k).push(r); }) };
        }
      }
      if (pack) settle();
      return pack;
    },
    end() { over = true; if (pack) settle(); return pack; },
    get complete() { return !!pack && [...pack.clips.values()].every(has); },
  };
}

// Mouth movement for a clip: per frame, how far the jaw opens and how wide the lips spread, both 0..1.
export const MOUTH_HZ = 50;
export function mouthTrack(pcm, rate) {
  const n = Math.max(1, Math.round(rate / MOUTH_HZ)), len = Math.ceil(pcm.length / n), open = new Float32Array(len), wide = new Float32Array(len);
  for (let f = 0; f < len; f++) {
    let e = 0, d = 0; const a = f * n, b = Math.min(pcm.length, a + n);
    for (let i = a + 1; i < b; i++) { const x = pcm[i], y = x - pcm[i - 1]; e += x * x; d += y * y; }
    open[f] = Math.sqrt(e / n); wide[f] = e > 1e-9 ? Math.min(1, Math.sqrt(d / e) * rate / 24000) : 0;
  }
  const sorted = Float32Array.from(open).sort(), top = sorted[Math.floor((len - 1) * 0.92)] || 1;
  for (let f = 0; f < len; f++) {
    const v = Math.max(0, (open[f] / top - 0.12) / 0.88);
    // hissing consonants keep the teeth close
    open[f] = Math.min(1, v) ** 0.8 * (1 - 0.5 * Math.max(0, wide[f] - 0.5) * 2);
  }
  return { open, wide };
}
export function mouthAt(track, t, out = { open: 0, wide: 0 }) {
  const x = t * MOUTH_HZ, i = Math.floor(x);
  if (!track || i < 0 || i >= track.open.length) { out.open = out.wide = 0; return out; }
  const j = Math.min(track.open.length - 1, i + 1), k = x - i;
  out.open = track.open[i] + (track.open[j] - track.open[i]) * k; out.wide = track.wide[i] + (track.wide[j] - track.wide[i]) * k;
  return out;
}
