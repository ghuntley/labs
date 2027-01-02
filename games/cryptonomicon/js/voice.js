// Plays the recorded cast. Each chapter's lines arrive in one pack and are decoded a line at a time
// by a bundled Opus decoder, so that every browser, Safari included, hears the same thing.
import { PACKS } from '../core/voicepacks.js';
import { T } from '../core/tuning.js';

const BASE = new URL('../assets/voice/', import.meta.url).href;

export function parseVoicePack(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0) !== 0x434e5632) throw new Error('bad voice pack');
  const n = dv.getUint32(4, true);
  return { buf, off: 8 + n, index: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))) };
}

const RATE = 24000, SKIP = 156; // encoder lead-in, in samples at 24 kHz
let decoder = null, turn = Promise.resolve();
export function opusFrames(bytes) {
  const out = [];
  for (let i = 0; i + 2 <= bytes.length;) { const n = bytes[i] | (bytes[i + 1] << 8); if (!n || i + 2 + n > bytes.length) throw new Error('bad voice clip'); out.push(bytes.subarray(i + 2, i + 2 + n)); i += 2 + n; }
  return out;
}
const loadDecoder = () => (decoder ||= import('./vendor/opus.js').then(async ({ OpusDecoder }) => { const d = new OpusDecoder({ sampleRate: RATE, channels: 1 }); await d.ready; return d; }));
// -> mono samples at 24 kHz. One decoder serves every clip in turn.
export function decodeOpus(bytes, seconds) {
  const job = turn.then(loadDecoder).then(async d => {
    await d.reset();
    const { channelData, samplesDecoded } = d.decodeFrames(opusFrames(bytes));
    if (samplesDecoded <= SKIP) throw new Error('empty voice clip');
    return channelData[0].subarray(SKIP, Math.min(samplesDecoded, SKIP + Math.round(seconds * RATE)));
  });
  turn = job.catch(() => {});
  return job;
}
async function decodeClip(ctx, bytes, seconds) {
  const s = await decodeOpus(bytes, seconds), b = ctx.createBuffer(1, s.length, RATE);
  b.getChannelData(0).set(s); return b;
}

export class Voice {
  constructor(sound, prefs) {
    this.sound = sound; this.prefs = prefs; this.decode = decodeClip; this.packs = new Map(); this.cache = new Map(); this.lost = new Set();
    this.run = null; this.cur = null; this.held = false; this.played = 0; this.failed = false; this.lastBark = -99;
    this.onLine = null; this.onEnd = null;
  }
  get on() { return !this.failed && !this.prefs.muted && this.prefs.voice > 0; }
  has(key) { return this.on && !!this.sound.ctx && !!PACKS[key] && !this.lost.has(String(key)); }
  get busy() { return !!this.run; }
  get speaking() { return this.cur?.cue || null; }

  load(key) {
    key = String(key);
    if (!PACKS[key] || this.failed) return Promise.resolve(null);
    let p = this.packs.get(key);
    if (p) { this.packs.delete(key); this.packs.set(key, p); return p; }
    if (this.decode === decodeClip) loadDecoder().catch(() => { this.failed = true; });
    p = fetch(`${BASE}${key}.bin?v=${PACKS[key]}`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => { this.lost.delete(key); return parseVoicePack(b); })
      .catch(() => { this.packs.delete(key); this.lost.add(key); return null; });
    this.packs.set(key, p);
    for (const k of this.packs.keys()) if (this.packs.size > 3 && k !== 'barks') this.packs.delete(k);
    return p;
  }
  async clip(key, id) {
    const ctx = this.sound.ctx, ck = key + ':' + id;
    if (this.cache.has(ck)) return this.cache.get(ck);
    const p = await this.load(key), e = p?.index[id];
    if (!ctx || !e) return null;
    const job = this.decode(ctx, new Uint8Array(p.buf, p.off + e[0], e[1]), e[2]).catch(() => { if (!this.played) this.failed = true; this.cache.delete(ck); return null; });
    this.cache.set(ck, job);
    if (this.cache.size > 12) this.cache.delete(this.cache.keys().next().value);
    return job;
  }

  // Play cues in order. o: { kind, gap, delay, then } — `then` runs only if the run finishes by itself.
  play(key, cues, o = {}) {
    this.stop();
    if (!this.on || !this.sound.ctx || !cues.length) return false;
    const run = this.run = { key: String(key), cues, i: -1, o, wait: o.delay ?? 0, loading: false };
    this.clip(run.key, cues[0].id);
    return true;
  }
  queue(key, cues, o = {}) {
    if (this.run && this.run.key === String(key) && this.run.o.kind === o.kind) { this.run.cues = this.run.cues.concat(cues).slice(0, this.run.i + 5); return true; }
    return this.play(key, cues, o);
  }
  bark(cue, force = false, delay) {
    if (!cue || !this.on) return false;
    const now = performance.now() / 1000;
    if (!force && (this.run || now - this.lastBark < T.barkGapS)) return false;
    if (this.play('barks', [cue], { kind: 'bark', delay: delay ?? (force ? 0.35 : 0.05) })) { this.lastBark = now; return true; }
    return false;
  }
  stop(kind) {
    if (!this.run || (kind && this.run.o.kind !== kind)) return;
    this.halt(); const r = this.run; this.run = null; this.sound.under?.(false); this.onEnd?.(r, false);
  }
  halt() {
    const c = this.cur; this.cur = null; if (!c?.src) return;
    const t = this.sound.ctx.currentTime; c.g.gain.setTargetAtTime(0, t, 0.015); try { c.src.stop(t + 0.08); } catch { /* already stopped */ }
  }
  start(c, at = 0) {
    const ctx = this.sound.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = c.buf; src.connect(g).connect(this.sound.voice); g.gain.setValueAtTime(at ? 0 : 1, ctx.currentTime); if (at) g.gain.setTargetAtTime(1, ctx.currentTime, 0.02);
    src.start(0, Math.min(at, c.buf.duration)); Object.assign(c, { src, g, t0: ctx.currentTime - at });
  }
  hold(on) {
    if (this.held === on) return; this.held = on;
    const c = this.cur; if (!c) return;
    if (on) { c.at = this.sound.ctx.currentTime - c.t0; this.halt(); this.cur = c; c.src = null; } else this.start(c, c.at);
  }
  // seconds into the line being spoken
  get time() { const c = this.cur; return c ? (c.src ? this.sound.ctx.currentTime - c.t0 : c.at) : 0; }
  get progress() { const c = this.cur; return c ? Math.min(1, (c.src ? this.sound.ctx.currentTime - c.t0 : c.at) / c.buf.duration) : 0; }

  update(dt) {
    const r = this.run; if (!r || this.held) return;
    if (!this.on) return this.stop();
    // an audio clock that never starts must not hold the story up
    const st = this.sound.ctx.state;
    if (st && st !== 'running') { if ((this.stall = (this.stall || 0) + dt) > T.voiceStallS) { this.stall = 0; this.stop(); r.o.fail?.(); } return; }
    this.stall = 0;
    if (this.cur) {
      if (this.sound.ctx.currentTime - this.cur.t0 < this.cur.buf.duration) return;
      const prev = this.cur.cue, nx = r.cues[r.i + 1]; this.cur = null;
      r.wait = nx ? (nx.who === prev.who ? T.voiceGapS : T.voiceTurnS) : 0;
    }
    if (r.loading || (r.wait -= dt) > 0) return;
    if (r.i + 1 >= r.cues.length) { this.run = null; this.sound.under?.(false); this.onEnd?.(r, true); r.o.then?.(); return; }
    const i = ++r.i, cue = r.cues[i]; r.loading = true;
    this.clip(r.key, cue.id).then(buf => {
      if (this.run !== r) return;
      r.loading = false;
      if (!buf) { if (this.failed || i === 0) { this.stop(); r.o.fail?.(); } return; }
      this.cur = { cue, buf, at: 0 }; this.played++;
      if (!this.held) this.start(this.cur);
      this.sound.under?.(true); this.onLine?.(cue, r, i);
      const nx = r.cues[i + 1]; if (nx) this.clip(r.key, nx.id);
    });
  }
}
