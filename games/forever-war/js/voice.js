// Pre-recorded voices. Each chapter is one pack of short clips, fetched when
// the chapter starts and decoded a line at a time.
import { T } from './tuning.js';
import { lineKey } from './lines.js';

const REV = '1e715d0d'; // set by tests/forever-war/stamp.mjs
const url = id => new URL(`../assets/voice/${id}.bin?v=${REV}`, import.meta.url).href;

// Pack layout: uint32 header length, JSON { key: [offset, bytes, seconds] }, then the clips.
export function parsePack(buf) {
  const n = new DataView(buf).getUint32(0, true);
  return { index: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), buf, base: 4 + n };
}

// Loudness of a clip, 50 values a second in 0..1, to move the speaker's mouth.
export function envelope(buf) {
  if (buf.env || !buf.getChannelData) return buf.env || null;
  const x = buf.getChannelData(0), n = Math.max(1, Math.round(buf.sampleRate / 50)), e = new Float32Array(Math.ceil(x.length / n));
  let top = 1e-4;
  for (let i = 0; i < e.length; i++) { let s = 0; const a = i * n, b = Math.min(x.length, a + n); for (let k = a; k < b; k += 2) s += x[k] * x[k]; e[i] = Math.sqrt(s / Math.max(1, (b - a) / 2)); if (e[i] > top) top = e[i]; }
  for (let i = 0; i < e.length; i++) e[i] = Math.min(1, Math.max(0, e[i] / top * 1.8 - 0.12));
  return (buf.env = e);
}

class Channel {
  constructor(V) { this.V = V; this.cur = null; this.held = false; }
  get busy() { return !!this.cur; }
  get left() { const c = this.cur; return c ? Math.max(0, c.dur - this.at()) : 0; }
  get level() { const c = this.cur; if (!c?.src) return 0; const e = envelope(c.buf); return e ? e[Math.floor(this.at() * 50) + 1] || 0 : 0; }
  // How far through the line, 0..1.
  get progress() { const c = this.cur; return c ? Math.min(1, Math.max(0, this.at() / c.dur)) : 1; }
  // The nearest pause to a share of the line, so subtitles turn between sentences.
  pauseNear(f) {
    const c = this.cur, e = c?.buf && envelope(c.buf); if (!e) return f;
    const mid = Math.round(f * e.length), span = Math.round(Math.min(75, e.length * 0.08)); let best = mid, score = 0;
    for (let i = Math.max(0, mid - span); i < Math.min(e.length, mid + span); i++) {
      if (e[i] > 0.05) continue;
      let j = i; while (j < e.length && e[j] <= 0.05) j++;
      const k = (j - i) - Math.abs((i + j) / 2 - mid) * 0.15; if (k > score) { score = k; best = (i + j) / 2; }
      i = j;
    }
    return best / e.length;
  }
  at() { const c = this.cur; return !c ? 0 : c.src ? this.V.ctx.currentTime - c.t0 : c.off; }

  // Starts a line. Returns its length in seconds, or 0 when it cannot be heard.
  say(pack, who, text, delay = 0) {
    this.stop();
    const V = this.V, key = lineKey(who, text), e = pack?.index[key];
    if (!e || !V.audible) return 0;
    const c = this.cur = { key, who, dur: e[2], off: 0, src: null, delay };
    V.clip(pack, key).then(buf => {
      if (this.cur !== c) return;
      if (!buf) { this.cur = null; V.mix(); return; }
      c.buf = buf; c.dur = buf.duration;
      if (!this.held) this.run(c, c.delay);
    });
    V.mix();
    return c.dur + delay;
  }
  run(c, delay = 0) {
    const ctx = this.V.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = c.buf; src.connect(g); g.connect(this.V.bus);
    const t = ctx.currentTime + delay;
    if (c.off > 0) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.04); }
    c.src = src; c.g = g; c.t0 = t - c.off;
    src.onended = () => { if (c.src !== src) return; c.src = null; if (this.cur === c) { this.cur = null; this.V.mix(); } };
    src.start(t, c.off);
    if (!c.started) { c.started = true; this.V.played++; this.V.last = c.key; }
  }
  cut(c) {
    const src = c.src; if (!src) return;
    const t = this.V.ctx.currentTime;
    c.off = Math.max(0, t - c.t0); c.src = null;
    c.g.gain.cancelScheduledValues(t); c.g.gain.setTargetAtTime(0, t, T.voiceCutS / 3);
    try { src.stop(t + T.voiceCutS); } catch { /* never started */ }
  }
  stop() { if (!this.cur) return; this.cut(this.cur); this.cur = null; this.V.mix(); }
  hold(on) {
    if (this.held === on) return; this.held = on;
    const c = this.cur; if (!c) return;
    if (on) this.cut(c); else if (c.buf) { if (c.off >= c.dur - 0.02) this.cur = null; else this.run(c); }
    this.V.mix();
  }
}

export class Voice {
  constructor(sound) {
    this.sound = sound; this.packs = new Map(); this.clips = new Map(); this.pack = null; this.id = null;
    this.played = 0; this.last = ''; this.enabled = true;
    this.main = new Channel(this); this.side = new Channel(this);
  }
  get ctx() { return this.sound.ctx; }
  get bus() { return this.sound.voiceBus; }
  get wanted() { const s = this.sound; return this.enabled && !!s.ctx && !s.muted && s.vol.voice > 0; }
  get audible() { return this.wanted && this.sound.ctx.state === 'running'; }
  get speaking() { return [this.main, this.side].some(c => c.cur && !c.held); }

  fetch(id) {
    if (!this.packs.has(id)) {
      const p = fetch(url(id)).then(r => { if (!r.ok) throw new Error(`voice ${id}`); return r.arrayBuffer(); }).then(b => ({ id, ...parsePack(b) }))
        .catch(() => { this.packs.delete(id); return null; });
      this.packs.set(id, p);
      for (const k of this.packs.keys()) { if (this.packs.size <= 3) break; if (k !== this.id && k !== id) this.packs.delete(k); }
    }
    return this.packs.get(id);
  }
  // Never holds a chapter up for long: a slow pack joins when it arrives.
  load(id, waitS = T.voiceWaitS) {
    this.stop(); this.id = id; this.pack = null; this.clips.clear();
    if (!this.enabled) return Promise.resolve();
    const p = this.fetch(id).then(pack => { if (this.id === id) this.pack = pack; });
    let timer; return Promise.race([p, new Promise(r => { timer = setTimeout(r, waitS * 1000); })]).finally(() => clearTimeout(timer));
  }
  clip(pack, key) {
    const k = pack.id + '/' + key;
    if (!this.clips.has(k)) {
      const [o, n] = pack.index[key], bytes = pack.buf.slice(pack.base + o, pack.base + o + n);
      this.clips.set(k, new Promise((res, rej) => this.ctx.decodeAudioData(bytes, res, rej)).catch(() => { this.clips.delete(k); return null; }));
      if (this.clips.size > 12) this.clips.delete(this.clips.keys().next().value);
    }
    return this.clips.get(k);
  }
  prime(who, text) { const key = lineKey(who, text); if (this.audible && this.pack?.index[key]) this.clip(this.pack, key); }
  length(who, text) { const e = this.pack?.index[lineKey(who, text)]; return e && this.audible ? e[2] : 0; }
  say(who, text, delay) { return this.main.say(this.pack, who, text, delay); }
  stop() { this.main.stop(); }
  hold(on) { this.main.hold(on); }
  mix() { this.sound.under?.(this.speaking); }
}
