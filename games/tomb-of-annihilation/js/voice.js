// Recorded voices, one pack per chapter. Each line is its own small MP3 inside the pack.
// The current chapter stays loaded beside the shared packs for the road and the camp.
const REV = '9e1a8813'; // set by tests/tomb-of-annihilation/stamp.mjs
const url = f => new URL(`../assets/voice/${f}?v=${REV}`, import.meta.url).href;
export const ENV_HZ = 25;
const SHARED = ['wilds', 'bonds'];

export class Voices {
  constructor() { this.packs = new Map(); this.live = new Map(); this.cache = new Map(); this.now = null; }
  // Resolves once the chapter's pack is in memory, or null when it cannot be had.
  load(n) {
    if (!this.packs.has(n)) {
      const get = f => fetch(url(f)).then(r => { if (!r.ok) throw new Error(f); return r; });
      const job = Promise.all([get(`${n}.json`).then(r => r.json()), get(`${n}.bin`).then(r => r.arrayBuffer())])
        .then(([index, data]) => { const p = { n, index, data }; this.live.set(n, p); this.trim(n); return p; }).catch(() => { this.packs.delete(n); return null; });
      this.packs.set(n, job);
    }
    return this.packs.get(n);
  }
  trim(keep) {
    const own = [...this.live.keys()].filter(k => !SHARED.includes(k));
    for (const k of own.slice(0, Math.max(0, own.length - 2))) if (k !== keep && k !== this.cur) { this.live.delete(k); this.packs.delete(k); }
  }
  async use(n) { this.cur = n; return !!(await this.load(n)); }
  find(v) { for (const p of this.live.values()) if (p.index[v]) return p; return null; }
  len(l) { return this.find(l.v)?.index[l.v][2] || 0; }
  has(l) { return !!l && !!this.find(l.v); }

  decode(c, v) {
    const p = this.find(v); if (!p) return Promise.resolve(null);
    const e = p.index[v];
    if (!this.cache.has(v)) {
      const bytes = p.data.slice(e[0], e[0] + e[1]);
      this.cache.set(v, new Promise((res, rej) => { const q = c.decodeAudioData(bytes, res, rej); q?.then?.(res, rej); }).catch(() => null));
      if (this.cache.size > 12) this.cache.delete(this.cache.keys().next().value);
    }
    return this.cache.get(v);
  }
  warm(c, lines) { for (const l of lines) if (l?.v) this.decode(c, l.v); }

  // Loudness of a line at time t, 0..1, for lip sync.
  level(v, t) {
    const env = this.find(v)?.index[v][3]; if (!env) return null;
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
