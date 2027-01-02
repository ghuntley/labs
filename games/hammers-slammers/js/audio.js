// Mixer: effects, engine and ambience loops, layered music and the voice bus.
import { audioSession } from '../../audio-session.js';
import { cuesFor, spatialize } from './cues.js';

const REV = 'cd8fab8d'; // stamped by tests/hammers-slammers/stamp.mjs
const SR = 32000;
const LIMIT = { tri: 0.05, etri: 0.07, tracer: 0.06, tink: 0.06, hitmark: 0.06, boom: 0.07, bigboom: 0.15, impact: 0.08, reveal: 0.12, charge: 0.5, warn: 1, deny: 0.15, cannon: 0.08, power: 0.08 };

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.bank = {}; this.loops = {}; this.layers = {}; this.raw = []; this.last = {}; this.ear = { x: 0, z: 0, yaw: 0 };
    this.heat = 0; this.duckK = 0;
    this.session = audioSession({ muted: prefs.muted, connect: (c, out) => this.connect(c, out) });
    this.build();
  }
  build() {
    const take = m => { this.got = true; if (this.ctx) this.store(m); else this.raw.push(m); };
    try { const w = new Worker(new URL(`./synthwork.js?v=${REV}`, import.meta.url), { type: 'module' }); w.onmessage = e => take(e.data); w.onerror = () => { w.terminate(); if (!this.got) this.inline(take); }; this.worker = w; }
    catch { this.inline(take); }
  }
  async inline(take) {
    const S = await import('./synth.js'), wait = () => new Promise(r => setTimeout(r, 30));
    for (const n of S.SFX_NAMES) { take({ kind: 'sfx', name: n, b: S.makeSfx(n) }); await wait(); }
    for (const n of S.LOOP_NAMES) { take({ kind: 'loop', name: n, b: S.makeLoop(n) }); await wait(); }
    for (const n in S.LAYERS) { await wait(); take({ kind: 'music', name: n, b: S.makeLayer(n) }); }
  }
  connect(c, out) {
    this.ctx = c;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2; comp.connect(out);
    const g = (v, to = comp) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    this.sfx = g(1); this.sfxDuck = g(1, this.sfx); this.music = g(1); this.musicDuck = g(1, this.music); this.voice = g(1, out);
    this.apply();
    for (const m of this.raw.splice(0)) this.store(m);
  }
  store({ kind, name, b }) {
    this.got = true;
    const A = this.ctx.createBuffer(1, b.length, SR); A.getChannelData(0).set(b);
    if (kind === 'sfx') (this.bank[name] ||= []).push(A);
    else {
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = A; s.loop = true; g.gain.value = 0; s.connect(g);
      if (kind === 'loop') { g.connect(this.sfxDuck); s.start(); this.loops[name] = { s, g }; }
      else { g.connect(this.musicDuck); this.t0 ??= this.ctx.currentTime; s.start(0, (this.ctx.currentTime - this.t0) % A.duration); this.layers[name] = { s, g }; }
    }
  }
  apply() {
    this.session.mute(!!this.prefs.muted);
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.sfx.gain.setTargetAtTime(this.prefs.sfx * 0.8, t, 0.03); this.music.gain.setTargetAtTime(this.prefs.music * 0.55, t, 0.03); this.voice.gain.setTargetAtTime(this.prefs.voice * 1.5, t, 0.03);
  }
  play(name, gain = 1, pan = 0, rate = 1) {
    const set = this.bank[name]; if (!set || gain < 0.02 || this.prefs.muted) return;
    const c = this.ctx, t = c.currentTime;
    if (t - (this.last[name] ?? -9) < (LIMIT[name] || 0.03)) return;
    if ((this.voices || 0) > 28 && gain < 0.6) return;
    this.last[name] = t;
    const s = c.createBufferSource(), g = c.createGain();
    s.buffer = set[Math.floor(Math.random() * set.length)]; s.playbackRate.value = rate * (0.96 + Math.random() * 0.08); g.gain.value = gain * (0.9 + Math.random() * 0.1);
    s.connect(g);
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.sfxDuck); } else g.connect(this.sfxDuck);
    this.voices = (this.voices || 0) + 1; s.onended = () => this.voices--;
    s.start();
  }
  event(e, S) { if (!this.ctx) return; for (const [n, g, at, r] of cuesFor(e, S)) { const [k, pan] = spatialize(at, this.ear); this.play(n, g * k, pan, r); } }
  // heat 0..1 drives the music layers
  update(dt, o) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.heat += (o.heat - this.heat) * Math.min(1, dt * (o.heat > this.heat ? 1.5 : 0.25));
    const set = (n, v, k = 0.3) => n && n.g.gain.setTargetAtTime(v, t, k);
    set(this.loops.engine, o.engine * 0.35, 0.1); if (this.loops.engine) this.loops.engine.s.playbackRate.setTargetAtTime(0.8 + o.speed * 0.7, t, 0.15);
    set(this.loops.wind, o.wind * 0.25); set(this.loops.rain, o.rain * 0.3); set(this.loops.battle, o.battle * 0.5); set(this.loops.fire, o.fire * 0.3);
    const m = o.music ?? 1;
    set(this.layers.calm, m * (1 - this.heat * 0.4), 0.8); set(this.layers.drive, m * Math.min(1, this.heat * 2), 0.8); set(this.layers.fury, m * Math.max(0, this.heat * 2 - 1), 0.8);
  }
  duck(on, deep) {
    if (!this.ctx) return; const k = on ? (deep ? 2 : 1) : 0; if (k === this.duckK) return; this.duckK = k; const t = this.ctx.currentTime;
    this.musicDuck.gain.setTargetAtTime([1, 0.55, 0.4][k], t, on ? 0.08 : 0.5); this.sfxDuck.gain.setTargetAtTime([1, 0.6, 0.35][k], t, on ? 0.08 : 0.4);
  }
}
