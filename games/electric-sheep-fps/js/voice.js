// Spoken narration and dialogue. One pack per chapter, fetched when that chapter is played.
import { T } from '../core/tuning.js';
import { parseVoicePack, streamVoicePack, mouthTrack, mouthAt } from '../core/voice.js';

const REV = '97d9210f'; // content hash, set by tests/electric-sheep-fps/stamp.mjs
export const voiceUrl = ch => new URL(`../assets/voice/${String(ch).padStart(2, '0')}.bin?v=${REV}`, import.meta.url).href;
const db = d => 10 ** (-d / 20);

export async function fetchVoices(ch) {
  const r = await fetch(voiceUrl(ch));
  if (!r.ok) throw new Error(`voices ${ch}: ${r.status}`);
  return parseVoicePack(await r.arrayBuffer());
}
// Resolves as soon as the index is in; the clips keep arriving behind it.
async function streamVoices(ch) {
  const r = await fetch(voiceUrl(ch));
  if (!r.ok) throw new Error(`voices ${ch}: ${r.status}`);
  if (!r.body?.getReader) return parseVoicePack(await r.arrayBuffer());
  const rd = r.body.getReader(), s = streamVoicePack();
  let pack = null;
  while (!pack) { const { done, value } = await rd.read(); if (done) throw new Error(`voices ${ch}: empty`); pack = s.push(value); }
  (async () => { try { for (;;) { const { done, value } = await rd.read(); if (done) break; s.push(value); } } catch { /* what is missing falls back to text */ } s.end(); pack.broken = !s.complete; })();
  return pack;
}
export const decodeClip = (ctx, bytes) => new Promise((ok, no) => { const p = ctx.decodeAudioData(bytes, ok, no); p?.catch?.(no); });
const tracks = new WeakMap();
export function mouthOf(buf, t) {
  let m = tracks.get(buf); if (!m) tracks.set(buf, m = mouthTrack(buf.getChannelData(0), buf.sampleRate));
  return mouthAt(m, t + 0.04); // the mouth leads the sound slightly
}

export class Voices {
  constructor(sound, prefs) {
    this.sound = sound; this.prefs = prefs; this.packs = new Map(); this.cache = new Map();
    this.ch = -1; this.cur = null; this.side = null; this.paused = false; this.played = 0; this.ducked = false; this.hold = 0; this.delay = 0; this.fight = false;
  }
  get ctx() { return this.sound.syn?.c; }
  get on() { return !this.off && this.prefs.voice > 0 && !this.prefs.muted && !!this.ctx; }
  bus() { if (!this.out && this.ctx) { this.out = this.ctx.createGain(); this.out.connect(this.sound.syn.out); this.apply(); } return this.out; }
  apply() { if (this.out) this.out.gain.setTargetAtTime(this.prefs.voice * T.voiceGain, this.ctx.currentTime, 0.02); if (!this.on) { this.stop(); this.cut(this.side); this.side = null; } }

  load(ch) {
    if (this.off || ch < 0) return Promise.resolve(null);
    let p = this.packs.get(ch);
    if ((p?.failed && performance.now() - p.failed > 15000) || p?.pack?.broken) p = null;
    if (!p) {
      p = { ch, pack: null, failed: 0 }; this.packs.set(ch, p);
      p.job = streamVoices(ch).catch(() => new Promise(r => setTimeout(r, 800)).then(() => streamVoices(ch))).then(k => (p.pack = k), () => { p.failed = performance.now(); return null; });
      for (const [k, o] of this.packs) if (this.packs.size > 3 && k !== ch && k !== this.ch && k !== 0 && (o.pack || o.failed)) this.packs.delete(k);
    }
    return p.job;
  }
  enter(ch) { this.ch = ch; return this.prefs.voice > 0 ? this.load(ch) : Promise.resolve(null); }
  get state() { const p = this.packs.get(this.ch); return !p ? 'none' : p.pack ? 'ready' : p.failed ? 'failed' : 'loading'; }
  clip(l, ch = this.ch) { return this.packs.get(ch)?.pack?.clips.get(l.id); }
  sec(l, ch = this.ch) { return this.clip(l, ch)?.sec || 0; }
  decode(id, ch = this.ch) {
    let d = this.cache.get(id);
    if (!d) {
      const pack = this.packs.get(ch)?.pack; if (!pack?.clips.has(id) || !this.ctx) return Promise.resolve(null);
      d = pack.when(id).then(b => (b ? decodeClip(this.ctx, b) : null)).catch(() => null).then(b => { if (!b && this.cache.get(id) === d) this.cache.delete(id); return b; });
      this.cache.set(id, d); if (this.cache.size > 10) this.cache.delete(this.cache.keys().next().value);
    }
    return d;
  }
  warm(l) { if (l && this.on && this.clip(l)) this.decode(l.id); }

  // ---------------------------------------------------------------- the story's clock
  // Called by the game as a line begins. Returns its length, or 0 to fall back to reading time.
  start(l) {
    this.stop();
    if (!this.on) return 0;
    const sec = this.sec(l); if (!sec && this.state !== 'loading') return 0;
    const c = this.cur = { id: l.id, st: 'wait', pos: 0, waited: 0, delay: this.delay, after: 0, v: 1 }; this.delay = 0;
    this.load(this.ch).then(() => this.decode(l.id)).then(buf => {
      if (this.cur !== c) return;
      if (!buf) { c.st = 'none'; return; }
      c.buf = buf; c.st = 'ready'; if (!this.paused) this.run(c);
    });
    return sec || Math.max(T.minLineSec, l.text.length / T.readCharsPerSec);
  }
  // Where the line stands, in seconds; null when its voice was lost.
  clock(l) {
    const c = this.cur; if (!c || c.id !== l.id || c.st === 'none') return null;
    if (c.st === 'done') return l.dur + c.after;
    if (c.buf) l.dur = c.buf.duration;
    return Math.min(this.pos, l.dur - 0.02);
  }
  run(c) {
    const ctx = this.ctx, src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + (c.pos ? 0 : c.delay);
    src.buffer = c.buf; src.connect(g);
    if (c.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = c.pan; g.connect(p); p.connect(this.bus()); } else g.connect(this.bus());
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(c.v, t + 0.015);
    src.start(t, c.pos); c.src = src; c.g = g; c.t0 = t - c.pos; c.st = 'play';
    if (!c.pos) this.played++;
    src.onended = () => { if (c.src === src && c.st === 'play') { c.st = 'done'; c.src = null; c.pos = c.buf.duration; } };
  }
  cut(c) {
    if (!c?.src) return;
    const t = this.ctx.currentTime, s = c.src; c.src = null; c.pos = Math.max(0, t - c.t0);
    c.g.gain.cancelScheduledValues(t); c.g.gain.setTargetAtTime(0, t, T.voiceFadeSec / 3); s.stop(t + T.voiceFadeSec * 2);
  }
  stop() { this.cut(this.cur); this.cur = null; }
  pause() { if (this.paused) return; this.paused = true; this.cut(this.side); this.side = null; const c = this.cur; if (c?.st === 'play') { const early = this.ctx.currentTime < c.t0; this.cut(c); if (early) c.pos = 0; c.st = 'ready'; } }
  resume() { if (!this.paused) return; this.paused = false; if (this.cur?.st === 'ready') this.run(this.cur); }

  get busy() { return !!this.cur && ['wait', 'ready', 'play'].includes(this.cur.st); }
  get speaking() { return this.cur?.st === 'play' && this.ctx.currentTime >= this.cur.t0; }
  get pos() { const c = this.cur; return !c ? 0 : c.st === 'play' ? Math.max(0, this.ctx.currentTime - c.t0) : c.pos; }
  get mouth() { return this.speaking ? mouthOf(this.cur.buf, this.pos) : this.cur && this.busy ? { open: 0, wide: 0 } : null; }

  // Shouts in a fight, on their own channel and never over the story.
  bark(l, { v = 0.8, pan = 0, force = false } = {}) {
    if (!this.on || this.paused || (!force && (this.busy || (this.side && this.side.st !== 'done')))) return 0;
    const sec = this.sec(l, 0); if (!sec) return 0;
    this.cut(this.side); const c = this.side = { id: l.id, st: 'wait', pos: 0, delay: 0, v, pan };
    this.decode(l.id, 0).then(buf => { if (this.side !== c) return; if (!buf || this.paused) { this.side = null; return; } c.buf = buf; this.run(c); });
    return sec;
  }

  update(dt) {
    const c = this.cur;
    if (c && !this.paused) {
      if (c.st === 'done') c.after += dt;
      if (c.st === 'wait' && (c.waited += dt) > T.voiceWaitSec) this.cur = { ...c, st: 'none' };
      if (c.st === 'play' && this.ctx.state !== 'running' && (c.stall = (c.stall || 0) + dt) > 1.5) { this.cut(c); c.st = 'none'; } // a suspended context never ends
    }
    this.hold = this.speaking ? 0.5 : this.hold - dt;
    const on = !this.paused && (this.hold > 0 || (this.ducked && c?.st === 'wait'));
    const key = on ? (this.fight ? 2 : 1) : 0;
    if (key !== this.ducked && this.sound.syn) { this.ducked = key; this.sound.syn.speakOver(on, { music: db(T.duckDb), amb: db(T.duckDb - 2), sfx: db(this.fight ? 3 : 5) }, on ? T.duckSec / 3 : T.duckSec); }
  }
}
