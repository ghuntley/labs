// Web Audio playback: effects, ambience beds and a two-layer adaptive score.
import { audioSession } from '../../audio-session.js';

const FIRST = ['ui', 'confirm', 'step', 'jump', 'land', 'swing0', 'swing1', 'swing2', 'hit0', 'hit1', 'hit2', 'dash', 'kill', 'fold', 'deny', 'use', 'tick', 'airjump', 'warn', 'hurt', 'totem', 'reveal', 'pickup', 'whisper'];

export class Sound {
  constructor({ muted = false, music = 0.7, sfx = 0.8 } = {}) {
    this.vol = { music, sfx }; this.muted = muted; this.ctx = null;
    this.pcm = new Map(); this.bufs = new Map(); this.songs = new Map(); this.last = new Map();
    this.want = null; this.cur = null; this.level = 0; this.voices = 0; this.bed = null; this.wantBed = [null, 0]; this.rate = 1;
    this.session = audioSession({ muted, gain: 0.9, connect: (c, o) => this.connect(c, o) });
  }
  prepare() {
    if (this.started) return; this.started = true;
    try {
      this.worker = new Worker(new URL('./studio.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = e => this.receive(e.data);
      this.worker.onerror = () => { this.worker?.terminate(); this.worker = null; this.fallback(); };
      this.worker.postMessage({ sfx: FIRST, all: FIRST });
    } catch { this.fallback(); }
  }
  async fallback() {
    if (this.mod) return;
    this.mod = await import('./synth.js');
    const all = { ...this.mod.SFX, ...this.mod.BEDS }, names = [...FIRST, ...Object.keys(all).filter(n => !FIRST.includes(n))];
    const next = () => { const n = names.shift(); if (!n) return; if (!this.bufs.has(n) && !this.pcm.has(n)) this.receive({ sfx: n, pcm: all[n](), rate: this.mod.SR }); setTimeout(next, 16); };
    next();
    for (const [k, v] of this.songs) if (v === 'pending') this.local(k);
  }
  local(k) { setTimeout(() => this.receive({ song: k, rate: this.mod.SR, ...this.mod.renderSong(k) }), 50); }
  receive(d) {
    if (d.sfx) { this.pcm.set(d.sfx, d); if (d.sfx === this.wantBed[0]) this.ambience(...this.wantBed); return; }
    this.songs.set(d.song, d);
    for (const k of [...this.songs.keys()]) if (this.songs.size > 4 && k !== this.want && k !== this.cur?.name && this.songs.get(k) !== 'pending') this.songs.delete(k);
    if (d.song === this.want && this.cur?.name !== d.song) this.start(d.song);
  }
  toBuf(pcm, rate) { const b = this.ctx.createBuffer(1, pcm.length, rate); b.getChannelData(0).set(pcm); return b; }
  get(name) { let b = this.bufs.get(name); if (!b) { const d = this.pcm.get(name); if (!d) return null; b = this.toBuf(d.pcm, d.rate); this.bufs.set(name, b); this.pcm.delete(name); } return b; }
  connect(ctx, out) {
    this.ctx = ctx; this.prepare();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25; comp.connect(out);
    const g = to => { const n = ctx.createGain(); n.connect(to); return n; };
    this.sfxBus = g(comp); this.musicBus = g(comp); this.duckBus = g(this.musicBus);
    this.tone = ctx.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 18000; this.tone.connect(this.duckBus);
    this.applyVol();
    if (this.want) this.request(this.want);
  }
  applyVol() { if (!this.ctx) return; this.sfxBus.gain.value = this.vol.sfx; this.musicBus.gain.value = this.vol.music * 0.8; }
  setVol(k, v) { this.vol[k] = v; this.applyVol(); }
  setMuted(m) { this.muted = m; this.session.mute(m); }

  play(name, vol = 1, { rate = 1, pan = 0, vary = 0.05, duck = 0, gap = 0.03 } = {}) {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running' || this.voices > 24 || vol <= 0.01) return;
    const t = ctx.currentTime;
    if (t - (this.last.get(name) ?? -1) < gap) return;
    const b = this.get(name); if (!b) return;
    this.last.set(name, t);
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b; src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary); g.gain.value = vol; src.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(this.sfxBus); } else g.connect(this.sfxBus);
    this.voices++; src.onended = () => { this.voices--; }; src.start();
    if (duck) { const G = this.duckBus.gain; G.cancelScheduledValues(t); G.setTargetAtTime(1 - duck, t, 0.03); G.setTargetAtTime(1, t + 0.5, 0.5); }
  }
  music(name, rate = 1) {
    this.want = name; this.rate = rate;
    if (!this.ctx) return;
    if (this.cur?.name === name) { for (const s of this.cur.srcs) s.playbackRate.setTargetAtTime(rate, this.ctx.currentTime, 0.3); return; }
    if (this.cur) { const c = this.cur, t = this.ctx.currentTime; this.cur = null; c.g.gain.cancelScheduledValues(t); c.g.gain.setTargetAtTime(0, t, 0.35); for (const s of c.srcs) s.stop(t + 2); }
    if (name) this.request(name);
  }
  request(name) {
    const s = this.songs.get(name);
    if (s && s !== 'pending') { if (this.want === name && this.cur?.name !== name) this.start(name); return; }
    if (s) return;
    this.prepare(); this.songs.set(name, 'pending');
    if (this.worker) this.worker.postMessage({ song: name, now: name === this.want }); else if (this.mod) this.local(name);
  }
  start(name) {
    const s = this.songs.get(name), ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime + 0.03;
    s.bb ||= this.toBuf(s.base, s.rate); if (s.drive) s.db ||= this.toBuf(s.drive, s.rate);
    const g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(0.8, t, 0.4); g.connect(this.tone);
    const mk = (b, to) => { const n = ctx.createBufferSource(); n.buffer = b; n.loop = true; n.playbackRate.value = this.rate; n.connect(to); n.start(t); return n; };
    const srcs = [mk(s.bb, g)]; let dg = null;
    if (s.db) { dg = ctx.createGain(); dg.gain.value = this.level; dg.connect(g); srcs.push(mk(s.db, dg)); }
    this.cur = { name, g, dg, srcs };
  }
  intensity(v) {
    if (Math.abs(v - this.level) < 0.02) return;
    const up = v > this.level; this.level = v;
    if (this.cur?.dg) this.cur.dg.gain.setTargetAtTime(v * 0.85, this.ctx.currentTime, up ? 0.3 : 1.5);
  }
  muffle(on, slow = false) {
    const f = on ? 700 : slow ? 1800 : 18000;
    if (!this.ctx || f === this.f) return; this.f = f; this.tone.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.08);
  }
  ambience(name, vol) {
    this.wantBed = [name, vol];
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.bed && this.bed.name !== name) { const b = this.bed; b.g.gain.setTargetAtTime(0, t, 0.4); b.s.stop(t + 2); this.bed = null; }
    if (!name) return;
    if (!this.bed) { const b = this.get(name); if (!b) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(this.sfxBus); s.start(); this.bed = { name, s, g, v: -1 }; }
    if (Math.abs(this.bed.v - vol) > 0.03) { this.bed.v = vol; this.bed.g.gain.setTargetAtTime(vol, t, 0.5); }
  }
}
