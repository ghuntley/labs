// Loads one chapter of recorded voices at a time and plays single lines from it.
import { T } from '../core/tuning.js';
import { VoiceQueue, PackStream } from '../core/voice.js';
import { VOICES } from '../story/voices.js';
import { decode } from './audio.js';

// VOICES.ch[n] = { f: file, h: hash, l: { key: [bytes, centiseconds, ...partStarts] } } in file order.
const INDEX = new Map(), SIZE = {};
for (const n in VOICES.ch) {
  let off = 0;
  for (const [k, [len, cs, ...marks]] of Object.entries(VOICES.ch[n].l)) {
    INDEX.set(k.includes('/') || !+n ? k : `${n}/${k}`, { ch: n, off, len, dur: cs / 100, marks: marks.length ? marks.map((m) => m / 100) : null });
    off += len;
  }
  SIZE[n] = off;
}
export const hasVoice = (id) => INDEX.has(id);
export const voiceDur = (id) => INDEX.get(id)?.dur || 0;
const chapterOf = (id) => INDEX.get(id)?.ch;

function envelope(buf) {
  const d = buf.getChannelData(0), hop = Math.round(buf.sampleRate / 50), out = new Float32Array(Math.ceil(d.length / hop));
  let top = 1e-4;
  for (let i = 0; i < out.length; i++) { let s = 0; const e = Math.min(d.length, (i + 1) * hop); for (let j = i * hop; j < e; j += 2) s += d[j] * d[j]; out[i] = Math.sqrt(s / (hop / 2)); if (out[i] > top) top = out[i]; }
  for (let i = 0; i < out.length; i++) out[i] = Math.min(1, (out[i] / top) * 1.4);
  return out;
}

export class Voices {
  constructor(sound, prefs, hooks) {
    this.sound = sound; this.prefs = prefs; this.packs = new Map(); this.clips = new Map(); this.src = null; this.t0 = 0; this.silent = false; this.sim = 0; this.failed = 0;
    this.q = new VoiceQueue(this, hooks);
  }
  get audible() { return !this.prefs.muted && this.prefs.voice > 0 && !!this.sound.ctx; }
  get live() { return this.q.speaking && !this.q.cur.clip.silent; }

  // Fetches a chapter's pack and releases all but the three most recent.
  chapter(n) {
    n = String(n); const c = VOICES.ch[n]; if (!c) return null;
    let p = this.packs.get(n);
    if (p) this.packs.delete(n);
    else {
      p = new PackStream(SIZE[n]);
      (async () => {
        const r = await fetch(`assets/v/${c.f}?v=${c.h}`); if (!r.ok) throw new Error(c.f);
        if (!r.body?.getReader) { p.push(new Uint8Array(await r.arrayBuffer())); return; }
        const rd = r.body.getReader();
        for (;;) { const { done, value } = await rd.read(); if (done) break; p.push(value); }
      })().catch(() => {}).then(() => { p.end(); if (p.broken) { if (this.packs.get(n) === p) this.packs.delete(n); this.failed++; } });
    }
    this.packs.set(n, p);
    while (this.packs.size > 3) this.packs.delete(this.packs.keys().next().value);
    return p;
  }
  has(id) { return INDEX.has(id); }
  load(id) {
    const e = INDEX.get(id);
    if (!this.audible) return Promise.resolve({ id, dur: e.dur, marks: e.marks, silent: true });
    let p = this.clips.get(id);
    if (p) return p;
    p = this.chapter(e.ch).clip(e.off, e.len).then(async (bytes) => {
      if (!bytes) throw new Error('no pack');
      const buf = await decode(this.sound.ctx, bytes);
      return { id, buf, dur: buf.duration, marks: e.marks, env: envelope(buf) };
    }).catch(() => { this.clips.delete(id); return { id, dur: e.dur, marks: e.marks, silent: true }; });
    this.clips.set(id, p);
    while (this.clips.size > (this.lean ? T.voiceCacheClips / 2 : T.voiceCacheClips)) this.clips.delete(this.clips.keys().next().value);
    return p;
  }
  preload(lines) { for (const l of lines) if (l && INDEX.has(l.id) && this.audible) this.load(l.id); }
  start(clip, at) {
    this.stop(); this.clip = clip;
    this.stall = null; this.wall = !!clip.silent;
    if (clip.silent) { this.t0 = performance.now() / 1000 - at; return; }
    const ctx = this.sound.ctx, s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = clip.buf; s.connect(g).connect(this.sound.vox);
    if (at > 0) { g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(1, ctx.currentTime + T.voiceFadeS); }
    at = Math.min(Math.max(0, at), clip.buf.duration); s.start(0, at); this.src = { s, g }; this.t0 = ctx.currentTime - at;
    this.sound.under(true);
  }
  stop() {
    if (this.src) {
      const { s, g } = this.src, t = this.sound.ctx.currentTime;
      g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + T.voiceFadeS);
      try { s.stop(t + T.voiceFadeS + 0.02); } catch { /* already stopped */ }
      this.src = null; this.sound.under(false);
    }
    this.clip = null;
  }
  clock() {
    if (this.wall) return performance.now() / 1000 - this.t0;
    const ctx = this.sound.ctx, t = ctx.currentTime - this.t0;
    if (ctx.state !== 'running' && !document.hidden) { // interrupted audio must not hold up the story
      this.stall ??= performance.now();
      if (performance.now() - this.stall > 2000) { const c = this.clip; this.stop(); this.clip = c; this.wall = true; this.t0 = performance.now() / 1000 - t; }
    } else this.stall = null;
    return t;
  }
  // Loudness of the current line, 0..1, for lip movement.
  level() { const c = this.clip; if (!c?.env || this.q.held) return 0; return c.env[Math.floor(this.clock() * 50)] || 0; }
  chapterOf(id) { return chapterOf(id); }
}
