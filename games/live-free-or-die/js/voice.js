// Recorded voices, one pack per chapter plus pack 0 for shared reactions. Each line is its own small MP3 inside the pack.
const REV = '2e6e30a1'; // set by tests/live-free-or-die/stamp.mjs
const url = f => new URL(`../assets/voice/${f}?v=${REV}`, import.meta.url).href;
export const ENV_HZ = 25;

export class Voices {
  constructor() { this.packs = new Map(); this.cur = null; this.common = null; this.cache = new Map(); this.now = null; }
  // Resolves once the chapter's pack is in memory, or null when it cannot be had.
  load(n) {
    if (!this.packs.has(n)) {
      const get = f => fetch(url(f)).then(r => { if (!r.ok) throw new Error(f); return r; });
      const job = Promise.all([get(`ch${n}.json`).then(r => r.json()), get(`ch${n}.bin`).then(r => r.arrayBuffer())])
        .then(([index, data]) => ({ n, index, data })).catch(() => { this.packs.delete(n); return null; });
      this.packs.set(n, job);
      for (const k of this.packs.keys()) if (this.packs.size > 3 && k !== n && k !== 0) this.packs.delete(k);
    }
    return this.packs.get(n);
  }
  async use(n) { const p = await this.load(n); if (p !== this.cur) { this.cur = p; this.cache.clear(); } return !!p; }
  async shared() { this.common = await this.load(0); return !!this.common; }
  pack(v) { return this.cur?.index[v] ? this.cur : this.common?.index[v] ? this.common : null; }
  len(l) { return this.pack(l.v)?.index[l.v][2] || 0; }
  has(l) { return !!this.pack(l.v); }

  decode(c, v) {
    const P = this.pack(v); if (!P) return Promise.resolve(null);
    const e = P.index[v];
    if (!this.cache.has(v)) {
      const bytes = P.data.slice(e[0], e[0] + e[1]);
      this.cache.set(v, new Promise((res, rej) => { const p = c.decodeAudioData(bytes, res, rej); p?.then?.(res, rej); }).catch(() => null));
      if (this.cache.size > 12) this.cache.delete(this.cache.keys().next().value);
    }
    return this.cache.get(v);
  }
  warm(c, lines) { for (const l of lines) if (l?.v) this.decode(c, l.v); }

  // Loudness of a line at time t, 0..1, for lip sync.
  level(v, t) {
    const env = this.pack(v)?.index[v][3]; if (!env) return null;
    const i = Math.floor(t * ENV_HZ); if (i < 0 || i >= env.length) return 0;
    return (env.charCodeAt(i) - 97) / 25;
  }

  play(c, out, l, offset = 0) {
    this.stop();
    if (!c || !this.has(l)) return false;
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
  stop() { const m = this.now; this.now = null; if (m?.src) { try { m.src.stop(); } catch { /* not started */ } } }
  pause() { if (this.now) { this.held = { l: this.now.l, t: this.now.c.currentTime - this.now.at }; this.stop(); } }
  resume(c, out) { const h = this.held; this.held = null; if (h) this.play(c, out, h.l, h.t); }
  get speaking() { return !!this.now; }
  mouth() { const m = this.now; return m?.src ? this.level(m.v, m.c.currentTime - m.at) : null; }
}
