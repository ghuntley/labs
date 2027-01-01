// Web Audio playback: effects plus a two-layer score that follows the fight.
import { audioSession } from '../../audio-session.js';

export class Sound {
  constructor({ muted = false, music = 0.7, sfx = 0.8 } = {}) {
    this.vol = { music, sfx }; this.muted = muted;
    this.pcm = new Map(); this.bufs = new Map(); this.songs = new Map();
    this.want = null; this.cur = null; this.level = 0; this.voices = 0; this.ctx = null;
    this.session = audioSession({ muted, gain: 0.9, connect: (ctx, out) => this.connect(ctx, out) });
  }
  prepare() {
    if (this.started) return; this.started = true;
    try {
      this.worker = new Worker(new URL('./studio.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = e => this.receive(e.data);
      this.worker.onerror = () => { this.worker = null; this.local(); };
      this.worker.postMessage({ sfx: true });
    } catch { this.local(); }
  }
  async local() {
    if (this.mod) return;
    this.mod = await import('./synth.js');
    const names = Object.keys(this.mod.SFX);
    const next = () => { const n = names.shift(); if (!n) return; if (!this.bufs.has(n)) this.receive({ sfx: n, pcm: this.mod.SFX[n](), rate: this.mod.SR }); setTimeout(next, 4); };
    next();
    for (const [k, v] of this.songs) if (v === 'pending') this.renderLocal(k);
  }
  renderLocal(k) { setTimeout(() => this.receive({ song: k, rate: this.mod.SR, ...this.mod.renderSong(k) }), 30); }
  receive(d) {
    if (d.sfx) { this.pcm.set(d.sfx, d); return; }
    this.songs.set(d.song, d);
    // keep only a few decoded songs around
    for (const k of this.songs.keys()) if (this.songs.size > 4 && k !== this.want && k !== this.cur?.name && k !== d.song) this.songs.delete(k);
    if (d.song === this.want) this.start(d.song);
  }
  toBuf(pcm, rate) { const b = this.ctx.createBuffer(1, pcm.length, rate); b.getChannelData(0).set(pcm); return b; }
  connect(ctx, out) {
    this.ctx = ctx; this.prepare();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2; comp.connect(out);
    this.sfxBus = ctx.createGain(); this.sfxBus.connect(comp);
    this.musicBus = ctx.createGain(); this.musicBus.connect(comp);
    this.duckBus = ctx.createGain(); this.duckBus.connect(this.musicBus);
    this.applyVol();
    if (this.want) this.music(this.want);
  }
  applyVol() { if (!this.ctx) return; this.sfxBus.gain.value = this.vol.sfx; this.musicBus.gain.value = this.vol.music * 0.75; }
  setVol(k, v) { this.vol[k] = v; this.applyVol(); }
  setMuted(m) { this.muted = m; this.session.mute(m); }

  play(name, vol = 1, { rate = 1, pan = 0, vary = 0.05, duck = 0 } = {}) {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running' || this.voices > 28) return;
    let b = this.bufs.get(name);
    if (!b) { const d = this.pcm.get(name); if (!d) return; b = this.toBuf(d.pcm, d.rate); this.bufs.set(name, b); this.pcm.delete(name); }
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b; src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary); g.gain.value = vol;
    src.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.sfxBus); } else g.connect(this.sfxBus);
    this.voices++; src.onended = () => { this.voices--; };
    src.start();
    if (duck) { const t = ctx.currentTime, G = this.duckBus.gain; G.cancelScheduledValues(t); G.setTargetAtTime(1 - duck * 0.5, t, 0.02); G.setTargetAtTime(1, t + 0.35, 0.4); }
  }
  music(name) {
    this.want = name;
    if (!this.ctx) { if (name) this.request(name); return; }
    if (this.cur?.name === name) return;
    if (this.cur) {
      const c = this.cur, t = this.ctx.currentTime; this.cur = null;
      c.g.gain.cancelScheduledValues(t); c.g.gain.setTargetAtTime(0, t, name ? 0.5 : 0.15);
      for (const s of c.srcs) s.stop(t + 2.5);
    }
    if (!name) return;
    const s = this.songs.get(name);
    if (s && s !== 'pending') this.start(name); else this.request(name);
  }
  request(name) {
    this.prepare();
    if (this.songs.has(name)) return;
    this.songs.set(name, 'pending');
    if (this.worker) this.worker.postMessage({ song: name }); else if (this.mod) this.renderLocal(name);
  }
  start(name) {
    if (!this.ctx || this.cur?.name === name) return;
    const s = this.songs.get(name), ctx = this.ctx, t = ctx.currentTime + 0.05;
    s.bb ||= this.toBuf(s.base, s.rate); if (s.drive) s.db ||= this.toBuf(s.drive, s.rate);
    const g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(1, t, name === 'boss' || name === 'queen' ? 0.1 : 0.6); g.connect(this.duckBus);
    const mk = (b, dest) => { const src = ctx.createBufferSource(); src.buffer = b; src.loop = true; src.connect(dest); src.start(t); return src; };
    const srcs = [mk(s.bb, g)]; let dg = null;
    if (s.db) { dg = ctx.createGain(); dg.gain.value = this.level; dg.connect(g); srcs.push(mk(s.db, dg)); }
    this.cur = { name, g, dg, srcs };
  }
  intensity(v) {
    if (Math.abs(v - this.level) < 0.01) return;
    const up = v > this.level; this.level = v;
    if (this.cur?.dg) this.cur.dg.gain.setTargetAtTime(v, this.ctx.currentTime, up ? 0.25 : 1.2);
  }
}
