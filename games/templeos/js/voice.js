// Pre-recorded voices. Clips live in one pack per chapter and are fetched when that chapter opens.
import { PACKS, CAST, LINES } from '../core/data/voice.js';
import { findLine, lineKey } from '../core/lines.js';
import { T } from '../core/tuning.js';

const BASE = new URL('../assets/voice/', import.meta.url).href;
const sleep = ms => new Promise(r => setTimeout(r, ms));

export class Voice {
  /** hooks: show(line|null) */
  constructor(sound, prefs, hooks = {}) {
    this.sound = sound; this.prefs = prefs; this.h = hooks; this.off = false;
    this.packs = new Map(); this.clips = new Map(); this.queue = []; this.cur = null; this.gen = 0; this.paused = false; this.heard = new Map(); this.count = 0; this.line = null;
  }
  get on() { return !this.off && !this.prefs.muted && this.prefs.voice > 0; }
  get busy() { return !!this.cur || this.queue.length > 0; }
  /** True once a gesture has woken the audio. */
  get awake() { return !!this.sound.B; }
  get now() { return this.cur?.t || ''; }
  find(text) { return findLine(LINES, text); }
  has(text) { return !!this.find(text); }
  /** True when the recording says exactly these words. */
  exact(text) { return !!text && !!LINES[lineKey(text)]; }
  /** Loudness of the voice at this instant, 0 to 1. */
  level() {
    const it = this.cur; if (!it?.src || !it.buf) return 0;
    const b = it.buf, d = b.getChannelData(0), i = Math.floor((this.sound.B.ctx.currentTime - it.t0) * b.sampleRate), n = Math.floor(b.sampleRate / 25);
    let s = 0, c = 0; for (let k = Math.max(0, i); k < Math.min(d.length, i + n); k += 4) { s += d[k] * d[k]; c++; }
    return c ? Math.min(1, Math.sqrt(s / c) * 6) : 0;
  }
  /** How far through the current line we are, 0 to 1. */
  get progress() { const it = this.cur; if (!it) return 0; if (it.mute) return Math.min(1, (performance.now() - it.m0) / (it.l[3] * 10)); if (!it.buf) return 0; return it.ended ? 1 : Math.min(1, (it.src ? this.sound.B.ctx.currentTime - it.t0 : it.off) / it.buf.duration); }
  dur(text) { const l = this.find(text); return l ? l[3] / 100 : 0; }

  load(i) {
    if (typeof i === 'string') i = PACKS.findIndex(p => p[0] === i);
    if (i < 0 || !PACKS[i]) return Promise.resolve(null);
    let p = this.packs.get(i);
    if (p) { this.packs.delete(i); this.packs.set(i, p); return p; }
    p = fetch(`${BASE}${PACKS[i][0]}.bin?v=${PACKS[i][1]}`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(() => { this.packs.delete(i); return null; });
    this.packs.set(i, p);
    while (this.packs.size > 6) this.packs.delete(this.packs.keys().next().value);
    return p;
  }
  preload(...names) { if (this.on) for (const n of names) this.load(n); }
  preloadFor(text) { const l = this.on && this.find(text); if (l) this.load(l[0]); }

  clip(l) {
    const id = l[0] + ':' + l[1]; let c = this.clips.get(id); if (c) return c;
    const ctx = this.sound.B?.ctx; if (!ctx) { this.load(l[0]); return Promise.resolve(null); }
    c = this.load(l[0]).then(pack => (pack ? ctx.decodeAudioData(pack.slice(l[1], l[1] + l[2])) : null)).catch(() => null).then(b => { if (!b) this.clips.delete(id); return b; });
    this.clips.set(id, c); if (this.clips.size > 40) this.clips.delete(this.clips.keys().next().value);
    return c;
  }

  /**
   * Speak one or more lines. o.mode: 'cut' replaces what is playing, 'queue' waits its turn,
   * 'drop' is skipped while anything plays. o.sub shows a subtitle. o.gap spaces repeats.
   * o.stale drops a line that waited too long. o.each(i) and o.done() report progress.
   * o.only marks words shown nowhere else: with the sound off they still appear as a subtitle.
   */
  say(texts, o = {}) {
    const mute = !this.on;
    if (mute && (this.off || !o.only || !this.prefs.subs)) return false;
    const list = (Array.isArray(texts) ? texts : [texts]).map((t, i) => ({ t, i, l: t && this.find(t) })).filter(x => x.l);
    if (!list.length) return false;
    const now = performance.now() / 1000, mode = o.mode || 'cut';
    if (o.gap && now - (this.heard.get(list[0].t) ?? -1e9) < o.gap) return false;
    if (mode === 'drop' && this.busy) return false;
    if (mode === 'cut') this.stop();
    if (mode === 'queue' && this.queue.length > 6) return false;
    this.heard.set(list[0].t, now);
    const job = { o, at: now };
    list.forEach((x, n) => { this.queue.push({ ...x, job, mute, first: !n, last: n === list.length - 1 }); if (n < 2 && !mute) this.clip(x.l); });
    if (!this.cur) this.next();
    return true;
  }
  show(l) { this.line = l; this.h.show?.(l); }
  async next() {
    const it = this.queue.shift();
    if (!it) { this.cur = null; this.sound.duck(false); this.show(null); return; }
    const gen = this.gen; this.cur = it;
    if (it.mute) {
      if (it.job.o.stale && performance.now() / 1000 - it.job.at > it.job.o.stale) return this.next();
      it.m0 = performance.now(); this.show({ who: CAST[it.l[4]], text: it.l[5] || it.t, sub: true });
      it.timer = setTimeout(() => { if (gen === this.gen) this.next(); }, it.l[3] * 10 + T.voiceGapSec * 1000); return;
    }
    if (this.queue[0]) this.clip(this.queue[0].l);
    // the audio context may still be waking after the first click
    for (let i = 0; i < 20 && this.sound.B?.ctx.state !== 'running' && gen === this.gen; i++) await sleep(50);
    const buf = this.sound.B?.ctx.state === 'running' && gen === this.gen ? await this.clip(it.l) : null;
    if (gen !== this.gen) return;
    const stale = it.first && it.job.o.stale && performance.now() / 1000 - it.job.at > it.job.o.stale;
    if (!buf || stale) { if (it.last) it.job.o.done?.(); if (gen === this.gen) return this.next(); return; }
    it.buf = buf; it.off = 0;
    this.sound.duck(true); this.count++;
    it.job.o.each?.(it.i);
    if (gen !== this.gen) return;
    this.show({ who: CAST[it.l[4]], text: it.l[5] || it.t, sub: !!it.job.o.sub });
    if (!this.paused) this.start(it);
  }
  start(it) {
    const B = this.sound.B, gen = this.gen, src = B.ctx.createBufferSource(), g = B.ctx.createGain();
    src.buffer = it.buf; src.connect(g); g.connect(this.sound.voiceBus());
    it.src = src; it.g = g; it.t0 = B.ctx.currentTime - it.off;
    src.onended = () => {
      if (gen !== this.gen || it.src !== src) return;
      it.src = null; it.ended = true; g.disconnect();
      if (it.last) it.job.o.done?.();
      if (gen !== this.gen) return;
      it.timer = setTimeout(() => { if (gen === this.gen) this.next(); }, (it.last ? T.voiceGapSec : it.job.o.pause ?? T.voiceGapSec) * 1000);
    };
    src.start(0, Math.min(it.off, it.buf.duration));
  }
  /** Let a clip go with a short fade so that cutting it never clicks. */
  release(it) {
    const s = it.src, g = it.g; if (!s) return; it.src = null; s.onended = null;
    const t = this.sound.B.ctx.currentTime; g.gain.setTargetAtTime(0, t, T.voiceFadeSec / 3); s.onended = () => g.disconnect();
    try { s.stop(t + T.voiceFadeSec); } catch { /* already over */ }
  }
  pause(on) {
    if (this.paused === on) return; this.paused = on; const it = this.cur;
    if (!it?.buf || it.ended) return;
    if (on && it.src) { it.off = this.sound.B.ctx.currentTime - it.t0; this.release(it); }
    else if (!on && !it.src) this.start(it);
  }
  stop() {
    this.gen++; this.queue = []; const it = this.cur; this.cur = null;
    if (it) { clearTimeout(it.timer); this.release(it); this.sound.duck(false); this.show(null); }
  }
}
