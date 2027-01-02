// The spoken cast. Each chapter's lines live in one pack of short MP3 clips,
// fetched when the chapter opens and decoded a line at a time.
import { T } from '../core/tuning.js';
import VOICES from '../core/voices.js';

export const packOf = i => 'c' + String(i).padStart(2, '0');

// Clips for one key: [{ pack, key, i, off, len, dur, who, name }]
export function clips(pack, key, extra) {
  const P = VOICES.packs[pack], list = P?.c[key];
  if (!list) return [];
  return list.map(([off, len, cs, who], i) => ({ pack, key, i, off, len, dur: cs / 100, who: VOICES.cast[who][0], name: VOICES.cast[who][1], ...extra }));
}

export class Voice {
  constructor(sound) {
    this.sound = sound; this.packs = new Map(); this.queue = []; this.cur = null; this.gen = 0;
    this.state = 'idle'; this.held = false; this.wait = 0; this.on = { start() {}, end() {}, done() {} };
    this.played = 0;
  }
  get enabled() { return !!this.sound && !this.sound.muted && this.sound.vol.voice > 0.001; }
  get busy() { return this.state !== 'idle'; }

  // Fetch a pack; the few most recent stay in memory.
  load(pack) {
    const P = VOICES.packs[pack];
    if (!P) return Promise.resolve(null);
    let p = this.packs.get(pack);
    if (p) { this.packs.delete(pack); this.packs.set(pack, p); return p; }
    p = fetch(new URL(`../assets/voice/${pack}.mp3?v=${P.h}`, import.meta.url)).then(r => { if (!r.ok) throw new Error(pack); return r.arrayBuffer(); })
      .catch(() => { this.packs.delete(pack); return null; });
    this.packs.set(pack, p);
    const loose = [...this.packs.keys()].filter(k => k !== 'common' && k !== 'galaxy');
    while (loose.length > T.voicePacksKept) this.packs.delete(loose.shift());
    return p;
  }
  decode(c) {
    return c.buf ||= this.load(c.pack).then(a => {
      const ctx = this.sound.ctx;
      if (!a || !ctx) return null;
      return new Promise((res, rej) => ctx.decodeAudioData(a.slice(c.off, c.off + c.len), res, rej));
    }).catch(() => null);
  }

  // Replace whatever is playing. `delay` holds the first line back.
  play(list, { delay = 0, done = null, tag = '' } = {}) {
    this.stop();
    if (!this.enabled || !list.length) return false;
    this.queue = list.map(c => ({ ...c })); this.done = done; this.tag = tag;
    this.wait = delay; this.state = 'wait'; this.heard = false;
    this.decode(this.queue[0]);
    return true;
  }
  stop() {
    this.gen++; this.cut();
    this.queue = []; this.done = null; this.tag = ''; this.state = 'idle'; this.wait = 0;
    this.sound?.duckFor(false);
  }
  cut(fade = T.voiceCutSec) {
    const c = this.cur; if (!c) return;
    this.cur = null;
    if (c.src) {
      const t = this.sound.ctx.currentTime;
      c.src.onended = null; c.g.gain.setTargetAtTime(0, t, fade / 3);
      try { c.src.stop(t + fade * 2); } catch { /* already stopped */ }
    }
    this.on.end(c.clip);
  }
  hold(on) {
    if (this.held === on) return;
    this.held = on;
    if (on && this.cur?.src) {
      const c = this.cur; c.clip.at = (c.clip.at || 0) + (this.sound.ctx.currentTime - c.t0);
      this.cut(); this.queue.unshift(c.clip); this.state = 'wait'; this.wait = 0; this.sound.duckFor(false);
    }
  }
  // Skip to the next line.
  skip() { if (this.cur) { this.cut(); this.state = 'wait'; this.wait = 0.05; } }

  async begin() {
    const clip = this.queue.shift(), gen = this.gen;
    if (!clip) {
      this.state = 'idle'; this.sound.duckFor(false);
      const d = this.done; this.done = null; d?.(this.heard); return;
    }
    this.state = 'load'; this.loading = 0;
    if (this.queue[0]) this.decode(this.queue[0]);
    const buf = await this.decode(clip);
    if (gen !== this.gen) return;
    if (this.held) { this.queue.unshift(clip); this.state = 'wait'; return; }
    if (!buf) { this.state = 'wait'; this.wait = 0; return; }
    const ctx = this.sound.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; src.connect(g);
    const at = Math.min(clip.at || 0, Math.max(0, buf.duration - 0.05));
    if (at) { g.gain.value = 0; g.gain.setTargetAtTime(1, ctx.currentTime, 0.02); }
    this.sound.speak(g, clip);
    this.cur = { clip, src, g, t0: ctx.currentTime, left: buf.duration - at };
    this.state = 'speak'; this.heard = true; this.played++;
    src.onended = () => {
      if (this.cur?.src !== src) return;
      this.cur = null; this.on.end(clip); this.state = 'wait';
      const n = this.queue[0];
      this.wait = !n ? 0 : n.gap ?? (n.who === clip.who ? T.voiceGapSec : T.voiceTurnSec);
    };
    this.sound.duckFor(true);
    src.start(0, at);
    this.on.start(clip);
  }
  update(dt) {
    if (this.state === 'idle') return;
    if (!this.enabled) { this.stop(); return; }
    if (this.held) return;
    if (this.state === 'wait') { this.wait -= dt; if (this.wait <= 0) { if (this.sound.ctx) this.begin(); else if (this.wait < -T.voiceLoadSec) this.giveUp(); } }
    else if (this.state === 'load') { this.loading += dt; if (this.loading > T.voiceLoadSec) this.giveUp(); }
    else if (this.state === 'speak') { this.cur.left -= dt; if (this.cur.left < -T.voiceLoadSec && this.sound.ctx.state !== 'running') this.giveUp(); }
  }
  // Audio that will not come must never hold the story up.
  giveUp() { const d = this.done; this.stop(); d?.(false); }
  get progress() { const c = this.cur; return c ? Math.min(1, ((c.clip.at || 0) + this.sound.ctx.currentTime - c.t0) / c.src.buffer.duration) : 0; }
}
