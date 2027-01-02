// Recorded voices, one pack per chapter plus the shared calls in pack 0. Each line is its own MP3 inside a pack.
const REV = '850c95ec'; // set by tests/gravitys-rainbow/stamp.mjs
export const ENV_HZ = 25;

export class Voices {
  constructor() { this.packs = new Map(); this.open = []; this.cache = new Map(); this.now = null; }
  load(n) {
    if (!this.packs.has(n)) {
      const job = Promise.all([import(`../story/v${n}.js`), fetch(new URL(`../../assets/voice/ch${n}.bin?v=${REV}`, import.meta.url)).then(r => { if (!r.ok) throw new Error('voice'); return r.arrayBuffer(); })])
        .then(([m, data]) => ({ n, index: m.default, data })).catch(() => { this.packs.delete(n); return null; });
      this.packs.set(n, job);
      for (const k of this.packs.keys()) if (this.packs.size > 3 && k !== n && k !== 0) this.packs.delete(k);
    }
    return this.packs.get(n);
  }
  async use(n) {
    this.want = n;
    const got = (await Promise.all([this.load(n), n ? this.load(0) : null])).filter(Boolean);
    if (this.want === n) { this.open = got; this.cache.clear(); }
    return got.length > 0;
  }
  find(v) { for (const p of this.open) if (p.index[v]) return p; return null; }
  len(l) { return this.find(l.v)?.index[l.v][2] || 0; }
  has(l) { return !!this.find(l.v); }
  env(v) { return this.find(v)?.index[v][3] || ''; }
  decode(c, v) {
    const p = this.find(v); if (!p) return Promise.resolve(null);
    if (!this.cache.has(v)) {
      const e = p.index[v], bytes = p.data.slice(e[0], e[0] + e[1]);
      this.cache.set(v, new Promise((res, rej) => { const q = c.decodeAudioData(bytes, res, rej); q?.then?.(res, rej); }).catch(() => null));
      if (this.cache.size > 14) this.cache.delete(this.cache.keys().next().value);
    }
    return this.cache.get(v);
  }
  warm(c, lines) { if (c) for (const l of lines) if (l?.v) this.decode(c, l.v); }
  level(v, t) { const env = this.env(v); if (!env) return null; const i = Math.floor(t * ENV_HZ); return i < 0 || i >= env.length ? 0 : (env.charCodeAt(i) - 97) / 25; }
  play(c, out, l, offset = 0) {
    this.stop();
    if (!c || !out || !this.has(l)) return false;
    const me = this.now = { v: l.v, l, at: c.currentTime - offset, src: null, c };
    this.decode(c, l.v).then(buf => {
      if (this.now !== me || !buf) return;
      const late = c.currentTime - me.at;
      if (late > buf.duration - 0.1) { this.now = null; return; }
      const s = me.src = c.createBufferSource(); s.buffer = buf; s.connect(out);
      const skip = late > 0.25 || offset ? late : 0; if (!skip) me.at = c.currentTime;
      s.start(0, skip); s.onended = () => { if (this.now === me) this.now = null; };
    });
    return true;
  }
  // Seconds into the line now playing, or -1.
  get t() { const m = this.now; return m?.src ? m.c.currentTime - m.at : -1; }
  stop() { const m = this.now; this.now = null; if (m?.src) { try { m.src.stop(); } catch { /* not started */ } } }
  pause() { if (this.now) { this.held = { l: this.now.l, t: this.now.c.currentTime - this.now.at }; this.stop(); } }
  resume(c, out) { const h = this.held; this.held = null; if (h) this.play(c, out, h.l, h.t); }
  get speaking() { return !!this.now; }
}
