// Pre-recorded voices. Each chapter's lines live in one pack that is fetched
// when the chapter opens; single clips are decoded as they are needed.
// Pack layout: u32 header length, JSON { key: [[who, text, offset, bytes, seconds]] }, clips.
import { T } from '../core/tuning.js';
import { VOICE_REV } from '../core/voices.js';
import { packOf } from '../core/script.js';

const base = new URL('../voice/', import.meta.url);

export function parsePack(buf, name = '') {
  const n = new DataView(buf).getUint32(0, true);
  return { name, index: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), buf, off: 4 + n };
}
export async function fetchPack(name) {
  const r = await fetch(new URL(`${name}.bin?v=${VOICE_REV[name] || ''}`, base));
  if (!r.ok) throw new Error('voice pack ' + name);
  return parsePack(await r.arrayBuffer(), name);
}

// Older Safari only answers through callbacks.
export const decode = (ctx, data) => new Promise((res, rej) => { const p = ctx.decodeAudioData(data, res, rej); if (p?.then) p.then(res, rej); });

// Loudness envelope at 30 Hz, for mouths.
export function envelope(b) {
  const d = b.getChannelData(0), step = Math.floor(b.sampleRate / 30), e = new Float32Array(Math.ceil(d.length / step)); let m = 0.01;
  for (let i = 0; i < e.length; i++) { let s = 0; const end = Math.min(d.length, (i + 1) * step); for (let j = i * step; j < end; j += 4) s += d[j] * d[j]; e[i] = Math.sqrt(s / (step / 4)); m = Math.max(m, e[i]); }
  for (let i = 0; i < e.length; i++) e[i] = Math.min(1, e[i] / m * 1.3);
  return e;
}

export class Voice {
  constructor(sound, prefs) {
    this.sound = sound; this.prefs = prefs; this.packs = new Map(); this.where = new Map();
    this.queue = []; this.cur = null; this.gen = 0; this.held = false; this.played = 0; this.lastBark = -99; this.last = null; this.onLine = () => {};
  }
  get wanted() { return !this.prefs.muted && this.prefs.voice > 0; }
  get on() { return this.wanted && !!this.sound.ctx; }
  get busy() { return !!this.cur || this.queue.length > 0; }

  load(name) {
    if (!VOICE_REV[name]) return Promise.resolve(null);
    let p = this.packs.get(name);
    if (p) { this.packs.delete(name); this.packs.set(name, p); return p; }
    p = fetchPack(name).then(k => { if (this.packs.get(name) === p) for (const key in k.index) this.where.set(key, k); return k; }).catch(() => { if (this.packs.get(name) === p) this.packs.delete(name); return null; });
    this.packs.set(name, p);
    for (const old of this.packs.keys()) { if (this.packs.size <= 8) break; if (old !== 'common') { this.packs.delete(old); for (const [key, k] of this.where) if (k.name === old) this.where.delete(key); } }
    return p;
  }
  lines(key) { return this.where.get(key)?.index[key] || null; }
  seconds(key) { return (this.lines(key) || []).reduce((n, l) => n + l[4] + T.voiceGapS, 0); }
  // Seconds of speech still to come.
  get left() {
    const c = this.cur; let s = !c ? 0 : c.buf ? (c.done ? 0 : c.buf.duration * (1 - this.progress)) : c.line ? c.line[4] : this.seconds(c.key);
    for (const q of this.queue) s += q.line ? q.line[4] + T.voiceGapS : this.seconds(q.key);
    return s;
  }

  // mode: 'now' interrupts, 'next' waits its turn, 'bark' only speaks into silence.
  say(keys, { mode = 'now', tag = '' } = {}) {
    keys = [].concat(keys).filter(Boolean); if (!keys.length || !this.on) return false;
    const t = this.sound.ctx.currentTime;
    if (mode === 'bark') { if (this.busy || t - this.lastBark < T.barkGapS) return false; this.lastBark = t; }
    else this.last = { keys, tag };
    if (mode === 'now') this.stop();
    for (const key of keys) this.queue.push({ key, tag, mode, asked: t });
    if (!this.cur) this.pump();
    return true;
  }
  // Silence what is being said, or hear the last passage again.
  toggle() { if (this.busy) this.stop(); else if (this.last) this.say(this.last.keys, { tag: this.last.tag }); }
  reset() { this.stop(); this.last = null; this.held = false; }
  stop() {
    this.gen++; this.queue = [];
    if (this.cur?.src) { const s = this.cur.src, t = this.sound.ctx.currentTime; s.onended = null; try { this.cur.g.gain.setTargetAtTime(0, t, 0.03); s.stop(t + 0.12); } catch { /* ended */ } }
    clearTimeout(this.timer); this.cur = null; this.sound.speak?.(false); this.onLine(null);
  }
  hold(on) {
    if (on === this.held) return;
    const c = this.cur; if (on && c?.src) c.at = Math.min(c.buf.duration, this.sound.ctx.currentTime - c.t0);
    this.held = on;
    if (!c?.buf || c.done) return;
    if (on) { if (c.src) { c.src.onended = null; try { c.src.stop(); } catch { /* ended */ } c.src = null; } this.sound.speak?.(false); }
    else { this.sound.speak?.(true); this.start(c, c.at || 0); }
  }

  async pump() {
    const gen = this.gen;
    while (!this.cur && this.queue.length) {
      const q = this.queue.shift();
      if (!q.line) {
        let k = this.where.get(q.key);
        if (!k) { this.cur = { ...q, pending: true }; k = await this.load(packOf(q.key)); if (gen !== this.gen) return; this.cur = null; }
        const ls = k?.index[q.key]; if (!ls) continue;
        if (q.mode === 'bark' && this.sound.ctx.currentTime - q.asked > 1.5) continue;
        this.queue.unshift(...ls.map((line, i) => ({ ...q, line, i, n: ls.length, k })));
        continue;
      }
      const c = this.cur = q, [who, text, off, len] = q.line;
      let buf;
      try { buf = await decode(this.sound.ctx, q.k.buf.slice(q.k.off + off, q.k.off + off + len)); } catch { buf = null; }
      if (gen !== this.gen) return;
      if (!buf) { this.cur = null; continue; }
      Object.assign(c, { buf, who, text, env: envelope(buf), at: 0 }); this.played++;
      if (!this.held) { this.sound.speak?.(true); this.start(c, 0); }
      this.onLine(c);
    }
    if (!this.cur) { this.sound.speak?.(false); this.onLine(null); }
  }
  start(c, at) {
    const ctx = this.sound.ctx, s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = c.buf; s.connect(g).connect(this.sound.voiceBus); c.src = s; c.g = g; c.t0 = ctx.currentTime - at;
    const gen = this.gen;
    s.onended = () => {
      if (gen !== this.gen) return; c.src = null; c.done = true;
      const nx = this.queue[0], gap = !nx ? T.subtitleTailS : nx.line ? (nx.line[0] === c.who ? T.voiceGapS * 0.7 : T.voiceGapS) : T.voiceGapS * 2;
      this.timer = setTimeout(() => { if (gen !== this.gen) return; this.cur = null; this.pump(); }, gap * 1000);
    };
    s.start(0, Math.min(at, c.buf.duration));
  }
  // Who is speaking and how loudly, 0..1.
  get speaker() { return this.cur?.buf && !this.cur.done ? this.cur.who : null; }
  get level() { const c = this.cur; if (!c?.src) return 0; return c.env[Math.floor((this.sound.ctx.currentTime - c.t0) * 30)] || 0; }
  get progress() { const c = this.cur; if (!c?.buf) return 0; if (c.done) return 1; return Math.min(1, (c.src ? this.sound.ctx.currentTime - c.t0 : c.at || 0) / c.buf.duration); }
}
