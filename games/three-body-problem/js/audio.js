// Voices, score, ambience and synthesized effects.
import { audioSession } from '../../audio-session.js';
import { TRACKS } from './tracks.js';
import { VOICES } from './voices.js';
import { T } from './tuning.js';

const REV = '17b700e1'; // content hash written by tests/three-body-problem/stamp.mjs
const url = p => new URL(`../assets/${p}?v=${REV}`, import.meta.url).href;
const hz = m => 440 * 2 ** ((m - 69) / 12);
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
export const step = n => SCALE[Math.max(0, Math.min(SCALE.length - 1, n))];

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
  // A held tone with vibrato, for creatures and crowds.
  wail(t, f0, f1, dur, g, { type = 'sawtooth', lp = 900, vib = 5, depth = 0.02, a = 0.3, wet = 0.7 } = {}) {
    const c = this.c, s = c.createOscillator(), l = c.createOscillator(), d = c.createGain(), f = c.createBiquadFilter(), e = c.createGain();
    s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6); s.frequency.exponentialRampToValueAtTime(f0 * 0.9, t + dur);
    l.frequency.value = vib; d.gain.value = f0 * depth; l.connect(d).connect(s.frequency);
    f.type = 'lowpass'; f.frequency.value = lp; e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.setValueAtTime(g, t + dur * 0.6); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(e).connect(this.out); const w = c.createGain(); w.gain.value = wet; e.connect(w).connect(this.verb);
    s.start(t); l.start(t); s.stop(t + dur + 0.05); l.stop(t + dur + 0.05);
  }
  play(name, t = this.c.currentTime, v = 1, r = 1) {
    const T = (dt, ...a) => this.tone(t + dt, ...a), H = (dt, ...a) => this.hiss(t + dt, ...a), B = (dt, m, g, d) => this.bell(t + dt, m, g * v, d);
    switch (name) {
      // interface
      case 'ui': T(0, 520, 480, 0.05, 0.05 * v, 'triangle', { wet: 0.05 }); H(0, 0.03, 0.04 * v, 'bandpass', 3000, 3000, { wet: 0 }); break;
      case 'choose': T(0, 110, 70, 0.5, 0.25 * v, 'sine', { wet: 0.4 }); B(0, 62, 0.06, 1.4); H(0, 0.2, 0.05 * v, 'bandpass', 1800, 600); break;
      case 'remember': B(0, 74, 0.05, 2); B(0.18, 73, 0.04, 2); T(0, 73, 73, 1.6, 0.08 * v, 'sine', { a: 0.2, wet: 0.5 }); break;
      case 'offer': H(0, 0.6, 0.06 * v, 'bandpass', 300, 1200, { a: 0.3 }); T(0, 146, 146, 0.8, 0.06 * v, 'sine', { a: 0.1, wet: 0.5 }); break;
      case 'tick': H(0, 0.025, 0.12 * v, 'bandpass', 2400 * r, 2400 * r, { q: 6, wet: 0.05 }); break;
      case 'heart': T(0, 70, 42, 0.14, 0.4 * v); T(0.2, 62, 40, 0.16, 0.3 * v); break;
      case 'use': H(0, 0.12, 0.08 * v, 'bandpass', 1500 * r, 2400 * r, { a: 0.02 }); B(0.02, 69, 0.04, 0.8); break;
      case 'fact': B(0, 76, 0.05, 1); B(0.08, 83, 0.04, 1.2); break;
      case 'card': for (let i = 0; i < 5; i++) H(i * 0.07 + (i % 2) * 0.02, 0.03, 0.12 * v, 'bandpass', 2200 + i * 150, 1800, { q: 3, wet: 0.05 }); B(0.4, 96, 0.025, 0.8); break;
      case 'deny': T(0, 150, 130, 0.1, 0.08 * v, 'triangle', { wet: 0.05 }); break;
      case 'right': [69, 73, 76, 81].forEach((m, i) => B(i * 0.08, m, 0.06, 1.4)); break;
      case 'wrong': T(0, 170, 150, 0.25, 0.1 * v, 'triangle'); T(0.12, 160, 135, 0.3, 0.09 * v, 'triangle'); break;
      case 'key': T(0, 900 * r, 900 * r, 0.07, 0.05 * v, 'square', { lp: 2500, wet: 0.05 }); break;
      // instruments and skies
      case 'mote': B(0, 74 + r, 0.07, 1.4); B(0.06, 81 + r, 0.04, 1.2); H(0, 0.4, 0.05 * v, 'bandpass', 1500, 4000, { a: 0.1 }); break;
      case 'reveal': [38, 45, 50, 53].forEach(m => T(0, hz(m), hz(m), 3.5, 0.07 * v, 'sawtooth', { lp: 700, a: 0.8, wet: 0.7 })); T(0, 60, 30, 2.5, 0.4 * v, 'sine', { a: 0.2 }); H(0, 2.5, 0.1 * v, 'bandpass', 200, 2000, { a: 1, wet: 0.6 }); break;
      case 'dread': [40, 41, 46].forEach(m => T(0, hz(m), hz(m - 1), 2.4, 0.08 * v, 'sawtooth', { lp: 600, a: 0.3, wet: 0.7 })); T(0, 70, 30, 1.5, 0.4 * v); break;
      case 'uncanny': [1568, 1661, 2349].forEach((f, i) => T(i * 0.1, f, f * 0.97, 1.8, 0.025 * v, 'sine', { a: 0.5, wet: 0.8 })); H(0, 1.5, 0.06 * v, 'bandpass', 5000, 3000, { q: 8, a: 0.5, wet: 0.8 }); break;
      case 'white': H(0, 2, 0.25 * v, 'highpass', 500, 6000, { a: 0.4, wet: 0.6 }); T(0, 2000, 2000, 2, 0.03 * v, 'sine', { a: 0.3, wet: 0.6 }); T(0, 80, 30, 1.5, 0.4 * v); break;
      case 'black': T(0, 90, 25, 1.6, 0.5 * v, 'sine', { wet: 0.5 }); H(0, 1.2, 0.15 * v, 'lowpass', 1200, 60); break;
      case 'gold': [62, 69, 74, 78, 81].forEach((m, i) => { T(i * 0.08, hz(m), hz(m), 3, 0.04 * v, 'sawtooth', { lp: 1500, a: 0.6, wet: 0.7 }); B(i * 0.1, m + 12, 0.04, 2); }); break;
      case 'link': T(0, 200 + r * 20, 400 + r * 40, 0.3, 0.1 * v, 'sawtooth', { lp: 1500, wet: 0.5 }); B(0, 57 + r, 0.06, 1.2); break;
      case 'shutter': H(0, 0.02, 0.4 * v, 'bandpass', 3500, 3500, { q: 3, wet: 0.05 }); T(0, 1800, 900, 0.03, 0.08 * v, 'square', { lp: 4000 }); H(0.07, 0.03, 0.35 * v, 'bandpass', 2200, 2200, { q: 3, wet: 0.05 }); for (let i = 0; i < 4; i++) H(0.25 + i * 0.04, 0.015, 0.12 * v, 'bandpass', 3000, 3000, { q: 4, wet: 0 }); break;
      case 'sky': T(0, 55, 82, 2.6, 0.16 * v, 'sawtooth', { lp: 400, a: 1, wet: 0.7 }); T(0, 110.5, 165, 2.6, 0.06 * v, 'triangle', { a: 1, wet: 0.8 }); H(0, 2.4, 0.1 * v, 'bandpass', 200, 1400, { a: 1.2, wet: 0.6 }); break;
      case 'frost': H(0, 2, 0.12 * v, 'bandpass', 3000, 700, { q: 3, a: 0.6, wet: 0.7 }); [2093, 2637, 3136].forEach((f, i) => T(i * 0.15, f, f, 1.5, 0.015 * v, 'sine', { a: 0.4, wet: 0.9 })); break;
      case 'blaze': H(0, 2.6, 0.35 * v, 'lowpass', 150, 2500, { a: 0.8, wet: 0.5 }); T(0, 40, 60, 2.5, 0.35 * v, 'sawtooth', { lp: 300, a: 0.6 }); break;
      case 'count': for (let i = 0; i < 6; i++) T(i * 0.06, 2000 + (i % 3) * 700, 2000, 0.04, 0.03 * v, 'square', { lp: 5000 }); this.play('dread', t, v * 0.6); break;
      case 'still': T(0, 1200, 1200, 1.2, 0.03 * v, 'sine', { wet: 0.6 }); T(0, 100, 50, 0.6, 0.3 * v); break;
      case 'morse': T(0, 700, 700, r, 0.07 * v, 'sine', { a: 0.008, wet: 0.1 }); break;
      case 'pulse': T(0, 70, 55, r + 0.15, 0.4 * v, 'sine', { a: 0.02, wet: 0.4 }); T(0, 140, 110, r + 0.1, 0.08 * v, 'triangle', { a: 0.02, wet: 0.5 }); break;
      case 'lock': T(0, 880, 1320, 0.12, 0.05 * v, 'sine', { wet: 0.3 }); break;
      case 'tuned': [64, 71, 76].forEach((m, i) => T(i * 0.07, hz(m), hz(m), 0.9, 0.07 * v, 'triangle', { wet: 0.5 })); B(0.2, 88 + r, 0.04, 1.4); break;
      case 'strike': T(0, 900, 500, 0.05, 0.25 * v, 'triangle', { wet: 0.1 }); H(0, 0.03, 0.2 * v, 'bandpass', 1800, 1800, { q: 2, wet: 0.1 }); break;
      case 'clack': T(0, 2600 * r, 2400 * r, 0.04, 0.2 * v, 'sine', { wet: 0.15 }); T(0, 4100 * r, 4000, 0.02, 0.1 * v, 'sine', { wet: 0.1 }); H(0, 0.015, 0.3 * v, 'highpass', 3000, 3000, { wet: 0.1 }); break;
      case 'cushion': T(0, 160 * r, 90, 0.1, 0.25 * v, 'sine', { wet: 0.1 }); H(0, 0.05, 0.12 * v, 'lowpass', 600, 200, { wet: 0.1 }); break;
      case 'pot': T(0, 200, 80, 0.15, 0.35 * v); H(0.05, 0.5, 0.15 * v, 'lowpass', 400, 150, { a: 0.1 }); T(0.5, 2400, 2300, 0.04, 0.08 * v); break;
      case 'pluck': { const f = hz(50 + r); T(0, f * 1.02, f, 2.6, 0.16 * v, 'sawtooth', { lp: 1800, glide: 0.08, wet: 0.5 }); T(0, f * 2, f * 2, 1.8, 0.08 * v, 'triangle', { wet: 0.5 }); T(0, f * 3.01, f * 3, 1, 0.04 * v, 'sine', { wet: 0.6 }); H(0, 0.03, 0.15 * v, 'bandpass', 2500, 2500, { q: 2 }); } break;
      case 'slack': T(0, 140, 70, 0.4, 0.12 * v, 'sawtooth', { lp: 500 }); break;
      case 'placed': T(0, 80, 50, 0.6, 0.3 * v); B(0, 62 + r, 0.07, 2); H(0, 0.5, 0.06 * v, 'bandpass', 400, 2000, { a: 0.1, wet: 0.5 }); break;
      case 'orbit': [50, 57, 62, 66, 69].forEach((m, i) => T(i * 0.12, hz(m), hz(m), 4, 0.035 * v, 'sawtooth', { lp: 900, a: 1.2, wet: 0.8 })); H(0, 3, 0.06 * v, 'bandpass', 300, 2400, { a: 1.5, wet: 0.7 }); break;
      case 'gate': T(0, 120, 70, 0.2, 0.4 * v); H(0, 0.15, 0.15 * v, 'bandpass', 800, 2000, { a: 0.03 }); B(0.05, 69 + r, 0.05, 1); break;
      case 'press': H(0, 0.03, 0.35 * v, 'bandpass', 1500, 1500, { q: 2 }); T(0, 140, 60, 0.2, 0.4 * v); break;
      case 'shelter': H(0, 0.8, 0.08 * v, 'lowpass', 1200, 300, { a: 0.2 }); B(0, 69, 0.03, 1.2); break;
      case 'cannon': T(0, 900 * r, 50, 0.7, 0.2 * v, 'sawtooth', { lp: 3000, wet: 0.5 }); T(0, 120, 30, 0.8, 0.5 * v); H(0, 0.6, 0.2 * v, 'lowpass', 4000, 200, { wet: 0.5 }); break;
      case 'push': T(0, 110 * r, 50, 0.3, 0.4 * v); H(0, 0.5, 0.2 * v, 'lowpass', 900, 150, { a: 0.03 }); break;
      // action
      case 'qte': T(0, 120, 60, 0.3, 0.35 * v); H(0, 0.4, 0.1 * v, 'bandpass', 400, 3000, { a: 0.3 }); break;
      case 'shot': H(0, 0.25, 0.7 * v, 'lowpass', 6000 * r, 300, { wet: 0.6 }); H(0, 0.05, 0.4 * v, 'highpass', 2000); T(0, 160 * r, 40, 0.25, 0.7 * v); break;
      case 'shots': this.play('shot', t, v, r); this.play('shot', t + 0.25, v * 0.9, r * 0.95); break;
      case 'chop': T(0, 130 * r, 45, 0.22, 0.55 * v); H(0, 0.18, 0.35 * v, 'bandpass', 900 * r, 250, { q: 1.2 }); H(0.03, 0.12, 0.15 * v, 'bandpass', 2500, 1200); break;
      case 'hit': T(0, 130, 38, 0.3, 0.7 * v); H(0, 0.16, 0.4 * v, 'lowpass', 3000, 300); break;
      case 'hurt': T(0, 140, 60, 0.22, 0.5 * v, 'triangle'); H(0, 0.15, 0.3 * v, 'lowpass', 1200, 200); break;
      case 'warn': T(0, 660, 880, 0.14, 0.06 * v, 'triangle'); T(0.14, 660, 880, 0.14, 0.06 * v, 'triangle'); break;
      case 'perfect': H(0, 0.6, 0.12 * v, 'bandpass', 3000, 400, { a: 0.05 }); B(0, 93, 0.05, 1); break;
      case 'miss': T(0, 120, 90, 0.2, 0.12 * v, 'triangle'); break;
      case 'boom': T(0, 90 * r, 28, 1.1, 0.7 * v, 'sine', { wet: 0.4 }); H(0, 1.4, 0.5 * v, 'lowpass', 2400, 80, { wet: 0.5 }); break;
      case 'crash': this.play('hit', t, v); [1, 1.41, 2.3, 3.1].forEach((h, i) => T(0.02 * i, 310 * h * r, 300 * h * r, 0.5, 0.05 * v, 'square', { lp: 3000 })); H(0, 0.8, 0.3 * v, 'bandpass', 2500, 600, { wet: 0.4 }); break;
      case 'orb': [72, 79, 84].forEach((m, i) => B(i * 0.05, m + r, 0.06, 1.4)); H(0, 0.6, 0.1 * v, 'bandpass', 600, 3000, { a: 0.1 }); break;
      case 'burn': this.play('boom', t, v * 0.8, r); [76, 83, 88].forEach((m, i) => B(i * 0.05, m, 0.06, 1.6)); break;
      case 'fail': [57, 53, 50].forEach((m, i) => T(i * 0.25, hz(m), hz(m) * 0.98, 1.2, 0.08 * v, 'sawtooth', { lp: 700, a: 0.1, wet: 0.6 })); T(0, 80, 30, 1.2, 0.4 * v); break;
      case 'done': [62, 69, 74].forEach((m, i) => B(i * 0.14, m + 12, 0.05, 2.2)); break;
      case 'aid': [67, 74, 79].forEach((m, i) => B(i * 0.1, m, 0.07, 1.4)); break;
      case 'breach': T(0, 400, 200, 1.2, 0.08 * v, 'sawtooth', { lp: 1200, a: 0.2, wet: 0.6 }); T(0, 424, 212, 1.2, 0.06 * v, 'sawtooth', { lp: 1200, a: 0.2, wet: 0.6 }); break;
      // the world
      case 'step': H(0, 0.06, 0.07 * v, 'lowpass', 700 * r, 200, { wet: 0.08 }); T(0, 110 * r, 70, 0.05, 0.05 * v, 'sine', { wet: 0 }); break;
      case 'stepSoft': H(0, 0.1, 0.05 * v, 'bandpass', 1200 * r, 600, { a: 0.02, wet: 0.02 }); break;
      case 'stepWood': T(0, 150 * r, 90, 0.08, 0.1 * v, 'sine', { wet: 0.1 }); H(0, 0.04, 0.05 * v, 'bandpass', 900 * r, 500, { wet: 0.1 }); break;
      case 'stepMetal': T(0, 220 * r, 210 * r, 0.15, 0.03 * v, 'triangle', { wet: 0.2 }); H(0, 0.06, 0.07 * v, 'bandpass', 1500 * r, 800, { wet: 0.15 }); break;
      case 'click': H(0, 0.02, 0.3 * v, 'bandpass', 3000, 3000, { q: 4 }); H(0.08, 0.03, 0.25 * v, 'bandpass', 1800, 1800, { q: 4 }); break;
      case 'clunk': for (let i = 0; i < 3; i++) { T(i * 0.35, 120 - i * 10, 50, 0.2, 0.5 * v); H(i * 0.35, 0.08, 0.3 * v, 'bandpass', 900, 500, { q: 2, wet: 0.4 }); } break;
      case 'creak': this.wail(t, 180, 320, 1.1, 0.05 * v, { lp: 1400, vib: 23, depth: 0.15, a: 0.2, wet: 0.4 }); break;
      case 'bulkhead': H(0, 2.2, 0.25 * v, 'lowpass', 300, 150, { a: 0.3, wet: 0.4 }); T(0, 45, 55, 2.2, 0.2 * v, 'sawtooth', { lp: 200, a: 0.3 }); this.play('clunk', t, v * 0.6); break;
      case 'chime': B(0, 88, 0.06, 0.6); B(0.15, 93, 0.06, 0.9); break;
      case 'klaxon': for (let i = 0; i < 3; i++) T(i * 0.8, 300, 600, 0.7, 0.1 * v, 'sawtooth', { lp: 1800, a: 0.1, wet: 0.6 }); break;
      case 'buzz': for (let i = 0; i < 2; i++) T(i * 0.6, 150, 150, 0.4, 0.12 * v, 'square', { lp: 500, a: 0.02, wet: 0 }); break;
      case 'zap': H(0, 0.6, 0.35 * v, 'bandpass', 3500, 600, { q: 0.7 }); for (let i = 0; i < 8; i++) T(i * 0.06, 100 + (i % 3) * 400, 60, 0.05, 0.15 * v, 'sawtooth', { lp: 3000 }); break;
      case 'thrum': T(0, 55, 110, 1.6, 0.2 * v, 'sawtooth', { lp: 500, a: 0.8, wet: 0.4 }); T(0, 111, 222, 1.6, 0.08 * v, 'sine', { a: 0.8 }); break;
      case 'splash': H(0, 0.9, 0.35 * v, 'bandpass', 1500, 400, { a: 0.02, wet: 0.3 }); T(0, 200, 80, 0.2, 0.3 * v); break;
      case 'chant': for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) this.wail(t + k * 0.6 + i * 0.02, 110 + i * 17, 115 + i * 17, 0.5, 0.03 * v, { lp: 700, a: 0.08 }); break;
      case 'distant': for (let i = 0; i < 5; i++) { const d = [0, 0.18, 0.5, 0.62, 1.1][i]; H(d, 0.2, 0.3 * v, 'lowpass', 700, 150, { wet: 0.9 }); T(d, 110, 50, 0.15, 0.25 * v, 'sine', { wet: 0.8 }); } break;
      case 'powerdown': T(0, 400, 25, 2.6, 0.12 * v, 'sawtooth', { lp: 1200, wet: 0.4 }); T(0, 800, 50, 2.4, 0.05 * v, 'sine'); H(0, 2, 0.1 * v, 'lowpass', 2000, 80); this.play('clunk', t, v * 0.5); break;
      case 'transmit': T(0, 60, 480, 3, 0.14 * v, 'sawtooth', { lp: 1500, a: 0.5, wet: 0.6 }); T(0, 90, 720, 3, 0.08 * v, 'sine', { a: 0.5, wet: 0.6 }); H(0, 3, 0.15 * v, 'bandpass', 300, 5000, { a: 1, wet: 0.6 }); T(2.4, 90, 25, 2, 0.5 * v, 'sine', { wet: 0.6 }); break;
      case 'treefall': for (let i = 0; i < 8; i++) H(i * 0.15 + (i % 3) * 0.04, 0.06, 0.25 * v, 'bandpass', 1200 + (i % 4) * 400, 600, { q: 2 }); this.wail(t, 120, 220, 1.6, 0.05 * v, { lp: 900, vib: 19, depth: 0.12 }); H(0.8, 1.3, 0.25 * v, 'bandpass', 400, 1500, { a: 1 }); this.play('boom', t + 2, v, 0.8); H(2, 1.5, 0.3 * v, 'lowpass', 3000, 200, { wet: 0.5 }); break;
      case 'groan2': this.wail(t, 70, 130, 3.5, 0.12 * v, { lp: 700, vib: 11, depth: 0.08, a: 0.6, wet: 0.8 }); this.wail(t + 0.4, 900, 1400, 2.6, 0.02 * v, { lp: 3000, vib: 17, depth: 0.05, a: 0.8 }); break;
      case 'murmur': for (let i = 0; i < 4; i++) this.wail(t + i * 0.3, 120 * r + i * 25, 140 * r + i * 20, 0.9, 0.012 * v, { lp: 600, vib: 6, depth: 0.06, a: 0.2 }); break;
      case 'rotor': H(0, 0.07, 0.16 * v, 'lowpass', 400, 150, { wet: 0.1 }); break;
      case 'swarm': H(0, 4, 0.12 * v, 'bandpass', 3500, 4500, { q: 2, a: 1.5 }); for (let i = 0; i < 4; i++) this.wail(t + i * 0.3, 180 + i * 37, 200 + i * 30, 3.5, 0.015 * v, { lp: 1500, vib: 30, depth: 0.05, a: 1 }); break;
      case 'bird': for (let i = 0; i < 3; i++) T(i * 0.13, 2800 * r, 3600 * r, 0.08, 0.015 * v, 'sine', { wet: 0.5 }); break;
      case 'drip': T(0, 900 * r, 1800 * r, 0.06, 0.03 * v, 'sine', { wet: 0.9 }); break;
      case 'groan': this.wail(t, 60 * r, 80 * r, 3, 0.08 * v, { lp: 250, a: 1.2, wet: 1 }); break;
    }
  }
}

const FX = { white: 'white', black: 'black', red: 'dread', quake: 'boom', shadow: 'dread', cold: 'frost', mono: 'uncanny', glitch: 'zap', dusk: 'gold' };
const SFX = { creak: 'groan2' };
const SHOW = { fall: 'treefall', beam: 'thrum', husk: 'slack', shaft: 'gold', wave: 'breach', soldiers: 'gate', formation: 'reveal', computing: 'thrum', lockup: 'wrong', syzygy: 'reveal', swing: 'groan', halt: 'clunk', ring: 'gold', ignition: 'blaze', troops: 'hit', zither: 'pluck', ship: 'groan', cut: 'boom', earth: 'gold', sophon: 'uncanny', lock: 'zap', swarm: 'swarm' };
const SKY = { smallsun: 'frost', night: 'frost', two: 'gold', stable: 'gold', giant: 'blaze', inferno: 'blaze', trisolar: 'blaze', dawn: 'sky', dusk: 'sky', ash: 'black', syzygy: 'dread', cmb: 'uncanny', flicker: 'dread', threads: 'uncanny', solids: 'reveal', mirror: 'dread', shards: 'crash', sheet: 'reveal', fleet: 'gold', low: 'sky' };
const PRESS = { give: 'choose', answer: 'choose', sign: 'choose', read: 'card', stop: 'press', goggles: 'click', text: 'chime', release: 'clunk', transmit: 'press', unfold: 'thrum' };

// Which effects a simulation event makes: [name, volume, pitch].
export function cuesFor(g, e, r = 0.92 + Math.random() * 0.16) {
  switch (e.type) {
    case 'cmd': {
      const [x] = e.a;
      if (e.c === 'sfx') return g.scene?.set === 'forest' && x === 'crash' ? [] : [[SFX[x] || x, 1, 1]];
      if (e.c === 'fx') return FX[x] ? [[FX[x], 1, 1]] : [];
      if (e.c === 'show') return SHOW[x] ? [[SHOW[x], 0.9, x === 'zither' ? 0 : 1]] : [];
      if (e.c === 'sky') return SKY[x] ? [[SKY[x], 0.8, 1]] : [];
      if (e.c === 'count') return x === 'off' ? [] : x === 'stop' ? [['still', 1, 1]] : [['count', 1, 1]];
      return [];
    }
    case 'beat': return e.back ? [] : e.beat.k === 'choice' ? [['offer', 1, 1]] : e.beat.mode === 'play' ? [['offer', 0.7, 1]] : [];
    case 'chose': return [['choose', 1, 1]];
    case 'use': return g.scene?.set === 'forest' && /^b[12]$/.test(e.t.at) ? [['chop', 0.8, r]] : [['use', 1, r]];
    case 'fact': return [['fact', 0.8, 1]];
    case 'card': return [['card', 0.8, 1]];
    case 'press': return [[PRESS[e.kind] || 'press', 1, 1]];
    case 'qte': return [['qte', 1, 1]];
    case 'act': return [['shots', 1, r], ...(e.perfect ? [['perfect', 0.7, 1]] : [])];
    case 'miss': return [['miss', 1, 1], ['hurt', 0.5, r]];
    case 'shove': return [['push', 0.4, r]];
    case 'hurt': return [['crash', 1, r]];
    case 'fail': return [['fail', 1, 1]];
    case 'shot': return e.hit ? [['cannon', 0.8, r], ['boom', 0.5, r * 1.3]] : [['cannon', 0.6, r]];
    case 'mote': return e.kind === 'debris' ? [['push', 1, r]] : [['mote', 1, step(e.n - 1)]];
    case 'link': return [['link', 1, step(e.n - 1)]];
    case 'sketched': return e.kind === 'photo' ? [['shutter', 1, 1]] : [['mote', 1, 0]];
    case 'warn': return [['warn', 1, 1]];
    case 'shelter': return [['shelter', 1, 1]];
    case 'gate': return [['gate', 1, step(e.n - 1)]];
    case 'morse': return [[e.kind === 'sky' ? 'pulse' : 'morse', 1, T.morseUnitS * (e.long ? 3 : 1)]];
    case 'decoded': return [['chime', 0.6, 1]];
    case 'lock': return [['lock', 0.8, 1]];
    case 'tuned': return [['tuned', 1, step(e.n - 1)]];
    case 'strike': return [['strike', 0.5 + e.p * 0.5, 1]];
    case 'clack': return [['clack', Math.min(1, 0.3 + e.v * 0.3), r]];
    case 'cushion': return [['cushion', 0.7, r]];
    case 'pot': return [['pot', 1, 1]];
    case 'potted': return e.law ? [['uncanny', 1, 1]] : [['right', 0.6, 1]];
    case 'missed': return [['miss', 1, 1]];
    case 'rack': return [['clack', 0.5, 0.9]];
    case 'pluck': return [['pluck', e.perfect ? 1.2 : 1, step(e.n)]];
    case 'slack': return [['slack', 1, 1]];
    case 'placed': return [['placed', 1, step(e.n * 2)]];
    case 'orbit': return [['orbit', 1, 1]];
    case 'bred': return [['tuned', 0.8, step(e.n)]];
    case 'tear': return [['boom', 1, 0.8], ['crash', 0.6, 0.6]];
    case 'orb': return e.kind === 'intercept' ? [['burn', 0.8, r]] : [['orb', 1, step(e.n - 1)]];
    case 'orbMiss': return [['miss', 0.6, 1]];
    case 'right': return [['right', 1, 1]];
    case 'wrong': return [['wrong', 1, 1]];
    case 'deny': return [['deny', 0.6, 1]];
    case 'key': return [['key', 1, 0.8 + Math.max(0, e.d) * 0.06]];
    case 'aid': return [['aid', 1, 1]];
    case 'done': return [['done', 0.8, 1]];
  }
  return [];
}

// low bed [Hz, gain], high bed [Hz, gain], hum [Hz, gain], swell, occasional sound
const AMB = {
  room: [220, 0.05, 3000, 0, 0, 0], hum: [260, 0.06, 3000, 0.004, 60, 0.03], hall: [160, 0.1, 3000, 0, 50, 0.03, 0, 'groan'],
  canteen: [500, 0.06, 3000, 0, 0, 0, 0.3, 'murmur'], crowd: [600, 0.12, 2500, 0.01, 0, 0, 0.4, 'murmur'], house: [180, 0.04, 3000, 0, 0, 0], night: [200, 0.05, 5000, 0.006, 0, 0],
  forest: [600, 0.07, 4000, 0.012, 0, 0, 0.5, 'bird'], garden: [700, 0.05, 4000, 0.01, 0, 0, 0.4, 'bird'], wind: [450, 0.14, 3000, 0.01, 0, 0, 0.6],
  sea: [500, 0.16, 2000, 0.02, 0, 0, 0.8], lake: [400, 0.07, 3000, 0.006, 0, 0, 0.6, 'bird'], rotor: [300, 0.14, 3000, 0.01, 48, 0.05],
  city: [200, 0.1, 3000, 0, 50, 0.02, 0.2], space: [400, 0.08, 5000, 0.015, 55, 0.03, 0.5],
};
const STEP = { hard: 'step', soft: 'stepSoft', sand: 'stepSoft', wood: 'stepWood', metal: 'stepMetal' };

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.bufs = {}; this.want = null; this.cur = null; this.stepT = 0; this.occT = 4; this.beatT = 0; this.last = {}; this.t = 0;
    this.packs = new Map(); this.clips = new Map(); this.chapter = null; this.line = null;
    this.session = audioSession({ muted: prefs.muted, gain: 0.9, connect: (c, o) => this.connect(c, o) });
  }
  connect(c, out) {
    this.c = c;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 3; comp.connect(out);
    this.music = c.createGain(); this.sfx = c.createGain(); this.amb = c.createGain(); this.voice = c.createGain();
    this.music.connect(comp); this.sfx.connect(comp); this.amb.connect(this.sfx); this.voice.connect(out);
    this.syn = new Synth(c, this.sfx);
    const bed = type => { const s = c.createBufferSource(); s.buffer = this.syn.noise; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(this.amb); s.start(0, Math.random()); return { fl, g }; };
    this.low = bed('lowpass'); this.high = bed('highpass');
    const osc = (type, lp) => { const o = c.createOscillator(); o.type = type; o.frequency.value = 55; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; const g = c.createGain(); g.gain.value = 0; o.connect(f).connect(g).connect(this.amb); o.start(); return { o, g }; };
    this.hum = osc('sawtooth', 160); this.eng = osc('sawtooth', 260); this.dial = osc('sine', 4000); this.stat = bed('bandpass'); this.stat.fl.frequency.value = 1800;
    this.apply(); if (this.want) this.score(this.want);
    const w = this.line; if (w?.waiting) { this.line = null; const d = this.durOf(w.line.b.id); if (d && w.line.t < w.line.dur * 0.7) { w.line.voiced = true; w.line.dur = d; w.line.t = 0; this.say(w.line); } }
  }
  get on() { return !!this.c && !this.prefs.muted; }
  apply() {
    this.session.mute(this.prefs.muted);
    if (!this.c) return;
    const t = this.c.currentTime;
    this.music.gain.setTargetAtTime(this.prefs.music * 0.55 * (this.duck ? 0.45 : 1), t, this.duck ? 0.15 : 0.6);
    this.sfx.gain.setTargetAtTime(this.prefs.sfx * 0.8, t, 0.05);
    this.amb.gain.setTargetAtTime(this.duck ? 0.6 : 1, t, 0.3);
    this.voice.gain.setTargetAtTime(this.prefs.voice * 1.3, t, 0.05);
  }
  setDuck(d) { if (d !== this.duck) { this.duck = d; this.apply(); } }
  fetch(p) { return fetch(url(p)).then(r => { if (!r.ok) throw new Error(p); return r.arrayBuffer(); }); }
  decode(b) { return new Promise((ok, no) => { const p = this.c.decodeAudioData(b, ok, no); p?.catch?.(no); }); }

  // ---------------------------------------------------------------- score
  load(n) { return (this.bufs[n] ||= this.fetch(`music/${n}.mp3`).then(b => this.decode(b)).catch(() => { delete this.bufs[n]; return null; })); }
  async score(mood) {
    const n = TRACKS[mood] ? mood : null;
    this.want = n; if (!this.c || this.cur?.n === n) return;
    if (this.cur) { const o = this.cur; o.g.gain.setTargetAtTime(0, this.c.currentTime, 0.7); o.s.stop(this.c.currentTime + 4); this.cur = null; }
    if (!n) return;
    const b = await this.load(n); if (!b || this.want !== n || this.cur) return;
    // decoded music is large; keep only a few tracks
    const keys = Object.keys(this.bufs); if (keys.length > 3) for (const k of keys) if (k !== n) { delete this.bufs[k]; break; }
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.loop = true; s.loopStart = 0.5; s.loopEnd = Math.min(b.duration, 0.5 + TRACKS[n]);
    g.gain.value = 0; g.gain.setTargetAtTime(1, this.c.currentTime, 0.8); s.connect(g).connect(this.music); s.start(0, 0.5);
    this.cur = { n, s, g };
  }
  // ---------------------------------------------------------------- voices
  pack(ch) {
    if (!VOICES[ch]) return null;
    let p = this.packs.get(ch);
    if (p?.failed && performance.now() - p.failed > 10000) p = null;
    if (!p) {
      p = new Pack(VOICES[ch]); this.packs.set(ch, p);
      const get = () => p.fill(url(`voice/${ch}.bin`));
      get().catch(() => new Promise(r => setTimeout(r, 700)).then(get)).catch(() => p.fail());
      for (const k of this.packs.keys()) if (this.packs.size > 3 && k !== this.chapter && k !== ch) { this.packs.get(k).fail(); this.packs.delete(k); }
    }
    return p;
  }
  // Resolves once the given line of a chapter can be heard.
  enter(ch, id) {
    if (ch !== this.chapter) { this.chapter = ch; this.clips.clear(); }
    const p = this.pack(ch), e = VOICES[ch]?.[id];
    return p ? p.when(e) : Promise.resolve(false);
  }
  // Seconds of speech for a line, or 0 when it will only be read.
  durOf(id) {
    const e = VOICES[this.chapter]?.[id]; if (!e || !this.on || !(this.prefs.voice > 0)) return 0;
    const p = this.pack(this.chapter);
    return p.has(e) || (!p.failed && !p.slow) ? e[2] : 0;
  }
  clip(id) {
    const e = VOICES[this.chapter]?.[id], p = this.packs.get(this.chapter);
    if (!e || !p || !this.c) return null;
    let job = this.clips.get(id);
    if (!job) {
      const clips = this.clips;
      job = p.when(e).then(ok => (ok ? this.decode(p.bytes(e)) : null)).then(b => { job.buf = b; return b; }).catch(() => null).then(b => { if (!b && clips.get(id) === job) clips.delete(id); return b; });
      clips.set(id, job);
      if (clips.size > 10) clips.delete(clips.keys().next().value);
    }
    return job;
  }
  warm(ids) { if (this.on && this.prefs.voice > 0) for (const id of ids) this.clip(id); }
  async say(line) {
    this.hush();
    if (!line.voiced) { if (!this.c) this.line = { line, waiting: true }; return; }
    const me = this.line = { line }, p = this.packs.get(this.chapter);
    const job = this.clip(line.b.id);
    let b = job?.buf;
    if (!b && job) {
      // hold the line while its clip is on the way
      line.held = true; line.t = 0;
      let timer; b = await Promise.race([job, new Promise(r => { timer = setTimeout(r, T.voiceHoldMs, undefined); })]); clearTimeout(timer);
      if (b === undefined && p) p.slow = true; // stop holding later lines until the pack catches up
      if (this.line !== me) return;
      line.held = false;
    }
    if (this.line !== me) return;
    if (!b) { line.voiced = false; line.dur = Math.max(line.dur, T.lineMinS); return; }
    if (p) p.slow = false;
    const s = me.s = this.c.createBufferSource(), g = me.g = this.c.createGain(); s.buffer = b; s.connect(g).connect(this.voice);
    me.env = envelope(b); me.at = this.c.currentTime; line.t = 0; line.dur = b.duration;
    s.start(); this.setDuck(true);
  }
  hush() {
    const l = this.line; this.line = null;
    if (l) l.line.held = false;
    if (l?.s) { l.g.gain.setTargetAtTime(0, this.c.currentTime, 0.02); try { l.s.stop(this.c.currentTime + 0.1); } catch { /* ended */ } }
    if (l?.s) this.unduck = 0.8; else if (!(this.unduck > 0)) this.setDuck(false);
  }
  // Loudness of the current line, for lip movement. -1 when nothing is playing.
  level() { const l = this.line; if (!l?.s) return -1; return l.env[Math.floor((this.c.currentTime - l.at) * 50)] || 0; }
  // Seconds into the recording of the current line, or -1.
  clock(line) { const l = this.line; return l?.s && l.line === line ? this.c.currentTime - l.at : -1; }

  play(name, v = 1, r = 1) {
    if (!this.syn || this.prefs.muted) return;
    const t = this.c.currentTime; if (t - (this.last[name] || -1) < 0.04) return; this.last[name] = t;
    this.syn.play(name, t, v, r);
  }
  update(g, evs, dt) {
    if (!this.c) return;
    const t = this.c.currentTime, set = (p, v, k = 0.4) => p.setTargetAtTime(v, t, k);
    if (!g) { for (const b of [this.low, this.high, this.hum, this.eng, this.dial, this.stat]) set(b.g.gain, 0); this.unduck = 0; this.setDuck(false); return; }
    if (this.unduck > 0 && (this.unduck -= dt) <= 0 && !this.line?.s) this.setDuck(false);
    this.t += dt;
    const sp = this.line; if (sp?.s && g.line === sp.line && this.c.state === 'running') { const at = t - sp.at; if (at > sp.line.t + 0.1) sp.line.t = at; }
    for (const e of evs) for (const [n, v, r] of cuesFor(g, e)) this.play(n, v, r);
    const A = AMB[g.L.amb] || AMB.room, B = g.beat, sw = 1 + (A[6] || 0) * Math.sin(this.t * 0.5) * Math.sin(this.t * 0.23 + 1);
    const fly = B?.k === 'fly';
    set(this.low.fl.frequency, fly ? 500 + B.boost * 700 : A[0]); set(this.low.g.gain, A[1] * sw + (fly ? 0.1 : 0));
    set(this.high.fl.frequency, A[2]); set(this.high.g.gain, A[3] * sw);
    if (A[4]) set(this.hum.o.frequency, A[4]); set(this.hum.g.gain, A[5]);
    const drive = B?.k === 'drive';
    set(this.eng.g.gain, drive ? 0.12 : 0, 0.2); if (drive) set(this.eng.o.frequency, 35 + B.v * 1.6, 0.2);
    // the receiver hisses until it finds its signal
    const tune = B?.k === 'tune' && !(B.rest > 0);
    set(this.stat.g.gain, tune ? 0.02 + (1 - (B.q || 0)) * 0.1 : 0, 0.08);
    set(this.dial.g.gain, tune ? 0.01 + (B.q || 0) * 0.04 : 0, 0.08); if (tune) set(this.dial.o.frequency, 220 + B.x * 440 + B.y * 110, 0.05);
    if (g.L.amb === 'rotor' && (this.rotT = (this.rotT || 0) - dt) <= 0) { this.rotT = 0.11; this.play('rotor', 0.8); }
    if (A[7] && (this.occT -= dt) <= 0) { this.occT = A[7] === 'murmur' ? 1.5 + Math.random() * 2 : 5 + Math.random() * 9; this.play(A[7], 0.8, 0.8 + Math.random() * 0.5); }
    if (g.p.speed > 0.8 && !g.line && g.form === 'foot') {
      this.stepT -= dt * g.p.speed;
      if (this.stepT <= 0) { this.stepT = g.p.speed > 3.5 ? 1.7 : 1.05; if (STEP[g.L.surface]) this.play(STEP[g.L.surface], 1, 0.85 + Math.random() * 0.3); }
    }
    if (B) {
      this.beatT -= dt;
      if (this.beatT <= 0) {
        if (B.danger > 0.3) { this.beatT = 0.9 - B.danger * 0.4; this.play('heart', 0.8); }
        else if (B.k === 'hold' && (B.kind === 'still' || B.kind === 'last')) { this.beatT = B.in ? 1.1 : 0.6; this.play('heart', 0.6); }
        else if (B.limit && B.left < 4 && B.left > 0) { this.beatT = 0.5; this.play('tick', 1, B.left < 2 ? 1.3 : 1); }
      }
    }
  }
}

// One chapter's clips, end to end. Early clips can play while the rest arrives.
export class Pack {
  constructor(index) {
    this.size = Object.values(index).reduce((n, e) => Math.max(n, e[0] + e[1]), 0);
    this.buf = new ArrayBuffer(this.size); this.u8 = new Uint8Array(this.buf); this.got = 0; this.wait = []; this.failed = 0; this.slow = false;
  }
  has(e) { return this.got >= e[0] + e[1]; }
  bytes(e) { return this.buf.slice(e[0], e[0] + e[1]); }
  when(e) {
    const end = e ? e[0] + e[1] : this.size;
    if (this.got >= end) return Promise.resolve(true);
    if (this.failed) return Promise.resolve(false);
    return new Promise(r => this.wait.push({ end, r }));
  }
  push(chunk, at = this.got) {
    const n = Math.min(chunk.length, this.size - at); if (n <= 0) return;
    this.u8.set(n < chunk.length ? chunk.subarray(0, n) : chunk, at); this.got = Math.max(this.got, at + n);
    if (this.wait.length) this.wait = this.wait.filter(w => (w.end <= this.got ? (w.r(true), false) : true));
  }
  fail() { if (this.got >= this.size) return; this.failed = performance.now() || 1; for (const w of this.wait.splice(0)) w.r(false); }
  async fill(src) {
    const r = await fetch(src); if (!r.ok) throw new Error(src);
    if (r.body?.getReader) {
      const rd = r.body.getReader(); let at = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; if (this.failed) { rd.cancel().catch(() => {}); return; } this.push(value, at); at += value.length; }
    } else this.push(new Uint8Array(await r.arrayBuffer()), 0);
    if (this.got < this.size) throw new Error(src);
  }
}

// Loudness every 20 ms, scaled 0..1.
export function envelope(b) {
  const d = b.getChannelData(0), n = Math.floor(b.sampleRate / 50), out = new Float32Array(Math.ceil(d.length / n)); let max = 1e-4;
  for (let i = 0; i < out.length; i++) { let s = 0; for (let j = i * n, e = Math.min(d.length, j + n); j < e; j += 2) s += d[j] * d[j]; out[i] = Math.sqrt(s / (n / 2)); if (out[i] > max) max = out[i]; }
  for (let i = 0; i < out.length; i++) out[i] = Math.min(1, Math.max(0, out[i] / max * 1.4 - 0.1));
  return out;
}
