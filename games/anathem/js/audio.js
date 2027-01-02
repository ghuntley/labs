// Web Audio playback for effects, ambience and the score.
import { audioSession } from '../../audio-session.js';
import { SFX, SR } from './synth.js';
import { Score } from './music.js';
import { cue, moodOf } from './cues.js';
import { T } from '../core/tuning.js';

const AMB = { wind: ['bandpass', 400, 0.5, 0.10, 0.15], storm: ['bandpass', 700, 0.6, 0.22, 0.4], rain: ['highpass', 1800, 0.3, 0.07, 0.1], room: ['lowpass', 220, 0.5, 0.10, 0.05], hum: ['lowpass', 140, 4, 0.3, 0.2],
  space: ['lowpass', 180, 2, 0.2, 0.08], rumble: ['lowpass', 120, 1, 0.45, 0.3], nightair: ['bandpass', 4200, 8, 0.08, 3], town: ['bandpass', 300, 0.7, 0.10, 0.3] };

export class Sound {
  constructor({ muted = false, music = 0.7, sfx = 0.9, voice = 1 } = {}) {
    this.vol = { music, sfx, voice }; this.muted = muted; this.bufs = {}; this.voices = 0; this.want = ['theme', 0.5]; this.amb = null; this.last = {};
    this.session = audioSession({ muted, gain: 0.9, connect: (c, o) => this.connect(c, o) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(out);
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = this.vol.sfx; this.sfxBus.connect(comp);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = this.vol.music; this.musicBus.connect(comp);
    this.under = ctx.createGain(); this.under.connect(this.musicBus);
    this.duck = ctx.createGain(); this.duck.connect(this.under);
    this.voiceBus = ctx.createGain(); this.voiceBus.gain.value = this.vol.voice; this.voiceBus.connect(out);
    this.score = new Score(ctx, this.duck, (Math.random() * 1e6) | 0); this.score.set(...this.want);
    const send = ctx.createGain(); send.gain.value = 0.25; this.sfxBus.connect(send).connect(this.score.verb);
    // ambience bed
    const n = ctx.sampleRate * 4, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let lp = 0;
    for (let i = 0; i < n + 2000; i++) { lp += (Math.random() * 2 - 1 - lp) * 0.3; if (i < n) d[i] = lp * 1.5; else { const j = i - n, k = j / 2000; d[j] = d[j] * k + lp * 1.5 * (1 - k); } } // seamless loop
    const src = ctx.createBufferSource(); src.buffer = b; src.loop = true;
    this.af = ctx.createBiquadFilter(); this.ag = ctx.createGain(); this.ag.gain.value = 0;
    this.lfo = ctx.createOscillator(); const lg = ctx.createGain(); lg.gain.value = 120; this.lfo.connect(lg).connect(this.af.detune); this.lfo.start();
    src.connect(this.af).connect(this.ag).connect(this.sfxBus); src.start();
    this.setAmb(this.amb, true);
    setInterval(() => { if (ctx.state === 'running' && !this.muted && this.vol.music > 0) this.score.run(ctx.currentTime + 0.4); }, 120);
    const names = Object.keys(SFX);
    const next = () => { const t = performance.now(); while (names.length && performance.now() - t < 6) this.buffer(names.shift()); if (names.length) setTimeout(next, 30); };
    setTimeout(next, 50);
  }
  buffer(n) { if (!this.bufs[n]) { const pcm = SFX[n](), b = this.ctx.createBuffer(1, pcm.length, SR); b.getChannelData(0).set(pcm); this.bufs[n] = b; } return this.bufs[n]; }
  setMuted(m) { this.muted = m; this.session.mute(m); }
  setVolume(k, v) { this.vol[k] = v; if (this.ctx) ({ music: this.musicBus, sfx: this.sfxBus, voice: this.voiceBus })[k].gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  play(name, gain = 1, rate = 1, duck = 0) {
    const ctx = this.ctx; if (!ctx || this.muted || ctx.state !== 'running' || this.voices > 24 || !SFX[name]) return;
    const t = ctx.currentTime; if (t - (this.last[name] ?? -1) < 0.04) return; this.last[name] = t;
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = this.buffer(name); src.playbackRate.value = rate; g.gain.value = gain * (this.talking ? 0.7 : 1); src.connect(g).connect(this.sfxBus);
    this.voices++; src.onended = () => this.voices--; src.start();
    if (duck) { const d = this.duck.gain; d.cancelScheduledValues(t); d.setTargetAtTime(0.55, t, 0.03); d.setTargetAtTime(1, t + 0.45, 0.4); }
  }
  // Lower the score while someone speaks.
  speak(on) { this.talking = on; if (this.ctx) this.under.gain.setTargetAtTime(on ? T.voiceDuck : 1, this.ctx.currentTime, on ? 0.15 : 0.6); }
  music(name, level) { this.want = [name, level]; this.score?.set(name, level); }
  setAmb(k, force) {
    if (k === this.amb && !force) return; this.amb = k; if (!this.ctx) return;
    const A = AMB[k], t = this.ctx.currentTime;
    if (A) { this.af.type = A[0]; this.af.frequency.setTargetAtTime(A[1], t, 0.3); this.af.Q.value = A[2]; this.lfo.frequency.value = A[4]; }
    this.ag.gain.setTargetAtTime(A ? A[3] : 0, t, 0.6);
  }
  update(g, evs) { const out = []; for (const e of evs) cue(g, e, out); for (const c of out) this.play(c.name, c.gain, c.rate, c.duck); this.music(...moodOf(g)); }
}
