// Stable id of a spoken clip: FNV-1a over voice and text.
export function voiceKey(voice, text) {
  let h = 0x811c9dc5;
  const s = voice + '|' + text;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

// Voice packs, one per chapter: 'HSV1', u32 header length, JSON { key: [offset, bytes, ms] }, then MP3 clips.
export function parsePack(buf) {
  const dv = new DataView(buf);
  if (buf.byteLength < 8 || dv.getUint32(0) !== 0x48535631) throw new Error('bad voice pack');
  const n = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), base = 8 + n, clips = new Map();
  for (const k in head) { const [o, len, ms] = head[k]; clips.set(k, { at: base + o, len, sec: ms / 1000 }); }
  return { clips, bytes: k => { const c = clips.get(k); return c && buf.slice(c.at, c.at + c.len); } };
}
export const linesOf = ch => ch.steps.flatMap(s => (s.t === 'choice' ? [s.say, ...s.opts.flatMap(o => o.lines)] : s.lines));
