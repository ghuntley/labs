// Web Audio playback: effects, ambience and the layered score.
import { audioSession } from '../../audio-session.js';
import { T } from '../core/tuning.js';
import { SFX, reverb } from './synth.js';

const LOOPS = { theme: 16 * 4 * 60 / 66, galaxy: 16 * 4 * 60 / 72, crisis: 16 * 4 * 60 / 72, chronicle: 12 * 4 * 60 / 60 };
const REV = '2cafb096'; // set by tests/foundation/stamp.mjs
const url = n => new URL(`../assets/${n}.mp3?v=${REV}`, import.meta.url).href;
const BIG = { crisis: 1, fall: 1, triumph: 1, embargo: 0.6, warp: 0.6, radiant: 0.6, power: 0.8 };

export class Sound {
  constructor({ muted = false, music = 0.7, sfx = 0.8, voice = 1 } = {}) {
    this.vol = { music, sfx, voice }; this.muted = muted; this.files = {}; this.lastAt = {}; this.want = null; this.cur = null; this.intensity = 0; this.streak = 0; this.streakAt = -9;
    this.session = audioSession({ muted, gain: 0.9, connect: (c, o) => this.connect(c, o) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(out);
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = this.vol.sfx; this.sfxBus.connect(comp);
    const rv = reverb(ctx), wet = ctx.createGain(); wet.gain.value = 0.28; this.sfxBus.connect(rv); rv.connect(wet); wet.connect(comp);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = this.vol.music * 0.7; this.musicBus.connect(comp);
    this.hush = ctx.createGain(); this.hush.connect(this.musicBus);
    this.duck = ctx.createGain(); this.duck.connect(this.hush);
    // Voices bypass the effects compressor and take only a touch of the room.
    this.voiceBus = ctx.createGain(); this.voiceBus.gain.value = this.vol.voice; this.voiceBus.connect(out);
    const room = reverb(ctx); this.room = ctx.createGain(); this.room.gain.value = 0.1; this.room.connect(room); room.connect(this.voiceBus);
    // a low drone under everything
    this.ambHush = ctx.createGain(); this.ambHush.connect(this.sfxBus);
    this.amb = ctx.createGain(); this.amb.gain.value = 0; this.amb.connect(this.ambHush);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; lp.connect(this.amb);
    for (const f of [73.42, 110, 73.9]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(); }
    this.ambF = lp;
    if (this.want) this.score(this.want, this.intensity);
  }
  file(n) {
    return this.files[n] ||= fetch(url(n)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); })
      .then(a => new Promise((res, rej) => this.ctx.decodeAudioData(a, res, rej))).catch(() => { delete this.files[n]; return null; });
  }
  setMuted(m) { this.muted = m; this.session.mute(m); }
  setVolume(k, v) { this.vol[k] = v; if (this.ctx) ({ music: this.musicBus, sfx: this.sfxBus, voice: this.voiceBus })[k].gain.setTargetAtTime(k === 'music' ? v * 0.7 : v, this.ctx.currentTime, 0.05); }
  // clip.room scales the reverberation a character stands in; clip.pan places them.
  speak(g, clip) {
    const ctx = this.ctx;
    let o = g;
    if (clip.pan && ctx.createStereoPanner) { o = ctx.createStereoPanner(); o.pan.value = clip.pan; g.connect(o); }
    o.connect(this.voiceBus);
    if (clip.room) { const s = ctx.createGain(); s.gain.value = clip.room; o.connect(s); s.connect(this.room); }
  }
  duckFor(on) {
    if (!this.ctx || this.ducked === on) return;
    this.ducked = on;
    const t = this.ctx.currentTime, k = on ? 10 ** (-T.voiceDuckDb / 20) : 1;
    for (const n of [this.hush, this.ambHush]) { n.gain.cancelScheduledValues(t); n.gain.setTargetAtTime(k, t, on ? 0.12 : 0.7); }
  }
  // The hum of a machine under load. level 0 silences it.
  hum(level, heat = 0) {
    const ctx = this.ctx; if (!ctx) return;
    if (!this.humN) {
      if (level <= 0) return;
      const g = ctx.createGain(), f = ctx.createBiquadFilter(); g.gain.value = 0; f.type = 'lowpass'; f.Q.value = 3; f.connect(g); g.connect(this.ambHush);
      const os = [1, 1.5, 2.01].map(k => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.k = k; o.connect(f); o.start(); return o; });
      this.humN = { g, f, os };
    }
    const { g, f, os } = this.humN, t = ctx.currentTime;
    g.gain.setTargetAtTime(level > 0 ? 0.02 + level * 0.05 : 0, t, 0.08);
    if (level > 0) { f.frequency.setTargetAtTime(200 + level * 900 + heat * 1500, t, 0.08); for (const o of os) o.frequency.setTargetAtTime((55 + level * 55) * o.k, t, 0.08); }
  }
  ambience(level, bright = 220) { if (!this.ctx) return; this.amb.gain.setTargetAtTime(level, this.ctx.currentTime, 0.8); this.ambF.frequency.setTargetAtTime(bright, this.ctx.currentTime, 0.8); }

  play(name, gain = 1, pan = 0) {
    const ctx = this.ctx; if (!ctx || this.muted || !SFX[name]) return;
    const t = ctx.currentTime;
    if (t - (this.lastAt[name] ?? -9) < 0.06) return;
    this.lastAt[name] = t;
    let k = 1 + (Math.random() * 2 - 1) * T.pitchJitter;
    if (name === 'detail') { this.streak = t - this.streakAt < T.streakResetSec * 3 ? this.streak + 1 : 0; this.streakAt = t; k = this.streak; }
    const g = ctx.createGain(); g.gain.value = gain;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(this.sfxBus); } else g.connect(this.sfxBus);
    SFX[name](ctx, g, t + 0.005, k);
    setTimeout(() => g.disconnect(), 4500);
    if (BIG[name]) { const d = this.duck.gain; d.cancelScheduledValues(t); d.setTargetAtTime(10 ** (-T.duckDb * BIG[name] / 20), t, 0.03); d.setTargetAtTime(1, t + T.duckSec * 2, 0.5); }
  }
  sting(n) {
    if (!this.ctx || this.muted) return;
    this.file(n).then(b => {
      if (!b) return; const s = this.ctx.createBufferSource(), t = this.ctx.currentTime; s.buffer = b; s.connect(this.musicBus); s.start();
      const d = this.duck.gain; d.cancelScheduledValues(t); d.setTargetAtTime(0.35, t, 0.1); d.setTargetAtTime(1, t + b.duration * 0.6, 0.8);
    });
  }
  // name: 'theme' | 'galaxy' | 'chronicle' | null. intensity fades in the crisis layer.
  async score(name, intensity = 0) {
    this.want = name; this.intensity = intensity;
    const ctx = this.ctx; if (!ctx) return;
    if (this.cur && this.cur.name !== name) { const o = this.cur; this.cur = null; o.g.gain.setTargetAtTime(0, ctx.currentTime, 0.6); o.srcs.forEach(s => s.stop(ctx.currentTime + 3.5)); }
    if (!name) return;
    if (!this.cur) {
      if (this.loading === name) return;
      this.loading = name;
      const layers = name === 'galaxy' ? ['galaxy', 'crisis'] : [name];
      const bufs = await Promise.all(layers.map(l => this.file(l)));
      if (this.loading === name) this.loading = null;
      if (this.want !== name || !bufs[0] || this.cur) return;
      const g = ctx.createGain(); g.gain.value = 0; g.connect(this.duck); g.gain.setTargetAtTime(1, ctx.currentTime, 0.8);
      const t0 = ctx.currentTime + 0.05, cur = { name, g, srcs: [], t0 };
      bufs.forEach((b, i) => {
        if (!b) return;
        const s = ctx.createBufferSource(), lg = ctx.createGain(); s.buffer = b; s.loop = true; s.loopStart = 0.5; s.loopEnd = 0.5 + LOOPS[layers[i]];
        lg.gain.value = i ? this.intensity * 0.8 : 1; s.connect(lg); lg.connect(g); s.start(t0, 0.5); cur.srcs.push(s);
        if (i) { cur.lead = lg; cur.lv = this.intensity; }
      });
      this.cur = cur;
    }
    const c = this.cur;
    if (c?.lead && c.lv !== this.intensity) {
      c.lv = this.intensity; const bar = 240 / 72 / 2, t = ctx.currentTime, next = c.t0 + Math.ceil((t - c.t0) / bar) * bar;
      c.lead.gain.cancelScheduledValues(t); c.lead.gain.setTargetAtTime(this.intensity * 0.8, Math.max(t, next - 0.2), 0.6);
    }
  }
}
