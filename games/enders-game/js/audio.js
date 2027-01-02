// Score, ambience, synthesized effects and the recorded voices.
import { audioSession } from '../../audio-session.js';
import { TRACKS } from './tracks.js';
import { Voices } from './voice.js';
import { T as TUNE } from './tuning.js';

const REV = '05e71930'; // set by tests/enders-game/stamp.mjs
const url = n => new URL(`../assets/audio/${n}.mp3?v=${REV}`, import.meta.url).href;
const hz = m => 440 * 2 ** ((m - 69) / 12);
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const step = n => SCALE[Math.max(0, Math.min(SCALE.length - 1, n))];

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
    const T = (dt, ...a) => this.tone(t + dt, ...a), H = (dt, ...a) => this.hiss(t + dt, ...a), B = (dt, m, g = 0.08, d = 1.2) => this.bell(t + dt, m, g * v, d);
    switch (name) {
      // story
      case 'zap': T(0, 2400, 120, 0.25, 0.16 * v, 'sawtooth', { lp: 5000 }); T(0.05, 1800, 90, 0.3, 0.12 * v, 'square', { lp: 3000 }); H(0, 0.35, 0.3 * v, 'highpass', 3000, 1500); for (let i = 0; i < 6; i++) H(0.1 + i * 0.07, 0.03, 0.2 * v, 'bandpass', 4000, 3000); break;
      case 'growl': this.cry(t, [90, 110, 95], 1.2, 0.8 * v, [[400, 500, 1.2], [900, 800, 0.5]], { vib: 28, depth: 0.3, a: 0.2 }); break;
      case 'pop': T(0, 300, 900, 0.08, 0.4 * v); H(0, 0.05, 0.3 * v, 'bandpass', 1500); T(0.25, 110, 50, 0.2, 0.4 * v); break;
      case 'thud': T(0, 110 * r, 40, 0.35, 0.7 * v); H(0, 0.3, 0.45 * v, 'lowpass', 1200, 100, { wet: 0.4 }); break;
      case 'hit': T(0, 160 * r, 50, 0.16, 0.5 * v); H(0, 0.08, 0.3 * v, 'lowpass', 2500, 400); break;
      case 'bell': for (let i = 0; i < 22; i++) { T(i * 0.045, 1250, 1250, 0.08, 0.05 * v, 'triangle', { wet: 0.4 }); T(i * 0.045, 3110, 3110, 0.05, 0.02 * v); } break;
      case 'chime': B(0, 76, 0.12, 1.2); B(0.3, 72, 0.12, 1.6); break;
      case 'crash': T(0, 100, 35, 0.6, 0.7 * v); H(0, 0.9, 0.5 * v, 'lowpass', 3000, 150, { wet: 0.5 }); for (let i = 0; i < 7; i++) H(0.1 + i * 0.09, 0.08, 0.2 * v, 'bandpass', 800 + i * 300, 500); break;
      case 'freeze': H(0, 0.6, 0.2 * v, 'highpass', 3000, 8000, { wet: 0.5 }); T(0, 1800, 3200, 0.4, 0.05 * v, 'sine', { wet: 0.6 }); for (let i = 0; i < 8; i++) T(i * 0.05, 2000 + ((i * 733) % 2500), 2000 + ((i * 733) % 2500), 0.15, 0.04 * v, 'triangle', { wet: 0.5 }); T(0.1, 200, 80, 0.3, 0.3 * v); break;
      case 'denied': for (const d of [0, 0.22]) T(d, 140, 140, 0.18, 0.14 * v, 'square', { lp: 1200 }); break;
      case 'alarm': for (let i = 0; i < 4; i++) { T(i * 0.5, 520, 780, 0.4, 0.08 * v, 'sawtooth', { lp: 2000, a: 0.05, wet: 0.5 }); } break;
      case 'sting': [0, 1, 6, 11].forEach(k => T(0, hz(50 + k), hz(50 + k) * 0.98, 1.8, 0.07 * v, 'sawtooth', { lp: 1800, a: 0.02, wet: 0.7 })); T(0, 80, 35, 1, 0.5 * v); break;
      case 'slide': H(0, 0.6, 0.2 * v, 'bandpass', 1500, 500, { a: 0.05, wet: 0.3 }); T(0, 90, 140, 0.6, 0.12 * v, 'sawtooth', { lp: 400, a: 0.1 }); T(0.6, 120, 70, 0.12, 0.25 * v); break;
      case 'smash': T(0, 120, 40, 0.3, 0.6 * v); H(0, 0.5, 0.4 * v, 'highpass', 2500, 1500, { wet: 0.4 }); for (let i = 0; i < 6; i++) T(i * 0.05, 2500 + i * 530, 2400 + i * 500, 0.2, 0.04 * v, 'triangle'); break;
      case 'boom': T(0, 90 * r, 28, 1.4, 0.8 * v, 'sine', { wet: 0.4 }); H(0, 1.8, 0.6 * v, 'lowpass', 2400, 80, { wet: 0.5 }); break;
      case 'shimmer': [0, 2, 4, 5, 7, 9].forEach((k, i) => B(i * 0.06, 74 + step(k), 0.05, 1)); H(0, 0.8, 0.06 * v, 'highpass', 6000, 9000, { a: 0.2, wet: 0.6 }); break;
      case 'transform': for (let i = 0; i < 11; i++) B(i * 0.08, 62 + step(i), 0.06, 1.6); [50, 57, 62, 66].forEach(m => T(0.3, hz(m), hz(m), 2.5, 0.05 * v, 'sawtooth', { lp: 1500, a: 0.8, wet: 0.7 })); break;
      case 'chill': [88, 89, 94].forEach(m => T(0, hz(m), hz(m) * 0.99, 2, 0.025 * v, 'sine', { a: 0.5, wet: 0.8 })); T(0, 55, 50, 2, 0.2 * v, 'sine', { a: 0.4 }); break;
      case 'reveal': [62, 69, 74, 76, 81].forEach((m, i) => { T(i * 0.25, hz(m), hz(m), 3.5, 0.04 * v, 'sine', { a: 1, wet: 0.9 }); T(i * 0.25, hz(m) * 1.004, hz(m) * 1.004, 3.5, 0.03 * v, 'triangle', { a: 1, wet: 0.9 }); }); break;
      case 'warp': T(0, 120, 900, 0.7, 0.1 * v, 'sine', { wet: 0.6 }); H(0, 0.7, 0.12 * v, 'bandpass', 300, 4000, { a: 0.2, q: 2, wet: 0.6 }); break;
      // the Battle Room
      case 'launch': H(0, 0.5, 0.25 * v, 'bandpass', 400 * r, 2200, { a: 0.03, q: 1.5 }); T(0, 140 * r, 60, 0.2, 0.35 * v); T(0, 300, 700, 0.25, 0.04 * v, 'triangle'); break;
      case 'bump': T(0, 130 * r, 60, 0.15, 0.35 * v); H(0, 0.1, 0.2 * v, 'bandpass', 900, 400); T(0, 420 * r, 410, 0.2, 0.03 * v, 'triangle'); break;
      case 'fire': T(0, 1400 * r, 500, 0.15, 0.07 * v, 'sawtooth', { lp: 3500 }); T(0, 700 * r, 900, 0.12, 0.06 * v, 'sine'); break;
      case 'froze': H(0, 0.4, 0.18 * v, 'highpass', 3500, 8000, { wet: 0.4 }); [0, 2, 4].forEach((k, i) => B(i * 0.04, 79 + step(k + Math.min(5, r)), 0.06, 0.6)); T(0, 260, 90, 0.2, 0.3 * v); break;
      case 'frozeFar': H(0, 0.25, 0.06 * v, 'highpass', 4000, 7000, { wet: 0.5 }); T(0, 1500 * r, 2200, 0.15, 0.02 * v); break;
      case 'struck': T(0, 900 * r, 600, 0.12, 0.08 * v, 'square', { lp: 2000 }); H(0, 0.15, 0.15 * v, 'highpass', 3000); break;
      case 'iced': this.play('freeze', t, v); T(0, 400, 60, 0.8, 0.15 * v, 'sawtooth', { lp: 1200 }); break;
      case 'thawed': T(0, 200, 800, 0.4, 0.08 * v, 'triangle'); H(0, 0.4, 0.1 * v, 'bandpass', 2000, 600); break;
      case 'aimed': T(0, 1200, 1200, 0.06, 0.04 * v, 'square', { lp: 3000 }); T(0.1, 1500, 1500, 0.06, 0.04 * v, 'square', { lp: 3000 }); break;
      case 'shield': T(0, 200 * r, 400 * r, 0.2, 0.1 * v, 'triangle'); H(0, 0.15, 0.12 * v, 'bandpass', 1200, 2500); T(0, 120, 80, 0.1, 0.25 * v); break;
      case 'spin': H(0, 0.6, 0.2 * v, 'bandpass', 600, 3000, { a: 0.1, q: 3 }); T(0, 400, 1200, 0.5, 0.05 * v, 'sine'); break;
      case 'overheat': H(0, 0.9, 0.2 * v, 'highpass', 2500, 1200); T(0, 600, 100, 0.5, 0.1 * v, 'sawtooth', { lp: 1500 }); break;
      case 'order': T(0, 880 * r, 880 * r, 0.07, 0.06 * v, 'square', { lp: 2500 }); T(0.09, 1320 * r, 1320 * r, 0.1, 0.06 * v, 'square', { lp: 2500 }); break;
      // the simulator
      case 'bolt': T(0, 1600 * r, 300, 0.1, 0.035 * v, 'square', { lp: 3000, wet: 0.1 }); break;
      case 'lance': T(0, 1100 * r, 500, 0.07, 0.012 * v, 'triangle', { wet: 0.1 }); break;
      case 'burst': H(0, 0.35, 0.12 * v, 'lowpass', 1800 * r, 120, { wet: 0.2 }); T(0, 120 * r, 40, 0.25, 0.15 * v); break;
      case 'select': T(0, 1000, 1300, 0.06, 0.05 * v, 'sine'); break;
      case 'move': T(0, 600 * r, 900 * r, 0.1, 0.06 * v, 'triangle'); T(0.07, 900 * r, 900 * r, 0.08, 0.04 * v, 'sine'); break;
      case 'ability': [0, 2, 4].forEach((k, i) => T(i * 0.06, hz(69 + step(k)), hz(69 + step(k)), 0.25, 0.06 * v, 'triangle', { wet: 0.4 })); H(0, 0.4, 0.08 * v, 'bandpass', 800, 3000, { a: 0.1 }); break;
      case 'arm': T(0, 200, 600, 0.4, 0.08 * v, 'sawtooth', { lp: 1500, a: 0.05 }); break;
      case 'doctor': T(0, 150, 1500, 0.8, 0.1 * v, 'sawtooth', { lp: 2500, a: 0.1, wet: 0.5 }); T(0, 300, 2400, 0.8, 0.06 * v, 'sine', { a: 0.2 }); break;
      case 'field': T(0, 120, 30, 1.6, 0.7 * v, 'sine', { wet: 0.5 }); H(0, 1.6, 0.35 * v, 'bandpass', 4000, 200, { wet: 0.6 }); [74, 81, 86].forEach(m => T(0, hz(m), hz(m) * 0.97, 1.5, 0.05 * v, 'sine', { wet: 0.8 })); break;
      case 'hop': T(0, 1200 * r, 2400 * r, 0.08, 0.03 * v, 'sine', { wet: 0.4 }); break;
      case 'planet': { const c = TUNE.planetCrackS; H(0, c, 0.4 * v, 'lowpass', 200, 2500, { a: c * 0.8, wet: 0.4 }); T(0, 40, 110, c, 0.4 * v, 'sawtooth', { lp: 600, a: c * 0.7 }); T(c, 80, 20, 4, 0.9 * v, 'sine', { wet: 0.6 }); H(c, 4.5, 0.7 * v, 'lowpass', 5000, 60, { wet: 0.7 }); [50, 57, 62, 69, 74].forEach(m => T(c + 0.2, hz(m), hz(m), 4, 0.05 * v, 'sawtooth', { lp: 1500, a: 1, wet: 0.8 })); break; }
      case 'waveIn': T(0, 330, 330, 0.2, 0.07 * v, 'sawtooth', { lp: 1500 }); T(0.25, 330, 440, 0.3, 0.07 * v, 'sawtooth', { lp: 1500 }); break;
      case 'trap': T(0, 300, 1200, 0.2, 0.08 * v, 'square', { lp: 2500 }); T(0.1, 1200, 600, 0.2, 0.05 * v, 'square', { lp: 2500 }); break;
      // play
      case 'click': T(0, 880, 1100, 0.05, 0.05 * v, 'triangle'); break;
      case 'page': H(0, 0.12, 0.04 * v, 'bandpass', 2500, 1500, { a: 0.03, wet: 0.05 }); break;
      case 'near': T(0, 880, 990, 0.08, 0.025 * v, 'sine'); break;
      case 'visit': B(0, 77, 0.07, 1.2); B(0.1, 84, 0.05, 1.2); break;
      case 'secret': [81, 84, 89].forEach((m, i) => B(i * 0.08, m, 0.06, 1.2)); break;
      case 'deny': T(0, 160, 140, 0.08, 0.06 * v, 'triangle'); break;
      case 'step': H(0, 0.06, 0.06 * v, 'lowpass', 500 * r, 200, { wet: 0.05 }); break;
      case 'go': B(0, 72, 0.07, 0.8); B(0.12, 79, 0.07, 1); break;
      case 'steady': B(0, 72 + step(r), 0.035, 0.6); break;
      case 'out': T(0, 220, 180, 0.15, 0.05 * v, 'triangle'); break;
      case 'warn': T(0, 660, 880, 0.12, 0.05 * v, 'triangle'); T(0.12, 880, 1100, 0.12, 0.04 * v, 'triangle'); break;
      case 'shove': T(0, 140, 50, 0.3, 0.45 * v); H(0, 0.3, 0.2 * v, 'lowpass', 1500, 200); break;
      case 'beat': T(0, 180, 90, 0.12, 0.25 * v); H(0, 0.03, 0.08 * v, 'bandpass', 1800); break;
            case 'note': B(0, 72 + step(r), 0.07, 0.6); T(0, 300, 200, 0.06, 0.12 * v); break;
      case 'miss': T(0, 120, 95, 0.15, 0.1 * v, 'triangle'); break;
      case 'right': [77, 81, 84, 89].forEach((m, i) => B(i * 0.07, m, 0.07, 1)); break;
      case 'wrong': T(0, 180, 150, 0.25, 0.12 * v, 'triangle'); T(0.12, 170, 140, 0.3, 0.1 * v, 'triangle'); break;
      case 'gate': [0, 3, 5].forEach((k, i) => B(i * 0.05, 72 + step(k + Math.min(5, r)), 0.06, 1)); H(0, 0.5, 0.12 * v, 'bandpass', 600, 3000, { a: 0.1 }); break;
      case 'pick': B(0, 77 + step(r), 0.08, 0.9); B(0.07, 84 + step(r), 0.05, 0.9); break;
      case 'hurt': T(0, 140, 60, 0.25, 0.5 * v, 'triangle'); H(0, 0.2, 0.3 * v, 'lowpass', 1200, 200); break;
      case 'dash': H(0, 0.25, 0.14 * v, 'bandpass', 500, 2000, { a: 0.04 }); break;
      case 'strike': T(0, 120, 40, 0.4, 0.35 * v); H(0, 0.3, 0.2 * v, 'bandpass', 2000, 300); break;
      case 'turn': T(0, 500 * r, 700 * r, 0.06, 0.06 * v, 'triangle'); H(0, 0.05, 0.05 * v, 'bandpass', 3000); break;
      case 'won': [65, 72, 77, 81].forEach((m, i) => { B(i * 0.1, m + 12, 0.07, 1.8); T(i * 0.1, hz(m), hz(m), 1.8, 0.04 * v, 'sawtooth', { lp: 1200, a: 0.2, wet: 0.6 }); }); break;
      case 'lost': [60, 56, 53].forEach((m, i) => T(i * 0.25, hz(m), hz(m) * 0.98, 1.2, 0.09 * v, 'sawtooth', { lp: 700, a: 0.1, wet: 0.6 })); break;
      case 'courage': [67, 74, 79, 83].forEach((m, i) => B(i * 0.09, m, 0.07, 1.4)); break;
      case 'aid': B(0, 91, 0.03, 0.5); break;
      case 'bird': for (let i = 0; i < 3; i++) T(i * 0.13, 2800 * r, 3600 * r, 0.08, 0.02 * v, 'sine', { wet: 0.5 }); break;
      case 'cricket': for (let i = 0; i < 4; i++) T(i * 0.05, 4300 * r, 4300 * r, 0.03, 0.008 * v, 'sine', { wet: 0.3 }); break;
      case 'blip': for (let i = 0; i < 4; i++) T(i * 0.08, hz(72 + step((i * 3 + Math.round(r * 10)) % 9)), hz(72 + step((i * 3 + Math.round(r * 10)) % 9)), 0.06, 0.012 * v, 'square', { lp: 2000, wet: 0.5 }); break;
      case 'drip': T(0, 900 * r, 1600 * r, 0.08, 0.03 * v, 'sine', { wet: 0.9 }); break;
      case 'clank': H(0, 0.05, 0.05 * v, 'bandpass', 1400 * r, 900, { wet: 0.15 }); T(0, 180 * r, 120, 0.06, 0.05 * v, 'triangle', { wet: 0.1 }); break;
      case 'crackle': H(0, 0.02, 0.08 * v, 'highpass', 1500 * r, 1500, { wet: 0.1 }); break;
    }
  }
}

// Which effects a simulation event makes: [name, volume, pitch].
export function cuesFor(g, e) {
  const r = 0.92 + Math.random() * 0.16, G = g.game, one = (n, v = 1, p = 1) => [[n, v, p]], battle = G?.kind === 'battle';
  if (!G && ['beat', 'note', 'pick', 'gate', 'turn'].includes(e.type)) return [];
  switch (e.type) {
    case 'sfx': return one(e.n === 'deny' ? 'denied' : e.n);
    case 'finale': return one('reveal');
    case 'fx': return ({ chill: one('chill'), jolt: one('thud', 0.7), smash: g.L.smashOnSound ? [] : one('smash'), transform: one('transform'), reveal: one('reveal') })[e.n] || [];
    case 'near': return e.sp ? one('near') : [];
    case 'visited': return one(e.sp.kind === 'see' ? 'secret' : 'visit');
    case 'deny': return one('deny');
    case 'chose': return one('click');
    case 'gameStart': return e.def.engine === 'fleet' ? one('warp') : [];
    case 'go': return one('go');
    case 'steady': return one('steady', e.perfect ? 1.3 : 0.7, e.streak % 8);
    case 'out': return one('out');
    case 'warn': return one('warn');
    case 'shove': return one('shove');
    case 'beat': return one('beat', e.lead ? 0.7 : 1);
    case 'note': return G?.cfg.fight ? [['hit', e.perfect ? 0.9 : 0.6, r], ['note', 0.5, e.streak % 8]] : one('note', e.perfect ? 1.2 : 0.8, e.streak % 8);
    case 'miss': return G?.cfg.fight ? one('hurt', 0.6) : one('miss');
    case 'missgate': return one('miss');
    case 'right': case 'folded': case 'captured': return one('right');
    case 'wrong': return one('wrong');
    case 'gate': case 'ring': return one('gate', 1, e.streak);
    case 'pick': return one('pick', 1, e.streak % 6);
    case 'hurt': return one(battle ? 'iced' : 'hurt');
    case 'dash': return one('dash');
    case 'strike': return one('strike', 0.7);
    case 'turn': return one('turn', 1, e.more ? 1.5 : r);
    case 'launch': return one('launch', e.surf ? 1.2 : 1, r);
    case 'bump': return one('bump', Math.min(1, e.v / 15), r);
    case 'fire': return one('fire', 1, r);
    case 'froze': return e.mine ? one('froze', 1, e.streak % 6) : one('frozeFar', 1, r);
    case 'struck': return one('struck', 1, r);
    case 'thawed': return one('thawed');
    case 'foeThaw': return one('thawed', 0.5);
    case 'aimed': return one('aimed');
    case 'shield': return one('shield', 1, e.on ? 1 : 0.7);
    case 'spin': return one('spin');
    case 'overheat': return one('overheat');
    case 'order': return battle ? one('order', 1, 1 + e.i * 0.12) : one('move', 1, e.attack ? 0.8 : 1);
    case 'rush': return one('waveIn');
    case 'zap': return one('bolt', e.foe ? 0.7 : 1, e.foe ? 0.6 : r);
    case 'lance': return Math.random() < 0.15 ? one('lance', 1, r) : [];
    case 'boom': return e.how === 'still' ? [] : G?.mode === 'pilot' ? one('burst', 2, r) : one('burst', 0.6, r);
    case 'select': return one('select');
    case 'ability': return one('ability');
    case 'arm': return e.on ? one('arm') : one('click');
    case 'doctor': return one('doctor');
    case 'field': return one('field');
    case 'hop': return one('hop', 1, 0.7 + Math.random() * 0.8);
    case 'planetburst': return one('planet');
    case 'wave': return e.quiet ? one('arm') : one('waveIn');
    case 'stage': return one('ability', 0.8);
    case 'trap': return one('trap');
    case 'mine': return one('aimed');
    case 'blast': return one('boom', 0.6);
    case 'wiped': case 'collapse': return one('wrong');
    case 'found': return one('transform', 0.7);
    case 'won': return e.def.cfg.m === 'final' ? [] : G?.result && !G.result.won ? one('lost') : one('won');
    case 'lost': return one('lost');
    case 'courage': return one('courage');
    case 'aid': return one('aid');
  }
  return [];
}

// wind level, wind colour, rain, hum, hum pitch, incidental sound
const AMB = {
  room: [0.015, 300, 0, 0, 50], woods: [0.05, 500, 0, 0, 50, 'bird'], fire: [0.02, 300, 0, 0, 50, 'crackle'], night: [0.04, 350, 0, 0, 50, 'cricket'],
  meadow: [0.04, 600, 0, 0, 50, 'bird'], flight: [0.16, 700, 0, 0, 50], wind: [0.12, 450, 0, 0, 50],
  cosmos: [0.03, 200, 0, 0.04, 49], hum: [0.03, 220, 0, 0.035, 60], arcade: [0.02, 300, 0, 0.03, 55, 'blip'], battle: [0.05, 260, 0, 0.04, 45], hive: [0.05, 180, 0, 0.04, 41, 'drip'],
};
const GAP = { lance: 0.12, burst: 0.09, hop: 0.06, frozeFar: 0.25, aimed: 0.8, struck: 0.2, bolt: 0.08, bump: 0.3 };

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
    // the steady tone of a held beam
    this.beam = c.createOscillator(); this.beam.type = 'sawtooth'; this.beam.frequency.value = 220; const bf = c.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 1400; bf.Q.value = 1.5; this.beamG = c.createGain(); this.beamG.gain.value = 0; this.beam.connect(bf).connect(this.beamG).connect(this.sfx); this.beam.start();
    this.apply(); if (this.want) this.score(this.want);
    if (this.pending && performance.now() - this.pending.t < 4000) this.say(this.pending.l);
    this.pending = null;
  }
  apply() {
    this.session.mute(this.prefs.muted);
    if (!this.c) return;
    const t = this.c.currentTime;
    this.music.gain.setTargetAtTime(this.prefs.music * 0.7 * (this.duck ? 0.4 : 1) * (this.hush ? 0.5 : 1), t, this.duck ? 0.15 : 0.6);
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
  async score(n) {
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
    const t = this.c.currentTime; if (t - (this.last[name] || -1) < (GAP[name] || 0.04)) return; this.last[name] = t;
    try { this.syn.play(name, t, v, r); } catch { /* a sound must never stop play */ }
  }
  update(g, evs, dt) {
    for (const e of evs) {
      if (e.type === 'line' || e.type === 'ask') this.say(e.line);
      else if (e.type === 'cue') this.say(e.line);
      else if (e.type === 'talkEnd' || e.type === 'skipped' || e.type === 'hush' || e.type === 'choice') this.say(null);
      else if (e.type === 'music') this.score(e.n);
    }
    if (!this.c) return;
    const t = this.c.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.4);
    const duck = this.voices.speaking, hush = g?.game?.kind === 'rhythm';
    if (duck !== this.duck || hush !== this.hush) { this.duck = duck; this.hush = hush; this.apply(); }
    if (!g) { this.ambT = -1; this.beamOn = false; this.beamG.gain.setTargetAtTime(0, t, 0.03); set(this.wind.g.gain, 0); set(this.rain.g.gain, 0); set(this.humG.gain, 0); return; }
    for (const e of evs) for (const [n, v, r] of cuesFor(g, e)) this.play(n, v, r);
    const G = g.game, [w, f, rain, hum, hf, inc] = AMB[G?.kind === 'fleet' && g.L.stage ? 'arcade' : g.L.amb] || AMB.room, fly = G?.kind === 'fly';
    const beam = G?.kind === 'battle' && G.firing && g.phase === 'play';
    if (beam !== this.beamOn) { this.beamOn = beam; this.beamG.gain.setTargetAtTime(beam ? 0.05 : 0, t, 0.03); }
    if (beam) this.beam.frequency.setTargetAtTime(220 + (G.lock ? G.lock.hp * 220 : 0), t, 0.05);
    if (t - (this.ambT ?? -1) > 0.1 || t < this.ambT) { // a few updates a second keep Safari's audio thread light
    this.ambT = t;
    set(this.wind.g.gain, w * (fly && G.boosting ? 1.6 : 1) * (0.8 + 0.2 * Math.sin(t * 0.4))); set(this.wind.fl.frequency, f * (0.85 + 0.25 * Math.sin(t * 0.23)));
    set(this.rain.g.gain, rain); set(this.humG.gain, hum); set(this.hum.frequency, hf); }
    if (inc && (this.incT -= dt) <= 0) {
      this.incT = { crackle: 0.05 + Math.random() * 0.4, blip: 2 + Math.random() * 4, drip: 2 + Math.random() * 5, cricket: 0.8 + Math.random() * 2, bird: 2 + Math.random() * 5 }[inc];
      if (!(inc === 'blip' && G)) this.play(inc, 0.5 + Math.random() * 0.5, 0.8 + Math.random() * 0.4);
    }
    if (g.p.speed > 1.2 && !g.talk && !g.o.vision && (!G || G.kind === 'arena')) { this.stepT -= dt * g.p.speed; if (this.stepT <= 0) { this.stepT = 1.5; const s = g.L.surface; if (s === 'metal') this.play('clank', 1, 0.85 + Math.random() * 0.3); else this.play('step', s === 'soft' ? 0.4 : 1, (s === 'stone' ? 2.2 : s === 'wood' ? 1.5 : 0.9) * (0.85 + Math.random() * 0.3)); } }
  }
}
