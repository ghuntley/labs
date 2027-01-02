// Spoken narration and dialogue. One pack per chapter, fetched when that chapter is played.
import { T } from '../core/tuning.js';
import { voiceKey, parseVoicePack, streamVoicePack, mouthTrack, mouthAt } from '../core/voice.js';

const REV = 'bac2c776'; // content hash, set by tests/neuromancer/stamp.mjs
export const voiceUrl = ch => new URL(`../assets/voice/${String(ch).padStart(2, '0')}.bin?v=${REV}`, import.meta.url).href;
const DUCK = { music: T.voiceDuckMusic, amb: T.voiceDuckAmb, sfx: T.voiceDuckSfx };
const DUCK_RUN = { music: T.voiceRunDuckMusic, amb: T.voiceDuckAmb, sfx: T.voiceRunDuckSfx };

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
// Jaw and lip movement at time t of a decoded clip.
export function mouthOf(buf, t) {
  let m = tracks.get(buf); if (!m) tracks.set(buf, m = mouthTrack(buf.getChannelData(0), buf.sampleRate));
  const o = mouthAt(m, t + 0.04); o.t = t; return o; // the mouth leads the sound slightly
}

export class Voices {
  constructor(sound, prefs) {
    this.sound = sound; this.prefs = prefs; this.packs = new Map(); this.cache = new Map();
    this.ch = 0; this.cur = null; this.queue = []; this.paused = false; this.gap = 0; this.played = 0; this.ducked = false;
    this.aside = null; // a clip auditioned from the archive
  }
  get ctx() { return this.sound.syn?.c; }
  // Voices are wanted and can be heard.
  get on() { return !this.off && this.prefs.voice > 0 && !this.prefs.muted && !!this.ctx; }

  bus() {
    if (!this.out && this.ctx) { this.out = this.ctx.createGain(); this.out.connect(this.sound.syn.out); this.apply(); }
    return this.out;
  }
  apply() { if (this.out) this.out.gain.setTargetAtTime(this.prefs.voice * T.voiceGain, this.ctx.currentTime, 0.02); if (!this.on) { this.stop(); this.stopAside(); } }

  // ---------------------------------------------------------------- loading
  load(ch) {
    if (this.off || !ch) return Promise.resolve(null);
    let p = this.packs.get(ch);
    if ((p?.failed && performance.now() - p.failed > 15000) || p?.pack?.broken) p = null;
    if (!p) {
      p = { ch, pack: null, failed: 0 }; this.packs.set(ch, p);
      p.job = streamVoices(ch).catch(() => new Promise(r => setTimeout(r, 800)).then(() => streamVoices(ch)))
        .then(k => (p.pack = k), () => { p.failed = performance.now(); return null; });
      // keep only the chapters around this one
      for (const [k, o] of this.packs) if (this.packs.size > 3 && k !== ch && k !== this.ch && (o.pack || o.failed)) { this.packs.delete(k); for (const c of this.cache.keys()) if (c.startsWith(k + '/')) this.cache.delete(c); }
    }
    return p.job;
  }
  enter(ch) { this.ch = ch; if (this.prefs.voice > 0) return this.load(ch); return Promise.resolve(null); }
  get state() { const p = this.packs.get(this.ch); return !p ? 'none' : p.pack ? 'ready' : p.failed ? 'failed' : 'loading'; }
  clip(step, ch = this.ch) { return this.packs.get(ch)?.pack?.clips.get(voiceKey(step)); }
  sec(step) { return this.clip(step)?.sec || 0; }
  has(step) { return this.on && (this.state === 'loading' || !!this.clip(step)); }

  decode(key, ch = this.ch) {
    const id = ch + '/' + key; let d = this.cache.get(id);
    if (!d) {
      const pack = this.packs.get(ch)?.pack; if (!pack?.clips.has(key) || !this.ctx) return Promise.resolve(null);
      d = pack.when(key).then(bytes => bytes ? decodeClip(this.ctx, bytes) : null).catch(() => null).then(b => { if (!b && this.cache.get(id) === d) this.cache.delete(id); return b; }); this.cache.set(id, d);
      if (this.cache.size > 12) this.cache.delete(this.cache.keys().next().value);
    }
    return d;
  }
  warm(step) { if (step && this.on && this.clip(step)) this.decode(voiceKey(step)); }

  // ---------------------------------------------------------------- playback
  // kind: 'line' | 'choice' | 'run' | 'look'
  play(step, kind = 'line', delay = 0) {
    this.halt();
    if (!this.has(step)) return null;
    const c = this.cur = { step, kind, key: voiceKey(step), ch: this.ch, st: 'wait', pos: 0, waited: 0, delay, after: 0, buf: null };
    this.load(c.ch).then(() => this.decode(c.key, c.ch)).then(buf => {
      if (this.cur !== c) return;
      if (!buf) { c.st = 'none'; return; }
      c.buf = buf; c.st = 'ready';
      if (!this.paused) this.start(c);
    });
    return c;
  }
  start(c) {
    const ctx = this.ctx, src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + (c.pos ? 0 : c.delay);
    src.buffer = c.buf; src.connect(g); g.connect(this.bus());
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.015);
    src.start(t, c.pos); c.src = src; c.g = g; c.t0 = t - c.pos; c.st = 'play';
    if (!c.pos) this.played++;
    src.onended = () => { if (c.src === src && c.st === 'play') { c.st = 'done'; c.src = null; c.pos = c.buf.duration; } };
  }
  cut(c) {
    if (!c?.src) return;
    const t = this.ctx.currentTime, s = c.src; c.src = null; c.pos = Math.max(0, t - c.t0);
    c.g.gain.cancelScheduledValues(t); c.g.gain.setTargetAtTime(0, t, T.voiceFadeSec / 3); s.stop(t + T.voiceFadeSec * 2);
  }
  halt() { this.cut(this.cur); this.cur = null; }
  stop() { this.halt(); this.queue = []; this.gap = 0; }
  pause() { if (this.paused) return; this.paused = true; const c = this.cur; if (c?.st === 'play') { const early = this.ctx.currentTime < c.t0; this.cut(c); if (early) c.pos = 0; c.st = 'ready'; } this.duck(false); }
  resume() { if (!this.paused) return; this.paused = false; this.stopAside(); if (this.cur?.st === 'ready') this.start(this.cur); }

  get busy() { return !!this.cur && ['wait', 'ready', 'play'].includes(this.cur.st); }
  get speaking() { return this.cur?.st === 'play' && this.ctx.currentTime >= this.cur.t0; }
  get pos() { const c = this.cur; return !c ? 0 : c.st === 'play' ? Math.max(0, this.ctx.currentTime - c.t0) : c.pos; }
  get mouth() { return this.speaking ? mouthOf(this.cur.buf, this.pos) : null; }
  get progress() { return this.cur?.buf ? Math.min(1, this.pos / this.cur.buf.duration) : 0; }

  // For Game timing: how long this line's voice holds it, measured on the line clock.
  // undefined means fall back to reading time.
  held(step, lineT) {
    const c = this.cur; if (!c || c.step !== step || c.st === 'none' || !this.on) return undefined;
    if (c.st === 'done') return lineT - c.after;
    if (c.st === 'play') return lineT + Math.max(0.05, c.buf.duration - this.pos);
    return Infinity;
  }

  // Lines spoken over a flight wait their turn.
  enqueue(step) { this.queue.push(step); this.warm(step); }
  pending() { const q = this.queue; this.queue = []; return q; }
  // Seconds of speech still owed on a flight.
  owed() {
    const c = this.cur; let s = c?.kind === 'run' && this.busy ? (c.buf ? c.buf.duration - this.pos : this.sec(c.step)) : 0;
    for (const l of this.queue) s += this.sec(l) + T.voiceRunGapSec * 0.6;
    return s;
  }

  update(dt) {
    const c = this.cur;
    if (c && !this.paused) {
      if (c.st === 'done') c.after += dt;
      if (c.st === 'wait' && (c.waited += dt) > T.voiceWaitSec) this.cur = { ...c, st: 'none' };
      // a suspended context never ends a clip
      if (c.st === 'play' && this.ctx.state !== 'running' && (c.stall = (c.stall || 0) + dt) > 1.5) { this.cut(c); c.st = 'none'; }
    }
    if (!this.paused && this.queue.length) {
      if (this.busy) this.gap = T.voiceRunGapSec * 0.6;
      else if ((this.gap -= dt) <= 0) { const s = this.queue.shift(); const n = this.play(s, 'run'); this.onRun?.(s, n ? this.sec(s) : 0); this.warm(this.queue[0]); }
    }
    this.duck(!this.paused && (this.speaking || (c?.st === 'done' && c.after < T.voiceDuckHoldSec && c.kind !== 'look') || (this.ducked && c?.st === 'wait')) || !!this.aside);
  }
  duck(on) {
    const run = on && this.cur?.kind === 'run';
    if (on === this.ducked && (!on || run === this.duckRun) || !this.sound.syn) return; this.ducked = on; this.duckRun = run;
    this.sound.syn.speakOver(on, run ? DUCK_RUN : DUCK, on ? T.voiceDuckInSec : T.voiceDuckOutSec);
  }

  // ---------------------------------------------------------------- archive
  async audition(step, ch, ended) {
    this.stopAside(); if (!this.on) return false;
    const a = this.aside = { ended };
    await this.load(ch); const buf = await this.decode(voiceKey(step), ch);
    if (this.aside !== a) return false;
    if (!buf) { this.aside = null; return false; }
    const s = a.src = this.ctx.createBufferSource(); s.buffer = buf; s.connect(this.bus()); s.start();
    s.onended = () => { if (this.aside === a) { this.aside = null; ended?.(); } };
    return true;
  }
  stopAside() { const a = this.aside; if (!a) return; this.aside = null; try { a.src?.stop(); } catch { /* already over */ } a.ended?.(); }
}
