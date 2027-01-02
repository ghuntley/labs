// Score, ambience, synthesized effects and the recorded voices.
import { audioSession } from '../../audio-session.js';
import { TRACKS } from './tracks.js';
import { Voices } from './voice.js';

const REV = 'c512cb4d'; // set by tests/blindsight/stamp.mjs
const url = n => new URL(`../assets/audio/${n}.mp3?v=${REV}`, import.meta.url).href;
const hz = m => 440 * 2 ** ((m - 69) / 12);
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];
const step = n => SCALE[Math.max(0, Math.min(SCALE.length - 1, n))];

// Levels that bring each effect into balance.
const TRIM = { boom: 0.7, slam: 0.8, stab: 0.8, jolt: 0.8, gasp: 2.5, firefall: 2.2, static: 2, hangup: 3, kclick: 2, skitter: 2.5, swarm: 2.5, taps: 2, alarm: 3, ghost: 3, kiss: 3, holo: 2.5, finale: 1.8,
  go: 2.5, warn: 3, surgewarn: 3.5, falter: 3, tell: 2, decoy: 2, in: 1.5, blip: 1.5, pre: 2, board: 2, work: 2, saccade: 2, geiger: 0.5, thrust: 2, breath: 3, shot: 0.8, kill: 0.8, siren: 2, data: 2, bird: 2, up: 1.5, down: 1.5, visit: 1.5, tick: 1.5, aid: 1.5, creak: 0.8 };

// Builds the effect graph on any context, live or offline.
export class Synth {
  constructor(c, out) {
    this.c = c; this.out = out;
    const n = c.sampleRate * 2; this.noise = c.createBuffer(1, n, c.sampleRate);
    const d = this.noise.getChannelData(0); let s = 7; for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823 - 1; }
    this.verb = c.createConvolver(); const len = Math.floor(c.sampleRate * 2.4), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); for (let i = 0; i < len; i++) { s = (s * 16807) % 2147483647; a[i] = (s / 1073741823 - 1) * (1 - i / len) ** 3; } }
    this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.35; this.verb.connect(vg).connect(out);
  }
  env(t, a, dur, g, dest, wet = 0.2) {
    const e = this.c.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    e.connect(dest || this.out);
    if (wet) { const w = this.c.createGain(); w.gain.value = wet; e.connect(w).connect(this.verb); }
    return e;
  }
  tone(t, f0, f1, dur, g = 0.2, type = 'sine', o = {}) {
    const s = this.c.createOscillator(); s.type = type; s.frequency.setValueAtTime(f0, t); if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + (o.glide || dur));
    let node = s;
    if (o.lp) { const f = this.c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; s.connect(f); node = f; }
    node.connect(this.env(t, o.a || 0.004, dur, g, o.dest, o.wet ?? 0.2)); s.start(t); s.stop(t + (o.a || 0.004) + dur + 0.05);
  }
  hiss(t, dur, g = 0.2, type = 'bandpass', f0 = 1000, f1 = f0, o = {}) {
    const s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = this.c.createBiquadFilter(); f.type = type; f.Q.value = o.q || 1; f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    s.connect(f).connect(this.env(t, o.a || 0.005, dur, g, o.dest, o.wet ?? 0.2)); s.start(t, Math.random() * 1.5); s.stop(t + (o.a || 0.005) + dur + 0.05);
  }
  bell(t, m, g = 0.12, dur = 1.2) { const f = hz(m); this.tone(t, f, f, dur, g, 'sine', { wet: 0.5 }); this.tone(t, f * 2.76, f * 2.76, dur * 0.4, g * 0.3, 'sine', { wet: 0.5 }); this.tone(t, f * 2, f * 2, dur * 0.6, g * 0.25, 'triangle', { wet: 0.5 }); }
  // A voiced cry: a buzzy source through moving formants.
  cry(t, f, dur, g, form, o = {}) {
    const c = this.c, s = c.createOscillator(); s.type = 'sawtooth';
    s.frequency.setValueAtTime(f[0], t); f.slice(1).forEach((v, i) => s.frequency.linearRampToValueAtTime(v, t + dur * (i + 1) / (f.length - 1)));
    if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib; lg.gain.value = f[0] * (o.depth || 0.05); l.connect(lg).connect(s.frequency); l.start(t); l.stop(t + dur + 0.1); }
    const e = this.env(t, o.a || dur * 0.15, dur, g, null, o.wet ?? 0.2);
    for (const [a, b, k] of form) { const fl = c.createBiquadFilter(), fg = c.createGain(); fl.type = 'bandpass'; fl.Q.value = 4; fl.frequency.setValueAtTime(a, t); fl.frequency.linearRampToValueAtTime(b, t + dur); fg.gain.value = k; s.connect(fl).connect(fg).connect(e); }
    s.start(t); s.stop(t + dur * 1.3 + 0.1);
  }
  play(name, t = this.c.currentTime, v = 1, r = 1) {
    v *= TRIM[name] || 1;
    const T = (dt, ...a) => this.tone(t + dt, ...a), H = (dt, ...a) => this.hiss(t + dt, ...a), B = (dt, m, g = 0.08, d = 1.2) => this.bell(t + dt, m, g * v, d);
    const S = (dt, f, d, g, o) => T(dt, f, f, d, g * v, 'sine', o); // a clean sine
    const Q = (dt, f, d, g) => T(dt, f, f, d, g * v, 'square', { lp: 2400, wet: 0.1 });
    const clatter = (n, span, g, f = 3000) => { for (let i = 0; i < n; i++) H((i / n) * span + ((i * 0.37) % 1) * span / n, 0.018, g * v * (0.5 + ((i * 0.61) % 0.5)), 'bandpass', f * (0.7 + ((i * 0.43) % 0.8)), f, { q: 5, wet: 0.3 }); };
    const drone = (dt, f, d, g, lp = 400) => { T(dt, f, f * 0.98, d, g * v, 'sawtooth', { lp, a: d * 0.3, wet: 0.6 }); T(dt, f * 1.012, f * 0.97, d, g * v, 'sawtooth', { lp, a: d * 0.3, wet: 0.6 }); };
    switch (name) {
      // story
      case 'pickup': H(0, 0.12, 0.25 * v, 'bandpass', 900, 500, { q: 2 }); T(0.05, 180, 120, 0.08, 0.2 * v); break;
      case 'thud': case 'jolt': T(0, 110 * r, 38, 0.4, 0.7 * v); H(0, 0.3, 0.45 * v, 'lowpass', 1200, 100, { wet: 0.4 }); break;
      case 'slam': T(0, 90, 30, 0.6, 0.8 * v); H(0, 0.5, 0.5 * v, 'lowpass', 1600, 80, { wet: 0.6 }); H(0.05, 0.4, 0.2 * v, 'bandpass', 500, 200, { q: 3 }); break;
      case 'gasp': H(0, 0.5, 0.3 * v, 'bandpass', 900, 1800, { a: 0.15, q: 2 }); H(0.7, 0.7, 0.2 * v, 'bandpass', 1200, 600, { a: 0.1, q: 1.5 }); break;
      case 'hiss': H(0, 1.6, 0.18 * v, 'highpass', 3000, 5000, { a: 0.05, wet: 0.4 }); T(0, 140, 80, 0.15, 0.25 * v); break;
      case 'bounce': for (const [d, k] of [[0, 1], [0.45, 0.7], [0.8, 0.45], [1.05, 0.3]]) T(d, 190, 90, 0.12, 0.4 * v * k, 'sine', { wet: 0.3 }); break;
      case 'dome': T(0, 50, 110, 2.4, 0.18 * v, 'sawtooth', { lp: 400, a: 0.4 }); H(0, 2.4, 0.15 * v, 'bandpass', 300, 1200, { a: 0.5, q: 2, wet: 0.5 }); T(2.5, 90, 45, 0.4, 0.4 * v); B(2.4, 74, 0.04, 2.5); B(2.6, 81, 0.03, 2.5); break;
      case 'firefall': for (let i = 0; i < 6; i++) { T(i * 0.25, 2400 - i * 180, 300, 2.4, 0.025 * v, 'sawtooth', { lp: 3000, a: 0.6, wet: 0.8 }); } H(0, 3.5, 0.35 * v, 'lowpass', 200, 1800, { a: 1.2, wet: 0.7 }); H(1, 3, 0.4 * v, 'lowpass', 400, 60, { a: 0.8, wet: 0.6 }); break;
      case 'static': for (let i = 0; i < 9; i++) H(i * 0.07, 0.06 + (i % 3) * 0.04, 0.12 * v, 'bandpass', 1500 + (i * 977) % 3000, 2000, { q: 0.8, wet: 0.1 }); break;
      case 'chime': B(0, 81, 0.07, 1.2); B(0.16, 88, 0.06, 1.6); break;
      case 'hangup': for (let i = 0; i < 3; i++) Q(i * 0.28, 425, 0.16, 0.03); break;
      case 'silence': T(0, 60, 30, 1.2, 0.15 * v); break;
      case 'boom': T(0, 90 * r, 26, 1.8, 0.85 * v, 'sine', { wet: 0.4 }); H(0, 2.4, 0.6 * v, 'lowpass', 2400, 60, { wet: 0.6 }); H(0, 0.2, 0.3 * v, 'highpass', 1500); break;
      case 'kclick': for (const d of [0, 0.09, 0.15, 0.4]) { H(d, 0.012, 0.7 * v, 'bandpass', 2600, 2200, { q: 6, a: 0.001, wet: 0.25 }); T(d, 1800, 900, 0.02, 0.12 * v); } break;
      case 'catch': H(0, 0.15, 0.15 * v, 'bandpass', 600, 2000); T(0.15, 220, 120, 0.1, 0.35 * v); break;
      case 'groan': this.cry(t, [55, 70, 48], 2.2, 0.7 * v, [[220, 380, 1.2], [600, 450, 0.6]], { vib: 7, depth: 0.06, a: 0.5, wet: 0.7 }); T(0, 45, 35, 2.2, 0.3 * v, 'sine', { a: 0.4 }); break;
      case 'ping': S(0, 1320, 1.4, 0.1, { wet: 0.8 }); S(0.35, 1320, 1, 0.04, { wet: 0.8 }); break;
      case 'skitter': clatter(22, 0.9, 0.5); break;
      case 'swarm': clatter(70, 2.2, 0.45, 2400); this.cry(t + 0.2, [900, 1400, 700], 1.2, 0.08 * v, [[2000, 3000, 1]], { vib: 45, depth: 0.2, wet: 0.7 }); H(0, 2, 0.12 * v, 'bandpass', 4000, 2000, { a: 0.5 }); break;
      case 'inflate': H(0, 1.4, 0.25 * v, 'bandpass', 400, 2500, { a: 0.1, q: 1 }); T(1.3, 120, 70, 0.2, 0.3 * v); break;
      case 'seal': H(0, 0.5, 0.2 * v, 'highpass', 2500, 1500); T(0.45, 130, 55, 0.3, 0.5 * v); H(0.45, 0.08, 0.3 * v, 'bandpass', 1200); break;
      case 'zap': for (let i = 0; i < 6; i++) { T(i * 0.07, 1800 - i * 150, 200, 0.08, 0.08 * v, 'sawtooth', { lp: 5000 }); H(i * 0.07, 0.07, 0.25 * v, 'highpass', 3000); } T(0, 100, 60, 0.5, 0.2 * v, 'square', { lp: 800 }); break;
      case 'taps': for (const d of [0, 0.11, 0.17, 0.5, 0.56, 0.62, 0.8]) T(d, 1100, 700, 0.03, 0.12 * v, 'triangle', { wet: 0.4 }); break;
      case 'alarm': for (let i = 0; i < 3; i++) { T(i * 0.7, 520, 780, 0.5, 0.07 * v, 'sawtooth', { lp: 1600, a: 0.05, wet: 0.4 }); } break;
      case 'stab': T(0, 160, 40, 0.4, 0.8 * v); H(0, 0.15, 0.5 * v, 'bandpass', 2000, 400); S(0.05, 3200, 1.8, 0.02, { a: 0.1 }); break;
      case 'ghost': H(0, 0.7, 0.12 * v, 'bandpass', 2500, 500, { a: 0.1, q: 3, wet: 0.7 }); T(0, 1900, 1700, 0.8, 0.015 * v, 'sine', { a: 0.1, wet: 0.8 }); break;
      case 'reveal': drone(0, 41, 3.5, 0.16, 500); drone(0.3, 43.6, 3, 0.1, 700); T(0, 80, 30, 2.5, 0.5 * v); [86, 87, 92].forEach(m => S(0.4, hz(m), 3, 0.015, { a: 1, wet: 0.9 })); break;
      case 'skimmer': H(0, 3, 0.3 * v, 'bandpass', 200, 900, { a: 1.2, q: 1.5, wet: 0.6 }); T(0, 70, 50, 3, 0.2 * v, 'sawtooth', { lp: 250, a: 1 }); break;
      case 'laser': for (let i = 0; i < 6; i++) T(i * 0.12, 2200, 300, 0.15, 0.07 * v, 'sawtooth', { lp: 4000 }); H(0, 0.9, 0.15 * v, 'highpass', 3000); break;
      case 'vent': H(0, 3, 0.35 * v, 'lowpass', 3000, 200, { a: 0.1, wet: 0.6 }); break;
      case 'meat': drone(0, 55, 2.5, 0.14, 600); T(0, 600, 90, 1.6, 0.08 * v, 'sine', { wet: 0.8 }); T(0, 607, 80, 1.6, 0.08 * v, 'sine', { wet: 0.8 }); this.play('heart', t + 0.2, v); this.play('heart', t + 0.9, v); break;
      case 'grab': H(0, 0.2, 0.3 * v, 'bandpass', 800, 300); T(0.05, 120, 60, 0.2, 0.5 * v); break;
      case 'kiss': T(0, 100, 1600, 0.4, 0.08 * v, 'sawtooth', { lp: 3000 }); T(0.4, 1600, 60, 1.2, 0.12 * v, 'sawtooth', { lp: 2500, wet: 0.6 }); break;
      case 'dark': T(0, 220, 40, 0.8, 0.12 * v, 'triangle', { wet: 0.5 }); break;
      case 'holo': T(0, 400, 1200, 0.25, 0.03 * v, 'sine', { wet: 0.5 }); H(0, 0.3, 0.04 * v, 'bandpass', 3000, 6000, { q: 4 }); break;
      case 'finale': [38, 45, 50, 53].forEach(m => T(0, hz(m), hz(m), 5, 0.05 * v, 'sawtooth', { lp: 500, a: 1.5, wet: 0.9 })); break;
      // play
      case 'click': T(0, 1400, 1100, 0.03, 0.04 * v, 'square', { lp: 3000, wet: 0 }); break;
      case 'near': S(0, 990, 0.08, 0.03); break;
      case 'visit': S(0, 660, 0.5, 0.06, { wet: 0.5 }); S(0.08, 990, 0.7, 0.04, { wet: 0.5 }); break;
      case 'secret': [74, 81, 86].forEach((m, i) => B(i * 0.08, m, 0.05, 1.2)); break;
      case 'deny': T(0, 150, 130, 0.08, 0.06 * v, 'triangle'); break;
      case 'step': H(0, 0.06, 0.07 * v, 'lowpass', 500 * r, 200, { wet: 0.08 }); T(0, 90 * r, 60, 0.05, 0.05 * v); break;
      case 'go': Q(0, 440, 0.07, 0.025); Q(0.1, 660, 0.12, 0.025); break;
      case 'steady': S(0, hz(62 + step(r)), 0.4, 0.04, { wet: 0.4 }); break;
      case 'in': S(0, 880, 0.12, 0.04); break;
      case 'out': T(0, 220, 170, 0.15, 0.05 * v, 'triangle'); break;
      case 'warn': Q(0, 700, 0.08, 0.03); Q(0.12, 700, 0.08, 0.03); break;
      case 'shove': T(0, 140, 50, 0.3, 0.45 * v); H(0, 0.3, 0.2 * v, 'lowpass', 1500, 200); break;
      case 'heart': T(0, 70, 40, 0.18, 0.6 * v); T(0.22, 62, 38, 0.2, 0.4 * v); break;
      case 'tell': T(0, 1200, 1800, 0.12, 0.05 * v, 'sine', { wet: 0.5 }); S(0.05, 2400, 0.3, 0.015, { wet: 0.6 }); break;
      case 'decoy': H(0, 0.15, 0.08 * v, 'bandpass', 1800, 1200, { q: 3 }); T(0, 300, 280, 0.12, 0.03 * v, 'square', { lp: 1200 }); break;
      case 'caught': B(0, 74 + step(r), 0.07, 0.9); B(0.06, 81 + step(r), 0.04, 0.9); H(0, 0.05, 0.08 * v, 'highpass', 4000); break;
      case 'miss': T(0, 140, 100, 0.18, 0.1 * v, 'triangle'); break;
      case 'right': [69, 76, 81].forEach((m, i) => B(i * 0.08, m, 0.06, 1.3)); break;
      case 'tick': S(0, hz(74 + step(r)), 0.25, 0.06); S(0.05, hz(81 + step(r)), 0.3, 0.04); break;
      case 'wrong': T(0, 160, 140, 0.25, 0.08 * v, 'sawtooth', { lp: 700 }); T(0.12, 150, 120, 0.3, 0.08 * v, 'sawtooth', { lp: 600 }); break;
      case 'weigh': S(0, hz(64 + step(r * 2)), 0.4, 0.06, { wet: 0.4 }); H(0, 0.04, 0.05 * v, 'bandpass', 3000); break;
      case 'board': H(0, 0.1, 0.04 * v, 'bandpass', 2000, 4000, { q: 2, wet: 0.1 }); break;
      case 'locked': [76, 83, 88].forEach((m, i) => S(i * 0.06, hz(m), 0.5, 0.06, { wet: 0.5 })); break;
      case 'blip': S(0, 300 + r * 900, 0.09, 0.035, { wet: 0.3 }); break;
      case 'pre': T(0, 200, 500, 0.8, 0.04 * v, 'sine', { a: 0.4, wet: 0.5 }); break;
      case 'saccade': H(0, 0.08, 0.2 * v, 'bandpass', 3000, 800, { q: 2 }); clatter(6, 0.2, 0.3); break;
      case 'shot': T(0, 1500 * r, 120, 0.16, 0.09 * v, 'sawtooth', { lp: 3500 }); T(0, 160, 50, 0.12, 0.35 * v); H(0, 0.08, 0.15 * v, 'highpass', 2000); break;
      case 'kill': T(0, 130 * r, 40, 0.4, 0.45 * v); H(0, 0.4, 0.3 * v, 'lowpass', 3000, 150, { wet: 0.4 }); break;
      case 'gate': [0, 3, 5].forEach((k, i) => S(i * 0.05, hz(69 + step(k + Math.min(5, r))), 0.6, 0.06, { wet: 0.5 })); H(0, 0.5, 0.12 * v, 'bandpass', 600, 3000, { a: 0.1 }); break;
      case 'graze': H(0, 0.4, 0.25 * v, 'bandpass', 1800, 300, { a: 0.08, q: 1.5 }); break;
      case 'hurt': T(0, 140, 50, 0.3, 0.6 * v, 'triangle'); H(0, 0.3, 0.35 * v, 'lowpass', 1600, 150); Q(0.1, 300, 0.1, 0.03); break;
      case 'worked': [72, 79].forEach((m, i) => B(i * 0.1, m, 0.06, 1.2)); T(0, 200, 100, 0.1, 0.2 * v); break;
      case 'work': S(0, 500 + r * 700, 0.06, 0.025); break;
      case 'falter': H(0, 0.4, 0.2 * v, 'bandpass', 1000, 1600, { a: 0.1, q: 2 }); H(0.5, 0.4, 0.15 * v, 'bandpass', 1300, 800, { a: 0.05, q: 2 }); Q(0, 520, 0.1, 0.03); Q(0.15, 390, 0.15, 0.03); break;
      case 'calmed': [62, 69, 74].forEach((m, i) => S(i * 0.12, hz(m), 1.4, 0.05, { a: 0.1, wet: 0.7 })); break;
      case 'surgewarn': for (let i = 0; i < 4; i++) Q(i * 0.3, i % 2 ? 620 : 830, 0.18, 0.035); break;
      case 'surge': T(0, 40, 90, 1, 0.25 * v, 'sawtooth', { lp: 600, a: 0.2 }); H(0, 4, 0.3 * v, 'lowpass', 1500, 200, { a: 0.2, wet: 0.6 }); T(0, 100, 30, 1.5, 0.6 * v); break;
      case 'surgeend': T(0, 90, 35, 1.2, 0.12 * v, 'sawtooth', { lp: 400 }); break;
      case 'sonar': S(0, 1180, 1.6, 0.1, { wet: 0.9 }); S(0, 2360, 0.4, 0.02); S(0.4, 1180, 1, 0.035, { wet: 0.9 }); S(0.8, 1180, 0.8, 0.015, { wet: 0.9 }); break;
      case 'symptom': T(0, 300, 260, 1.5, 0.06 * v, 'sine', { a: 0.3, wet: 0.8 }); T(0, 304, 230, 1.5, 0.06 * v, 'sine', { a: 0.3, wet: 0.8 }); break;
      case 'died': H(0, 0.8, 0.25 * v, 'bandpass', 2000, 300); T(0, 800, 40, 0.8, 0.1 * v, 'square', { lp: 2000 }); break;
      case 'geiger': H(0, 0.008, 0.5 * v, 'highpass', 2500, 2500, { a: 0.001, wet: 0 }); break;
      case 'thrust': H(0, 0.5, 0.07 * v, 'bandpass', 900 * r, 600, { a: 0.1, wet: 0.1 }); break;
      case 'breath': H(0, 1.1, 0.05 * v, 'bandpass', 700, 1100, { a: 0.5, q: 1.5, wet: 0.05 }); H(1.6, 1.3, 0.05 * v, 'bandpass', 900, 500, { a: 0.3, q: 1.5, wet: 0.05 }); break;
      case 'won': [57, 64, 69, 76].forEach((m, i) => { B(i * 0.1, m + 12, 0.05, 1.6); T(i * 0.1, hz(m), hz(m), 1.6, 0.03 * v, 'sawtooth', { lp: 900, a: 0.2, wet: 0.6 }); }); break;
      case 'lost': [57, 53, 50].forEach((m, i) => T(i * 0.25, hz(m), hz(m) * 0.97, 1.3, 0.09 * v, 'sawtooth', { lp: 600, a: 0.08, wet: 0.6 })); break;
      case 'courage': [0, 1, 2, 3, 4].forEach(i => S(i * 0.06, hz(74 + step(i * 1.5 | 0)), 0.6, 0.05, { wet: 0.6 })); break;
      case 'aid': S(0, 1760, 0.3, 0.025, { wet: 0.5 }); break;
      case 'up': S(0, 587, 0.4, 0.04); S(0.1, 880, 0.5, 0.035); break;
      case 'down': S(0, 440, 0.4, 0.04); S(0.12, 370, 0.5, 0.035); break;
      // ambience
      case 'bird': for (let i = 0; i < 3; i++) T(i * 0.13, 2800 * r, 3600 * r, 0.08, 0.015 * v, 'sine', { wet: 0.5 }); break;
      case 'creak': this.cry(t, [70 * r, 95 * r, 60 * r], 2, 0.35 * v, [[300, 500, 1.2], [800, 600, 0.5]], { vib: 11, depth: 0.1, a: 0.6, wet: 0.8 }); break;
      case 'clank': T(0, 180 * r, 170 * r, 0.8, 0.05 * v, 'triangle', { wet: 0.9 }); T(0, 431 * r, 430 * r, 0.5, 0.02 * v, 'sine', { wet: 0.9 }); break;
      case 'beep': S(0, 1000 * r, 0.1, 0.02, { wet: 0.4 }); break;
      case 'data': for (let i = 0; i < 5; i++) S(i * 0.06, 1200 + ((i * 7 + r * 10) % 5) * 300, 0.04, 0.012, { wet: 0.4 }); break;
      case 'siren': T(0, 440, 660, 0.7, 0.02 * v, 'sawtooth', { lp: 1200, a: 0.1, wet: 0.6 }); break;
      case 'glass': B(0, 96 + (r * 5 | 0), 0.012, 0.5); break;
      case 'shimmer': B(0, 72 + step((r * 10) % 8 | 0), 0.02, 2.5); break;
      case 'crackle': H(0, 0.03, 0.08 * v, 'highpass', 1500 * r, 1500, { wet: 0.1 }); break;
    }
  }
}

// Which effects a simulation event makes: [name, volume, pitch].
const FXS = { jolt: ['jolt', 0.6], skimmer: ['skimmer'], ghost: ['ghost'], reveal: ['reveal'], laser: ['laser'], vent: ['vent'], meat: ['meat'], grab: ['grab'], kiss: ['kiss'] };
export function cuesFor(g, e) {
  const r = 0.92 + Math.random() * 0.16, G = g.game, one = (n, v = 1, p = 1) => [[n, v, p]];
  switch (e.type) {
    case 'sfx': return one(e.n === 'click' ? 'kclick' : e.n);
    case 'fx': return e.n === 'dark' ? (e.v > 0 ? one('dark') : []) : FXS[e.n] ? one(...FXS[e.n]) : [];
    case 'finale': return one('finale');
    case 'holo': return e.n ? one('holo') : [];
    case 'remote': return one('static', 0.7);
    case 'near': return e.sp ? one('near') : [];
    case 'visited': return one(e.sp.kind === 'see' ? 'secret' : 'visit');
    case 'deny': return one('deny');
    case 'chose': return one('click');
    case 'crew': return G ? [] : one(e.d > 0 ? 'up' : 'down');
    case 'go': return one('go');
    case 'steady': return G?.look === 'revive' ? one('heart', 0.8) : one('steady', e.perfect ? 1.3 : 0.7, e.streak % 8);
    case 'in': return G?.kind === 'tune' ? one('in') : [];
    case 'out': return one('out', G?.kind === 'tune' ? 0.5 : 1);
    case 'warn': return one('warn');
    case 'shove': return one('shove');
    case 'tell': return e.tell ? one(e.tell.decoy ? 'decoy' : 'tell') : one('blip', 0.8, 0.2);
    case 'caught': return one('caught', e.perfect ? 1.2 : 0.9, (e.streak || 0) % 6);
    case 'passed': return one('near');
    case 'miss': case 'missgate': return one('miss');
    case 'right': return e.small ? one('tick', 1, (e.streak || 0) % 8) : one('right');
    case 'wrong': return e.quiet ? [] : one('wrong', G?.soft ? 0.6 : 1);
    case 'weigh': return one('weigh', 1, e.n || 1);
    case 'board': return G?.kind === 'room' ? one('board') : [];
    case 'locked': return one('locked');
    case 'pre': return one('pre');
    case 'saccade': return one('saccade');
    case 'shot': return e.hit ? [['shot', 1, r], G?.mode === 'calibrate' ? ['tick', 1, (e.streak || 0) % 8] : ['kill', 1, r]] : one('shot', 0.7, r);
    case 'spawn': return G?.kind === 'dive' ? one('skitter') : one('blip', 0.6, 0.1);
    case 'gate': return one('gate', 1, e.streak);
    case 'graze': return one('graze');
    case 'hurt': return one('hurt');
    case 'task': return one('near', 1.5);
    case 'worked': return e.t.m ? [] : e.t.kind === 'bell' ? [['inflate', 0.8, 1], ['worked', 1, 1]] : one('worked');
    case 'falter': return one('falter');
    case 'calmed': return one('calmed');
    case 'recovered': return one('calmed', 0.5);
    case 'surgewarn': return one('surgewarn');
    case 'surge': return one('surge');
    case 'surgeend': return one('surgeend');
    case 'sonar': return one('sonar');
    case 'symptom': return one(e.kind === 'ghost' ? 'ghost' : 'symptom');
    case 'died': return one('died');
    case 'won': return e.def.cfg.end === 'die' || ['fail', 'virus', 'will'].includes(e.def.cfg.mode) ? [] : one('won');
    case 'lost': return one('lost');
    case 'courage': return one('courage');
    case 'aid': return one('aid');
  }
  return [];
}

// rush level, rush colour, hiss, hum, hum pitch, incidental sound, seconds between
const AMB = {
  ship: [0.05, 260, 0.004, 0.05, 55, 'data', 7], alarm: [0.07, 320, 0.008, 0.06, 49, 'siren', 2.4], gut: [0.08, 160, 0, 0.06, 37, 'creak', 6],
  cosmos: [0.03, 180, 0, 0.04, 41], flight: [0.12, 500, 0.006, 0.06, 65], meadow: [0.04, 600, 0, 0, 50, 'bird', 5], clinic: [0.03, 300, 0.003, 0.03, 60, 'beep', 1.6],
  heaven: [0.02, 400, 0, 0.015, 110, 'shimmer', 3], city: [0.08, 260, 0.006, 0.03, 50], room: [0.015, 300, 0, 0, 50], lounge: [0.06, 450, 0, 0.03, 55, 'glass', 5],
  cell: [0.03, 200, 0, 0.04, 60, 'clank', 9], shuttle: [0.07, 300, 0.006, 0.06, 70, 'beep', 6], tent: [0.03, 220, 0, 0.03, 55], pens: [0.06, 240, 0.005, 0.07, 50, 'taps', 8],
  void: [0.04, 140, 0, 0.05, 36.7], eva: [0.02, 120, 0, 0.03, 41, 'breath', 4.5], pod: [0.04, 200, 0.004, 0.04, 48, 'beep', 5],
};

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.bufs = {}; this.want = null; this.cur = null; this.stepT = 0; this.incT = 2; this.last = {}; this.voices = new Voices();
    this.session = audioSession({ muted: prefs.muted, gain: 0.9, connect: (c, o) => this.connect(c, o) });
  }
  connect(c, out) {
    this.c = c;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(out);
    this.music = c.createGain(); this.sfx = c.createGain(); this.amb = c.createGain(); this.voice = c.createGain();
    this.music.connect(comp); this.sfx.connect(comp); this.amb.connect(this.sfx); this.voice.connect(out);
    this.syn = new Synth(c, this.sfx);
    const bed = (type, f) => { const s = c.createBufferSource(); s.buffer = this.syn.noise; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(this.amb); s.start(0, Math.random()); return { fl, g }; };
    this.wind = bed('lowpass', 500); this.rain = bed('highpass', 2500);
    this.hum = c.createOscillator(); this.hum.type = 'sawtooth'; this.hum.frequency.value = 55; const hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 180; this.humG = c.createGain(); this.humG.gain.value = 0; this.hum.connect(hf).connect(this.humG).connect(this.amb); this.hum.start();
    // a steady tone that follows the signal being hunted
    this.seek = c.createOscillator(); this.seek.type = 'triangle'; this.seek.frequency.value = 200; this.seekG = c.createGain(); this.seekG.gain.value = 0; this.seek.connect(this.seekG).connect(this.sfx); this.seek.start();
    this.apply(); if (this.want) this.score(this.want);
    if (this.pending && performance.now() - this.pending.t < 4000) this.say(this.pending.l);
    this.pending = null;
  }
  apply() {
    this.session.mute(this.prefs.muted);
    if (!this.c) return;
    const t = this.c.currentTime;
    this.music.gain.setTargetAtTime(this.prefs.music * 0.7 * (this.duck ? 0.4 : 1) * (this.hush ? 0.55 : 1), t, this.duck ? 0.15 : 0.6);
    this.sfx.gain.setTargetAtTime(this.prefs.sfx, t, 0.05);
    this.amb.gain.setTargetAtTime(this.duck ? 0.6 : 1, t, 0.3);
    this.voice.gain.setTargetAtTime(this.prefs.voice * 1.1, t, 0.03);
  }
  say(l) {
    if (!l) { this.pending = null; this.voices.held = null; this.voices.stop(); return; }
    if (!this.c) { this.pending = { l, t: performance.now() }; return; }
    if (this.prefs.voice > 0) this.voices.play(this.c, this.voice, l);
  }
  warm(lines) { if (this.c) this.voices.warm(this.c, lines); }
  pause() { this.voices.pause(); }
  resume() { if (this.c) this.voices.resume(this.c, this.voice); }
  load(n) { return (this.bufs[n] ||= fetch(url(n)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then(b => this.c.decodeAudioData(b)).catch(() => { delete this.bufs[n]; return null; })); }
  score(n) { this.base = n; return this.cue(n); }
  async cue(n) {
    if (!TRACKS[n]) n = n ? 'theme' : null;
    this.want = n; if (!this.c || this.cur?.n === n) return;
    if (this.cur) { const o = this.cur; o.g.gain.setTargetAtTime(0, this.c.currentTime, 0.6); o.s.stop(this.c.currentTime + 3); this.cur = null; }
    if (!n) return;
    const b = await this.load(n); if (!b || this.want !== n || this.cur) return;
    for (const k in this.bufs) if (k !== n && Object.keys(this.bufs).length > 4) delete this.bufs[k];
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.loop = true; s.loopStart = 0.5; s.loopEnd = Math.min(b.duration, 0.5 + TRACKS[n]);
    g.gain.value = 0; g.gain.setTargetAtTime(1, this.c.currentTime, 0.8); s.connect(g).connect(this.music); s.start(0, 0.5);
    this.cur = { n, s, g };
  }
  play(name, v = 1, r = 1) {
    if (!this.syn || this.prefs.muted) return;
    const t = this.c.currentTime; if (t - (this.last[name] || -1) < 0.04) return; this.last[name] = t;
    try { this.syn.play(name, t, v, r); } catch { /* a sound must never stop play */ }
  }
  update(g, evs, dt) {
    for (const e of evs) {
      if (e.type === 'line' || (e.type === 'ask' && e.line.v)) this.say(e.line);
      else if (e.type === 'cue') this.say(e.line);
      else if (e.type === 'talkEnd' || e.type === 'skipped' || e.type === 'hush' || e.type === 'choice') this.say(null);
      else if (e.type === 'music') this.score(e.n);
      else if (e.type === 'sfx' && e.n === 'silence') this.quietT = 2.5;
    }
    if (!this.c) return;
    const t = this.c.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.4);
    const G = g?.game, live = !!G && g.phase === 'play';
    const duck = this.voices.speaking, hush = live && (G.kind === 'tune' || G.kind === 'blind');
    if (duck !== this.duck || hush !== this.hush) { this.duck = duck; this.hush = hush; this.apply(); }
    if (!g) { this.ambT = -1; this.quietT = 0; set(this.wind.g.gain, 0); set(this.rain.g.gain, 0); set(this.humG.gain, 0); this.seekG.gain.setTargetAtTime(0, t, 0.05); return; }
    for (const e of evs) for (const [n, v, r] of cuesFor(g, e)) this.play(n, v, r);
    const [w, f, hiss, hum, hf, inc, every] = AMB[g.L.amb] || AMB.room, fly = G?.kind === 'fly', dive = G?.kind === 'dive';
    this.quietT = Math.max(0, (this.quietT || 0) - dt);
    if (t - (this.ambT ?? -1) > 0.1 || t < this.ambT) { // a few updates a second keep Safari's audio thread light
      this.ambT = t;
      const k = this.quietT > 0 ? 0.1 : 1, surge = dive ? G.surge : 0;
      set(this.wind.g.gain, k * (w * (fly && G.boosting ? 1.6 : 1) * (0.8 + 0.2 * Math.sin(t * 0.4)) + surge * 0.15)); set(this.wind.fl.frequency, f * (0.85 + 0.25 * Math.sin(t * 0.23)) + surge * 500);
      set(this.rain.g.gain, k * hiss + surge * 0.02); set(this.humG.gain, k * hum + surge * 0.08); set(this.hum.frequency, hf * (fly ? 0.8 + G.speed / 300 : 1) + surge * 20);
      const sig = !live ? 0 : G.kind === 'tune' ? G.sig : G.kind === 'blind' && G.mode !== 'will' ? G.pull * G.pull : 0;
      this.seekG.gain.setTargetAtTime(sig > 0.05 ? 0.008 + sig * 0.022 : 0, t, 0.06); this.seek.frequency.setTargetAtTime(160 + sig * 520, t, 0.06);
      // the score tightens when the hunt is on
      const want = dive && live && (G.cfg.hunt || G.fast) ? 'hunt' : this.base;
      if (want && TRACKS[want] && want !== this.want) this.cue(want);
    }
    if (inc && (this.incT -= dt) <= 0) { this.incT = every * (0.7 + Math.random() * 0.6); this.play(inc, 0.5 + Math.random() * 0.5, inc === 'breath' || inc === 'siren' || inc === 'taps' ? 1 : 0.8 + Math.random() * 0.4); }
    if (live) {
      this.tickT = (this.tickT || 0) - dt;
      if (dive) {
        if (Math.random() < dt * (1.5 + G.dose * 10 + (G.phase === 'calm' ? 0 : 14)) * (G.safe ? 0.3 : 1)) this.play('geiger', 0.3 + Math.random() * 0.4);
        if (this.tickT <= 0) {
          if (G.working) { this.tickT = 0.2; this.play('work', 1, G.near.work); }
          else if (G.dose > 0.6 || G.foes.length) { this.tickT = 0.9 - G.dose * 0.4; this.play('heart', 0.5); }
          else if (g.p.speed > 1.5) { this.tickT = 0.7; this.play('thrust', G.boosting ? 1.6 : 0.8, 0.8 + Math.random() * 0.4); }
        }
      } else if (G.kind === 'blind' && G.pull > 0.3 && this.tickT <= 0) { this.tickT = 0.6 - G.pull * 0.5; this.play('blip', 0.5 + G.pull * 0.5, G.pull); }
    }
    if (g.p.speed > 1.2 && !g.talk && !G && g.L.surface !== 'none') { this.stepT -= dt * g.p.speed; if (this.stepT <= 0) { this.stepT = 1.3; const s = g.L.surface; this.play('step', s === 'soft' ? 0.4 : 1, (s === 'metal' ? 2.8 : s === 'stone' ? 2.2 : s === 'wood' ? 1.5 : 0.9) * (0.85 + Math.random() * 0.3)); } }
  }
}
