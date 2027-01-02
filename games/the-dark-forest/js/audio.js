// Voices, score, ambience and synthesized effects.
import { audioSession } from '../../audio-session.js';
import { TRACKS } from './tracks.js';
import { Voices, duration } from './voice.js';
import { T } from './tuning.js';
import { onRadio as radio } from './cast.js';

const REV = '635e438b'; // content hash, written by tests/the-dark-forest/stamp.mjs
const url = n => new URL(`../assets/audio/${n}.mp3?v=${REV}`, import.meta.url).href;
const hz = m => 440 * 2 ** ((m - 69) / 12);

// Builds the effect graph on any context, live or offline.
export class Synth {
  constructor(c, out) {
    this.c = c; this.out = out;
    const n = c.sampleRate * 2; this.noise = c.createBuffer(1, n, c.sampleRate);
    const d = this.noise.getChannelData(0); let s = 7; for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823 - 1; }
    this.verb = c.createConvolver(); const len = Math.floor(c.sampleRate * 2.6), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { s = (s * 16807) % 2147483647; lp += ((s / 1073741823 - 1) - lp) * 0.35; a[i] = lp * (1 - i / len) ** 3; } }
    this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.5; this.verb.connect(vg).connect(out);
  }
  env(t, a, dur, g, dest, wet = 0.2) {
    const e = this.c.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(Math.max(0.0002, g), t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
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
    s.connect(f).connect(this.env(t, o.a || 0.005, dur, g, o.dest, o.wet ?? 0.2)); s.start(t, (t * 7.31) % 1.5); s.stop(t + (o.a || 0.005) + dur + 0.05);
  }
  bell(t, m, g = 0.1, dur = 1.4) { const f = hz(m); this.tone(t, f, f, dur, g, 'sine', { wet: 0.5 }); this.tone(t, f * 2.01, f * 2.01, dur * 0.5, g * 0.3, 'sine', { wet: 0.5 }); this.tone(t, f * 3.98, f * 3.98, dur * 0.2, g * 0.12, 'sine', { wet: 0.5 }); }
  swell(t, notes, dur, g) { for (const m of notes) for (const d of [0.997, 1.003]) this.tone(t, hz(m) * d, hz(m) * d, dur, g / notes.length, 'sawtooth', { lp: 1100, a: dur * 0.4, wet: 0.7 }); }

  play(name, t = this.c.currentTime, v = 1, r = 1) {
    const O = (dt, ...a) => this.tone(t + dt, ...a), H = (dt, ...a) => this.hiss(t + dt, ...a), B = (dt, m, g, d) => this.bell(t + dt, m, g * v, d);
    switch (name) {
      case 'click': O(0, 900, 1200, 0.05, 0.05 * v, 'sine', { wet: 0 }); break;
      case 'tick': O(0, 1400 * r, 1400 * r, 0.03, 0.04 * v, 'sine', { wet: 0 }); break;
      case 'step': H(0, 0.07, 0.09 * v, 'lowpass', 700 * r, 250, { wet: 0.03 }); O(0, 110 * r, 70, 0.05, 0.06 * v, 'sine', { wet: 0 }); break;
      case 'soft': H(0, 0.12, 0.08 * v, 'bandpass', 500 * r, 300, { a: 0.02, wet: 0 }); break;
      case 'ice': H(0, 0.09, 0.07 * v, 'highpass', 3000 * r, 2000, { wet: 0.05 }); O(0, 2400 * r, 1800, 0.04, 0.02 * v); break;
      case 'rung': O(0, 520 * r, 510 * r, 0.12, 0.04 * v, 'triangle', { wet: 0.05 }); O(0, 1310 * r, 1300, 0.08, 0.015 * v, 'sine', { wet: 0 }); break;
      case 'jump': H(0, 0.2, 0.06 * v, 'bandpass', 400, 900, { a: 0.04, wet: 0 }); break;
      case 'land': O(0, 120, 50, 0.18, 0.25 * v, 'sine', { wet: 0.05 }); H(0, 0.15, 0.15 * v, 'lowpass', 900, 200, { wet: 0.05 }); break;
      case 'jet': H(0, 0.35, 0.07 * v, 'bandpass', 2500, 1800, { a: 0.02, q: 0.8, wet: 0.05 }); break;
      case 'task': B(0, 76, 0.07, 1.2); B(0.09, 83, 0.06, 1.4); break;
      case 'find': [79, 83, 86, 91].forEach((m, i) => B(i * 0.07, m, 0.05, 1.2)); break;
      case 'gate': [74, 81, 86].forEach((m, i) => B(i * 0.05, m + Math.round(r), 0.06, 1)); H(0, 0.5, 0.08 * v, 'bandpass', 600, 3000, { a: 0.1 }); break;
      case 'right': [72, 76, 79, 84].forEach((m, i) => B(i * 0.08, m, 0.06, 1.3)); break;
      case 'wrong': O(0, 220, 200, 0.22, 0.1 * v, 'triangle'); O(0.13, 196, 180, 0.3, 0.08 * v, 'triangle'); break;
      case 'deny': O(0, 150, 130, 0.12, 0.1 * v, 'square', { lp: 600 }); break;
      case 'scan': O(0, 600, 1200, 0.5, 0.035 * v, 'sine', { a: 0.1 }); O(0, 1200, 1200, 0.05, 0.04 * v); break;
      case 'lock': O(0, 1320, 1320, 0.07, 0.05 * v, 'triangle'); O(0.09, 1760, 1760, 0.1, 0.05 * v, 'triangle'); break;
      case 'zoom': O(0, 300 * r, 500 * r, 0.2, 0.04 * v, 'sawtooth', { lp: 1200 }); break;
      case 'ratchet': H(0, 0.03, 0.12 * v, 'bandpass', 2200 * r, 1800, { q: 4, wet: 0.05 }); O(0, 240 * r, 180, 0.05, 0.08 * v, 'square', { lp: 900, wet: 0 }); break;
      case 'work': for (let i = 0; i < 5; i++) this.play('ratchet', t + i * 0.22, 0.6 * v, 0.8 + i * 0.07); break;
      case 'flare': O(0, 200, 900, 0.5, 0.08 * v, 'sine'); H(0, 0.6, 0.12 * v, 'bandpass', 800, 3000, { a: 0.05 }); H(0.4, 2.5, 0.06 * v, 'highpass', 3000, 2000, { a: 0.1 }); break;
      case 'throw': H(0, 0.4, 0.14 * v, 'bandpass', 400, 1600, { a: 0.1 }); break;
      case 'warn': O(0, 880, 880, 0.1, 0.05 * v, 'triangle'); O(0.14, 880, 880, 0.1, 0.05 * v, 'triangle'); break;
      case 'stumble': O(0, 140, 55, 0.25, 0.4 * v); H(0, 0.3, 0.2 * v, 'lowpass', 1500, 200); break;
      case 'winded': for (let i = 0; i < 3; i++) H(i * 0.45, 0.3, 0.08 * v, 'bandpass', 900, 600, { a: 0.1, wet: 0 }); break;
      case 'gust': H(0, 2.2, 0.25 * v, 'bandpass', 250, 900, { a: 0.6, q: 1.2 }); break;
      case 'burn': H(0, 2.5, 0.25 * v, 'lowpass', 300, 900, { a: 0.3 }); O(0, 45, 60, 2.5, 0.25 * v, 'sawtooth', { lp: 200, a: 0.3 }); break;
      case 'aid': [69, 76, 81].forEach((m, i) => B(i * 0.1, m, 0.07, 1.5)); H(0, 0.8, 0.06 * v, 'bandpass', 1000, 4000, { a: 0.2 }); break;
      case 'call': [0, 0.25, 0.5].forEach(d => O(d, 988, 1319, 0.15, 0.06 * v, 'sine')); break;
      case 'done': [62, 69, 74, 78].forEach((m, i) => B(i * 0.12, m + 12, 0.05, 2)); this.swell(t, [50, 57, 62, 66], 2.4, 0.12 * v); break;
      case 'clear': B(0, 81, 0.05, 1.5); B(0.12, 86, 0.05, 1.8); break;
      case 'fail': [57, 53, 50].forEach((m, i) => O(i * 0.3, hz(m), hz(m) * 0.98, 1.4, 0.08 * v, 'sawtooth', { lp: 700, a: 0.1, wet: 0.6 })); O(0, 80, 30, 1.2, 0.35 * v); break;
      // story effects
      case 'boom': O(0, 90 * r, 26, 1.8, 0.7 * v, 'sine', { wet: 0.5 }); H(0, 2.4, 0.5 * v, 'lowpass', 2000, 60, { wet: 0.6 }); H(0, 0.25, 0.25 * v, 'highpass', 1200); break;
      case 'thud': O(0, 100 * r, 35, 0.5, 0.6 * v); H(0, 0.5, 0.35 * v, 'lowpass', 900, 100); break;
      case 'knock': O(0, 180 * r, 120, 0.12, 0.4 * v, 'sine', { wet: 0.1 }); H(0, 0.04, 0.2 * v, 'bandpass', 900, 600); O(0.3, 170 * r, 120, 0.12, 0.3 * v, 'sine', { wet: 0.1 }); break;
      case 'alert': for (let i = 0; i < 3; i++) { O(i * 0.4, 740, 740, 0.16, 0.06 * v, 'square', { lp: 2000 }); O(i * 0.4 + 0.18, 554, 554, 0.16, 0.06 * v, 'square', { lp: 2000 }); } break;
      case 'reveal': this.swell(t, [38, 45, 50, 57, 64], 4, 0.3 * v); O(0, 60, 30, 3, 0.4 * v, 'sine', { a: 0.05, wet: 0.6 }); break;
      case 'dawn': this.swell(t, [50, 57, 62, 66, 69, 76], 5, 0.35 * v); H(0, 3, 0.1 * v, 'bandpass', 500, 6000, { a: 1.2, wet: 0.7 }); [86, 90, 93, 98].forEach((m, i) => B(0.6 + i * 0.25, m, 0.04, 3)); break;
      case 'shimmer': [84, 88, 91, 95, 98].forEach((m, i) => B(i * 0.15, m, 0.035, 2.5)); this.swell(t, [64, 71, 76], 3, 0.12 * v); break;
      case 'eerie': [0, 1, 6].forEach(k => O(0, hz(40 + k), hz(39.5 + k), 3.5, 0.08 * v, 'sawtooth', { lp: 600, a: 1, wet: 0.8 })); O(0.3, 1870, 1760, 3, 0.02 * v, 'sine', { a: 1, wet: 0.9 }); break;
      case 'metal': O(0, 140, 110, 0.8, 0.12 * v, 'sawtooth', { lp: 700, a: 0.1 }); H(0, 0.8, 0.1 * v, 'bandpass', 600, 400, { q: 3, a: 0.1 }); this.play('thud', t + 0.8, 0.5 * v, 1.3); break;
      case 'hatch': this.play('metal', t, v); H(0.3, 2.2, 0.18 * v, 'highpass', 5000, 1500, { a: 0.1, wet: 0.4 }); break;
      case 'clink': [1, 2.4, 3.9].forEach((k, i) => O(0, 1100 * k * r, 1090 * k * r, 0.4 - i * 0.1, 0.06 * v)); break;
      case 'snip': H(0, 0.04, 0.3 * v, 'highpass', 4000); O(0, 3000, 2500, 0.08, 0.06 * v, 'square', { lp: 5000 }); H(0.05, 0.3, 0.1 * v, 'highpass', 6000); break;
      case 'glass': for (let i = 0; i < 8; i++) O(i * 0.03 + (i % 3) * 0.02, 2500 + ((i * 977) % 3000), 2400, 0.15, 0.04 * v); H(0, 0.2, 0.15 * v, 'highpass', 3500); break;
      case 'crack': H(0, 0.3, 0.6 * v, 'highpass', 800, 300); O(0, 70, 28, 2.5, 0.6 * v, 'sine', { wet: 0.6 }); H(0.1, 4, 0.5 * v, 'lowpass', 1500, 80, { wet: 0.7 }); for (let i = 0; i < 5; i++) this.play('glass', t + 0.4 + i * 0.45, 0.8 * v); break;
      case 'rumble': H(0, 3.5, 0.5 * v, 'lowpass', 220, 60, { a: 0.6, wet: 0.5 }); O(0, 42, 32, 3, 0.4 * v, 'sine', { a: 0.5 }); break;
      case 'thunder': H(0, 0.25, 0.5 * v, 'highpass', 1200, 400); H(0.02, 3, 0.7 * v, 'lowpass', 1400, 60, { wet: 0.7 }); O(0, 70, 28, 2, 0.5 * v); break;
      case 'crackle': for (let i = 0; i < 14; i++) H(i * 0.11 + (i % 4) * 0.03, 0.05, 0.12 * v, 'highpass', 2500 + (i % 5) * 600); O(0, 100, 100, 1.6, 0.05 * v, 'sawtooth', { lp: 1500, a: 0.3 }); break;
      case 'zap': H(0, 0.5, 0.35 * v, 'bandpass', 3500, 500, { q: 0.7 }); O(0, 120, 60, 0.5, 0.2 * v, 'sawtooth', { lp: 2500 }); O(0, 90, 35, 0.5, 0.4 * v); break;
      case 'laser': O(0, 220, 230, 0.45, 0.06 * v, 'sawtooth', { lp: 2500, a: 0.03 }); O(0, 1320, 1300, 0.45, 0.02 * v, 'sine', { a: 0.03 }); H(0, 0.45, 0.08 * v, 'highpass', 4000, 3000, { a: 0.03 }); break;
      case 'gun': O(0, 900 * r, 140, 0.09, 0.07 * v, 'square', { lp: 2500, wet: 0.05 }); H(0, 0.06, 0.08 * v, 'bandpass', 2000, 800, { wet: 0.05 }); break;
      case 'blast': O(0, 110 * r, 30, 0.9, 0.45 * v, 'sine', { wet: 0.3 }); H(0, 1.1, 0.35 * v, 'lowpass', 2500, 80, { wet: 0.4 }); break;
      case 'rail': O(0, 3000, 80, 0.6, 0.15 * v, 'sawtooth', { lp: 5000 }); O(0, 120, 30, 0.8, 0.6 * v); H(0, 0.8, 0.4 * v, 'highpass', 3000, 300, { wet: 0.5 }); break;
      case 'salvo': for (let i = 0; i < 8; i++) { H(i * 0.05, 0.5, 0.12 * v, 'bandpass', 500, 3000, { a: 0.05 }); O(i * 0.05, 200, 600, 0.2, 0.05 * v, 'sawtooth', { lp: 1500 }); } break;
      case 'dragon': H(0, 1.2, 0.5 * v, 'bandpass', 4000, 150, { a: 0.05, q: 0.8, wet: 0.6 }); O(0, 2400, 60, 0.8, 0.12 * v, 'sawtooth', { lp: 4000, wet: 0.5 }); O(0, 80, 25, 1.5, 0.6 * v); break;
      case 'incoming': for (let i = 0; i < 4; i++) O(i * 0.3, 1200, 1200, 0.12, 0.05 * v, 'square', { lp: 3000 }); O(0, 200, 900, 1.4, 0.06 * v, 'sawtooth', { lp: 1500, a: 0.5 }); break;
      case 'swerve': O(0, 3000, 400, 0.25, 0.08 * v, 'sine', { wet: 0.6 }); H(0, 0.3, 0.2 * v, 'bandpass', 5000, 800, { wet: 0.5 }); break;
      case 'clang': [1, 2.76, 5.4, 8.9].forEach((k, i) => O(0, 520 * k, 520 * k, 3 - i * 0.6, 0.08 * v / (i + 1), 'sine', { wet: 0.7 })); break;
      case 'heart': O(0, 70, 40, 0.15, 0.5 * v, 'sine', { wet: 0 }); O(0.18, 60, 38, 0.15, 0.35 * v, 'sine', { wet: 0 }); break;
      case 'beat': O(0, 160 * r, 80, 0.15, 0.25 * v, 'sine', { wet: 0.1 }); break;
      case 'hit': O(0, hz(62) * r, hz(62) * r, 0.3, 0.1 * v, 'triangle'); H(0, 0.08, 0.15 * v, 'bandpass', 1500); break;
      case 'charge': O(0, 80, 600, 2.2, 0.06 * v, 'sawtooth', { lp: 1500, a: 1.5 }); break;
      case 'release': this.play('blast', t, 0.8 * v, 0.8); H(0, 1.5, 0.2 * v, 'bandpass', 300, 3000, { a: 0.1, wet: 0.5 }); break;
      case 'static': for (let i = 0; i < 10; i++) H(i * 0.12, 0.1, 0.15 * v, 'bandpass', 800 + (i * 733) % 3000, 1500, { q: 2 }); O(0, 60, 55, 1.5, 0.1 * v, 'square', { lp: 800 }); break;
      case 'shot': H(0, 0.4, 0.7 * v, 'lowpass', 5000, 200, { wet: 0.7 }); O(0, 150, 40, 0.3, 0.6 * v); break;
      case 'phone': for (let i = 0; i < 2; i++) { O(i * 0.5, 440, 440, 0.35, 0.04 * v, 'sine', { wet: 0 }); O(i * 0.5, 480, 480, 0.35, 0.04 * v, 'sine', { wet: 0 }); } break;
      case 'fire': H(0, 1, 0.2 * v, 'lowpass', 200, 1200, { a: 0.3 }); for (let i = 0; i < 12; i++) H(0.3 + i * 0.13 + (i % 3) * 0.04, 0.03, 0.1 * v, 'highpass', 2000 + (i % 5) * 500); break;
      case 'firework': O(0, 100 * r, 40, 0.6, 0.3 * v, 'sine', { wet: 0.6 }); H(0, 0.8, 0.2 * v, 'lowpass', 1500, 100, { wet: 0.6 }); for (let i = 0; i < 8; i++) H(0.4 + i * 0.07, 0.03, 0.06 * v, 'highpass', 3000); break;
      case 'crash': this.play('thud', t, v); H(0, 1.2, 0.4 * v, 'bandpass', 1200, 200); for (let i = 0; i < 6; i++) this.play('ratchet', t + i * 0.09, 1.5 * v, 0.5 + i * 0.2); break;
      case 'splash': H(0, 1.2, 0.4 * v, 'lowpass', 4000, 300, { a: 0.02 }); O(0, 160, 50, 0.3, 0.4 * v); for (let i = 0; i < 8; i++) O(0.4 + i * 0.13, 400 + (i * 137) % 500, 900 + (i * 91) % 400, 0.06, 0.05 * v); break;
      case 'motor': O(0, 60, 140, 1.2, 0.12 * v, 'sawtooth', { lp: 600, a: 0.2 }); break;
      case 'whoosh': H(0, 1.5, 0.15 * v, 'bandpass', 300, 2000, { a: 0.6, wet: 0.5 }); break;
      case 'boost': H(0, 1, 0.2 * v, 'bandpass', 300, 1800, { a: 0.15 }); O(0, 60, 120, 0.8, 0.15 * v, 'sawtooth', { lp: 500, a: 0.1 }); break;
      case 'drive': O(0, 30, 55, 5, 0.5 * v, 'sine', { a: 1.5 }); this.swell(t, [38, 45, 50, 57], 5, 0.3 * v); H(0, 5, 0.2 * v, 'lowpass', 100, 600, { a: 2, wet: 0.6 }); break;
      case 'radio': O(0, 2525, 2525, 0.12, 0.02 * v, 'sine', { wet: 0 }); H(0, 0.12, 0.03 * v, 'bandpass', 2000, 2000, { wet: 0 }); break;
    }
  }
}

export const FX = {
  tremor: 'rumble', call: 'phone', chaos: 'eerie', crash: 'crash', fan: 'motor', fire: 'fire', jolt: 'thud', shot: 'shot', paper: 'blast', boom: 'boom', sunrise: 'dawn', reveal: 'reveal',
  launch: 'burn', orbit: 'shimmer', crack: 'crack', gasp: 'winded', beam: 'laser', pulse: 'drive', sunset: 'eerie', cascade: 'shimmer', glitch: 'static', seal: 'shimmer', quake: 'boom',
  spiral: 'drive', stab: 'snip', dissolve: 'shimmer', alert: 'alert', flood: 'splash', ignite: 'drive', grip: 'metal', clang: 'clang', jam: 'static', vaporize: 'boom', swerve: 'swerve',
  pierce: 'dragon', glare: 'zap', rail: 'rail', collide: 'crash', rescue: 'aid', salute: 'dawn', alarm: 'alert', laser: 'rail', meteor: 'whoosh', ember: 'fire', strike: 'thunder',
  dawn: 'dawn', dig: 'thud', heartbeat: 'heart', sophons: 'reveal', sophon: 'shimmer', dusk: 'shimmer',
};
const LOUD = new Set(['boom', 'thunder', 'crack', 'crash', 'drive', 'rumble', 'dragon', 'shot']);

// Which effects a simulation event makes: [name, volume, pitch].
export function cuesFor(g, e) {
  const r = 0.92 + Math.random() * 0.16, p = g.m.p;
  const near = (d = 1500) => Math.max(0.15, 1 - Math.hypot(e.x - p.x, e.y - p.y, e.z - p.z) / d);
  switch (e.type) {
    case 'fx': { const n = !e.again && !(e.fx === 'strike' && g.mode === 'forest') && FX[e.fx]; return !n ? [] : e.fx === 'pierce' || e.fx === 'quake' ? [[n, 0.8, 1], [e.fx === 'quake' ? 'rumble' : 'boom', 0.8, 1]] : [[n, LOUD.has(n) ? 0.8 : 1, 1]]; }
    case 'step': return [[e.surf === 'metal' ? 'rung' : e.surf === 'ice' ? 'ice' : e.surf === 'grass' || e.surf === 'sand' || e.surf === 'snow' ? 'soft' : 'step', e.k, r]];
    case 'dodge': case 'roll': return [['throw', 1, r]];
    case 'jet': return [['jet', 1, r]];
    case 'work': return [[g.mode === 'rig' ? 'scan' : g.mode === 'crawl' || g.mode === 'forest' ? 'soft' : 'work', 1, r]];
    case 'task': return [[e.t.opt ? 'find' : 'task', 1, 1]];
    case 'gate': return [['gate', 0.8, [0, 2, 3, 5, 7][Math.max(0, (e.n || 1) - 1) % 5]]];
    case 'shoot': return [['gun', 0.8, r]];
    case 'boom': return [[e.big ? 'boom' : 'blast', (e.big ? 0.8 : 0.7) * near(), r]];
    case 'laser': return [['laser', 1, r]];
    case 'rail': case 'salvo': case 'dragon': case 'incoming': case 'boost': case 'charge': case 'release': return [[e.type, 1, 1]];
    case 'swerve': return [['swerve', 0.5, r]];
    case 'clang': return [['clang', 0.8, r]];
    case 'alarm': return [['warn', 1, 1]];
    case 'strike': return [[e.kind === 'robot' ? 'snip' : e.kind === 'pit' ? 'zap' : 'crash', 0.8, 1]];
    case 'smite': return [['thunder', 0.8, 1]];
    case 'camp': return [['fire', 0.8, 1]];
    case 'quake': return [['rumble', 0.8, 1]];
    case 'evaded': return [['clear', 0.6, 1]];
    case 'rescued': return [['aid', 1, 1]];
    case 'order': return [['lock', 0.8, 1]];
    case 'burn': return [['boost', 1, 1]];
    case 'beat': return [[g.o.look === 'cradle' ? 'heart' : 'beat', 0.8, 1]];
    case 'hit': return [['hit', 1, 1 + (e.n || 0) * 0.06]];
    case 'right': case 'wrong': case 'deny': case 'scan': case 'lock': case 'stumble': case 'aid': case 'tick': case 'fail': return [[e.type, 1, 1]];
    case 'warn': return [['warn', 0.6, 1]];
    case 'wrap': return g.mode === 'talk' ? [] : [['clear', 1, 1]];
  }
  return [];
}

// The music under each beat.
const SCORE = { 1: 'dusk', 2: 'deep', 3: 'fleet', 4: 'dusk', 5: 'scheme', 6: 'dusk', 7: 'scheme', 8: 'scheme', 9: 'eden', 10: 'eden', 11: 'scheme', 12: 'farewell', 13: 'deep', 14: 'deep',
  15: 'scheme', 16: 'wonder', 17: 'peril', 18: 'wonder', 19: 'peril', 20: 'fleet', 21: 'peril', 22: 'fleet', 23: 'deep', 24: 'battle', 25: 'battle', 26: 'fleet', 27: 'deep', 28: 'peril',
  29: 'deep', 30: 'dusk', 31: 'peril', 32: 'farewell' };
export function scoreFor(b) {
  const n = b.ch.n, k = b.o.kind;
  if (b.ci < 0) return 'battle';
  if (k === 'aftermath') return 'farewell';
  if (n === 31 && b.bi >= 3) return 'dawn';
  if (n === 27 && b.bi >= 2) return b.mode === 'fly' ? 'battle' : 'peril';
  if (b.set === 'eden' || b.set === 'villa' && n < 12) return n === 11 ? 'dusk' : n === 13 ? 'deep' : 'eden';
  if (b.set === 'basement' || b.set === 'wasteland') return 'scheme';
  if (b.mode === 'fly' && n < 20) return 'fleet';
  if (b.set === 'stars' || b.set === 'launch' || b.set === 'elevator') return n === 14 ? 'deep' : 'wonder';
  if (n === 20 && b.bi >= 3) return 'dusk';
  if (n === 26 && b.bi >= 2) return 'dusk';
  if (n === 7 && b.bi === 6) return 'eden';
  return SCORE[n] || 'theme';
}
export const onRadio = (g, l) => radio(g.beat, l);

// air gain, air cutoff, hiss gain, hiss cutoff, hum gain, hum pitch
const AMB = {
  dusk: [0.03, 400, 0.006, 4000], sea: [0.09, 600, 0.01, 1500], yard: [0.04, 300, 0.01, 2500, 0.02, 50], town: [0.05, 350, 0.005, 1200], room: [0.012, 300], cellar: [0.02, 200, 0, 0, 0.01, 50],
  wind: [0.07, 450, 0.012, 900], hum: [0.025, 300, 0, 0, 0.025, 60], road: [0.04, 400], jet: [0.08, 500, 0.01, 2000, 0.03, 80], hall: [0.03, 500, 0.008, 800], night: [0.025, 350, 0.01, 4500],
  meadow: [0.03, 500, 0.006, 3500], rain: [0.06, 900, 0.04, 3000], rainin: [0.03, 500, 0.012, 2000], city: [0.04, 500, 0.008, 1500, 0.012, 110], riot: [0.09, 700, 0.02, 1200],
  fest: [0.05, 700, 0.012, 1300], space: [0.02, 160], battle: [0.06, 200, 0, 0, 0.02, 41], mind: [0.01, 300, 0.008, 5000, 0.015, 110],
};

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.bufs = {}; this.want = null; this.cur = null; this.last = {}; this.voices = new Voices(); this.line = null; this.tok = 0; this.spoken = 0;
  }
  start() { this.session = audioSession({ muted: this.prefs.muted, gain: 0.95, connect: (c, o) => this.connect(c, o) }); return this; }
  connect(c, out) {
    this.c = c;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 3; comp.connect(out);
    const G = (to, v = 1) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    this.bed = G(comp); this.music = G(this.bed); this.sfx = G(this.bed); this.amb = G(this.sfx); this.vox = G(comp);
    this.syn = new Synth(c, this.sfx);
    // radio colouring
    const hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), pk = c.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 320; lp.type = 'lowpass'; lp.frequency.value = 3600; pk.type = 'peaking'; pk.frequency.value = 1700; pk.gain.value = 5;
    hp.connect(pk).connect(lp).connect(G(this.vox, 1.1)); this.radio = hp;
    const bed = (type, f, q = 0.7) => { const s = c.createBufferSource(); s.buffer = this.syn.noise; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = G(this.amb, 0); s.connect(fl).connect(g); s.start(0, Math.random()); return { fl, g }; };
    this.air = bed('lowpass', 400); this.air2 = bed('bandpass', 1500, 1.5);
    this.hum = c.createOscillator(); this.hum.type = 'sawtooth'; this.hum.frequency.value = 55; this.humF = c.createBiquadFilter(); this.humF.type = 'lowpass'; this.humF.frequency.value = 200; this.humG = G(this.amb, 0);
    this.hum.connect(this.humF).connect(this.humG); this.hum.start();
    this.apply(); if (this.want) this.score(this.want);
  }
  apply() {
    this.session?.mute(this.prefs.muted);
    if (!this.c) return;
    const t = this.c.currentTime;
    this.music.gain.setTargetAtTime(this.prefs.music * 0.7, t, 0.1);
    this.sfx.gain.setTargetAtTime(this.prefs.sfx * 0.9, t, 0.05);
    this.vox.gain.setTargetAtTime(this.prefs.voice * 1.15, t, 0.05);
    this.bed.gain.setTargetAtTime(this.line ? T.duckGain : 1, t, this.line ? 0.12 : 0.6);
  }

  // ------------------------------------------------------------ voices
  get canSpeak() { return !!this.c && !this.prefs.muted && this.prefs.voice > 0; }
  dur(n, i) { return this.canSpeak && this.voices.has(n, i) ? duration(n, i) : 0; }
  async say(n, i, { at = 0, radio = false, end = null } = {}) {
    if (this.line && this.line.n === n && this.line.i === i) return; // carried over from the last beat
    this.hush();
    if (!this.dur(n, i)) return;
    const tok = ++this.tok, L = this.line = { n, i, at, t0: this.c.currentTime, src: null };
    this.apply();
    const b = await this.voices.decode(this.c, n, i);
    if (tok !== this.tok) return;
    if (!b) { this.line = null; this.apply(); end?.(); return; }
    const s = this.c.createBufferSource(); s.buffer = b;
    const g = this.c.createGain(); s.connect(g).connect(radio ? this.radio : this.vox);
    if (this.meter) g.connect(this.meter);
    if (radio) this.play('radio', 0.8);
    const off = Math.min(at, Math.max(0, b.duration - 0.05));
    s.start(0, off); L.src = s; L.g = g; L.t0 = this.c.currentTime - off; L.len = b.duration; this.spoken++;
    s.onended = () => { if (this.line === L) { this.line = null; this.apply(); end?.(); } };
  }
  // Loudness of the voice now, for moving lips.
  get level() {
    if (!this.line?.src) return null;
    if (!this.meter) { this.meter = this.c.createAnalyser(); this.meter.fftSize = 512; this.wave = new Float32Array(512); this.line.g.connect(this.meter); }
    this.meter.getFloatTimeDomainData(this.wave); let e = 0; for (const v of this.wave) e += v * v;
    return Math.min(1, Math.sqrt(e / 512) * 7);
  }
  // Seconds into the line now playing, or -1.
  get clock() { const L = this.line; return !L ? -1 : L.src ? this.c.currentTime - L.t0 : L.at; }
  hush() {
    this.tok++; const L = this.line; if (!L) return; this.line = null;
    if (L.src) { L.src.onended = null; L.g.gain.setTargetAtTime(0, this.c.currentTime, 0.015); try { L.src.stop(this.c.currentTime + 0.08); } catch { /* done */ } }
    this.apply();
  }
  ahead(n, i) { if (this.canSpeak && this.voices.has(n, i)) this.voices.decode(this.c, n, i); }

  // ------------------------------------------------------------ score
  load(n) { return (this.bufs[n] ||= fetch(url(n)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then(b => this.c.decodeAudioData(b)).catch(() => { delete this.bufs[n]; return null; })); }
  async score(n) {
    if (!TRACKS[n]) n = null;
    this.want = n; if (!this.c || this.cur?.n === n) return;
    if (this.cur) { const o = this.cur; o.g.gain.setTargetAtTime(0, this.c.currentTime, 0.8); o.s.stop(this.c.currentTime + 4); this.cur = null; }
    if (!n) return;
    const b = await this.load(n); if (!b || this.want !== n || this.cur) return;
    for (const k in this.bufs) if (k !== n && Object.keys(this.bufs).length > (this.lean ? 1 : 3)) delete this.bufs[k];
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.loop = true; s.loopStart = 0.5; s.loopEnd = Math.min(b.duration, 0.5 + TRACKS[n]);
    g.gain.value = 0; g.gain.setTargetAtTime(1, this.c.currentTime, 1); s.connect(g).connect(this.music); s.start(0, 0.5);
    this.cur = { n, s, g };
  }
  play(name, v = 1, r = 1) {
    if (!this.syn || this.prefs.muted) return;
    const t = this.c.currentTime; if (t - (this.last[name] || -1) < 0.05) return; this.last[name] = t;
    this.syn.play(name, t, v, r);
  }
  update(g, evs) {
    if (!this.c) return;
    const t = this.c.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.25);
    let a = 0, af = 400, b = 0, bf = 1500, h = 0, hf = 55, hc = 200;
    if (g) {
      for (const e of evs) for (const [n, v, r] of cuesFor(g, e)) this.play(n, v, r);
      const m = g.m, live = g.phase === 'play', A = AMB[m.L.amb] || AMB.room;
      [a, af, b = 0, bf = 1500, h = 0, hf = 55] = A; bf ||= 1500;
      if (g.mode === 'eva' && m.L.space) { a = 0.03; af = 250; b = 0.05 * (m.thrust || 0); bf = 2200; }
      else if (g.mode === 'fly') { const k = m.thr || 0; a = 0.03 + k * 0.08; af = 250 + k * 700; h = 0.02 + k * 0.04; hf = (m.big ? 35 : 55) + k * 30; hc = 250 + k * 400; }
      else if (g.mode === 'drive') { const v = Math.abs(m.v); if (m.V.sail) { a = 0.05 + v / 200; af = 500 + v * 40; } else { a = 0.02 + v / 500; af = 300 + v * 20; h = 0.03 + Math.max(0, m.thr) * 0.03; hf = 40 + (v % 14) * 4 + v; hc = 400; } }
      else if (g.mode === 'rig' && live && (m.kind === 'tune' || m.kind === 'align') && g.o.look !== 'portrait') { h = 0.012; hf = 200 + m.signal * 400; hc = 1200; }
    }
    set(this.air.g.gain, a); set(this.air.fl.frequency, af); set(this.air2.g.gain, b); set(this.air2.fl.frequency, bf);
    set(this.humG.gain, h); set(this.hum.frequency, hf); set(this.humF.frequency, hc);
  }
}
