// Loads one chapter of recorded lines at a time and plays them one by one.
import { chapterClips } from '../core/voice.js';

const BASE = new URL('../assets/voice/', import.meta.url).href;
export const packUrl = ch => `${BASE}${String(ch).padStart(2, '0')}.bin?v=${chapterClips(ch).rev}`;

export class Voices {
  constructor(sound) { this.sound = sound; this.packs = new Map(); this.ready = new Map(); this.bufs = new Map(); this.now = null; this.played = 0; this.held = false; }

  // Resolves true once the chapter's audio is in memory.
  load(ch) {
    const C = chapterClips(ch); if (!C) return Promise.resolve(false);
    for (const k of this.packs.keys()) if (Math.abs(k - ch) > 1) { this.packs.delete(k); this.ready.delete(k); }
    if (!this.packs.has(ch)) {
      const job = (async () => {
        for (let i = 0; i < 2; i++) {
          try {
            const r = await fetch(packUrl(ch)); if (!r.ok) throw new Error(r.status);
            const b = await r.arrayBuffer(); if (b.byteLength !== C.size) throw new Error('size');
            if (this.packs.get(ch) === job) this.ready.set(ch, b);
            return true;
          } catch { await new Promise(r => setTimeout(r, 300)); }
        }
        if (this.packs.get(ch) === job) this.packs.delete(ch);
        return false;
      })();
      this.packs.set(ch, job);
    }
    return this.packs.get(ch);
  }
  has(ch) { return this.ready.has(ch); }
  wait(ch, s) { return Promise.race([this.load(ch), new Promise(r => setTimeout(() => r(false), s * 1000))]); }

  decode(ch, clip) {
    const key = `${ch}:${clip.at}`, pack = this.ready.get(ch), ctx = this.sound.ctx;
    if (!pack || !ctx) return Promise.resolve(null);
    let p = this.bufs.get(key);
    if (!p) {
      p = new Promise((res, rej) => { const q = ctx.decodeAudioData(pack.slice(clip.at, clip.at + clip.len), res, rej); q?.catch?.(rej); })
        .then(b => { b.env = envelope(b); return b; }).catch(() => null);
      this.bufs.set(key, p);
      if (this.bufs.size > 12) this.bufs.delete(this.bufs.keys().next().value);
    }
    return p;
  }

  play(ch, clip) {
    this.stop();
    if (!clip) return;
    const n = this.now = { ch, clip, buf: null, src: null, off: 0, t0: 0, done: false };
    this.decode(ch, clip).then(b => {
      if (this.now !== n) return;
      if (!b) { n.done = true; return; }
      n.buf = b; if (!this.held) this.go(n);
    });
  }
  go(n) {
    const ctx = this.sound.ctx; if (!ctx || !n.buf || n.done) return;
    if (n.off >= n.buf.duration - 0.02) { n.done = true; return; }
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = n.buf; src.connect(g); g.connect(this.sound.voiceBus);
    g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.01);
    src.onended = () => { if (n.src === src) { n.src = null; n.done = true; } };
    src.start(0, n.off); n.src = src; n.g = g; n.t0 = ctx.currentTime - n.off;
    if (!n.off) this.played++;
  }
  cut(n) {
    if (!n?.src) return;
    const t = this.sound.ctx.currentTime, src = n.src; n.src = null; n.off = t - n.t0;
    n.g.gain.cancelScheduledValues(t); n.g.gain.setTargetAtTime(0, t, 0.015);
    try { src.stop(t + 0.08); } catch { /* already stopped */ }
  }
  stop() { this.cut(this.now); this.now = null; }
  clear() { this.stop(); this.held = false; this.sound.speak(false); }
  pause() { this.held = true; this.cut(this.now); this.sound.speak(false); }
  resume() { if (!this.held) return; this.held = false; if (this.now && !this.now.src) this.go(this.now); }
  get busy() { return !!this.now && !this.now.done && this.sound.live; }
  // Seconds into the line now sounding, or null.
  get time() { const n = this.now; return n?.src ? this.sound.ctx.currentTime - n.t0 : null; }
  // Loudness of the voice right now, 0..1, for moving mouths.
  get level() {
    const n = this.now; if (!n?.src) return 0;
    return n.buf.env[Math.floor((this.sound.ctx.currentTime - n.t0) * 50)] || 0;
  }
}

function envelope(b) {
  const d = b.getChannelData(0), w = Math.floor(b.sampleRate / 50), e = new Float32Array(Math.ceil(d.length / w));
  let top = 1e-4;
  for (let i = 0; i < e.length; i++) { let s = 0; for (let j = i * w, k = Math.min(d.length, j + w); j < k; j += 2) s += d[j] * d[j]; e[i] = Math.sqrt(s / (w / 2)); if (e[i] > top) top = e[i]; }
  for (let i = 0; i < e.length; i++) e[i] = Math.min(1, e[i] / top * 1.3);
  return e;
}
