// Recorded voices, one pack per chapter: assets/voice/<chapter>.bin.
// Layout: 'VOX1', u32 index length, JSON index { key: [offset, length, centiseconds] }, then the clips.
import { decodeAudio } from './sound.js';
import { lipTrack, lipsAt } from '../core/lips.js';
import { asset } from '../core/rev.js';
import { VOICED } from './voiced.js';

export function parsePack(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0) !== 0x564f5831) throw new Error('Not a voice pack');
  const n = dv.getUint32(4, true);
  return { index: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), base: 8 + n, buf, clips: new Map() };
}

export class Voices {
  constructor(sound) { this.sound = sound; this.packs = new Map(); this.pack = null; this.cur = null; this.played = 0; this.token = 0; this.mouth = {}; }
  fetch(id) {
    if (!VOICED.includes(id)) return Promise.resolve(null);
    if (!this.packs.has(id)) {
      this.packs.set(id, fetch(asset(`voice/${id}.bin`, 'voice')).then(r => { if (!r.ok) throw new Error('voice ' + r.status); return r.arrayBuffer(); }).then(parsePack).catch(() => { this.packs.delete(id); return null; }));
      for (const k of this.packs.keys()) if (this.packs.size > 3 && k !== id && k !== this.id) this.packs.delete(k);
    }
    return this.packs.get(id);
  }
  load(id, waitSec = 6) {
    this.stop(); this.id = id; this.pack = null;
    return Promise.race([this.fetch(id).then(pk => { if (this.id === id) this.pack = pk; return pk; }), new Promise(r => setTimeout(() => r(null), waitSec * 1000))]);
  }
  entry(l) { return l && this.pack?.index[l.key] || null; }
  dur(l) { const e = this.entry(l); return e ? e[2] / 100 : 0; }
  clip(key, ctx = this.sound.c) {
    const pk = this.pack, e = pk?.index[key]; if (!e || !ctx) return Promise.resolve(null);
    if (!pk.clips.has(key)) {
      pk.clips.set(key, decodeAudio(ctx, pk.buf.slice(pk.base + e[0], pk.base + e[0] + e[1])).then(b => ({ b, env: lipTrack(b.getChannelData(0), b.sampleRate) })).catch(() => null));
      if (pk.clips.size > 24) pk.clips.delete(pk.clips.keys().next().value);
    }
    return pk.clips.get(key);
  }
  async say(l, from = 0) {
    this.cut(); const tok = this.token, S = this.sound;
    if (!S.c || !this.entry(l) || S.prefs.voice <= 0) return S.setDuck(false);
    const t0 = S.c.currentTime, c = await this.clip(l.key);
    if (tok !== this.token) return;
    if (!c) return S.setDuck(false);
    const off = from + Math.max(0, S.c.currentTime - t0 - 0.05); if (off >= c.b.duration - 0.05) return S.setDuck(false);
    const s = S.c.createBufferSource(), g = S.c.createGain(); s.buffer = c.b;
    g.gain.setValueAtTime(0, S.c.currentTime); g.gain.linearRampToValueAtTime(1, S.c.currentTime + 0.015);
    s.connect(g).connect(l.vo ? S.voice : S.spoken); s.start(0, off);
    this.cur = { s, g, c, l, at: S.c.currentTime - off }; this.played++; S.setDuck(true);
    s.onended = () => { if (this.cur?.s === s) { this.cur = null; S.release(); } };
  }
  cut() {
    this.token++; const c = this.cur; if (!c) return; this.cur = null;
    const t = this.sound.c.currentTime; c.g.gain.cancelScheduledValues(t); c.g.gain.setTargetAtTime(0, t, 0.02); try { c.s.stop(t + 0.1); } catch { /* ended */ }
  }
  stop() { this.cut(); this.sound.setDuck(false); }
  get time() { return this.cur ? this.sound.c.currentTime - this.cur.at : 0; }
  get level() { const c = this.cur; return c ? lipsAt(c.c.env, this.time, this.mouth) : null; }
  pause() { this.held = this.cur ? { l: this.cur.l, from: this.time } : null; this.stop(); }
  resume() { const h = this.held; this.held = null; if (h) this.say(h.l, h.from); }
}
