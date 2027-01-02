// Recorded voices, one pack per chapter: 'VOX1' | u32 | JSON { key: [offset, length, centiseconds] } | MP3 clips.
import { url } from '../core/assets.js';
import { lipTrack, lipsAt } from '../core/lips.js';

export const decodeAudio = (c, b) => new Promise((ok, no) => { const r = c.decodeAudioData(b, ok, no); r?.catch?.(no); });
export function parsePack(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0) !== 0x564f5831) throw new Error('Not a voice pack');
  const n = dv.getUint32(4, true);
  return { index: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), base: 8 + n, buf, clips: new Map() };
}

export class Voices {
  constructor() { this.packs = new Map(); this.pack = null; this.cur = null; this.tok = 0; this.played = 0; this.vol = 1; this.mouth = {}; this.ctx = null; }
  attach(ctx, out) { this.ctx = ctx; this.out = ctx.createGain(); this.out.gain.value = this.vol; this.out.connect(out); }
  volume(v) { this.vol = v; if (this.out) this.out.gain.value = v; }
  fetch(id) {
    if (!this.packs.has(id)) {
      this.packs.set(id, fetch(url(`voice/${id}.bin`)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(parsePack).catch(() => { this.packs.delete(id); return null; }));
      for (const k of this.packs.keys()) if (this.packs.size > 3 && k !== id && k !== this.id) this.packs.delete(k);
    }
    return this.packs.get(id);
  }
  load(id, wait = 6) {
    this.stop(); this.id = id; this.pack = null;
    const p = this.fetch(id).then(pk => { if (this.id === id) this.pack = pk; return pk; });
    return Promise.race([p, new Promise(r => setTimeout(() => r(null), wait * 1000))]);
  }
  dur(l) { const e = this.pack?.index[l.key]; return e && this.ctx && this.vol > 0 ? e[2] / 100 : 0; }
  clip(key, ctx = this.ctx) {
    const pk = this.pack, e = pk?.index[key]; if (!e || !ctx) return Promise.resolve(null);
    if (!pk.clips.has(key)) {
      pk.clips.set(key, decodeAudio(ctx, pk.buf.slice(pk.base + e[0], pk.base + e[0] + e[1])).then(b => ({ b, env: lipTrack(b.getChannelData(0), b.sampleRate) })).catch(() => null));
      if (pk.clips.size > 20) pk.clips.delete(pk.clips.keys().next().value);
    }
    return pk.clips.get(key);
  }
  async say(l, from = 0) {
    this.stop(); const tok = this.tok, c = this.ctx;
    if (!c || this.vol <= 0 || !this.pack?.index[l.key]) return;
    const t0 = c.currentTime, clip = await this.clip(l.key);
    if (!clip || tok !== this.tok) return;
    const off = from + Math.max(0, c.currentTime - t0 - 0.08);
    if (off >= clip.b.duration - 0.05) return;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = clip.b;
    g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(1, c.currentTime + 0.015);
    s.connect(g).connect(this.out); s.start(0, off);
    this.cur = { s, g, clip, l, at: c.currentTime - off }; this.played++;
    s.onended = () => { if (this.cur?.s === s) this.cur = null; };
  }
  stop() {
    this.tok++; const c = this.cur; if (!c) return; this.cur = null;
    const t = this.ctx.currentTime; c.g.gain.setTargetAtTime(0, t, 0.02); try { c.s.stop(t + 0.1); } catch { /* ended */ }
  }
  // Seconds into the clip now sounding, or null.
  clock() { const c = this.cur; return c ? this.ctx.currentTime - c.at : null; }
  lips() { const c = this.cur; return c ? lipsAt(c.clip.env, this.ctx.currentTime - c.at, this.mouth) : null; }
  pause() { this.held = this.cur ? { l: this.cur.l, from: this.ctx.currentTime - this.cur.at } : null; this.stop(); }
  resume() { const h = this.held; this.held = null; if (h) this.say(h.l, h.from); }
}
