// Voices, score, ambience and synthesized effects.
import { audioSession } from '../../audio-session.js';
import { TRACKS } from './tracks.js';
import { VOICE } from '../core/voiceidx.js';
import { T, FEEL } from '../core/tuning.js';

const REV = '34aed7a3'; // set by tests/slaughterhouse-five/stamp.mjs
export const assetUrl = f => new URL(`../assets/${f}?v=${REV}`, import.meta.url).href;
const hz = m => 440 * 2 ** ((m - 69) / 12);
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
const HYMN = [[60, 64, 67], [60, 64, 67], [60, 65, 69], [55, 59, 62], [57, 60, 64], [53, 57, 60], [55, 59, 62], [48, 55, 64]];
const HYMN_TOP = [72, 72, 72, 67, 69, 71, 72, 69];
const QUARTET = [[55, 60, 64, 67], [57, 60, 64, 69], [57, 60, 65, 69], [56, 60, 63, 66], [55, 59, 62, 65], [55, 60, 64, 67]];

// Builds the effect graph on any context, live or offline.
export class Synth {
  constructor(c, out) {
    this.c = c; this.out = out;
    const n = c.sampleRate * 3; this.noise = c.createBuffer(1, n, c.sampleRate);
    const d = this.noise.getChannelData(0); let s = 7; const R = () => { s = (s * 16807) % 2147483647; return s / 1073741823 - 1; };
    for (let i = 0; i < n; i++) d[i] = R();
    this.verb = c.createConvolver(); const len = Math.floor(c.sampleRate * 2.2), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); for (let i = 0; i < len; i++) a[i] = R() * (1 - i / len) ** 3; }
    this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.35; this.verb.connect(vg).connect(out);
  }
  env(t, a, dur, g, wet = 0.2, hold = 0) {
    const e = this.c.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(Math.max(0.0002, g), t + a);
    if (hold) e.gain.setValueAtTime(Math.max(0.0002, g), t + a + hold);
    e.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + dur); e.connect(this.out);
    if (wet) { const w = this.c.createGain(); w.gain.value = wet; e.connect(w).connect(this.verb); }
    return e;
  }
  tone(t, f0, f1, dur, g = 0.2, type = 'sine', o = {}) {
    const s = this.c.createOscillator(), a = o.a || 0.004, end = t + a + (o.hold || 0) + dur + 0.05; s.type = type;
    s.frequency.setValueAtTime(f0, t); if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + (o.glide || dur));
    if (o.vib) { const l = this.c.createOscillator(), lg = this.c.createGain(); l.frequency.value = o.vib; lg.gain.value = f0 * (o.depth || 0.01); l.connect(lg).connect(s.frequency); l.start(t); l.stop(end); }
    let node = s;
    if (o.lp || o.bp) { const f = this.c.createBiquadFilter(); f.type = o.bp ? 'bandpass' : 'lowpass'; f.frequency.value = o.bp || o.lp; f.Q.value = o.q || 1; s.connect(f); node = f; }
    node.connect(this.env(t, a, dur, g, o.wet ?? 0.2, o.hold)); s.start(t); s.stop(end);
  }
  hiss(t, dur, g = 0.2, type = 'bandpass', f0 = 1000, f1 = f0, o = {}) {
    const s = this.c.createBufferSource(), a = o.a || 0.005; s.buffer = this.noise; s.loop = true;
    const f = this.c.createBiquadFilter(); f.type = type; f.Q.value = o.q || 1; f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + a + dur);
    s.connect(f).connect(this.env(t, a, dur, g, o.wet ?? 0.2, o.hold)); s.start(t, Math.random() * 2); s.stop(t + a + (o.hold || 0) + dur + 0.05);
  }
  bell(t, m, g = 0.1, dur = 1.2) { const f = hz(m); this.tone(t, f, f, dur, g, 'sine', { wet: 0.5 }); this.tone(t, f * 2.76, f * 2.76, dur * 0.4, g * 0.25, 'sine', { wet: 0.5 }); this.tone(t, f * 2, f * 2, dur * 0.6, g * 0.25, 'triangle', { wet: 0.5 }); }
  chord(t, notes, g = 0.05, dur = 0.6, kind = 'organ') {
    for (const m of notes) {
      const f = hz(m);
      if (kind === 'organ') { this.tone(t, f, f, 0.25, g, 'square', { lp: 1400, a: 0.03, hold: dur, wet: 0.4 }); this.tone(t, f * 2, f * 2, 0.25, g * 0.6, 'sine', { a: 0.03, hold: dur, wet: 0.4 }); }
      else for (const b of [650, 1100]) this.tone(t, f, f, 0.3, g * 2.2, 'sawtooth', { bp: b, q: 3, a: 0.08, hold: dur, vib: 5.2, depth: 0.008, wet: 0.5 });
    }
  }
  murmur(t, dur, g, n = 8, f = 160, mode = 'talk') {
    for (let i = 0; i < n; i++) {
      const p = f * (0.7 + Math.random() * 0.9), st = t + Math.random() * dur * 0.5, fm = 500 + Math.random() * 700;
      if (mode === 'laugh') for (let k = 0; k < 6; k++) this.tone(st + k * 0.17, p * 1.5 - k * 6, p * 1.3 - k * 6, 0.11, g * (1 - k * 0.12), 'sawtooth', { bp: fm + 200, q: 2.5, a: 0.02, wet: 0.4 });
      else this.tone(st, p, p * (mode === 'up' ? 1.5 : 0.85), dur * 0.5, g, 'sawtooth', { bp: fm, q: 2, a: 0.15, hold: dur * 0.2, vib: 4 + Math.random() * 4, depth: 0.06, wet: 0.5 });
    }
  }
  play(name, t = this.c.currentTime, v = 1, r = 1) {
    const O = (dt, ...a) => this.tone(t + dt, ...a), H = (dt, ...a) => this.hiss(t + dt, ...a), rnd = Math.random;
    switch (name) {
      // interface and play
      case 'click': O(0, 520, 480, 0.05, 0.05 * v, 'triangle', { wet: 0 }); H(0, 0.02, 0.04 * v, 'bandpass', 3000, 3000, { wet: 0 }); break;
      case 'page': H(0, 0.18, 0.07 * v, 'bandpass', 1800, 3200, { a: 0.05, wet: 0.05 }); break;
      case 'use': this.bell(t, 72, 0.05 * v, 0.8); H(0, 0.08, 0.05 * v, 'lowpass', 900, 300); break;
      case 'detail': [79, 84, 88].forEach((m, i) => this.bell(t + i * 0.07, m, 0.045 * v, 1.2)); break;
      case 'pick': this.bell(t, 72 + r, 0.07 * v, 1); this.bell(t + 0.06, 79 + r, 0.04 * v, 1); break;
      case 'done': [67, 72, 76].forEach((m, i) => this.bell(t + i * 0.09, m, 0.05 * v, 1.4)); break;
      case 'ready': [60, 67, 74, 79].forEach((m, i) => { O(i * 0.1, hz(m), hz(m), 1.8, 0.03 * v, 'sine', { a: 0.4, wet: 0.7 }); }); break;
      case 'deny': O(0, 150, 130, 0.09, 0.07 * v, 'triangle', { wet: 0 }); break;
      case 'miss': O(0, 130, 100, 0.14, 0.08 * v, 'triangle', { wet: 0 }); break;
      case 'wrong': O(0, 220, 200, 0.25, 0.08 * v, 'triangle'); O(0.14, 208, 180, 0.3, 0.08 * v, 'triangle'); break;
      case 'perfect': this.bell(t, 91, 0.03 * v, 0.6); break;
      case 'tone': this.bell(t, 67 + [0, 4, 7, 12][r | 0], 0.1 * v, 0.9); break;
      case 'tick': H(0, 0.02, 0.2 * v, 'bandpass', 2500 * r, 2500 * r, { q: 4, wet: 0.1 }); O(0, 900 * r, 700, 0.03, 0.06 * v); break;
      case 'sight': O(0, 300, 900, 0.5, 0.04 * v, 'sine', { a: 0.15, wet: 0.7 }); H(0, 0.5, 0.04 * v, 'bandpass', 2000, 6000, { a: 0.2, q: 4, wet: 0.6 }); break;
      case 'warp': O(0, 90, 700, 0.9, 0.12 * v, 'sine', { a: 0.5, wet: 0.7 }); O(0, 135, 1050, 0.9, 0.06 * v, 'triangle', { a: 0.5, wet: 0.7 }); H(0, 1, 0.14 * v, 'bandpass', 300, 5000, { a: 0.5, q: 2, wet: 0.7 }); break;
      case 'arrive': O(0, 600, 110, 1.1, 0.08 * v, 'sine', { wet: 0.7 }); H(0, 1, 0.08 * v, 'bandpass', 4000, 300, { q: 2, wet: 0.7 }); break;
      case 'cut': H(0, 0.25, 0.06 * v, 'lowpass', 1500, 200, { a: 0.05 }); break;
      case 'light': [76, 83, 88, 95].forEach((m, i) => this.bell(t + i * 0.1, m, 0.05 * v, 1.8)); break;
      case 'warn': O(0, 660, 880, 0.12, 0.05 * v, 'triangle'); O(0.12, 880, 1100, 0.12, 0.04 * v, 'triangle'); break;
      case 'incoming': O(0, 1800, 500, 0.9, 0.04 * v, 'sine', { a: 0.5, glide: 0.95 }); break;
      case 'dash': H(0, 0.25, 0.12 * v, 'bandpass', 400, 1000, { a: 0.05 }); break;
      case 'heart': O(0, 70, 45, 0.15, 0.4 * v); O(0.22, 65, 42, 0.15, 0.3 * v); break;
      case 'caught': O(0, 200, 140, 0.3, 0.1 * v, 'sawtooth', { lp: 800 }); break;
      case 'rung': this.bell(t, 64 + r, 0.06 * v, 0.7); O(0, 200, 400, 0.2, 0.05 * v); break;
      // activities
      case 'type': for (let i = 0; i < 3; i++) { H(i * 0.07 + rnd() * 0.02, 0.025, 0.25 * v, 'bandpass', 2200 + rnd() * 1200, 1800, { q: 2, wet: 0.1 }); O(i * 0.07, 300, 150, 0.03, 0.1 * v); } break;
      case 'ding': this.bell(t, 96, 0.05 * v, 0.8); break;
      case 'hymn': this.chord(t, [...HYMN[r % 8], HYMN_TOP[r % 8]], 0.022 * v, 0.5); break;
      case 'sing': this.chord(t, QUARTET[r % 6], 0.03 * v, 0.5, 'voice'); break;
      case 'dig': H(0, 0.2, 0.25 * v, 'bandpass', 900 * r, 400, { q: 0.8 }); O(0, 120, 60, 0.12, 0.2 * v); for (let i = 0; i < 4; i++) H(0.1 + i * 0.04, 0.03, 0.08 * v, 'bandpass', 2000 + rnd() * 2000); break;
      case 'hammer': O(0, 420 * r, 300, 0.08, 0.25 * v, 'triangle'); H(0, 0.04, 0.2 * v, 'bandpass', 1800, 1200, { q: 2 }); break;
      case 'stomp': O(0, 110 * r, 50, 0.12, 0.3 * v); H(0, 0.1, 0.15 * v, 'lowpass', 1200, 300); break;
      case 'clap': for (let i = 0; i < 6; i++) H(rnd() * 0.12, 0.04, 0.15 * v, 'bandpass', 1200 + rnd() * 1200, 1200, { q: 1.5 }); break;
      case 'pat': H(0, 0.07, 0.2 * v, 'lowpass', 900 * r, 300); O(0, 140, 90, 0.06, 0.15 * v); break;
      case 'coo': O(0, 380 * r, 520 * r, 0.25, 0.07 * v, 'sine', { a: 0.06, vib: 9, depth: 0.04 }); break;
      case 'putt': O(0, 1200, 900, 0.04, 0.15 * v, 'triangle'); [0.7, 0.78, 0.84].forEach(d => O(d, 500, 400, 0.05, 0.12 * v, 'triangle')); break;
      case 'cash': this.bell(t, 88, 0.07 * v, 0.6); this.bell(t + 0.08, 93, 0.07 * v, 0.9); H(0, 0.1, 0.1 * v, 'highpass', 3000); break;
      case 'boom': O(0, 90 * r, 28, 1.2, 0.7 * v, 'sine', { wet: 0.4 }); H(0, 1.6, 0.55 * v, 'lowpass', 2200, 70, { wet: 0.5 }); H(0, 0.15, 0.25 * v, 'highpass', 1500); break;
      case 'rumble': O(0, 55 * r, 28, 2, 0.5 * v, 'sine', { a: 0.08 }); H(0, 2.4, 0.5 * v, 'lowpass', 300, 50, { a: 0.1, wet: 0.5 }); break;
      case 'burst': for (let i = 0; i < 7; i++) { H(i * 0.07, 0.06, 0.3 * v, 'lowpass', 3000, 500); O(i * 0.07, 150, 60, 0.06, 0.2 * v); } break;
      case 'kick': O(0, 130 * r, 50, 0.18, 0.45 * v); H(0, 0.1, 0.25 * v, 'lowpass', 1500, 300); break;
      // footsteps
      case 'step': H(0, 0.06, 0.07 * v, 'lowpass', 600 * r, 200, { wet: 0.05 }); O(0, 110 * r, 70, 0.05, 0.05 * v, 'sine', { wet: 0 }); break;
      case 'snow': H(0, 0.12, 0.07 * v, 'bandpass', 1400 * r, 700, { a: 0.03, q: 0.7, wet: 0 }); H(0.04, 0.06, 0.04 * v, 'highpass', 3000, 3000, { wet: 0 }); break;
      case 'soft': H(0, 0.08, 0.05 * v, 'lowpass', 400 * r, 200, { a: 0.02, wet: 0 }); break;
      case 'hard': H(0, 0.03, 0.08 * v, 'bandpass', 1500 * r, 1000, { wet: 0.15 }); O(0, 160 * r, 90, 0.04, 0.05 * v); break;
      case 'hoof': O(0, 500 * r, 350, 0.05, 0.12 * v, 'triangle'); H(0, 0.03, 0.1 * v, 'bandpass', 1200); break;
      // scripted
      case 'ice': for (let i = 0; i < 3; i++) { O(i * 0.22, 700, 650, 0.15, 0.12 * v, 'square', { lp: 3000 }); H(i * 0.22, 0.1, 0.25 * v, 'bandpass', 2500, 1500, { q: 2 }); } for (let i = 0; i < 8; i++) O(0.5 + rnd() * 0.4, 3000 + rnd() * 2000, 3000, 0.05, 0.04 * v); break;
      case 'bird': O(0, 2600, 2700, 0.16, 0.07 * v, 'sine', { a: 0.03, hold: 0.06, wet: 0.4 }); O(0.26, 3400, 3500, 0.1, 0.07 * v, 'sine', { a: 0.02, wet: 0.4 }); O(0.42, 2800, 4600, 0.25, 0.07 * v, 'sine', { a: 0.03, hold: 0.1, glide: 0.3, wet: 0.4 }); break;
      case 'chirp': for (let i = 0; i < 3 + (rnd() * 3 | 0); i++) O(i * 0.11, 3000 * r + rnd() * 800, 4200 * r, 0.07, 0.02 * v, 'sine', { a: 0.01, wet: 0.5 }); break;
      case 'chime': this.bell(t, 76, 0.08 * v, 1.6); this.bell(t + 0.5, 72, 0.08 * v, 2); break;
      case 'chime12': for (let i = 0; i < 4; i++) { this.bell(t + i * 0.7, 60, 0.1 * v, 1.5); O(i * 0.7, hz(48), hz(48), 1.5, 0.1 * v, 'sine', { wet: 0.6 }); } break;
      case 'laugh': this.murmur(t, 1, 0.05 * v, 6, 170, 'laugh'); break;
      case 'cheer': this.murmur(t, 2, 0.05 * v, 14, 200, 'up'); H(0, 1.8, 0.12 * v, 'bandpass', 900, 1200, { a: 0.3, q: 0.8 }); break;
      case 'protest': this.murmur(t, 2, 0.06 * v, 14, 140); H(0, 1.8, 0.1 * v, 'bandpass', 500, 600, { a: 0.3 }); break;
      case 'gasp': H(0, 0.3, 0.2 * v, 'bandpass', 1200, 2400, { a: 0.12, q: 2 }); O(0.25, 700, 900, 0.5, 0.05 * v, 'sawtooth', { bp: 1200, q: 2, a: 0.05, hold: 0.2 }); break;
      case 'shot': H(0, 0.5, 0.6 * v, 'lowpass', 5000, 200, { wet: 0.8 }); O(0, 160, 40, 0.25, 0.5 * v); break;
      case 'farshots': for (let i = 0; i < 6; i++) { H(i * 0.03 + rnd() * 0.05, 0.5, 0.2 * v, 'lowpass', 900, 100, { wet: 1 }); } O(0, 90, 40, 0.6, 0.3 * v); break;
      case 'clonk': O(0, 320, 280, 0.2, 0.2 * v, 'triangle'); O(0, 517, 500, 0.15, 0.1 * v); O(0, 120, 60, 0.15, 0.3 * v); break;
      case 'bark': for (let i = 0; i < 2; i++) { O(i * 0.3, 420 * r, 260 * r, 0.14, 0.3 * v, 'sawtooth', { bp: 900, q: 1.5, a: 0.015, wet: 0.4 }); H(i * 0.3, 0.1, 0.12 * v, 'bandpass', 1100, 700, { q: 2 }); } break;
      case 'blinds': for (let i = 0; i < 10; i++) H(i * 0.04, 0.03, 0.12 * v, 'bandpass', 2500 + i * 80, 2000, { q: 3 }); break;
      case 'siren': O(0, 250, 520, 1.5, 0.07 * v, 'sawtooth', { lp: 1200, a: 1, hold: 1.5, glide: 2.5, wet: 0.8 }); O(0, 253, 526, 1.5, 0.05 * v, 'sawtooth', { lp: 1000, a: 1, hold: 1.5, glide: 2.7, wet: 0.8 }); break;
      case 'shutter': H(0, 0.03, 0.3 * v, 'highpass', 2000); H(0.08, 0.05, 0.25 * v, 'bandpass', 1500); break;
      case 'knock': for (let i = 0; i < 3; i++) { O(i * 0.2, 180, 120, 0.08, 0.35 * v); H(i * 0.2, 0.04, 0.2 * v, 'bandpass', 800, 600, { q: 2 }); } break;
      case 'hum': O(0, 60, 60, 1, 0.12 * v, 'sawtooth', { lp: 300, a: 0.2, hold: 2.5, vib: 25, depth: 0.05 }); break;
      case 'whistle': for (const [d, g] of [[0, 0.03], [1.6, 0.05]]) for (const f of [311, 370, 466]) O(d, f * 0.97, f, 0.6, g * v, 'triangle', { a: 0.15, hold: 0.8, glide: 0.3, wet: 0.9 }); H(1.6, 1, 0.04 * v, 'bandpass', 1500, 1500, { a: 0.1 }); break;
      case 'ring': for (let k = 0; k < 2; k++) for (let i = 0; i < 14; i++) O(k * 1.4 + i * 0.05, i % 2 ? 1320 : 1180, 1250, 0.06, 0.05 * v, 'triangle', { wet: 0.3 }); break;
      case 'owl': [[0, 520, 500, 0.5], [0.8, 660, 620, 0.25], [1.15, 780, 700, 0.9]].forEach(([d, a, b, l]) => { O(d, a, b, 0.4, 0.1 * v, 'sine', { a: 0.1, hold: l, vib: 6, depth: 0.015, wet: 0.9 }); O(d, a * 1.5, b * 1.5, 0.4, 0.03 * v, 'sine', { a: 0.1, hold: l, wet: 0.9 }); }); break;
      case 'switch': H(0, 0.04, 0.3 * v, 'bandpass', 1500, 1000, { q: 2, wet: 0.6 }); O(0, 200, 80, 0.1, 0.3 * v, 'sine', { wet: 0.6 }); break;
      case 'thud': O(0, 100 * r, 35, 0.4, 0.6 * v); H(0, 0.3, 0.35 * v, 'lowpass', 900, 100); break;
      case 'thunder': H(0, 0.25, 0.4 * v, 'highpass', 1200, 400); H(0.02, 2.6, 0.6 * v, 'lowpass', 1200, 60, { wet: 0.6 }); O(0, 70, 30, 1.5, 0.45 * v); break;
      case 'crash': this.play('boom', t, v, 0.8); for (let i = 0; i < 10; i++) { O(rnd() * 0.8, 300 + rnd() * 900, 200, 0.3, 0.05 * v, 'square', { lp: 3000 }); H(rnd(), 0.2, 0.2 * v, 'highpass', 2500); } break;
      case 'flyby': O(0, 140, 80, 1.5, 0.15 * v, 'sawtooth', { lp: 900, a: 1.2, glide: 2.5, wet: 0.5 }); H(0, 1.5, 0.25 * v, 'bandpass', 1200, 300, { a: 1.2 }); break;
      case 'fire': for (let i = 0; i < 12; i++) H(rnd() * 1.2, 0.02, 0.12 * v, 'highpass', 2000); H(0, 1.2, 0.15 * v, 'lowpass', 500, 300, { a: 0.2 }); break;
      case 'crackle': H(0, 0.015, 0.06 * v, 'highpass', 1500 + rnd() * 3000, 3000, { wet: 0.1 }); break;
      case 'drip': O(0, 900 * r, 1800 * r, 0.06, 0.05 * v, 'sine', { wet: 1 }); break;
      case 'clack': O(0, 90, 60, 0.08, 0.15 * v); H(0, 0.05, 0.08 * v, 'lowpass', 700); O(0.18, 90, 60, 0.08, 0.12 * v); H(0.18, 0.05, 0.06 * v, 'lowpass', 700); break;
      case 'cricket': for (let i = 0; i < 4; i++) O(i * 0.05, 4300 * r, 4300 * r, 0.03, 0.012 * v, 'sine', { wet: 0.3 }); break;
      case 'bubble': O(0, 300 * r, 700 * r, 0.08, 0.06 * v, 'sine', { wet: 0.5 }); break;
      case 'horn': O(0, 392, 392, 0.1, 0.02 * v, 'square', { lp: 1200, a: 0.02, hold: 0.3, wet: 0.6 }); O(0, 494, 494, 0.1, 0.015 * v, 'square', { lp: 1200, a: 0.02, hold: 0.3, wet: 0.6 }); break;
      case 'blip': this.bell(t, 72 + SCALE[rnd() * 10 | 0], 0.02 * v, 2); break;
      case 'gull': O(0, 1400, 1000, 0.3, 0.02 * v, 'sawtooth', { bp: 1600, q: 3, a: 0.05, wet: 0.7 }); O(0.4, 1400, 1000, 0.3, 0.02 * v, 'sawtooth', { bp: 1600, q: 3, a: 0.05, wet: 0.7 }); break;
      case 'babble': this.murmur(t, 1.2, 0.012 * v, 3, 150); break;
      case 'clang': O(0, 300 * r, 290 * r, 0.8, 0.03 * v, 'square', { lp: 1500, wet: 0.9 }); break;
      case 'alien': O(0, 500 * r, 900 * r, 0.3, 0.02 * v, 'sine', { a: 0.05, vib: 20, depth: 0.05, wet: 0.6 }); break;
    }
  }
}

// Ambience beds: [low noise gain, low cutoff, high noise gain, high cutoff, drone gain, drone Hz, sprinkle, mean gap s]
const AMB = {
  room: [0.03, 200], traffic: [0.12, 300, 0.01, 3000, 0, 0, 'horn', 9], rain: [0.08, 500, 0.06, 2500], office: [0.04, 250, 0, 0, 0, 0, 'type', 1.5], river: [0.1, 700, 0.015, 2000, 0, 0, 'chirp', 5],
  crowd: [0.1, 500, 0, 0, 0, 0, 'babble', 0.5], wind: [0.14, 420, 0.008, 3000], void: [0.04, 150, 0, 0, 0.08, 55, 'blip', 4], birds: [0.05, 400, 0, 0, 0, 0, 'chirp', 1.6], womb: [0.15, 160, 0, 0, 0.05, 45, 'bubble', 0.5],
  under: [0.15, 250, 0, 0, 0, 0, 'bubble', 0.6], ward: [0.03, 220, 0, 0, 0.01, 120], party: [0.08, 500, 0, 0, 0, 0, 'babble', 0.6], cheer: [0.14, 700, 0.02, 2000, 0, 0, 'clap', 0.25], fire: [0.08, 250, 0, 0, 0, 0, 'crackle', 0.15],
  march: [0.12, 400, 0, 0, 0, 0, 'snow', 0.18], yard: [0.1, 250, 0.01, 3000, 0, 0, 'clang', 5], train: [0.16, 220, 0, 0, 0, 0, 'clack', 1.1], bombers: [0.15, 300, 0, 0, 0.08, 70], night: [0.04, 300, 0, 0, 0, 0, 'cricket', 0.7],
  saucer: [0.03, 200, 0, 0, 0.05, 82, 'blip', 3], shower: [0.06, 600, 0.07, 2500], cave: [0.08, 150, 0, 0, 0, 0, 'drip', 1.8], zoo: [0.05, 300, 0, 0, 0.03, 65, 'alien', 0.8], harbor: [0.1, 400, 0, 0, 0, 0, 'gull', 7],
  city40: [0.08, 400, 0, 0, 0, 0, 'hoof', 1.3], plane: [0.18, 300, 0.01, 2000, 0.06, 90], factory: [0.1, 300, 0.01, 2500, 0.03, 50, 'clang', 3], cellar: [0.06, 150, 0, 0, 0, 0, 'drip', 3], suburb: [0.05, 350, 0, 0, 0, 0, 'chirp', 2.5],
  raid: [0.2, 140], ash: [0.14, 300, 0, 0, 0, 0, 'crackle', 0.8], city: [0.14, 350, 0.01, 3000, 0, 0, 'horn', 5],
};
const STEP = { snow: 'snow', gravel: 'snow', grass: 'soft', carpet: 'soft', dirt: 'soft', mud: 'soft', tile: 'hard', metal: 'hard', stone: 'hard', ice: 'soft', water: 'bubble' };
export const stepCue = s => STEP[s] || (s === 'rumble' ? 'rumble' : 'step');
export const CAPTIONS = { ice: 'Ice tray bangs', bird: 'A bird sings', chime: 'Doorbell', laugh: 'Laughter', shot: 'Gunshot', clonk: 'A blow lands', bark: 'Dog barks', farshots: 'Distant gunfire', blinds: 'Blinds rattle', siren: 'Air-raid siren', shutter: 'Camera shutter', knock: 'Knocking', hum: 'Humming', whistle: 'Train whistles', ring: 'Telephone rings', owl: 'A cry like an owl', switch: 'Switch clicks', thud: 'Thud', cheer: 'Cheering', chime12: 'Clock strikes midnight', thunder: 'Thunder', gasp: 'A gasp', protest: 'Crowd protests', crash: 'Crash', flyby: 'Planes overhead' };

/** Effects for a simulation event: [name, volume, pitch or index]. */
export function cuesFor(g, e) {
  const r = 0.92 + Math.random() * 0.16, quiet = g.mo?.o?.quiet;
  switch (e.type) {
    case 'sfx': return [[e.k, 1, 1]];
    case 'fx': return e.k === 'shake' ? [['rumble', 1, 1]] : e.k === 'fire' ? [['fire', 1, 1]] : e.k === 'flash' ? [['warp', 0.6, 1]] : e.k === 'glow' ? [['light', 1, 1]] : [];
    case 'use': return quiet || e.v === 'gather' || e.v === 'glide' ? [] : [['use', e.v === 'go' ? 0.5 : 1, 1]];
    case 'gather': return e.coop ? [] : [['pick', 1, SCALE[(e.i - 1) % 10]]];
    case 'detail': return [['detail', quiet ? 0.4 : 1, 1]];
    case 'chose': case 'choice': return [['page', 1, 1]];
    case 'taskDone': return quiet || ['go', 'use', 'look', 'wait', 'still'].includes(e.task.v) ? [] : [['done', 1, 1]];
    case 'ready': return quiet ? [] : [['ready', 1, 1]];
    case 'beat': {
      const k = { type: 'type', hymn: 'hymn', sing: 'sing', dig: 'dig', hammer: 'hammer', march: 'stomp', jacks: 'clap', speech: 'tick' }[e.kind] || 'tick';
      if (e.q === 'miss') return [[k === 'hymn' || k === 'sing' ? k : 'miss', 0.4, k === 'hymn' || k === 'sing' ? e.i - 1 : 1]];
      const out = [[k, 1, k === 'hymn' || k === 'sing' ? e.i - 1 : r]]; if (e.q === 'perfect' && !quiet) out.push([k === 'type' ? 'ding' : 'perfect', 1, 1]); return out;
    }
    case 'power': return e.ok ? [[e.kind === 'putt' ? 'putt' : 'cash', 1, 1]] : [['miss', 1, 1]];
    case 'tick': return e.ok ? [['tick', 1.5, 1], ['perfect', 1, 1]] : [['miss', 1, 1]];
    case 'mash': return [[{ clap: 'clap', pat: 'pat', coo: 'coo', laugh: 'laugh' }[e.kind] || 'pat', e.kind === 'laugh' ? 0.5 : 1, r]];
    case 'rung': return [[e.kind === 'climb' ? 'rung' : 'dash', 1, e.kind === 'climb' ? SCALE[e.i % 10] : r]];
    case 'tone': return [['tone', 1, e.i]];
    case 'wrong': return [['wrong', 1, 1]];
    case 'warn': return [[e.kind === 'shell' ? 'incoming' : 'warn', 1, 1]];
    case 'strike': return [[e.kind === 'shell' ? 'boom' : e.kind === 'kick' ? 'kick' : e.kind === 'strafe' ? 'burst' : 'shot', e.kind === 'kick' && !e.inside ? 0.3 : 0.9, r]];
    case 'dash': return [['dash', 1, r]];
    case 'sneak': return e.st === 'warn' ? [['heart', 1, 1]] : e.st === 'watch' ? [['heart', 1.2, 1]] : [];
    case 'caught': return [['caught', 1, 1]];
    case 'deny': return [['deny', 1, 1]];
    case 'line': return e.line.who === 'bird' ? [['bird', 1.4, 1]] : [];
    case 'frag': return [['pick', e.mine ? 1 : 0.4, SCALE[e.n % 10]]];
  }
  return [];
}

/** Chapter voice packs, fetched on demand. */
export class Voices {
  constructor() { this.packs = new Map(); }
  entry(ch, k) { return VOICE[ch]?.[k] || null; }
  load(ch) {
    if (!VOICE[ch]) return Promise.resolve(null);
    let p = this.packs.get(ch);
    if (!p) {
      p = fetch(assetUrl(`voice/v${ch}.bin`)).then(r => { if (!r.ok) throw new Error('voice ' + ch); return r.arrayBuffer(); }).catch(() => { this.packs.delete(ch); return null; });
      this.packs.set(ch, p);
      for (const k of this.packs.keys()) if (this.packs.size > 3 && k !== 0 && k !== ch) this.packs.delete(k);
    }
    return p;
  }
  async clip(ch, k) { const e = this.entry(ch, k); if (!e) return null; const b = await this.load(ch); return b ? b.slice(e[0], e[0] + e[1]) : null; }
}

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.bufs = {}; this.want = null; this.cur = null; this.last = {}; this.voices = new Voices(); this.sprinkle = 1; this.cache = new Map();
    this.session = audioSession({ muted: prefs.muted, gain: 0.95, connect: (c, o) => this.connect(c, o) });
  }
  get on() { return !!this.c && !this.prefs.muted && this.prefs.voice > 0; }
  connect(c, out) {
    this.c = c;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 3; comp.connect(out);
    const G = (to = comp) => { const g = c.createGain(); g.connect(to); return g; };
    this.music = G(); this.sfx = G(); this.voice = G(); this.bed = G(this.sfx); this.amb = G(this.bed);
    this.syn = new Synth(c, this.sfx);
    const bed = type => { const s = c.createBufferSource(); s.buffer = this.syn.noise; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(this.amb); s.start(0, Math.random() * 2); return { fl, g }; };
    this.lo = bed('lowpass'); this.hi = bed('highpass'); this.ride = bed('bandpass');
    const osc = (type, f, to) => { const o = c.createOscillator(); o.type = type; o.frequency.value = 60; const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = f; const g = c.createGain(); g.gain.value = 0; o.connect(fl).connect(g).connect(to); o.start(); return { o, g }; };
    this.drone = osc('sawtooth', 200, this.amb); this.eng = osc('sawtooth', 260, this.sfx);
    this.an = c.createAnalyser(); this.an.fftSize = 512; this.anBuf = new Uint8Array(512); this.voice.connect(this.an);
    this.apply(); if (this.want) this.score(this.want);
  }
  apply() {
    this.session.mute(this.prefs.muted);
    if (!this.c) return;
    const t = this.c.currentTime, duck = this.duck && FEEL.duck ? 10 ** (T.duckDb / 20) : 1;
    this.music.gain.setTargetAtTime(this.prefs.music * 0.7 * duck, t, T.duckSec);
    this.bed.gain.setTargetAtTime(this.duck ? 0.6 : 1, t, T.duckSec);
    this.sfx.gain.setTargetAtTime(this.prefs.sfx * 0.8, t, 0.05);
    this.voice.gain.setTargetAtTime(this.prefs.voice * 1.5, t, 0.05);
  }
  setDuck(d) { if (d !== this.duck) { this.duck = d; this.apply(); } }
  load(n) { return (this.bufs[n] ||= fetch(assetUrl(`audio/${n}.mp3`)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then(b => this.c.decodeAudioData(b)).catch(() => { delete this.bufs[n]; return null; })); }
  async score(n) {
    if (!TRACKS[n]) n = null;
    this.want = n; if (!this.c || (this.cur?.n ?? null) === n) return;
    if (this.cur) { const o = this.cur; o.g.gain.setTargetAtTime(0, this.c.currentTime, T.musicFadeSec / 3); o.s.stop(this.c.currentTime + T.musicFadeSec * 2); this.cur = null; }
    if (!n) return;
    const b = await this.load(n); if (!b || this.want !== n || this.cur) return;
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.loop = true; s.loopStart = 0.5; s.loopEnd = Math.min(b.duration, 0.5 + TRACKS[n]);
    g.gain.value = 0; g.gain.setTargetAtTime(1, this.c.currentTime, T.musicFadeSec / 3); s.connect(g).connect(this.music); s.start(0, 0.5);
    this.cur = { n, s, g };
    const ks = Object.keys(this.bufs); if (ks.length > 4) for (const k of ks) if (k !== n) { delete this.bufs[k]; break; }
  }
  play(name, v = 1, r = 1) {
    if (!this.syn || this.prefs.muted) return;
    const t = this.c.currentTime; if (t - (this.last[name] ?? -1) < 0.04) return; this.last[name] = t;
    this.syn.play(name, t, v, r);
  }

  // ---- speech
  duration(ch, line) { return this.on ? this.voices.entry(ch, line.k)?.[2] || 0 : 0; }
  decode(ch, k) {
    const id = ch + k; let p = this.cache.get(id);
    if (!p) { p = this.voices.clip(ch, k).then(b => b && new Promise((res, rej) => { const q = this.c.decodeAudioData(b, res, rej); q?.catch?.(rej); })).catch(() => null); this.cache.set(id, p); if (this.cache.size > 24) this.cache.delete(this.cache.keys().next().value); }
    return p;
  }
  warm(ch, line) { if (this.on && line?.k && this.voices.entry(ch, line.k)) this.decode(ch, line.k); }
  async say(ch, line) {
    this.hush(); if (!this.on || !this.voices.entry(ch, line.k)) return;
    const tok = this.tok = {}; this.speaking = { ch, line, at: this.c.currentTime, off: 0 };
    const b = await this.decode(ch, line.k);
    if (this.tok !== tok) return;
    if (!b) { this.speaking = null; return; }
    this.start(b, 0);
  }
  start(b, off) {
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.connect(g).connect(this.voice); s.start(0, off);
    Object.assign(this.speaking, { s, g, b, at: this.c.currentTime, off }); this.setDuck(true);
    s.onended = () => { if (this.speaking?.s === s) { this.ended = { line: this.speaking.line, at: this.c.currentTime }; this.speaking = null; this.setDuck(false); } };
  }
  hush() {
    const sp = this.speaking; this.tok = null; this.speaking = null; this.held = null;
    if (sp?.s) { const t = this.c.currentTime; sp.g.gain.setTargetAtTime(0, t, 0.02); sp.s.stop(t + 0.1); }
    this.setDuck(false);
  }
  pause() { const sp = this.speaking; if (!sp) return; const off = sp.b ? sp.off + this.c.currentTime - sp.at : 0; this.hush(); this.held = { ...sp, off }; }
  resume() { const h = this.held; if (!h || !this.c) return; this.held = null; if (!h.b) return this.say(h.ch, h.line); if (h.off < h.b.duration - 0.05) { this.speaking = { ch: h.ch, line: h.line }; this.tok = {}; this.start(h.b, h.off); } }
  /** Seconds into `line` by the audio clock, so subtitles never cut a voice short or trail behind it. */
  clock(line) {
    if (!this.c || this.c.state !== 'running') return null;
    const sp = this.speaking, t = this.c.currentTime;
    if (sp?.line === line) return sp.b ? sp.off + t - sp.at : t - sp.at < 1.5 ? 0 : null;
    return this.ended?.line === line ? line.dur + t - this.ended.at : null;
  }
  /** Loudness of the current speech, 0..1, or null. */
  level() {
    if (!this.speaking?.s) return null;
    this.an.getByteTimeDomainData(this.anBuf); let s = 0; for (let i = 0; i < 512; i += 4) { const x = (this.anBuf[i] - 128) / 128; s += x * x; }
    return Math.min(1, Math.sqrt(s / 128) * 7);
  }

  update(g, evs, dt) {
    if (!this.c) return;
    const t = this.c.currentTime, set = (p, v, k = 0.4) => p.setTargetAtTime(v, t, k);
    if (!g) { for (const n of [this.lo, this.hi, this.ride, this.drone, this.eng]) set(n.g.gain, 0); return; }
    for (const e of evs) for (const [n, v, r] of cuesFor(g, e)) this.play(n, v, r);
    const A = AMB[g.set.amb] || AMB.room, gust = 0.8 + Math.sin(t * 0.4) * 0.2 + Math.sin(t * 1.1) * 0.1;
    set(this.lo.g.gain, A[0] * gust); set(this.lo.fl.frequency, A[1] * (0.8 + gust * 0.3));
    set(this.hi.g.gain, A[2] || 0); if (A[3]) set(this.hi.fl.frequency, A[3]);
    set(this.drone.g.gain, A[4] || 0); if (A[5]) set(this.drone.o.frequency, A[5]);
    if (A[6] && (this.sprinkle -= dt) <= 0) { this.sprinkle = A[7] * (A[6] === 'clack' ? 1 : 0.4 + Math.random() * 1.2); if (!this.prefs.muted) this.syn.play(A[6], t, A[6] === 'type' || A[6] === 'hoof' || A[6] === 'clap' ? 0.25 : 0.8, 0.8 + Math.random() * 0.4); }
    const k = g.me.look?.critter, sp = g.task?.v === 'drive' || g.task?.v === 'pipe' ? g.me.speed : 0;
    set(this.eng.g.gain, k === 'cadillac' && g.task?.v === 'drive' ? 0.07 : 0, 0.2); set(this.eng.o.frequency, 35 + sp * 3.5, 0.2);
    set(this.ride.g.gain, (k === 'toboggan' || k === 'flatcar' || g.task?.v === 'rewind' && g.task.ui.on) ? (g.task?.v === 'rewind' ? 0.08 : Math.min(0.15, sp * 0.01)) : 0, 0.2); set(this.ride.fl.frequency, 600 + sp * 60, 0.2);
    if (k === 'wagon' && sp > 1 && (this.hoof = (this.hoof || 0) - dt * sp) <= 0) { this.hoof = 1.1; this.play('hoof', 0.6, 0.8 + Math.random() * 0.4); }
  }
}
