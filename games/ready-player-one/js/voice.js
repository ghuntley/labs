// The cast. Each chapter's lines live in one compressed sprite, fetched when that chapter starts.
import { VOICES } from './voice-index.js';
import { voiceKey, BARKS } from '../core/script.js';
import { T } from '../core/tuning.js';

const WHERE = new Map();
for (const pack in VOICES) for (const k in VOICES[pack]) WHERE.set(k, pack);
export const packOf = ch => 'c' + String(ch).padStart(2, '0');
export function find(l) {
  if (!l) return null;
  const key = voiceKey(l.who, l.text), pack = WHERE.get(key); if (!pack) return null;
  const [s, d, face = '', turn = 0, then = ''] = VOICES[pack][key];
  return { key, pack, at: s / 1000, dur: d / 1000, face, turn: turn / 1000, then };
}
/** The expression a line calls for, `t` seconds in. */
export const faceAt = (f, t) => (f ? (f.turn && t >= f.turn ? f.then : f.face) : '');

/** Mouth shape from a stretch of samples: loudness opens the jaw, brightness rounds or widens the lips. */
export function mouth(data, sr, t, out) {
  const i = Math.floor(t * sr), n = Math.floor(sr * 0.04); let s = 0, d = 0, prev = data[i] || 0;
  for (let j = 0; j < n; j += 2) { const v = data[i + j] || 0; s += v * v; d += (v - prev) ** 2; prev = v; }
  const rms = Math.sqrt(s / (n / 2));
  out.level = Math.min(1, Math.max(0, rms - 0.012) * 5.5);
  if (rms > 0.015) { const k = Math.sqrt(d / s) * sr / 24000; out.tone = Math.max(-1, Math.min(1, (k - 0.42) * 2.6)); }
  return out;
}
/** Stand-in mouth movement when a line is read silently. */
export function mime(t, out) {
  const syl = Math.sin(t * 15) * 0.5 + Math.sin(t * 9.7 + 1) * 0.5, phrase = Math.sin(t * 2.3) > -0.75 ? 1 : 0.1;
  out.level = Math.max(0, 0.45 + 0.5 * syl) * phrase; out.tone = Math.sin(t * 5.3) * 0.8;
  return out;
}

export class Voice {
  constructor(sound, url) {
    this.sound = sound; this.url = url; this.raw = new Map(); this.pcm = new Map(); this.cur = null; this.queue = []; this.lastBark = {}; this.barkAt = -99; this.played = 0;
  }
  get on() { return !!this.sound.ctx && !this.sound.muted && this.sound.vol.voice > 0; }
  bytes(pack) {
    if (!VOICES[pack]) return Promise.resolve(null);
    if (!this.raw.has(pack)) {
      const p = fetch(this.url(`voice/${pack}.mp3`)).then(r => { if (!r.ok) throw new Error(pack); return r.arrayBuffer(); }).catch(() => { this.raw.delete(pack); return null; });
      this.raw.set(pack, p);
      for (const k of this.raw.keys()) if (this.raw.size > 6 && k !== 'world') this.raw.delete(k);
    }
    return this.raw.get(pack);
  }
  load(pack) {
    if (!VOICES[pack] || !this.sound.ctx) { this.bytes(pack); return Promise.resolve(null); }
    let p = this.pcm.get(pack);
    if (p) { this.pcm.delete(pack); this.pcm.set(pack, p); return p; }
    p = this.bytes(pack).then(a => {
      if (!a) throw new Error(pack);
      // Decode at the recorded rate to keep memory down on phones.
      let dec = this.sound.ctx;
      try { dec = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 24000); } catch { /* use the output context */ }
      const run = c => new Promise((res, rej) => { const r = c.decodeAudioData(a.slice(0), res, rej); r?.catch?.(rej); });
      return run(dec).catch(e => { if (dec === this.sound.ctx) throw e; return run(this.sound.ctx); });
    }).catch(() => { this.pcm.delete(pack); return null; });
    this.pcm.set(pack, p);
    for (const k of this.pcm.keys()) if (this.pcm.size > 3 && k !== 'world' && k !== pack) this.pcm.delete(k);
    return p;
  }
  /** Get a chapter ready and fetch the next one ahead of time. */
  prepare(ch) { if (ch < 40) this.load(packOf(ch)); if (ch < 39) setTimeout(() => this.bytes(packOf(ch + 1)), 4000); }

  /** Speak a line. prio 2 = story, 1 = reading, 0 = chatter. Returns a handle or null. */
  say(l, prio = 2, o = {}) {
    const f = find(l); if (!f || !this.on) return null;
    if (this.cur && !this.cur.done) {
      if (prio < this.cur.prio) { if (o.queue && this.queue.length < 2) this.queue.push([l, prio, o]); return null; }
      this.stop(prio < 2);
    }
    const h = this.cur = { ...f, l, prio, t: 0, started: false, done: false, wait: 0, ...o };
    this.load(f.pack).then(async b => {
      const ctx = this.sound.ctx;
      // Safari can take a moment to wake the audio context after a tap
      for (let i = 0; b && ctx.state !== 'running' && i < 15 && !h.done; i++) await new Promise(r => setTimeout(r, 100));
      if (h.done || this.cur !== h) return;
      if (!b || ctx.state !== 'running') { h.done = true; h.failed = true; return; }
      const src = ctx.createBufferSource(), g = ctx.createGain(), t0 = ctx.currentTime + (o.delay || 0);
      src.buffer = b; g.gain.value = o.gain ?? 1; src.connect(g); g.connect(this.sound.voiceBus);
      src.onended = () => { h.done = true; };
      src.start(t0, f.at, f.dur);
      Object.assign(h, { src, g, t0, data: b.getChannelData(0), sr: b.sampleRate, started: true });
      this.played++;
    });
    return h;
  }
  stop(keepQueue) {
    const h = this.cur; if (!keepQueue) this.queue.length = 0;
    if (!h) return;
    this.cur = null;
    if (h.src && !h.done) { const t = this.sound.ctx.currentTime; h.g.gain.setTargetAtTime(0, t, 0.02); try { h.src.stop(t + 0.1); } catch { /* ended */ } }
    h.done = true;
  }
  get busy() { return !!this.cur && !this.cur.done; }
  /** A passing remark, spaced out so the world doesn't chatter. */
  bark(k, gap = T.barkGapS, o = {}) {
    const ls = BARKS[k]; if (!ls || !this.on) return null;
    const now = performance.now() / 1000;
    if (now - this.barkAt < gap || (this.busy && !o.queue)) return null;
    const i = this.lastBark[k] = ((this.lastBark[k] ?? Math.floor(Math.random() * ls.length)) + 1) % ls.length;
    const h = this.say(ls[i], 0, { gain: 0.85, ...o });
    if (h || o.queue) this.barkAt = now;
    return h;
  }
  update(dt) {
    const h = this.cur;
    if (h && !h.done) {
      if (h.started) {
        h.t = this.sound.ctx.currentTime - h.t0; if (h.t > h.dur + 0.5) h.done = true;
        // an interruption (a call, Siri) can freeze the clock; carry on with subtitles
        else if (this.sound.ctx.state !== 'running' && (h.stall = (h.stall || 0) + dt) > 1.5) { try { h.src.stop(); } catch { /* ended */ } h.done = true; h.failed = true; }
      }
      else if ((h.wait += dt) > T.voiceWaitS) { h.done = true; h.failed = true; }
    }
    if (!this.busy && this.queue.length) { const [l, p, o] = this.queue.shift(); this.say(l, p, { ...o, delay: 0.3 }); }
  }
  /** Mouth shape for the current line. */
  mouth(out) {
    const h = this.cur; if (!h || !h.started || h.done || h.t < 0) { out.level = 0; return out; }
    return mouth(h.data, h.sr, h.at + h.t, out);
  }
}
