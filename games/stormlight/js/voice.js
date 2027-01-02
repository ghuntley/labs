// Spoken dialogue and narration. One pack per chapter is fetched when the
// chapter opens; each line is decoded just before it is heard.
import { url } from './assets.js';
import { T } from '../core/tuning.js';
import { lineKey, parseVoices, packets, oggOpus } from '../core/script.js';
import { envelope, ENV_RATE } from '../core/mood.js';
import { perform } from '../core/visemes.js';

let soft = null, native = true, chain = Promise.resolve();
const forceSoft = typeof location !== 'undefined' && new URLSearchParams(location.search).has('softvoice');
if (forceSoft) native = false;

function decodeSoft(ctx, pk, pack) { const p = chain.then(() => softOne(ctx, pk, pack)); chain = p.catch(() => {}); return p; }
async function softOne(ctx, pk, pack) {
  soft ||= import('./vendor/opus-decoder.js').then(async ({ OpusDecoder }) => { const d = new OpusDecoder({ channels: 1, sampleRate: 24000, preSkip: pack.skip / 2 }); await d.ready; return d; });
  const d = await soft; await d.reset();
  const r = d.decodeFrames(pk), pcm = r.channelData[0];
  if (!r.samplesDecoded) throw new Error('Empty voice clip');
  const b = ctx.createBuffer(1, r.samplesDecoded, r.sampleRate); b.getChannelData(0).set(pcm.subarray(0, r.samplesDecoded)); return b;
}
export async function decodeClip(ctx, clip, pack) {
  const pk = packets(clip.data);
  if (native) {
    try { const b = await new Promise((ok, no) => { const p = ctx.decodeAudioData(oggOpus(pk, pack.skip, pack.frame), ok, no); p?.catch?.(no); }); if (b?.duration > 0) return b; } catch { /* older Safari */ }
    native = false;
  }
  return decodeSoft(ctx, pk, pack);
}

export class Voice {
  constructor(audio, prefs) { this.audio = audio; this.prefs = prefs; this.pack = null; this.id = null; this.cur = null; this.cache = new Map(); this.played = 0; this.state = 'none'; this.paused = false; }
  /** Whether lines should be spoken at all. */
  get on() { return !!this.audio && !this.prefs.muted && this.prefs.voice > 0; }
  get live() { return this.on && this.audio.ctx?.state === 'running'; }

  load(id) {
    if (this.id === id) return this.loading;
    this.unload(); this.id = id; this.state = 'loading';
    const ctl = this.ctl = new AbortController();
    return (this.loading = fetch(url(`voice/${id}.slv`), { signal: ctl.signal }).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(b => { if (this.ctl !== ctl) return; this.pack = parseVoices(b); this.state = 'ready'; })
      .catch(() => { if (this.ctl === ctl) this.state = 'missing'; }));
  }
  unload() { this.stop(); this.ctl?.abort(); this.ctl = null; this.pack = null; this.id = null; this.cache.clear(); this.state = 'none'; this.loading = null; this.paused = false; }
  clip(who, text) { return this.pack?.clips.get(lineKey(who, text)) || null; }
  has(who, text) { return this.on && !!this.clip(who, text); }

  buffer(c) {
    let p = this.cache.get(c.key);
    if (!p) {
      p = decodeClip(this.audio.ctx, c, this.pack).catch(() => null); this.cache.set(c.key, p);
      if (this.cache.size > 8) this.cache.delete(this.cache.keys().next().value);
    }
    return p;
  }
  warm(who, text) { const c = this.live && this.clip(who, text); if (c) this.buffer(c).then(b => { if (b && who) b.track ||= perform(text, b.getChannelData(0), b.sampleRate); }); }

  /** Speaks a line, cutting off the one before. Returns a handle, or null when there is nothing to hear. */
  say(who, text, o = {}) {
    this.stop();
    if (!this.on) return null;
    if (this.state === 'loading') {
      const h = this.cur = { who, text, o, wait: true, t0: performance.now(), dur: 0 };
      this.loading.then(() => { if (this.cur !== h) return; this.cur = null; const n = this.say(who, text, o); if (n) Object.assign(h, { next: n }); h.wait = false; h.over = !n; });
      return h;
    }
    const c = this.clip(who, text); if (!c) return null;
    const h = this.cur = { who, text, o, c, wait: true, t0: performance.now(), dur: c.dur, at: 0 };
    if (this.live) this.start(h); else h.blocked = true;
    return h;
  }
  async start(h) {
    h.blocked = false; h.wait = true;
    const b = await this.buffer(h.c); if (this.cur !== h) return;
    h.wait = false; if (!b) { h.over = true; h.failed = true; this.cur = null; return; }
    h.buf = b; h.dur = b.duration; this.played++;
    if (!this.paused) this.run(h);
  }
  run(h) {
    const ctx = this.audio.ctx, s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime;
    s.buffer = h.buf; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.012); s.connect(g).connect(this.audio.vox);
    s.start(t, Math.min(h.at, h.dur)); h.src = s; h.g = g; h.t = t - h.at;
    s.onended = () => { if (h.src !== s) return; h.src = null; h.over = true; h.end = performance.now(); if (this.cur === h) { this.cur = null; this.audio.speak?.(false); } };
    this.audio.speak?.(true);
  }
  halt(h) {
    if (!h?.src) return; const ctx = this.audio.ctx, t = ctx.currentTime, s = h.src; h.src = null; h.at = Math.max(0, t - h.t);
    h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(h.g.gain.value, t); h.g.gain.linearRampToValueAtTime(0, t + T.voiceFadeSec); s.stop(t + T.voiceFadeSec + 0.01);
  }
  stop() { const h = this.cur; if (!h) return; this.cur = null; this.halt(h); h.over = true; h.cut = true; this.audio?.speak?.(false); }
  /** Lines asked for while held wait for release. */
  pause(v) {
    if (v === this.paused) return; this.paused = v; const h = this.cur; if (!h) return;
    if (v) { this.halt(h); this.audio?.speak?.(false); } else if (h.buf) { if (h.at < h.dur - 0.05) this.run(h); else { h.over = true; this.cur = null; } }
  }
  /** Loudness of the line being spoken right now, 0 to 1. */
  level() {
    const h = this.cur; if (!h?.src) return 0;
    const d = h.buf.getChannelData(0), sr = h.buf.sampleRate, a = Math.floor((this.audio.ctx.currentTime - h.t) * sr), n = Math.min(d.length - a, Math.floor(sr * 0.05));
    if (a < 0 || n <= 0) return 0; let s = 0; for (let i = 0; i < n; i += 8) s += d[a + i] * d[a + i];
    return Math.min(1, Math.sqrt(s / (n / 8)) * 5);
  }
  /** How open and how spread the speaker's mouth is right now. */
  lips(out = [0, 0.5]) {
    const h = this.cur; out[0] = 0; out[1] = 0.5; if (!h?.src) return out;
    const E = (h.buf.env ||= envelope(h.buf.getChannelData(0), h.buf.sampleRate)), i = Math.floor((this.audio.ctx.currentTime - h.t) * ENV_RATE) + 1;
    if (i >= 0 && i < E.lv.length) { out[0] = E.lv[i]; out[1] = E.tn[i]; }
    return out;
  }
  /** The line being spoken and how far into it: { who, text, t, track }, { wait } while it loads, or null. */
  speech() {
    const h = this.cur; if (!h || !h.who) return null;
    if (!h.buf) return WAIT;
    const s = h.speech ||= { who: h.who, text: h.text, t: 0, track: h.buf.track ||= perform(h.text, h.buf.getChannelData(0), h.buf.sampleRate) };
    s.t = h.src ? this.audio.ctx.currentTime - h.t : h.at || 0; return s;
  }
  /** Called every frame: starts a line that was waiting for the first gesture and drops one that waited too long. */
  tick() {
    const h = this.cur; if (!h) return;
    if (!this.on) return this.stop();
    if (h.blocked) { if (this.live) this.start(h); else if (performance.now() - h.t0 > T.voiceWaitSec * 1000) { h.over = true; h.failed = true; this.cur = null; } }
    else if (h.wait && !h.c && performance.now() - h.t0 > T.voiceWaitSec * 1000) { h.over = true; h.failed = true; this.cur = null; }
  }
}
const WAIT = { wait: true };
/** Follows a handle that was waiting on its pack. */
export const handle = h => (h?.next ? handle(h.next) : h);
export const speaking = h => { h = handle(h); return !!h && !h.over; };
export const heard = h => { h = handle(h); return !!h && !!h.buf; };
