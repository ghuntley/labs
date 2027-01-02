// Pre-recorded voices, one pack per chapter. Each pack holds an index and
// the separately encoded clips, so only the lines in use are decoded.
import { roleOf, keyOf } from './core/script.js';
import { decodeAudio } from './audio.js';
import { lipTrack, lipsAt } from './core/lips.js';

const REV = '9716b2fa';
export const packUrl = n => new URL(`../assets/voice/${String(n).padStart(2, '0')}.bin?v=${REV}`, import.meta.url).href;

// Layout: 'VOX1', u32 index length, JSON index, clips.
// index: { key: [offset, length, centiseconds, mood] }
export function parsePack(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0) !== 0x564f5831) throw new Error('Not a voice pack');
  const n = dv.getUint32(4, true);
  return { index: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), base: 8 + n, buf, clips: new Map() };
}
export const lineKey = (l, sc) => keyOf(l.who === 'title' ? 'narr' : roleOf(sc, l.who), l.text);

export class Voices {
  constructor(sound) { this.sound = sound; this.packs = new Map(); this.pack = null; this.cur = null; this.played = 0; this.token = 0; this.mouth = {}; }

  fetch(n) {
    if (!this.packs.has(n)) {
      const p = fetch(packUrl(n)).then(r => { if (!r.ok) throw new Error('voice ' + r.status); return r.arrayBuffer(); }).then(parsePack).catch(() => { this.packs.delete(n); return null; });
      this.packs.set(n, p);
      for (const k of this.packs.keys()) if (this.packs.size > 3 && k !== n && k !== this.n) this.packs.delete(k);
    }
    return this.packs.get(n);
  }
  async load(n, waitSec = 6) {
    this.stop(); this.n = n; this.pack = null;
    const p = this.fetch(n).then(pk => { if (this.n === n) this.pack = pk; return pk; });
    return Promise.race([p, new Promise(r => setTimeout(() => r(null), waitSec * 1000))]);
  }
  entry(l, sc) { if (!this.pack || !l) return null; const k = l.key ||= lineKey(l, sc); const e = this.pack.index[k]; if (e && !l.mood && e[3]) l.mood = e[3]; return e; }
  dur(l, sc) { const e = this.entry(l, sc); return e ? e[2] / 100 : 0; }

  clip(key, ctx = this.sound.c) {
    const pk = this.pack, e = pk?.index[key]; if (!e || !ctx) return Promise.resolve(null);
    if (!pk.clips.has(key)) {
      const bytes = pk.buf.slice(pk.base + e[0], pk.base + e[0] + e[1]);
      pk.clips.set(key, decodeAudio(ctx, bytes).then(b => ({ b, env: lipTrack(b.getChannelData(0), b.sampleRate) })).catch(() => null));
      if (pk.clips.size > 24) pk.clips.delete(pk.clips.keys().next().value);
    }
    return pk.clips.get(key);
  }
  warm(lines, sc) { if (this.sound.c) for (const l of lines || []) if (this.entry(l, sc)) this.clip(l.key); }

  // Starts a line. Narration stays close and dry; spoken lines sit in the room.
  async say(l, sc, { from = 0 } = {}) {
    this.stop();
    const tok = this.token, S = this.sound;
    if (!S.c || !this.entry(l, sc) || S.prefs.voice <= 0) return;
    const t0 = S.c.currentTime, c = await this.clip(l.key);
    if (!c || tok !== this.token) return;
    const off = from + Math.max(0, S.c.currentTime - t0 - 0.05);
    if (off >= c.b.duration - 0.05) return;
    const s = S.c.createBufferSource(), g = S.c.createGain(); s.buffer = c.b;
    g.gain.setValueAtTime(0, S.c.currentTime); g.gain.linearRampToValueAtTime(1, S.c.currentTime + 0.015);
    const dry = !l.who || l.who === 'title' || l.who === 'radio' || l.doc;
    s.connect(g).connect(dry ? S.voice : S.spoken); s.start(0, off);
    this.cur = { s, g, c, l, sc, at: S.c.currentTime - off };
    this.played++; S.setDuck(true);
    s.onended = () => { if (this.cur?.s === s) { this.cur = null; S.setDuck(false); } };
  }
  stop() {
    this.token++;
    const c = this.cur; if (!c) return; this.cur = null;
    const t = this.sound.c.currentTime; c.g.gain.cancelScheduledValues(t); c.g.gain.setTargetAtTime(0, t, 0.02); try { c.s.stop(t + 0.1); } catch { /* ended */ }
    this.sound.setDuck(false);
  }
  get time() { return this.cur ? this.sound.c.currentTime - this.cur.at : 0; }
  get level() { const c = this.cur; return c ? lipsAt(c.c.env, this.time, this.mouth) : null; }
  pause() { this.held = this.cur ? { l: this.cur.l, sc: this.cur.sc, from: this.time } : null; this.stop(); }
  resume() { const h = this.held; this.held = null; if (h) this.say(h.l, h.sc, { from: h.from }); }
}
