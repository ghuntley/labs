// The recorded cast. One pack per chapter; each line is decoded just before it is heard.
import { T } from './tuning.js';
import { BARK_PACK } from './lines.js';
import { CAST } from './cast.js';

const BASE = new URL('../assets/v/', import.meta.url).href;
const REV = 'c776c4d2'; // content hash, set by tests/house-of-leaves/stamp.mjs
export const packURL = ch => `${BASE}${String(ch).padStart(2, '0')}.bin?v=${REV}`;

// 'HOLV', u32 index length, index { id: [offset, bytes, ms] }, then the clips.
export function parseVoices(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0) !== 0x484f4c56) throw new Error('bad voice pack');
  const n = dv.getUint32(4, true), index = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
  return { index, clip: id => buf.slice(8 + n + index[id][0], 8 + n + index[id][0] + index[id][1]), secs: id => (index[id] ? index[id][2] / 1000 : 0) };
}
// How much of the room the characters' voices pick up.
export function roomFor(scene, amb) {
  if (scene.look === 'vast') return 0.32;
  if (scene.look === 'void' || amb === 'dream') return 0.26;
  if (amb === 'deep' || amb === 'hall' || amb === 'hull') return 0.2;
  return ['birds', 'wind', 'night', 'sea', 'city', 'rain'].includes(amb) ? 0.03 : 0.08;
}

export class Voices {
  constructor(sound) {
    this.sound = sound; this.packs = new Map(); this.ready = new Map(); this.cache = new Map();
    this.cur = null; this.on = true; this.room = 0.1; this.spoken = 0;
  }
  load(ch) {
    if (this.packs.has(ch)) return this.packs.get(ch);
    // keep only the neighbourhood in memory
    if (ch !== BARK_PACK) for (const k of [...this.packs.keys()]) if (k !== BARK_PACK && this.packs.size > 2 && Math.abs(k - ch) > 1) { this.packs.delete(k); this.ready.delete(k); }
    const p = fetch(packURL(ch)).then(r => { if (!r.ok) throw new Error(`voices ${ch}: ${r.status}`); return r.arrayBuffer(); })
      .then(b => { const v = parseVoices(b); if (this.packs.get(ch) === p) this.ready.set(ch, v); return v; })
      .catch(e => { console.warn(e); this.packs.delete(ch); return null; });
    this.packs.set(ch, p);
    return p;
  }
  get live() { return this.on && this.sound.ctx?.state === 'running'; }
  secs(ch, id) { return this.live ? this.ready.get(ch)?.secs(id) || this.ready.get(BARK_PACK)?.secs(id) || 0 : 0; }
  decode(ch, id) {
    let c = this.cache.get(id);
    if (c) return c;
    let pack = this.ready.get(ch); const ctx = this.sound.ctx;
    if (!pack?.index[id]) pack = this.ready.get(BARK_PACK);
    if (!pack?.index[id] || !ctx) return Promise.resolve(null);
    c = new Promise((ok, no) => { const r = ctx.decodeAudioData(pack.clip(id), ok, no); r?.then?.(ok, no); }).catch(() => null);
    this.cache.set(id, c);
    if (this.cache.size > 8) this.cache.delete(this.cache.keys().next().value);
    return c;
  }
  start(ch, id, { rate = 1, wet = 0, at = 0 } = {}) {
    this.stop();
    const cur = this.cur = { ch, id, rate, wet, at, src: null, t0: 0, done: false, held: false };
    this.decode(ch, id).then(buf => {
      if (this.kept === cur && buf) { cur.buf = buf; return; }
      if (this.cur !== cur) return;
      if (!buf) { cur.done = true; cur.failed = true; return; }
      cur.buf = buf; this.run(cur);
    });
    return cur;
  }
  run(cur) {
    const ctx = this.sound.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = cur.buf; src.playbackRate.value = cur.rate; src.connect(g); g.connect(this.sound.vox);
    if (cur.wet > 0) { const w = ctx.createGain(); w.gain.value = cur.wet; g.connect(w); w.connect(this.sound.voxVerb); }
    cur.src = src; cur.g = g; cur.t0 = ctx.currentTime - cur.at / cur.rate;
    src.onended = () => { if (cur.src === src) cur.done = true; };
    src.start(0, Math.min(cur.at, Math.max(0, cur.buf.duration - 0.01)));
    if (!cur.at) { this.spoken++; this.onSpeak?.(this.spoken); }
  }
  pos(cur = this.cur) { return !cur ? 0 : cur.src ? (this.sound.ctx.currentTime - cur.t0) * cur.rate : cur.at; }
  cut(cur) {
    if (!cur?.src) return;
    const s = cur.src, now = this.sound.ctx.currentTime; cur.src = null;
    cur.g.gain.setTargetAtTime(0, now, T.voiceFadeSec / 3);
    try { s.stop(now + T.voiceFadeSec * 1.5); } catch { /* already over */ }
  }
  stop() { this.want = null; if (this.cur) { this.cut(this.cur); this.cur = null; } }
  silence() { this.stop(); this.kept = null; this.sound.under(false); }
  // pausing sets the line aside, so the journal can play something else meanwhile
  hold() { const c = this.cur; this.kept = c; if (!c) return; c.at = this.pos(c); c.held = true; this.cut(c); this.cur = null; }
  release() {
    this.stop(); const c = this.cur = this.kept || null; this.kept = null; if (!c) return;
    c.held = false; if (c.buf && !c.done) { if (c.at >= c.buf.duration - 0.05) c.done = true; else this.run(c); }
  }
  async preview(ch, id) {
    if (this.cur?.id === id && !this.cur.done) { this.stop(); return false; }
    this.stop(); const want = this.want = id;
    await this.load(ch);
    if (this.want !== want || !this.live) return false;
    this.start(ch, id); return true;
  }

  // Called every frame of play: the voice follows the simulation's current line,
  // and that line's clock follows the voice.
  follow(g, dt) {
    const ch = g.scene.ch, l = g.line;
    if (this.cur && (this.cur.line !== l || l.cut)) this.stop();
    if (l?.secs && !l.cut) {
      if (!this.cur) {
        if (l.started) { l.held = false; }
        else {
          const dry = l.note || l.ask || !l.who || l.fx === 'radio' || l.fx === 'phone' || l.fx === 'tape' || l.who === 'Editors' || (l.who === 'Zampanò' && g.p.who !== 'zampano') || (l.who === 'Johnny' && !CAST[g.p.who]?.frame);
          const cur = this.start(ch, l.vid, { rate: l.rate, wet: l.who === 'Voice' || l.fx === 'echo' ? 0.4 : l.fx === 'far' ? 0.3 : dry ? 0 : this.room });
          cur.line = l; l.started = true; l.held = true; l.wait = 0;
        }
      }
      const c = this.cur;
      if (c) {
        if (c.failed || this.sound.ctx.state !== 'running' || (!c.src && !c.done && (l.wait += dt) > 2.5)) { this.stop(); l.held = false; }
        else if (c.done) { l.held = false; l.t = Math.max(l.t, l.secs / l.rate); }
        else if (c.src) l.t = Math.min(this.pos(c), l.secs) / l.rate;
      }
    }
    const nx = g.queue[0]; if (nx && this.live && !this.cache.has(nx.vid)) this.decode(ch, nx.vid);
    this.sound.under(!!(this.cur && (!this.cur.done || nx)));
  }
}
