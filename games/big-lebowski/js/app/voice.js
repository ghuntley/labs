// Pre-recorded voices, one pack per chapter: 'VOX1', u32 index length, JSON index, then the clips.
// index: { key: [offset, length, centiseconds, mood, trackOffset?, trackLength?] }  (tracks: core/speech.js)
import { decodeAudio } from '../sound/index.js';
import { lipTrack, lipsAt } from '../core/lips.js';
import { decodeTrack, perform } from '../core/speech.js';

const REV = 'dev';
export const packUrl = id => new URL(`../../assets/voice/${id}.bin?v=${REV}`, import.meta.url).href;
export function parsePack(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0) !== 0x564f5831) throw new Error('Not a voice pack');
  const n = dv.getUint32(4, true);
  return { index: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), base: 8 + n, buf, clips: new Map(), tracks: new Map() };
}

export class Voices {
  constructor(sound) { this.sound = sound; this.packs = new Map(); this.pack = null; this.cur = null; this.tails = []; this.played = 0; this.token = 0; this.mouth = {}; this.want = null; }
  fetch(id) {
    if (!this.packs.has(id)) {
      this.packs.set(id, fetch(packUrl(id)).then(r => { if (!r.ok) throw new Error('voice ' + r.status); return r.arrayBuffer(); }).then(parsePack).catch(() => null));
      for (const k of this.packs.keys()) if (this.packs.size > 3 && k !== id && k !== this.id) this.packs.delete(k);
    }
    return this.packs.get(id);
  }
  async load(id, waitSec = 6) {
    this.stop(); this.id = id; this.pack = null;
    const p = this.fetch(id).then(pk => { if (this.id === id) this.pack = pk; return pk; });
    return Promise.race([p, new Promise(r => setTimeout(() => r(null), waitSec * 1000))]);
  }
  entry(l) { return (l && this.pack?.index[l.key]) || null; }
  dur(l) { const e = this.entry(l); return e ? e[2] / 100 : 0; }
  // The aligned mouth shapes of a line. Needs no audio device, so lips move even when muted.
  track(l) {
    const pk = this.pack, e = l && pk?.index[l.key]; if (!e || !e[5]) return null;
    let t = pk.tracks.get(l.key);
    if (t === undefined) { t = decodeTrack(new Uint8Array(pk.buf, pk.base + e[4], e[5])); if (t) perform(t); pk.tracks.set(l.key, t); }
    return t;
  }
  // Seconds into the recording of speech `s`, or null when it is not sounding.
  clock(s) {
    if (!this.sound.c || this.sound.c.state !== 'running') return null;
    const c = this.cur?.sp === s ? this.cur : this.tails.find(x => x.sp === s);
    if (!c) return null;
    // what is heard now left the mixer a little while ago
    const A = this.sound.c, lag = Math.min(0.25, Math.max(0, (A.outputLatency || 0) + (A.baseLatency || 0)));
    return A.currentTime - c.at - lag;
  }
  clip(key, ctx = this.sound.c) {
    const pk = this.pack, e = pk?.index[key]; if (!e || !ctx) return Promise.resolve(null);
    if (!pk.clips.has(key)) {
      pk.clips.set(key, decodeAudio(ctx, pk.buf.slice(pk.base + e[0], pk.base + e[0] + e[1])).then(b => ({ b, env: e[5] ? null : lipTrack(b.getChannelData(0), b.sampleRate) })).catch(() => null));
      if (pk.clips.size > 24) pk.clips.delete(pk.clips.keys().next().value);
    }
    return pk.clips.get(key);
  }
  warm(lines) { if (this.sound.c) for (const l of lines || []) if (this.entry(l)) this.clip(l.key); }

  // s: the director's speech { line, who }.
  async say(s, from = 0) {
    const prev = this.cur;
    if (prev && prev.sp.overlap) { this.tails.push(prev); this.cur = null; this.token++; } else this.stop();
    const tok = this.token, S = this.sound, l = s.line;
    this.want = s;
    if (!S.c || !this.entry(l) || S.prefs.voice <= 0) return;
    const t0 = S.c.currentTime, c = await this.clip(l.key);
    if (!c || tok !== this.token) return;
    const off = from + Math.max(0, S.c.currentTime - t0 - 0.05);
    if (off >= c.b.duration - 0.05) return;
    const src = S.c.createBufferSource(), g = S.c.createGain(); src.buffer = c.b;
    g.gain.setValueAtTime(0, S.c.currentTime); g.gain.linearRampToValueAtTime(1, S.c.currentTime + 0.012);
    src.connect(g).connect(!s.who || l.fx ? S.voice : S.spoken); src.start(0, off);
    const cur = this.cur = { src, g, c, sp: s, at: S.c.currentTime - off };
    this.played++; S.setDuck(true);
    src.onended = () => { this.tails = this.tails.filter(x => x !== cur); if (this.cur === cur) { this.cur = null; S.setDuck(false); } };
  }
  cut(c) { const t = this.sound.c.currentTime; c.g.gain.cancelScheduledValues(t); c.g.gain.setTargetAtTime(0, t, 0.02); try { c.src.stop(t + 0.1); } catch { /* ended */ } }
  stop() {
    this.token++; this.want = null;
    for (const c of this.tails) this.cut(c); this.tails = [];
    if (this.cur) { this.cut(this.cur); this.cur = null; this.sound.setDuck(false); }
  }
  busy(s) { return this.cur?.sp === s && this.sound.c.state === 'running'; }
  get time() { return this.cur ? this.sound.c.currentTime - this.cur.at : 0; }
  get level() { const c = this.cur; return c?.c.env ? lipsAt(c.c.env, this.time, this.mouth) : null; }
  pause() { this.held = this.cur ? { s: this.cur.sp, from: this.time } : null; this.stop(); }
  resume() { const h = this.held; this.held = null; if (h) this.say(h.s, h.from); }
}
