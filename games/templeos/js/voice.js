// Pre-recorded voices. Clips live in one pack per chapter and are fetched when that chapter opens.
import { PACKS, CAST, LINES } from '../core/data/voice.js';
import { findLine, lineKey, keyWords } from '../core/lines.js';
import { BANK, phrase, phraseLen, sungClip } from '../core/sung.js';
import { hall } from './synth.js';
import { T } from '../core/tuning.js';

const BASE = new URL('../assets/voice/', import.meta.url).href;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const GOD = CAST.indexOf('god');

/** Join decoded words into one buffer, following a layout from phrase(). */
export function joinWords(ctx, layout, bufs) {
  const sr = ctx.sampleRate, end = Math.max(...layout.map((p, i) => p.at + bufs[i].duration / p.rate));
  const out = ctx.createBuffer(1, Math.ceil(end * sr) + 1, sr), d = out.getChannelData(0);
  layout.forEach((p, i) => {
    const s = bufs[i].getChannelData(0), o = Math.floor(p.at * sr), k = p.rate * bufs[i].sampleRate / sr, n = Math.floor((s.length - 1) / k);
    for (let j = 0; j < n; j++) { const x = j * k, a = x | 0; d[o + j] += s[a] + (s[a + 1] - s[a]) * (x - a); }
  });
  return out;
}

/** Fetch one clip out of a bank file. Servers that ignore ranges send the whole file, which is then kept. */
export class Bank {
  constructor() { this.whole = new Map(); this.ranges = null; this.probe = null; }
  url(b) { return `${BASE}${BANK[b][0]}.bin?v=${BANK[b][1]}`; }
  async get([b, o, n]) {
    if (this.ranges === null && this.probe) await this.probe;
    let w = this.whole.get(b);
    if (!w && this.ranges === false) this.keep(b, w = fetch(this.url(b)).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
    if (w) return (await w)?.slice(o, o + n) || null;
    const job = fetch(this.url(b), { headers: { Range: `bytes=${o}-${o + n - 1}` } }).then(async r => {
      if (!r.ok) return null;
      const buf = await r.arrayBuffer();
      if (r.status === 206 && buf.byteLength === n) { this.ranges = true; return buf; }
      if (r.status === 206) return null;
      this.ranges = false; this.keep(b, Promise.resolve(buf)); return buf.slice(o, o + n);
    }).catch(() => null);
    if (this.ranges === null) this.probe = job;
    return job;
  }
  keep(b, p) { this.whole.set(b, p); p.then(x => { if (!x) this.whole.delete(b); }); while (this.whole.size > 4) this.whole.delete(this.whole.keys().next().value); }
}

export class Voice {
  /** hooks: show(line|null) */
  constructor(sound, prefs, hooks = {}) {
    this.sound = sound; this.prefs = prefs; this.h = hooks; this.off = false;
    this.packs = new Map(); this.clips = new Map(); this.queue = []; this.cur = null; this.gen = 0; this.paused = false; this.heard = new Map(); this.count = 0; this.line = null;
    this.bank = new Bank(); this.songs = new Map(); this.runs = new Map();
  }
  get on() { return !this.off && !this.prefs.muted && this.prefs.voice > 0; }
  get busy() { return !!this.cur || this.queue.length > 0; }
  /** True once a gesture has woken the audio. */
  get awake() { return !!this.sound.B; }
  get now() { return this.cur?.t || ''; }
  find(text) {
    const ws = keyWords(text); if (!ws) return findLine(LINES, text);
    let r = this.runs.get(text); if (r) return r;
    const layout = phrase(ws); if (layout.length !== ws.length) return null;
    r = [layout[0].clip[0], 0, 0, Math.round(phraseLen(ws) * 100), GOD, ws.join(' ')]; r.run = layout;
    this.runs.set(text, r); if (this.runs.size > 20) this.runs.delete(this.runs.keys().next().value);
    return r;
  }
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
  preloadFor(text) { const l = this.on && this.find(text); if (l) { if (l.run) this.clip(l); else this.load(l[0]); } }

  /** Decode a line or a run of words with any audio context. */
  async decode(l, ctx) {
    if (l.run) {
      const bufs = await Promise.all(l.run.map(p => this.bank.get(p.clip).then(b => (b ? ctx.decodeAudioData(b) : null))));
      return bufs.every(Boolean) ? joinWords(ctx, l.run, bufs) : null;
    }
    const pack = await this.load(l[0]); return pack ? ctx.decodeAudioData(pack.slice(l[1], l[1] + l[2])) : null;
  }
  /** The sung vocal of a hymn, or null. */
  song(name) {
    const c = sungClip(name), ctx = this.sound.B?.ctx; if (!c || !ctx) return Promise.resolve(null);
    let p = this.songs.get(name); if (p) return p;
    p = this.bank.get(c).then(b => (b ? ctx.decodeAudioData(b) : null)).catch(() => null).then(b => { if (!b) this.songs.delete(name); return b; });
    this.songs.set(name, p); if (this.songs.size > 4) this.songs.delete(this.songs.keys().next().value);
    return p;
  }
  /** Index of the word being spoken in a run of words, or -1. */
  get word() { const r = this.cur?.l.run; if (!r || !this.cur.buf) return -1; const t = this.progress * this.cur.buf.duration; let i = 0; for (const p of r) if (p.at <= t) i = p.i; return i; }

  clip(l) {
    if (l.run) {
      const ctx = this.sound.B?.ctx; if (!ctx) return Promise.resolve(null);
      let c = this.clips.get(l[5]); if (c) return c;
      c = this.decode(l, ctx).catch(() => null).then(b => { if (!b) this.clips.delete(l[5]); return b; });
      this.clips.set(l[5], c); if (this.clips.size > 40) this.clips.delete(this.clips.keys().next().value);
      return c;
    }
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
    if (it.l[4] === GOD && B.verb) { const s = B.ctx.createGain(); s.gain.value = PACKS[it.l[0]]?.[0] === 'comics' && !it.l.run ? T.godHallComic : T.godHall; g.connect(s); s.connect(hall(B, this.sound.voiceBus())); }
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
