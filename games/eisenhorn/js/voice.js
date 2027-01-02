// Spoken narration and dialogue, loaded one chapter at a time.
import { parseVoice } from '../core/lines.js';
import { T } from '../core/tuning.js';

const REV = 'cf0a1988'; // set by tests/eisenhorn/stamp.mjs
const base = new URL('../assets/voice/', import.meta.url);

export class Voice {
  constructor(sound) { this.sound = sound; this.packs = new Map(); this.ch = null; this.pack = null; this.cur = null; this.played = 0; this.enabled = true; this.index = null; }

  fetchPack(ch) {
    if (!this.packs.has(ch)) {
      this.index ||= fetch(new URL(`index.json?v=${REV}`, base)).then(r => { if (!r.ok) throw new Error('index'); return r.json(); }).catch(() => { this.index = null; return {}; });
      const p = this.index.then(ix => {
        if (!ix[ch]) return null;
        return fetch(new URL(`${ch}.bin?v=${ix[ch]}`, base)).then(r => { if (!r.ok) throw new Error(ch); return r.arrayBuffer(); }).then(parseVoice);
      }).catch(() => { this.packs.delete(ch); return null; });
      this.packs.set(ch, p);
      for (const k of this.packs.keys()) if (this.packs.size > 2 && k !== this.ch) this.packs.delete(k);
    }
    return this.packs.get(ch);
  }
  get audible() { return this.enabled && !this.sound.muted && this.sound.vol.voice > 0; }
  // Switch to a chapter. Never blocks play for long: lines simply stay silent until it lands.
  load(ch) {
    this.stop(); this.ch = ch; this.pack = null;
    if (!ch || !this.audible) return Promise.resolve();
    return this.fetchPack(ch).then(p => { if (this.ch === ch) this.pack = p; });
  }
  prefetch(ch) { if (ch && this.audible) this.fetchPack(ch); }
  wake() { if (this.ch && !this.pack && this.audible) { const ch = this.ch; this.fetchPack(ch).then(p => { if (this.ch === ch) this.pack = p; }); } if (!this.audible) this.stop(); }
  has(k) { return !!(this.audible && this.sound.ctx && this.pack?.cues[k]); }
  get busy() { return !!this.cur; }
  get live() { return this.sound.ctx?.state === 'running'; }

  // Play one or more clips back to back. Returns a handle, or null when nothing will be heard.
  play(keys, { queue = false, delay = 0 } = {}) {
    keys = [].concat(keys).filter(k => this.has(k));
    if (queue && this.cur) { this.cur.keys.push(...keys); return this.cur; }
    this.stop();
    if (!keys.length) return null;
    const h = this.cur = { keys, pack: this.pack, at: 0, src: null, buf: null, t0: 0, paused: false, done: false, who: null, i: 0 };
    this.sound.speaking(true);
    document.body.dataset.voice = keys[0];
    const go = () => this.start(h);
    if (delay) h.timer = setTimeout(go, delay * 1000); else go();
    return h;
  }
  async start(h) {
    if (this.cur !== h) return;
    const k = h.keys[h.i];
    if (k === undefined) return this.finish(h);
    h.key = k; h.marks = h.pack.cues[k][3] || null; h.at = 0; h.buf = null;
    document.body.dataset.voice = k;
    try { h.buf = await new Promise((res, rej) => this.sound.ctx.decodeAudioData(h.pack.clip(k), res, rej)); } catch { h.i++; return this.start(h); }
    if (this.cur === h && !h.paused) this.run(h);
  }
  run(h) {
    const ctx = this.sound.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = h.buf; src.connect(g); g.connect(this.sound.voiceBus);
    g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.015);
    h.src = src; h.g = g; h.t0 = ctx.currentTime - h.at;
    src.onended = () => {
      if (h.src !== src || this.cur !== h) return;
      h.src = null; h.buf = null; h.i++; this.played++;
      document.body.dataset.voiced = this.played;
      if (h.i < h.keys.length) h.timer = setTimeout(() => this.start(h), T.voiceGapMs); else this.finish(h);
    };
    src.start(0, h.at);
  }
  cut(h) {
    if (!h.src) return;
    const t = this.sound.ctx.currentTime, s = h.src; h.src = null;
    h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(h.g.gain.value, t); h.g.gain.linearRampToValueAtTime(0, t + 0.06);
    try { s.stop(t + 0.07); } catch { /* already stopped */ }
  }
  finish(h) { h.done = true; if (this.cur === h) { this.cur = null; this.sound.speaking(false); delete document.body.dataset.voice; } }
  stop() { const h = this.cur; if (!h) return; clearTimeout(h.timer); this.cut(h); this.finish(h); }
  pause(on) {
    const h = this.cur; if (!h || h.paused === on) return;
    h.paused = on;
    if (on) { if (h.src) { h.at = this.time(h); this.cut(h); } }
    else if (h.buf) this.run(h);
  }
  time(h = this.cur) { return !h ? 0 : h.src ? this.sound.ctx.currentTime - h.t0 : h.at; }
  // Seconds left in the current clip.
  left(h = this.cur) { return h && !h.done ? (h.buf ? h.buf.duration - this.time(h) : h.pack.cues[h.keys[h.i]]?.[2] || 0) : 0; }
  progress(h) { return h.done ? 1 : h.buf ? Math.min(1, this.time(h) / h.buf.duration) : 0; }
  // Loudness of the voice right now, 0..1.
  level(h = this.cur) {
    if (!h?.src || !h.buf) return 0;
    if (!h.env || h.envOf !== h.buf) {
      const d = h.buf.getChannelData(0), n = Math.round(h.buf.sampleRate / 50), e = new Float32Array(Math.ceil(d.length / n));
      for (let i = 0; i < e.length; i++) { let s = 0; const end = Math.min(d.length, (i + 1) * n); for (let j = i * n; j < end; j += 4) s += d[j] * d[j]; e[i] = Math.sqrt(s * 4 / n); }
      const top = Float32Array.from(e).sort()[Math.floor(e.length * 0.9)] || 0.1;
      for (let i = 0; i < e.length; i++) e[i] = Math.min(1, Math.max(0, (e[i] / Math.max(top, 0.01) - 0.15) * 1.1));
      h.env = e; h.envOf = h.buf;
    }
    return h.env[Math.max(0, Math.floor(this.time(h) * 50) + 1)] || 0;
  }
  // Who is speaking right now inside a mixed clip ('' for narration, undefined when unmarked).
  speaker(h = this.cur) {
    if (!h?.marks) return undefined;
    const t = this.time(h); let w = h.marks[0][1];
    for (const [at, who] of h.marks) if (t >= at) w = who;
    return w;
  }
}
