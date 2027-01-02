// Recorded voices, one pack per chapter. Each line is its own small MP3 inside the pack.
import { VOICES } from './voices.js';

const REV = '37cf68b5'; // set by tests/azad/stamp.mjs
const url = f => new URL(`../assets/voice/${f}.bin?v=${REV}`, import.meta.url).href;
const entry = l => VOICES[l.ch]?.[l.key];
export const lengthOf = l => (entry(l)?.[2] || 0) / 1000;

export function decode(c, bytes) { return new Promise((res, rej) => { const p = c.decodeAudioData(bytes, res, rej); if (p && p.then) p.then(res, rej); }); }

function envelope(buf) {
  const d = buf.getChannelData(0), step = Math.floor(buf.sampleRate / 30), n = Math.ceil(d.length / step), e = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; const end = Math.min(d.length, (i + 1) * step); for (let j = i * step; j < end; j += 4) s += d[j] * d[j]; e[i] = Math.min(1, Math.sqrt(s / (step / 4)) * 6); }
  return e;
}

export class Voices {
  constructor() { this.packs = new Map(); this.cache = new Map(); this.now = null; this.held = null; }
  load(ch) {
    if (!VOICES[ch]) return Promise.resolve(null);
    if (!this.packs.has(ch)) {
      this.packs.set(ch, fetch(url(ch)).then(r => { if (!r.ok) throw new Error(ch); return r.arrayBuffer(); }).catch(() => { this.packs.delete(ch); return null; }));
      for (const k of this.packs.keys()) if (this.packs.size > 3 && k !== ch && k !== 'common') this.packs.delete(k);
    }
    return this.packs.get(ch);
  }
  get(c, l) {
    const e = entry(l); if (!e) return Promise.resolve(null);
    if (!this.cache.has(l.id)) {
      this.cache.set(l.id, this.load(l.ch).then(b => (b ? decode(c, b.slice(e[0], e[0] + e[1])) : null)).then(buf => (buf ? { buf, env: envelope(buf) } : null)).catch(() => null));
      if (this.cache.size > 10) this.cache.delete(this.cache.keys().next().value);
    }
    return this.cache.get(l.id);
  }
  /** Resolves with the clip, or null if it cannot be had within `wait` seconds. */
  ready(c, l, wait) { return Promise.race([this.get(c, l), new Promise(r => setTimeout(() => r(null), wait * 1000))]); }
  play(c, out, l, clip, offset = 0) {
    this.stop();
    if (!clip || offset >= clip.buf.duration - 0.05) return false;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = clip.buf; s.connect(g).connect(out);
    const me = this.now = { l, clip, s, g, c, at: c.currentTime - offset };
    s.start(0, offset); s.onended = () => { if (this.now === me) this.now = null; };
    return true;
  }
  stop() {
    const m = this.now; this.now = null;
    if (m) { try { m.g.gain.setTargetAtTime(0, m.c.currentTime, 0.015); m.s.stop(m.c.currentTime + 0.08); } catch { /* already stopped */ } }
  }
  pause() { const m = this.now; if (m) { this.held = { ...m, t: m.c.currentTime - m.at }; this.stop(); } }
  resume(out) { const h = this.held; this.held = null; if (h) this.play(h.c, out, h.l, h.clip, h.t); }
  get speaking() { return !!this.now; }
  get time() { return this.now ? this.now.c.currentTime - this.now.at : 0; }
  mouth() { const m = this.now; return m ? m.clip.env[Math.floor(this.time * 30)] || 0 : null; }
}
