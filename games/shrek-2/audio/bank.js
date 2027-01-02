// Fetching and decoding. Compressed bytes are kept; decoded buffers are made on demand.
import * as opus from './opus.js';

const ROOT = new URL('../', import.meta.url);
export const path = p => 'assets/audio/' + p;

export class Bank {
  constructor(assets) {
    this.assets = assets; this.files = new Map(); this.ctx = null;
  }
  url(p) { return this.assets?.url ? this.assets.url(path(p)) : new URL(path(p), ROOT).href; }
  fetch(p, kind = 'ogg') {
    let f = this.files.get(p);
    if (!f) {
      f = fetch(this.url(p)).then(r => { if (!r.ok) throw new Error(`${r.status} ${p}`); return kind === 'json' ? r.json() : r.arrayBuffer().then(opus.parse); });
      f.catch(e => { this.files.delete(p); console.warn('audio:', e.message); });
      this.files.set(p, f);
    }
    return f;
  }
  drop(p) { this.files.delete(p); }
  buffer({ rate, data, length }) {
    const b = this.ctx.createBuffer(data.length, Math.max(1, length), rate);
    data.forEach((d, i) => b.getChannelData(i).set(d)); return b;
  }
  async decode(p, rate = 24000, from = 0, len) {
    const [S] = await Promise.all([this.fetch(p), opus.ready()]);
    return this.buffer((len ?? S.length) > 48000 * 8 ? await opus.decodeSlowly(S, rate, from, len) : opus.decode(S, rate, from, len));
  }
}

/** 16-bit WAV bytes, for handing a mixed cue to offline tools. */
export function wav(data, rate) {
  const ch = data.length, n = data[0].length, b = new ArrayBuffer(44 + n * ch * 2), v = new DataView(b);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * ch * 2, true);
  const o = new Int16Array(b, 44);
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) o[i * ch + c] = Math.max(-32767, Math.min(32767, Math.round(data[c][i] * 32767)));
  return b;
}
