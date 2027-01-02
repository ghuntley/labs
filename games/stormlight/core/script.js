// Every spoken line of a chapter, in reading order, and the format of the
// per-chapter voice packs that hold their recordings.
import { hash } from './util.js';

/** Identity of a line inside one chapter. Clues are spoken by the narrator. */
export const lineKey = (who, text) => hash(`${who || ''}\u0001${text}`);

export function scriptOf(ch) {
  const out = [], seen = new Set();
  const add = (kind, who, text, o) => {
    if (!text) return; const key = lineKey(who, text); if (seen.has(key)) return; seen.add(key);
    out.push({ i: out.length, key, kind, who: who || '', text, ...o });
  };
  if (ch.epigraph) add('epi', '', ch.epigraph, { beat: -1, pov: ch.pov });
  ch.beats.forEach((b, beat) => {
    const pov = b.pov || ch.pov, o = { beat, pov };
    for (const [w, t] of b.lines || []) add(w ? 'say' : 'narr', w, t, o);
    for (const c of b.choices || []) { add('opt', pov, c.text, { ...o, tone: c.tone }); for (const [w, t] of c.reply || []) add(w ? 'say' : 'narr', w, t, { ...o, reply: 1 }); }
    for (const r of b.rounds || []) {
      add('claim', b.npc, r.claim, o);
      for (const c of r.options) { add('opt', pov, c.text, { ...o, good: !!c.good }); add('retort', b.npc, c.reply, { ...o, good: !!c.good }); }
    }
    if (b.words) add('oath', pov, b.words, o);
    for (const it of b.items || []) add('clue', '', it.text, { ...o, item: it.name });
    for (const [w, t] of b.after || []) add(w ? 'say' : 'narr', w, t, { ...o, after: 1 });
  });
  return out;
}

/** A chapter's voice pack: 'SLV1', u32 header size, JSON { s: pre-skip, f: samples per frame, c: [[key, bytes, centiseconds, mood], ...] },
 *  then each clip's Opus packets, each prefixed with a one- or two-byte length. */
export function parseVoices(buf) {
  const dv = new DataView(buf);
  if (buf.byteLength < 8 || dv.getUint32(0) !== 0x534c5631) throw new Error('Bad voice pack');
  const n = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), clips = new Map();
  let off = 8 + n;
  for (const [key, len, cs, mood] of head.c) { clips.set(key, { key, data: new Uint8Array(buf, off, len), dur: cs / 100, mood: mood || 0 }); off += len; }
  if (off !== buf.byteLength) throw new Error('Truncated voice pack');
  return { clips, skip: head.s ?? 312, frame: head.f ?? 2880 };
}
export function packets(d) {
  const out = []; let i = 0;
  while (i < d.length) { let n = d[i++]; if (n & 128) n = (n & 127) | (d[i++] << 7); out.push(d.subarray(i, i + n)); i += n; }
  return out;
}
const CRC = new Uint32Array(256).map((_, i) => { let r = i << 24; for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1; return r >>> 0; });
/** Wraps mono Opus packets in an Ogg stream the browser can decode. */
export function oggOpus(pk, skip = 312, frame = 2880) {
  const pages = []; let seq = 0, total = 0;
  const page = (list, flags, gran) => {
    const lace = []; let size = 0;
    for (const p of list) { let n = p.length; size += n; while (n >= 255) { lace.push(255); n -= 255; } lace.push(n); }
    const b = new Uint8Array(27 + lace.length + size), v = new DataView(b.buffer);
    b.set([79, 103, 103, 83, 0, flags]); v.setUint32(6, gran, true); v.setUint32(14, 1, true); v.setUint32(18, seq++, true); b[26] = lace.length; b.set(lace, 27);
    let o = 27 + lace.length; for (const p of list) { b.set(p, o); o += p.length; }
    let c = 0; for (let i = 0; i < b.length; i++) c = ((c << 8) ^ CRC[((c >>> 24) ^ b[i]) & 255]) >>> 0;
    v.setUint32(22, c, true); pages.push(b); total += b.length;
  };
  const h = new Uint8Array(19), hv = new DataView(h.buffer); h.set([79, 112, 117, 115, 72, 101, 97, 100, 1, 1]); hv.setUint16(10, skip, true); hv.setUint32(12, 24000, true);
  page([h], 2, 0); page([new Uint8Array([79, 112, 117, 115, 84, 97, 103, 115, 0, 0, 0, 0, 0, 0, 0, 0])], 0, 0);
  for (let i = 0; i < pk.length; i += 50) { const part = pk.slice(i, i + 50), end = i + part.length; page(part, end >= pk.length ? 4 : 0, end * frame); }
  const out = new Uint8Array(total); let o = 0; for (const p of pages) { out.set(p, o); o += p.length; }
  return out.buffer;
}
