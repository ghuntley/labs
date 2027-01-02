// Per-chapter packs of spoken lines. Each pack is a run of separate MP3 clips;
// VOICES gives every clip's byte length and duration.
import { VOICES } from './voices.js';

const REV = 'ae7affbc'; // content hash, written by tests/rendezvous-with-rama/stamp.mjs
export const packUrl = n => new URL(`../assets/voice/c${String(n).padStart(2, '0')}.bin?v=${REV}`, import.meta.url).href;

const index = {};
export function clips(n) {
  if (index[n]) return index[n];
  const v = VOICES[n]; if (!v) return null;
  const out = []; let o = 0;
  for (let i = 0; i < v.length; i += 2) { out.push({ o, len: v[i], dur: v[i + 1] / 100 }); o += v[i]; }
  return (index[n] = out);
}
// Seconds of audio for line i of chapter n, or 0. Field notes follow the lines.
export const duration = (n, i) => clips(n)?.[i]?.dur || 0;

export class Voices {
  constructor() { this.packs = new Map(); this.bufs = new Map(); this.keep = 0; }
  load(n) {
    if (!VOICES[n]) return Promise.resolve(null);
    let p = this.packs.get(n);
    if (!p) {
      p = { buf: null };
      p.ready = fetch(packUrl(n)).then(r => { if (!r.ok) throw new Error('voice ' + n); return r.arrayBuffer(); }).then(b => (p.buf = b)).catch(() => { this.packs.delete(n); return null; });
      this.packs.set(n, p);
      // keep only the neighbourhood and the chapter being played
      for (const k of this.packs.keys()) if (Math.abs(k - n) > 1 && k !== this.keep) this.packs.delete(k);
    }
    return p.ready;
  }
  has(n, i) { return !!this.packs.get(n)?.buf && duration(n, i) > 0; }
  decode(ctx, n, i) {
    const k = n + ':' + i;
    if (this.bufs.has(k)) return this.bufs.get(k);
    const p = this.packs.get(n), c = clips(n)?.[i];
    if (!p?.buf || !c?.len) return Promise.resolve(null);
    const job = new Promise((res, rej) => { const r = ctx.decodeAudioData(p.buf.slice(c.o, c.o + c.len), res, rej); r?.catch?.(rej); }).catch(() => null);
    this.bufs.set(k, job);
    if (this.bufs.size > 12) this.bufs.delete(this.bufs.keys().next().value);
    return job;
  }
}
