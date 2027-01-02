// Score, ambience, synthesized effects and the recorded voices.
import { audioSession } from '../../audio-session.js';
import { TRACKS } from './tracks.js';
import { Voices } from './voice.js';

const REV = '08a145dd'; // set by tests/hitchhikers-guide/stamp.mjs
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
      case 'rumble': H(0, 2.4, 0.7 * v, 'lowpass', 220, 60, { a: 0.5, wet: 0.5 }); T(0, 48, 36, 2.2, 0.4 * v, 'sine', { a: 0.5 }); for (let i = 0; i < 6; i++) H(0.3 + i * 0.27, 0.3, 0.2 * v, 'lowpass', 500, 100); break;
      case 'chime': B(0, 84, 0.09, 1.4); B(0.14, 91, 0.08, 1.6); B(0.28, 96, 0.05, 1.8); break;
      case 'engine': for (let i = 0; i < 22; i++) { T(i * 0.09, 70, 45, 0.08, 0.25 * v, 'sawtooth', { lp: 260, wet: 0.1 }); H(i * 0.09, 0.06, 0.12 * v, 'lowpass', 600, 200, { wet: 0.1 }); } break;
      case 'squelch': H(0, 0.35, 0.5 * v, 'bandpass', 300, 1400, { q: 5 }); T(0, 140, 320, 0.15, 0.2 * v); T(0.12, 260, 120, 0.2, 0.2 * v); H(0.15, 0.25, 0.3 * v, 'bandpass', 1200, 250, { q: 6 }); break;
      case 'pour': H(0, 1.4, 0.12 * v, 'bandpass', 700, 1800, { a: 0.1, q: 3 }); for (let i = 0; i < 12; i++) T(i * 0.11, 300 + i * 40, 500 + i * 50, 0.05, 0.06 * v); break;
      case 'beep': T(0, 1320, 1320, 0.09, 0.07 * v, 'square', { lp: 3000 }); T(0.14, 1760, 1760, 0.12, 0.07 * v, 'square', { lp: 3000 }); break;
      case 'crash': T(0, 100, 35, 0.8, 0.7 * v); H(0, 1.6, 0.6 * v, 'lowpass', 3000, 100, { wet: 0.5 }); for (let i = 0; i < 10; i++) H(0.1 + Math.random() * 1.1, 0.12, 0.25 * v, 'bandpass', 400 + Math.random() * 1500, 200); break;
      case 'flyby': H(0, 1.2, 0.7 * v, 'lowpass', 200, 2500, { a: 0.9, wet: 0.5 }); T(0, 90, 160, 1.0, 0.25 * v, 'sawtooth', { lp: 600, a: 0.8 }); T(1.0, 150, 40, 1.6, 0.3 * v, 'sawtooth', { lp: 500, wet: 0.5 }); this.play('boom', t + 1.0, v * 0.8); break;
      case 'static': H(0, 0.9, 0.16 * v, 'highpass', 1500, 2500, { a: 0.05 }); for (let i = 0; i < 8; i++) H(i * 0.1, 0.04, 0.2 * v, 'bandpass', 800 + Math.random() * 3000); T(0.2, 900, 1400, 0.4, 0.03 * v); break;
      case 'boom': T(0, 90 * r, 28, 1.4, 0.8 * v, 'sine', { wet: 0.4 }); H(0, 1.8, 0.6 * v, 'lowpass', 2400, 80, { wet: 0.5 }); break;
      case 'cheer': H(0, 2.4, 0.3 * v, 'bandpass', 900, 1100, { a: 0.3, q: 0.7, wet: 0.5 }); H(0.1, 2.2, 0.15 * v, 'bandpass', 2200, 1800, { a: 0.3, q: 1.5, wet: 0.5 }); for (let i = 0; i < 8; i++) this.cry(t + Math.random() * 0.5, [200 + i * 30, 280 + i * 30, 220 + i * 25], 1.2, 0.06 * v, [[700, 900, 1], [1300, 1500, 0.6]], { vib: 6, wet: 0.6 }); break;
      case 'zap': T(0, 2400 * r, 120, 0.3, 0.12 * v, 'sawtooth', { lp: 4000 }); T(0, 1200 * r, 80, 0.3, 0.1 * v, 'square', { lp: 3000 }); H(0, 0.15, 0.15 * v, 'highpass', 3000); break;
      case 'whoosh': H(0, 1.0, 0.35 * v, 'bandpass', 300, 3000, { a: 0.35, q: 1.5, wet: 0.4 }); break;
      case 'creak': this.cry(t, [140, 240, 200, 280], 0.9, 0.25 * v, [[800, 1500, 1], [1800, 2200, 0.5]], { vib: 35, depth: 0.25, wet: 0.4 }); break;
      case 'switch': H(0, 0.04, 0.3 * v, 'highpass', 2000); T(0, 200, 100, 0.06, 0.25 * v); break;
      case 'gargle': this.cry(t, [110, 150, 90, 130], 1.3, 0.7 * v, [[500, 800, 1.2], [1100, 700, 0.7]], { vib: 22, depth: 0.35, wet: 0.4 }); for (let i = 0; i < 10; i++) T(i * 0.12, 200 + Math.random() * 200, 500, 0.06, 0.1 * v); break;
      case 'march': for (let i = 0; i < 6; i++) { T(i * 0.45, 90, 45, 0.18, (0.25 + i * 0.07) * v); H(i * 0.45, 0.1, (0.1 + i * 0.04) * v, 'lowpass', 900, 200, { wet: 0.5 }); } break;
      case 'knock': for (let i = 0; i < 3; i++) { T(i * 0.22, 180, 110, 0.1, 0.5 * v); H(i * 0.22, 0.06, 0.3 * v, 'bandpass', 900, 500); } break;
      case 'fifth': [[0, 67, 0.16], [0.2, 67, 0.16], [0.4, 67, 0.16], [0.6, 63, 1.3]].forEach(([d, m, l]) => { for (const k of [0, -12]) T(d, hz(m + k), hz(m + k), l, 0.09 * v, 'sawtooth', { lp: 1400, a: 0.02, wet: 0.5 }); }); break;
      case 'hiss': H(0, 2.2, 0.25 * v, 'highpass', 2500, 1200, { a: 0.4, wet: 0.3 }); break;
      case 'pop': T(0, 300, 900, 0.08, 0.4 * v); H(0, 0.05, 0.3 * v, 'bandpass', 1500); break;
      case 'chatter': for (let i = 0; i < 14; i++) this.cry(t + i * 0.1 + Math.random() * 0.05, [500 + Math.random() * 300, 900, 600], 0.08, 0.18 * v, [[1000, 1400, 1], [2200, 2600, 0.6]], { a: 0.01 }); for (let i = 0; i < 4; i++) this.play('knock', t + i * 0.5, v * 0.3); break;
      case 'kettle': H(0, 1.6, 0.12 * v, 'bandpass', 1500, 3000, { a: 0.8, q: 2 }); T(0.6, 1800, 2300, 1.2, 0.05 * v, 'sine', { a: 0.5 }); break;
      case 'clank': [310, 467, 733, 1120].forEach((f, i) => T(0, f * r, f * r * 0.99, 0.5 - i * 0.08, 0.1 * v, 'triangle', { wet: 0.5 })); T(0, 120, 60, 0.15, 0.4 * v); H(0, 0.05, 0.2 * v, 'highpass', 2000); break;
      case 'slide': H(0, 0.6, 0.22 * v, 'bandpass', 600, 2400, { a: 0.1, q: 1.5 }); T(0, 200, 500, 0.4, 0.05 * v, 'sine'); T(0.5, 120, 80, 0.1, 0.15 * v); break;
      case 'fanfare': [[0, 67, 0.14], [0.16, 67, 0.14], [0.32, 72, 0.7]].forEach(([d, m, l]) => [0, 4, 7].forEach((k, i) => T(d, hz(m + (d > 0.3 ? k : 0)), hz(m + (d > 0.3 ? k : 0)), l, (i ? 0.03 : 0.07) * v, 'sawtooth', { lp: 1800, a: 0.03, wet: 0.5 }))); break;
      case 'alarm': for (let i = 0; i < 4; i++) { T(i * 0.5, 600, 900, 0.4, 0.07 * v, 'square', { lp: 2000, a: 0.05 }); } break;
      case 'gust': H(0, 2.2, 0.3 * v, 'bandpass', 300, 900, { a: 0.6, q: 1.2, wet: 0.4 }); H(0.4, 1.6, 0.12 * v, 'bandpass', 1200, 600, { a: 0.5, q: 4 }); break;
      case 'hum': [55, 110, 165, 220.5].forEach((f, i) => T(0, f * 0.8, f, 2.2, 0.12 * v / (i + 1), i ? 'sawtooth' : 'sine', { lp: 600, a: 0.8, glide: 1, wet: 0.5 })); break;
      case 'bark': for (const d of [0, 0.32]) { this.cry(t + d, [420, 560, 300], 0.14, 0.9 * v, [[800, 600, 1.2], [1600, 1200, 0.7]], { a: 0.01, wet: 0.35 }); H(d, 0.1, 0.15 * v, 'bandpass', 1200, 600); } break;
      case 'clink': [2600, 3900, 5300].forEach((f, i) => T(0, f * r, f * r, 0.5 - i * 0.1, 0.06 * v, 'sine', { wet: 0.4 })); break;
      case 'whine': T(0, 800, 2600, 1.4, 0.06 * v, 'sawtooth', { lp: 4000, a: 0.3 }); T(0, 1200, 3900, 1.4, 0.04 * v, 'sine', { a: 0.3 }); break;
      case 'barrage': for (let i = 0; i < 9; i++) { const d = i * 0.17 + Math.random() * 0.08; this.play('zap', t + d, v * 0.6, 0.7 + Math.random() * 0.6); if (i % 3 === 0) this.play('strike', t + d + 0.1, v); } break;
      case 'slam': case 'thud': T(0, 110 * r, 40, 0.35, 0.7 * v); H(0, 0.3, 0.45 * v, 'lowpass', 1200, 100, { wet: 0.4 }); break;
      case 'hit': T(0, 160 * r, 50, 0.16, 0.5 * v); H(0, 0.08, 0.3 * v, 'lowpass', 2500, 400); break;
      case 'whack': T(0, 700, 400, 0.08, 0.4 * v, 'triangle'); H(0, 0.06, 0.4 * v, 'bandpass', 1800, 900, { q: 2 }); break;
      case 'gulp': T(0, 180, 420, 0.12, 0.3 * v); T(0.1, 300, 150, 0.1, 0.2 * v); break;
      case 'splash': H(0, 0.7, 0.3 * v, 'bandpass', 2500, 600, { a: 0.02 }); H(0.05, 0.5, 0.1 * v, 'highpass', 4000); break;
      // travel between places
      case 'improb': for (let i = 0; i < 16; i++) { const f = 200 + ((i * 7919) % 1800); T(i * 0.08, f, f * (i % 2 ? 2 : 0.5), 0.25, 0.06 * v, i % 3 ? 'sine' : 'triangle', { wet: 0.7 }); } H(0, 1.8, 0.25 * v, 'bandpass', 300, 6000, { a: 0.6, q: 3, wet: 0.7 }); T(0, 60, 240, 1.6, 0.2 * v, 'sine', { a: 0.5 }); break;
      case 'hyper': T(0, 900, 50, 1.6, 0.22 * v, 'sine', { wet: 0.7 }); T(0, 1350, 75, 1.6, 0.1 * v, 'triangle', { wet: 0.7 }); H(0, 1.6, 0.25 * v, 'bandpass', 5000, 150, { a: 0.3, q: 2, wet: 0.7 }); break;
      case 'beam': for (let i = 0; i < 12; i++) T(i * 0.1, 600 + i * 120, 700 + i * 130, 0.5, 0.05 * v, 'sine', { wet: 0.7 }); H(0, 1.6, 0.15 * v, 'bandpass', 2000, 6000, { a: 0.5, q: 4, wet: 0.6 }); break;
      case 'tape': T(0, 300, 600, 1.2, 0.08 * v, 'sine', { a: 0.3, wet: 0.8 }); T(0, 303, 150, 1.2, 0.06 * v, 'triangle', { a: 0.3, wet: 0.8 }); H(0, 1.2, 0.08 * v, 'highpass', 3000, 6000, { a: 0.4, wet: 0.6 }); break;
      case 'wobble': for (let i = 0; i < 6; i++) T(i * 0.18, 300 + (i % 2) * 200, 500 - (i % 2) * 200, 0.2, 0.1 * v, 'sine', { wet: 0.5 }); break;
      case 'freeze': T(0, 1800, 60, 0.8, 0.12 * v, 'sawtooth', { lp: 3000, wet: 0.6 }); [91, 92, 97].forEach(m => T(0.3, hz(m), hz(m), 1.5, 0.02 * v, 'sine', { a: 0.3, wet: 0.8 })); break;
      case 'shimmer': [0, 2, 4, 5, 7, 9].forEach((k, i) => B(i * 0.06, 77 + step(k), 0.05, 1)); H(0, 0.8, 0.06 * v, 'highpass', 6000, 9000, { a: 0.2, wet: 0.6 }); break;
      case 'chill': [88, 89, 94].forEach(m => T(0, hz(m), hz(m) * 0.99, 2, 0.025 * v, 'sine', { a: 0.5, wet: 0.8 })); T(0, 55, 50, 2, 0.2 * v, 'sine', { a: 0.4 }); break;
      case 'gift': [72, 76, 79, 84, 88].forEach((m, i) => T(i * 0.07, hz(m), hz(m), 0.3, 0.06 * v, 'square', { lp: 2500, wet: 0.4 })); B(0.35, 96, 0.06, 1.2); break;
      case 'guide': [79, 84, 91].forEach((m, i) => T(i * 0.06, hz(m), hz(m), 0.12, 0.04 * v, 'square', { lp: 3000 })); H(0, 0.3, 0.04 * v, 'bandpass', 2000, 5000, { a: 0.1 }); break;
      case 'pourin': T(0, 300 + r * 60, 600 + r * 80, 0.12, 0.15 * v); H(0, 0.2, 0.1 * v, 'bandpass', 900, 1800, { q: 3 }); break;
      // play
      case 'click': T(0, 660, 660, 0.06, 0.05 * v, 'triangle'); break;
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
      case 'throb': T(0, 75, 38, 0.35, 0.6 * v); T(0, 98, 98, 0.25, 0.06 * v, 'sawtooth', { lp: 400 }); break;
      case 'heart': T(0, 70, 40, 0.18, 0.6 * v); T(0.22, 62, 38, 0.2, 0.4 * v); break;
      case 'note': B(0, 72 + step(r), 0.07, 0.6); T(0, 300, 200, 0.06, 0.12 * v); break;
      case 'miss': T(0, 120, 95, 0.15, 0.1 * v, 'triangle'); break;
      case 'right': [77, 81, 84, 89].forEach((m, i) => B(i * 0.07, m, 0.07, 1)); break;
      case 'wrong': T(0, 180, 150, 0.25, 0.12 * v, 'triangle'); T(0.12, 170, 140, 0.3, 0.1 * v, 'triangle'); break;
      case 'gate': [0, 3, 5].forEach((k, i) => B(i * 0.05, 72 + step(k + Math.min(5, r)), 0.06, 1)); H(0, 0.5, 0.12 * v, 'bandpass', 600, 3000, { a: 0.1 }); break;
      case 'flap': H(0, 0.5, 0.12 * v, 'lowpass', 500, 150, { a: 0.15 }); break;
      case 'pick': B(0, 77 + step(r), 0.08, 0.9); B(0.07, 84 + step(r), 0.05, 0.9); break;
      case 'hurt': T(0, 140, 60, 0.25, 0.5 * v, 'triangle'); H(0, 0.2, 0.3 * v, 'lowpass', 1200, 200); break;
      case 'dash': H(0, 0.25, 0.14 * v, 'bandpass', 500, 2000, { a: 0.04 }); break;
      case 'strike': T(0, 120, 40, 0.4, 0.35 * v); H(0, 0.3, 0.2 * v, 'bandpass', 2000, 300); break;
      case 'turn': T(0, 500 * r, 700 * r, 0.06, 0.06 * v, 'triangle'); H(0, 0.05, 0.05 * v, 'bandpass', 3000); break;
      case 'won': [67, 72, 76, 79, 84].forEach((m, i) => T(i * 0.08, hz(m), hz(m), i === 4 ? 0.9 : 0.2, 0.06 * v, 'square', { lp: 2200, wet: 0.4 })); [60, 64, 67].forEach(m => T(0.32, hz(m), hz(m), 1.0, 0.05 * v, 'triangle', { wet: 0.5 })); break;
      case 'lost': [55, 54, 53, 52].forEach((m, i) => T(i * 0.3, hz(m), hz(m) * (i === 3 ? 0.94 : 0.99), i === 3 ? 1.0 : 0.28, 0.1 * v, 'sawtooth', { lp: 800, a: 0.04, wet: 0.4 })); break;
      case 'courage': [67, 74, 79, 83].forEach((m, i) => B(i * 0.09, m, 0.07, 1.4)); break;
      case 'aid': B(0, 91, 0.03, 0.5); break;
      case 'bird': for (let i = 0; i < 3; i++) T(i * 0.13, 2800 * r, 3600 * r, 0.08, 0.02 * v, 'sine', { wet: 0.5 }); break;
      case 'cricket': for (let i = 0; i < 4; i++) T(i * 0.05, 4300 * r, 4300 * r, 0.03, 0.008 * v, 'sine', { wet: 0.3 }); break;
      case 'blip': T(0, 600 + 900 * r, 600 + 900 * r, 0.06, 0.015 * v, 'sine', { wet: 0.5 }); break;
      case 'drip': T(0, 900 * r, 1800 * r, 0.06, 0.04 * v, 'sine', { wet: 0.9 }); break;
      case 'gull': this.cry(t, [1100 * r, 1500 * r, 900 * r], 0.4, 0.05 * v, [[1600, 1400, 1], [2800, 2400, 0.5]], { wet: 0.6 }); this.cry(t + 0.45, [1200 * r, 1400 * r, 1000 * r], 0.25, 0.04 * v, [[1600, 1400, 1]], { wet: 0.6 }); break;
      case 'murmur': this.cry(t, [130 * r, 150 * r, 120 * r, 140 * r], 1.0, 0.05 * v, [[500, 700, 1], [1200, 1000, 0.5]], { vib: 5, depth: 0.1, wet: 0.6 }); break;
      case 'crackle': H(0, 0.02, 0.08 * v, 'highpass', 1500 * r, 1500, { wet: 0.1 }); break;
    }
  }
}

// Which effects a simulation event makes: [name, volume, pitch].
export function cuesFor(g, e) {
  const r = 0.92 + Math.random() * 0.16, G = g.game, one = (n, v = 1, p = 1) => [[n, v, p]];
  if (!G && ['beat', 'note', 'pick', 'gate', 'turn'].includes(e.type)) return [];
  switch (e.type) {
    case 'sfx': return one(e.n === 'click' ? 'switch' : e.n);
    case 'warp': return one(e.kind);
    case 'gift': return one('gift', 0.8);
    case 'guide': return one('guide');
    case 'finale': return one('shimmer');
    case 'fx': return ({ shake: one('rumble', 0.6), flash: one('whoosh', 0.5), freeze: one('freeze'), wobble: one('wobble'), gas: one('hiss'), dark: e.v > 0.5 ? one('switch', 0.6) : [] })[e.n] || [];
    case 'near': return e.sp ? one('near') : [];
    case 'visited': return one(e.sp.kind === 'see' ? 'secret' : 'visit');
    case 'deny': return one('deny');
    case 'chose': return one('click');
    case 'go': return one('go');
    case 'steady': return one('steady', e.perfect ? 1.3 : 0.7, e.streak % 8);
    case 'out': return one('out');
    case 'warn': return one('warn');
    case 'shove': return one('shove');
    case 'beat': return one(G?.off ? 'throb' : 'beat', e.lead ? 0.7 : 1);
    case 'note': { const id = G?.def.id; if (id === 'cricket') return [['whack', 1, r], ['note', 0.5, e.streak % 8]]; if (id === 'pints') return [['gulp', 1, r], ['note', 0.6, e.streak % 8]]; return one('note', e.perfect ? 1.2 : 0.8, e.streak % 8); }
    case 'mix': return G?.theme === 'cocktail' ? [['pourin', 1, e.n], ['pick', 0.6, e.n]] : one('pick', 1, e.n);
    case 'miss': case 'missgate': return one('miss');
    case 'right': case 'folded': return one('right');
    case 'wrong': return one('wrong');
    case 'gate': return G?.name === 'ocean' ? [['gate', 0.8, e.streak], ['splash', 0.8, 1]] : one('gate', 1, e.streak);
    case 'pick': return one('pick', 1, e.streak % 6);
    case 'hurt': return G?.kind === 'fly' ? [['hurt', 1, 1], ['crash', 0.4, 1]] : one('hurt');
    case 'dash': return one('dash');
    case 'strike': return [['strike', 0.7, 1], ['zap', 0.4, r]];
    case 'turn': return one('turn', 1, e.more ? 1.5 : r);
    case 'won': return e.def.id === 'whale' || e.def.id === 'wait' ? [] : one('won');
    case 'lost': return one('lost');
    case 'courage': return one('courage');
    case 'aid': return one('aid');
  }
  return [];
}

// wind level, wind colour, rain, hum, hum pitch, incidental sound
const AMB = {
  storm: [0.16, 420, 0.06, 0.02, 40], room: [0.015, 300, 0, 0, 50], meadow: [0.04, 600, 0, 0, 50, 'bird'], pub: [0.02, 300, 0, 0, 50, 'murmur'], cafe: [0.02, 350, 0, 0, 50, 'clink'],
  void: [0.02, 150, 0, 0.03, 41], flight: [0.16, 700, 0, 0, 50], wind: [0.12, 450, 0, 0, 50], sea: [0.1, 500, 0.012, 0, 50, 'gull'],
  cosmos: [0.03, 200, 0, 0.04, 49], crowd: [0.06, 700, 0, 0, 50, 'murmur'], hum: [0.03, 200, 0, 0.04, 60, 'blip'], vogon: [0.05, 180, 0, 0.07, 41, 'drip'],
  drive: [0.08, 400, 0, 0.05, 55], cave: [0.05, 220, 0, 0.02, 45, 'drip'], hall: [0.04, 300, 0, 0.015, 73], warp: [0.12, 900, 0, 0.05, 65],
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
    this.apply(); if (this.want) this.score(this.want);
    if (this.pending && performance.now() - this.pending.t < 4000) this.say(this.pending.l);
    this.pending = null;
  }
  apply() {
    this.session.mute(this.prefs.muted);
    if (!this.c) return;
    const t = this.c.currentTime;
    this.music.gain.setTargetAtTime(this.prefs.music * 0.7 * (this.duck ? 0.32 : 1) * (this.hush ? 0.5 : 1), t, this.duck ? 0.15 : 0.6);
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
    if (n === 'none') n = null; else if (!TRACKS[n]) n = n ? 'theme' : null;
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
      if (e.kept) continue;
      if (e.type === 'line' || e.type === 'ask') this.say(e.line);
      else if (e.type === 'cue') this.say(e.line);
      else if (e.type === 'talkEnd' || e.type === 'skipped' || e.type === 'hush' || e.type === 'choice') this.say(null);
      else if (e.type === 'music') this.score(e.n);
    }
    if (!this.c) return;
    const t = this.c.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.4);
    const duck = this.voices.speaking || !!g?.talk?.line, hush = g?.game?.kind === 'rhythm';
    if (duck !== this.duck || hush !== this.hush) { this.duck = duck; this.hush = hush; this.apply(); }
    if (!g) { this.ambT = -1; set(this.wind.g.gain, 0); set(this.rain.g.gain, 0); set(this.humG.gain, 0); return; }
    for (const e of evs) for (const [n, v, r] of cuesFor(g, e)) this.play(n, v, r);
    const [w, f, rain, hum, hf, inc] = AMB[g.L.amb] || AMB.room, G = g.game, fly = G?.kind === 'fly';
    if (t - (this.ambT ?? -1) > 0.1 || t < this.ambT) { // a few updates a second keep Safari's audio thread light
    this.ambT = t;
    set(this.wind.g.gain, w * (fly && G.boosting ? 1.6 : 1) * (0.8 + 0.2 * Math.sin(t * 0.4))); set(this.wind.fl.frequency, f * (0.85 + 0.25 * Math.sin(t * 0.23)));
    set(this.rain.g.gain, rain); set(this.humG.gain, hum); set(this.hum.frequency, hf); }
    if (inc && (this.incT -= dt) <= 0) {
      this.incT = { crackle: 0.05 + Math.random() * 0.4, murmur: 0.4 + Math.random() * 1.2, blip: 2 + Math.random() * 5, drip: 1.5 + Math.random() * 4, gull: 5 + Math.random() * 8, clink: 3 + Math.random() * 6, bird: 2 + Math.random() * 5 }[inc] || 3;
      this.play(inc, inc === 'clink' ? 0.3 : 0.5 + Math.random() * 0.5, 0.8 + Math.random() * 0.4);
    }
    if (g.p.speed > 1.2 && !g.talk && !g.o.vision) { this.stepT -= dt * g.p.speed; if (this.stepT <= 0) { this.stepT = 1.5; const s = g.L.surface; this.play('step', s === 'soft' ? 0.4 : 1, (s === 'metal' ? 3 : s === 'stone' ? 2.2 : s === 'wood' ? 1.5 : 0.9) * (0.85 + Math.random() * 0.3)); } }
  }
}
