// Music streaming and sound effects over Web Audio.
import { audioSession } from '../../audio-session.js';
import { renderSfx, SFX_RATE, SFX_NAMES } from './sfx.js';
import { T } from './tuning.js';

const SR = 32000, CHUNK = SR / 2, AHEAD = 1.6;

export class Sound {
  constructor(opts) {
    this.opts = opts; this.want = null; this.cur = null; this.tracks = []; this.bufs = new Map(); this.live = {}; this.last = {}; this.nid = 0;
    this.log = null; // capture hook
    this.session = audioSession({ connect: (c, m) => this.connect(c, m), gain: 0.9, muted: !!opts.muted });
  }
  connect(ctx, master) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    comp.connect(master);
    this.musicBus = ctx.createGain(); this.duckBus = ctx.createGain(); this.sfxBus = ctx.createGain();
    this.musicBus.connect(this.duckBus); this.duckBus.connect(comp); this.sfxBus.connect(comp);
    this.apply();
    try {
      this.worker = new Worker(new URL('./music-worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = e => this.chunk(e.data);
      this.worker.onerror = () => { this.worker = null; this.fallback(); };
    } catch { this.worker = null; this.fallback(); }
    setInterval(() => this.pump(), 150);
    if (this.want) this.start(this.want);
    // warm the common effects while idle
    const q = SFX_NAMES.slice();
    const warm = () => { const n = q.shift(); if (!n) return; this.buffer(n); setTimeout(warm, 40); };
    setTimeout(warm, 500);
  }
  async fallback() {
    const [{ Player }, { getSong }] = await Promise.all([import('./synth.js'), import('./songs.js')]);
    const ps = new Map();
    this.local = m => {
      if (m.op === 'start') { const s = getSong(m.name); if (s) ps.set(m.id, new Player(s, m.sr)); }
      else if (m.op === 'stop') ps.delete(m.id);
      else if (ps.has(m.id)) setTimeout(() => { const p = ps.get(m.id); if (!p) return; const [L, R] = p.render(m.n); this.chunk({ id: m.id, L, R }); }, 0);
    };
    const name = this.cur?.name; this.tracks = []; this.cur = null;
    if (name) this.start(name);
  }
  post(m) { if (this.worker) this.worker.postMessage(m); else this.local?.(m); }
  apply() {
    this.session.mute(!!this.opts.muted);
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(this.opts.music * 0.95, this.ctx.currentTime, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.opts.sfx * 0.8, this.ctx.currentTime, 0.05);
  }
  music(name, fade = T.musicFadeSec) {
    name = name || null;
    if (name === this.want) return;
    this.want = name;
    this.log?.({ music: name });
    if (!this.ctx) return;
    if (this.cur) { const t = this.cur; t.dying = true; t.g.gain.cancelScheduledValues(this.ctx.currentTime); t.g.gain.setValueAtTime(t.g.gain.value, this.ctx.currentTime); t.g.gain.linearRampToValueAtTime(0, this.ctx.currentTime + fade); t.end = this.ctx.currentTime + fade + 0.05; this.post({ op: 'stop', id: t.id }); }
    this.cur = null;
    if (name) this.start(name);
  }
  start(name) {
    const g = this.ctx.createGain(); g.gain.value = 0; g.connect(this.musicBus);
    const t = { id: ++this.nid, name, g, at: 0, pending: 0, srcs: [] };
    this.cur = t; this.tracks.push(t);
    this.post({ op: 'start', id: t.id, name, sr: SR });
    this.pump();
  }
  pump() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.tracks = this.tracks.filter(t => { if (t.dying && now > t.end) { for (const s of t.srcs) try { s.stop(); } catch { } t.g.disconnect(); return false; } return true; });
    const t = this.cur;
    if (!t || this.ctx.state !== 'running') return;
    while (Math.max(t.at, now) - now + t.pending * 0.5 < AHEAD) { t.pending++; this.post({ op: 'pull', id: t.id, n: CHUNK }); }
  }
  chunk({ id, L, R }) {
    const t = this.tracks.find(t => t.id === id);
    if (!t || t.dying) return;
    t.pending--;
    const b = this.ctx.createBuffer(2, L.length, SR);
    b.getChannelData(0).set(L); b.getChannelData(1).set(R);
    const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(t.g);
    const now = this.ctx.currentTime;
    if (!t.at) { t.at = now + 0.05; t.g.gain.setValueAtTime(0, t.at); t.g.gain.linearRampToValueAtTime(1, t.at + 0.25); }
    else if (t.at < now) t.at = now + 0.05;
    s.start(t.at); t.at += L.length / SR;
    t.srcs.push(s); if (t.srcs.length > 8) t.srcs.shift();
  }
  buffer(name) {
    let b = this.bufs.get(name);
    if (b) return b;
    const d = renderSfx(name); if (!d) return null;
    b = this.ctx.createBuffer(1, d.length, SFX_RATE); b.getChannelData(0).set(d);
    this.bufs.set(name, b);
    return b;
  }
  sfx(name, o = {}) {
    this.log?.({ sfx: name, vol: o.vol ?? 1 });
    if (!this.ctx || this.ctx.state !== 'running' || this.opts.muted || this.opts.sfx <= 0) return;
    const now = this.ctx.currentTime;
    if (now - (this.last[name] ?? -1) < 0.04 || (this.live[name] ?? 0) >= T.maxVoicesPerSfx) return;
    const b = this.buffer(name); if (!b) return;
    this.last[name] = now; this.live[name] = (this.live[name] ?? 0) + 1;
    const s = this.ctx.createBufferSource(); s.buffer = b;
    const jit = ['ok', 'move', 'back', 'item', 'join', 'level', 'chime', 'heal', 'song', 'holy', 'open'].includes(name) ? 0 : T.sfxPitchJitter;
    s.playbackRate.value = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * jit);
    const g = this.ctx.createGain(); g.gain.value = o.vol ?? 1;
    s.connect(g);
    if (o.pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-0.7, Math.min(0.7, o.pan)); g.connect(p); p.connect(this.sfxBus); } else g.connect(this.sfxBus);
    s.onended = () => { this.live[name]--; };
    s.start();
    if (['boom', 'brk', 'thunder', 'summon', 'quake', 'roar'].includes(name)) this.duck();
  }
  duck() {
    const g = this.duckBus.gain, now = this.ctx.currentTime, lo = 10 ** (-T.duckDb / 20);
    g.cancelScheduledValues(now); g.setTargetAtTime(lo, now, 0.02); g.setTargetAtTime(1, now + T.duckSec, 0.15);
  }
}
