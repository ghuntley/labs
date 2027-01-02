// Score, voices, ambience and synthesized effects.
import { audioSession } from '../../audio-session.js';
import { TRACKS } from './tracks.js';
import { VOICES } from './voices.js';

const REV = '6471aa71'; // set by tests/time-enough-for-love/stamp.mjs
const url = n => new URL(`../assets/${n}?v=${REV}`, import.meta.url).href;
const hz = m => 440 * 2 ** ((m - 69) / 12);
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];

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
  // A voice-like cry: a buzzing source through two moving formants.
  cry(t, pts, dur, g, f1 = 800, f2 = 1400, o = {}) {
    const c = this.c, s = c.createOscillator(); s.type = o.type || 'sawtooth';
    pts.forEach((f, i) => (i ? s.frequency.linearRampToValueAtTime(f, t + dur * i / (pts.length - 1)) : s.frequency.setValueAtTime(f, t)));
    if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib; lg.gain.value = pts[0] * (o.depth || 0.05); l.connect(lg).connect(s.frequency); l.start(t); l.stop(t + dur + 0.1); }
    const e = c.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + (o.a || 0.04)); e.gain.setValueAtTime(g, t + dur * 0.7); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [f, k] of [[f1, 1], [f2, 0.6]]) { const b = c.createBiquadFilter(), bg = c.createGain(); b.type = 'bandpass'; b.Q.value = o.q || 3; b.frequency.setValueAtTime(f * 0.8, t); b.frequency.linearRampToValueAtTime(f * 1.15, t + dur * 0.4); b.frequency.linearRampToValueAtTime(f * 0.8, t + dur); bg.gain.value = k; s.connect(b).connect(bg).connect(e); }
    e.connect(this.out); const w = c.createGain(); w.gain.value = o.wet ?? 0.3; e.connect(w).connect(this.verb);
    s.start(t); s.stop(t + dur + 0.05);
  }
  reed(t, m, dur, g) { const f = hz(m); for (const d of [0.996, 1.004]) this.tone(t, f * d, f * d, dur, g, 'square', { lp: 1800, a: 0.03, wet: 0.3 }); }
  play(name, t = this.c.currentTime, v = 1, r = 1) {
    const T = (dt, ...a) => this.tone(t + dt, ...a), H = (dt, ...a) => this.hiss(t + dt, ...a), B = (dt, m, g = 0.08, d = 1.2) => this.bell(t + dt, m, g * v, d);
    switch (name) {
      // staged
      case 'door': H(0, 0.6, 0.18 * v, 'bandpass', 500, 1800, { a: 0.1 }); T(0, 200, 300, 0.4, 0.05 * v, 'sine', { a: 0.1 }); T(0.5, 120, 80, 0.1, 0.2 * v); break;
      case 'print': for (let i = 0; i < 16; i++) { H(i * 0.07, 0.03, 0.14 * v, 'bandpass', 2500 + (i % 4) * 400, 2500, { q: 3, wet: 0.05 }); } T(1.2, 2000, 2000, 0.3, 0.05 * v); break;
      case 'meow': this.cry(t, [450, 700, 650, 420], 0.7, 0.25 * v, 1100, 2400, { a: 0.08, q: 4 }); break;
      case 'coins': for (let i = 0; i < 9; i++) { const f = 3000 + ((i * 733) % 2500); T(i * 0.07 + (i % 3) * 0.02, f, f, 0.25, 0.04 * v, 'sine', { wet: 0.3 }); T(i * 0.07, f * 1.48, f * 1.48, 0.15, 0.02 * v); } break;
      case 'geese': for (let i = 0; i < 9; i++) { const b = 330 + (i % 4) * 45; this.cry(t + i * 0.27 + (i % 3) * 0.08, [b, b * 1.25, b * 1.1], 0.22, 0.12 * v, 900, 1800, { a: 0.03, q: 4, wet: 0.8 }); } break;
      case 'bray': for (let i = 0; i < 3; i++) { this.cry(t + i * 0.5, [700, 820, 760], 0.22, 0.16 * v, 1500, 2600, { q: 5 }); this.cry(t + i * 0.5 + 0.22, [260, 220, 180], 0.28, 0.25 * v, 700, 1300, { vib: 30, depth: 0.08 }); } break;
      case 'vault': T(0, 90, 50, 0.5, 0.5 * v); H(0, 0.1, 0.3 * v, 'bandpass', 1200); this.cry(t + 0.3, [70, 95, 80], 1.1, 0.2 * v, 500, 1100, { a: 0.2, vib: 18, depth: 0.1, q: 8 }); B(0, 40, 0.1, 1.5); break;
      case 'burn': H(0, 0.12, 0.2 * v, 'highpass', 3000); H(0.1, 1.4, 0.25 * v, 'lowpass', 300, 1200, { a: 0.2 }); for (let i = 0; i < 10; i++) H(0.3 + i * 0.13 + (i % 3) * 0.04, 0.02, 0.12 * v, 'highpass', 2500); break;
      case 'bark': for (let i = 0; i < 3; i++) { this.cry(t + i * 0.32, [380 * r, 520 * r, 300 * r], 0.16, 0.4 * v, 900, 1700, { a: 0.01, q: 2 }); H(i * 0.32, 0.1, 0.15 * v, 'bandpass', 1200); } break;
      case 'roar': this.cry(t, [60, 95, 80, 45], 2, 0.6 * v, 350, 800, { a: 0.3, vib: 23, depth: 0.15, q: 2, wet: 0.6 }); H(0, 1.8, 0.4 * v, 'lowpass', 500, 150, { a: 0.3 }); break;
      case 'bull': this.cry(t, [110, 150, 140, 95], 1.4, 0.5 * v, 450, 900, { a: 0.2, vib: 6, depth: 0.03 }); H(1.5, 0.3, 0.3 * v, 'bandpass', 700, 400); break;
      case 'engine': for (let i = 0; i < 26; i++) { const d = i < 5 ? i * 0.22 : 1.1 + (i - 5) * 0.07; T(d, 90, 45, 0.08, 0.35 * v, 'square', { lp: 400, wet: 0.05 }); H(d, 0.05, 0.15 * v, 'lowpass', 800); } break;
      case 'bell': for (let i = 0; i < 3; i++) [[0.5, 0.5, 3], [1, 1, 2.6], [1.19, 0.6, 2], [1.5, 0.4, 1.6], [2, 0.5, 1.4], [2.67, 0.2, 1]].forEach(([h, g, d]) => T(i * 1.1, 220 * h, 220 * h, d, 0.1 * g * v, 'sine', { wet: 0.7 })); break;
      case 'flare': T(0, 200, 60, 0.15, 0.4 * v); T(0.05, 700, 2200, 1, 0.04 * v, 'sine', { a: 0.1, wet: 0.6 }); H(1, 2.2, 0.12 * v, 'highpass', 3000, 2000, { a: 0.05 }); H(1, 0.2, 0.3 * v, 'lowpass', 1500, 200, { wet: 0.8 }); break;
      case 'pop': T(0, 200, 60, 0.15, 0.4 * v); T(0.05, 700, 2200, 1.1, 0.05 * v, 'sine', { a: 0.1, wet: 0.6 }); break;
      case 'burst': H(0, 0.2, 0.3 * v, 'lowpass', 1500, 200, { wet: 0.8 }); H(0, 2.4, 0.1 * v, 'highpass', 3000, 2000, { a: 0.05 }); break;
      case 'crash': T(0, 110, 35, 0.6, 0.8 * v); H(0, 0.8, 0.6 * v, 'lowpass', 2500, 100, { wet: 0.5 }); H(0.15, 0.3, 0.2 * v, 'bandpass', 1500); break;
      case 'boom': T(0, 90 * r, 28, 1.2, 0.8 * v, 'sine', { wet: 0.4 }); H(0, 1.6, 0.6 * v, 'lowpass', 2400, 80, { wet: 0.5 }); break;
      case 'whistle': T(0, 1800, 500, 1.5, 0.035 * v, 'sine', { a: 0.6, wet: 0.4 }); break;
      case 'landing': H(0, 6, 0.7 * v, 'lowpass', 200, 900, { a: 3, wet: 0.5 }); T(0, 40, 70, 6, 0.4 * v, 'sawtooth', { lp: 200, a: 3 }); break;
      case 'snarl': for (let i = 0; i < 3; i++) this.cry(t + i * 0.35, [300 + i * 60, 520, 260], 0.4, 0.2 * v, 1000, 2000, { vib: 35, depth: 0.12, wet: 0.5 }); break;
      case 'yelp': this.cry(t, [700, 1100, 500], 0.35, 0.2 * v, 1200, 2400); break;
      // play
      case 'step': H(0, 0.06, 0.06 * v, 'lowpass', 600 * r, 200, { wet: 0.05 }); break;
      case 'crunch': H(0, 0.09, 0.07 * v, 'bandpass', 1400 * r, 700, { q: 0.8, wet: 0.03, a: 0.02 }); H(0.04, 0.06, 0.04 * v, 'highpass', 3000, 3000, { wet: 0 }); break;
      case 'heave': H(0, 0.25, 0.14 * v, 'bandpass', 500 * r, 1100 * r, { a: 0.05 }); T(0, 110 * r, 70, 0.15, 0.2 * v); break;
      case 'beat': T(0, 320, 300, 0.05, 0.05 * v, 'triangle', { wet: 0 }); break;
      case 'note': B(0, 76 + SCALE[Math.min(7, Math.round(r))], 0.06, 0.8); break;
      case 'hoof': T(0, 260 * r, 140, 0.05, 0.12 * v, 'triangle', { wet: 0.05 }); H(0, 0.04, 0.06 * v, 'bandpass', 900 * r, 600, { wet: 0 }); break;
      case 'reins': H(0, 0.05, 0.3 * v, 'highpass', 2000); H(0.02, 0.2, 0.1 * v, 'bandpass', 600 * r, 1200); T(0, 120 * r, 80, 0.12, 0.2 * v); break;
      case 'splash': H(0, 0.5, 0.2 * v, 'bandpass', 700 * r, 1600, { a: 0.05, q: 0.7 }); for (let i = 0; i < 4; i++) T(i * 0.08, 300 + i * 90, 600 + i * 90, 0.07, 0.06 * v); break;
      case 'clink': T(0, 2600 * r, 2600 * r, 0.3, 0.08 * v, 'sine'); T(0, 3900 * r, 3900 * r, 0.2, 0.05 * v, 'sine'); H(0, 0.05, 0.2 * v, 'highpass', 4000); break;
      case 'clack': T(0, 1400 * r, 1100, 0.05, 0.3 * v, 'sine'); H(0, 0.03, 0.3 * v, 'bandpass', 3000, 3000, { q: 3 }); T(0.35, 150, 90, 0.15, 0.3 * v); break;
      case 'sizzle': H(0, 0.6, 0.12 * v, 'highpass', 4000, 3000, { a: 0.03 }); B(0.05, 96, 0.06, 0.6); break;
      case 'puff': H(0, 0.5, 0.2 * v, 'bandpass', 900, 400, { a: 0.1 }); break;
      case 'reed': this.reed(t, [60, 64, 67, 72][Math.round(r) % 4], 0.4, 0.035 * v); break;
      case 'chord': [48, 55, 60, 64, 67].forEach(m => this.reed(t, m, 1, 0.025 * v)); break;
      case 'drum': H(0, 0.12, 0.12 * v, 'bandpass', 2500, 1800, { q: 0.7 }); T(0, 200, 150, 0.08, 0.12 * v); break;
      case 'klaxon': this.cry(t, [300, 420, 400], 0.5, 0.2 * v, 900, 1800, { q: 2 }); break;
      case 'hurt': T(0, 140, 60, 0.22, 0.45 * v, 'triangle'); H(0, 0.2, 0.3 * v, 'lowpass', 1400, 200); break;
      case 'warn': T(0, 660, 880, 0.14, 0.06 * v, 'triangle'); T(0.14, 880, 990, 0.14, 0.05 * v, 'triangle'); break;
      case 'gust': for (let i = 0; i < 12; i++) T(i * 0.14 + (i % 3) * 0.03, 160, 70, 0.1, 0.25 * v); this.cry(t, [400, 600, 300], 0.6, 0.15 * v, 1000, 2000, { vib: 35, depth: 0.12 }); break;
      case 'pick': B(0, 83, 0.08, 0.9); B(0.07, 88, 0.06, 0.9); break;
      case 'warm': [64, 71, 76].forEach((m, i) => { B(i * 0.08, m + 12, 0.05, 1); T(i * 0.08, hz(m), hz(m), 0.8, 0.05 * v, 'sine', { a: 0.1 }); }); break;
      case 'gate': [76, 83, 88].forEach((m, i) => B(i * 0.05, m + SCALE[Math.min(5, Math.round(r))], 0.06, 1)); H(0, 0.5, 0.12 * v, 'bandpass', 600, 3000, { a: 0.1 }); break;
      case 'call': T(0, 300, 600, 0.9, 0.1 * v, 'sine', { a: 0.1, wet: 0.9 }); T(0.1, 450, 900, 0.9, 0.05 * v, 'sine', { a: 0.1, wet: 0.9 }); break;
      case 'mind': T(0, 220, 222, 1.6, 0.06 * v, 'sine', { a: 0.5, wet: 0.9 }); T(0, 331, 330, 1.6, 0.04 * v, 'sine', { a: 0.6, wet: 0.9 }); break;
      case 'boost': H(0, 0.8, 0.16 * v, 'bandpass', 300, 1600, { a: 0.15 }); break;
      case 'swing': H(0, 0.16, 0.16 * v, 'bandpass', 500 * r, 1800 * r, { a: 0.04, q: 1.5 }); break;
      case 'hit': T(0, 160 * r, 50, 0.16, 0.5 * v); H(0, 0.08, 0.3 * v, 'lowpass', 2500, 400); break;
      case 'kill': T(0, 120, 40, 0.4, 0.6 * v); H(0.05, 0.4, 0.3 * v, 'lowpass', 900, 100); break;
      case 'roll': H(0, 0.3, 0.14 * v, 'bandpass', 400, 900, { a: 0.08 }); break;
      case 'perfect': H(0, 0.6, 0.15 * v, 'bandpass', 3000, 400, { a: 0.05 }); B(0, 95, 0.06, 1); break;
      case 'chop': T(0, 220 * r, 110, 0.12, 0.5 * v); H(0, 0.1, 0.35 * v, 'bandpass', 1200 * r, 600, { q: 2 }); break;
      case 'knockw': T(0, 400 * r, 300, 0.08, 0.25 * v, 'triangle'); H(0, 0.06, 0.15 * v, 'bandpass', 1500); break;
      case 'dig': H(0, 0.2, 0.3 * v, 'bandpass', 900 * r, 400, { q: 0.6 }); T(0, 120, 70, 0.12, 0.3 * v); break;
      case 'rope': H(0, 0.3, 0.15 * v, 'bandpass', 400, 700, { q: 4, a: 0.05 }); T(0, 140, 100, 0.2, 0.25 * v); break;
      case 'lock': [76, 83, 88].forEach((m, i) => T(i * 0.06, hz(m), hz(m), 0.3, 0.06 * v, 'sine', { wet: 0.5 })); break;
      case 'thread': B(0, [64, 67, 71, 74][Math.round(r) % 4] + 12, 0.07, 1.4); break;
      case 'weave': B(0, [64, 67, 71, 74][Math.round(r) % 4] + 24, 0.05, 1); T(0, hz(52), hz(52), 0.5, 0.08 * v); break;
      case 'spotted': T(0, hz(52), hz(53), 0.5, 0.1 * v, 'sawtooth', { lp: 800, a: 0.05 }); break;
      // interface
      case 'click': T(0, 520, 480, 0.06, 0.06 * v, 'triangle', { wet: 0.1 }); break;
      case 'page': H(0, 0.14, 0.05 * v, 'bandpass', 2500, 1500, { a: 0.03, wet: 0.05 }); break;
      case 'visit': B(0, 64, 0.08, 1.6); B(0.12, 71, 0.06, 1.6); break;
      case 'right': [76, 80, 83].forEach((m, i) => B(i * 0.08, m, 0.07, 1.2)); break;
      case 'wrong': T(0, 196, 185, 0.4, 0.1 * v, 'triangle'); T(0.14, 185, 165, 0.5, 0.08 * v, 'triangle'); break;
      case 'deny': T(0, 150, 130, 0.1, 0.07 * v, 'triangle'); break;
      case 'miss': T(0, 120, 95, 0.15, 0.1 * v, 'triangle'); break;
      case 'done': [52, 59, 64, 68].forEach((m, i) => { B(i * 0.12, m + 24, 0.05, 2); T(i * 0.12, hz(m), hz(m), 2, 0.04 * v, 'sawtooth', { lp: 1000, a: 0.3, wet: 0.6 }); }); break;
      case 'fail': [59, 55, 52].forEach((m, i) => T(i * 0.3, hz(m), hz(m) * 0.98, 1.4, 0.08 * v, 'sawtooth', { lp: 700, a: 0.1, wet: 0.6 })); break;
    }
  }
}

const RITE_SFX = { chop: 'chop', work: 'knockw', plow: 'dig', rope: 'rope', pump: 'splash', cook: 'sizzle', pool: 'clack', candle: 'puff', song: 'chord', search: 'lock', link: 'lock', edit: 'lock', engine: 'clink', chess: 'knockw', letters: 'page', ledger: 'page' };

// Which effects a simulation event makes: [name, volume, pitch].
export function cuesFor(g, e) {
  const r = 0.92 + Math.random() * 0.16, m = g.mode;
  switch (e.type) {
    case 'sfx': return [[e.n, 1, 1]];
    case 'landing': return [['landing', 1, 1]];
    case 'glow': return [['mind', 1.5, 1]];
    case 'line': case 'bark': return e.l.fx === 'radio' ? [['mind', 1, 1]] : [];
    case 'beat': return m?.k === 'march' ? [['drum', 1, 1]] : m?.k === 'trek' ? [['beat', 0.7, 1]] : [];
    case 'heave': { const n = m?.s.wagon ? 'reins' : 'heave'; return e.step ? [['drum', 1.6, 1], ['note', 0.8, e.chain]] : e.perfect ? [[n, 1, r], ['note', 0.7, e.chain]] : [[n, 0.8, r]]; }
    case 'miss': return [['miss', 0.7, 1]];
    case 'deny': return [['deny', 1, 1]];
    case 'hurt': return e.kind === 'fall' ? [] : [[e.kind === 'crash' ? 'crash' : 'hurt', e.kind === 'crash' ? 0.6 : 1, 1]];
    case 'fall': return [['crash', 1, 1]];
    case 'gustWarn': return [['snarl', 1, 1], ['warn', 0.8, 1]];
    case 'flareWarn': return [['pop', 1, 1], ['warn', 0.8, 1]];
    case 'flare': return [['burst', 1, 1]];
    case 'warn': return m?.k === 'drive' ? [['warn', 0.7, 1]] : [['whistle', 1, 1]];
    case 'glance': return [['warn', 0.8, 1]];
    case 'gust': return [['gust', 1, 1]];
    case 'shell': return [['boom', 0.6, r]];
    case 'rut': return [['dig', 0.6, r]];
    case 'pick': case 'task': return [['pick', 1, 1]];
    case 'eat': case 'shelter': return [['splash', 1, r], ['warm', 0.7, 1]];
    case 'camped': case 'aid': case 'held': return [['warm', 1, 1]];
    case 'spotted': return [['spotted', 1, 1]];
    case 'gate': return [['gate', 1, e.chain - 1]];
    case 'boost': return m?.k === 'drive' ? [['klaxon', 0.8, 1]] : [['boost', 1, 1]];
    case 'swing': case 'whiff': return [['swing', 1, r]];
    case 'wind': return [[m?.sport ? 'warn' : 'snarl', 0.5, 1]];
    case 'hit': return [[m?.sport ? 'clink' : 'hit', 1, r]];
    case 'kill': return m?.sport ? [['right', 1, 1]] : [['kill', 0.8, 1], ['yelp', 1, 1]];
    case 'dodge': case 'roll': return [['roll', 1, 1]];
    case 'perfect': return [['perfect', 1, 1]];
    case 'rite': return [[RITE_SFX[e.skin] || 'warm', 1, r]];
    case 'thread': return [[m?.skin === 'song' ? 'reed' : 'thread', 1, e.d]];
    case 'weave': return [[m?.skin === 'song' ? 'reed' : m?.skin === 'chess' ? 'knockw' : 'weave', 1, m?.skin === 'chess' ? r : e.d]];
    case 'visit': return [['visit', 0.8, 1]];
    case 'note': return [['page', 1.5, 1]];
    case 'right': return [['right', 1, 1]];
    case 'wrong': return e.resist ? [['wrong', 1, 1], ['print', 0.6, 1]] : [['wrong', 1, 1]];
    case 'insight': return [['mind', 1, 1]];
    case 'parleyEnd': return e.won ? [['done', 0.7, 1]] : [['wrong', 1, 1]];
    case 'cleared': return e.k === 'rite' ? [] : [['done', 0.8, 1]];
    case 'fail': return [['fail', 1, 1]];
  }
  return [];
}

// One chapter of recorded lines, decoded a line at a time.
export class Voices {
  constructor() { this.ch = null; this.tab = {}; this.blob = null; this.bufs = new Map(); }
  load(ch) {
    if (this.ch === ch) return this.job;
    this.ch = ch; this.tab = VOICES[ch] || {}; this.blob = null; this.bufs.clear();
    if (!ch || !Object.keys(this.tab).length) return (this.job = Promise.resolve());
    return (this.job = fetch(url(`voice/${ch}.bin`)).then(r => { if (!r.ok) throw new Error('voice'); return r.arrayBuffer(); }).then(b => { if (this.ch === ch) this.blob = b; }).catch(() => { if (this.ch === ch) this.ch = null; }));
  }
  dur(id) { return this.tab[id]?.[2] || 0; }
  buffer(c, id) {
    const e = this.tab[id]; if (!e || !this.blob) return Promise.resolve(null);
    if (!this.bufs.has(id)) {
      if (this.bufs.size > 24) this.bufs.delete(this.bufs.keys().next().value);
      this.bufs.set(id, new Promise((res, rej) => { const p = c.decodeAudioData(this.blob.slice(e[0], e[0] + e[1]), res, rej); p?.catch?.(rej); }).catch(() => null));
    }
    return this.bufs.get(id);
  }
}

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.bufs = {}; this.want = null; this.cur = null; this.stepT = 0; this.last = {}; this.voices = new Voices(); this.book = new Voices(); this.say = null; this.tok = 0;
    this.session = audioSession({ muted: prefs.muted, gain: 0.9, connect: (c, o) => this.connect(c, o) });
  }
  connect(c, out) {
    this.c = c;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 3; comp.connect(out);
    this.music = c.createGain(); this.sfx = c.createGain(); this.amb = c.createGain(); this.vox = c.createGain(); this.bedG = c.createGain();
    this.music.connect(this.bedG); this.amb.connect(this.bedG); this.bedG.connect(comp); this.sfx.connect(comp); this.vox.connect(comp);
    this.an = c.createAnalyser(); this.an.fftSize = 512; this.anBuf = new Float32Array(512); this.vox.connect(this.an);
    this.syn = new Synth(c, this.sfx);
    const bed = (type, f, q = 0.7) => { const s = c.createBufferSource(); s.buffer = this.syn.noise; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(this.amb); s.start(0, Math.random()); return { fl, g }; };
    this.wind = bed('bandpass', 400, 0.8); this.rain = bed('highpass', 2500); this.slide = bed('bandpass', 2200, 0.6); this.fire = bed('lowpass', 300);
    this.eng = c.createOscillator(); this.eng.type = 'triangle'; this.eng.frequency.value = 60; this.engG = c.createGain(); this.engG.gain.value = 0; this.eng.connect(this.engG).connect(this.amb); this.eng.start();
    this.apply(); if (this.want) this.score(this.want);
  }
  get voiced() { return !!this.c && !this.prefs.muted && this.prefs.voice > 0.01; }
  apply() {
    this.session.mute(this.prefs.muted);
    if (!this.c) return;
    const t = this.c.currentTime;
    this.music.gain.setTargetAtTime(this.prefs.music * 0.75, t, 0.2);
    this.sfx.gain.setTargetAtTime(this.prefs.sfx * 0.8, t, 0.05);
    this.amb.gain.setTargetAtTime(this.prefs.sfx, t, 0.05);
    this.vox.gain.setTargetAtTime(this.prefs.voice * 1.5, t, 0.05);
  }
  duck(on) { if (this.c) this.bedG.gain.setTargetAtTime(on ? 0.45 : 1, this.c.currentTime, on ? 0.12 : 0.6); }

  // Speak a line. Returns nothing; `speaking` tells whether it is still going.
  async speak(l, from = this.voices, done) {
    this.hush();
    if (!this.voiced || !l?.id || !from.dur(l.id)) { done?.(); return; }
    const tok = ++this.tok; this.pending = l.id; this.done = done;
    if (!from.blob) await from.job;
    const b = await from.buffer(this.c, l.id);
    if (tok !== this.tok) return;
    this.pending = null; if (!b) { this.hush(); return; }
    const s = this.c.createBufferSource(); s.buffer = b; s.connect(this.vox); s.start();
    const cur = this.say = { s, id: l.id, end: this.c.currentTime + b.duration };
    this.duck(true);
    s.onended = () => { if (this.say === cur) { this.say = null; this.duck(false); const f = this.done; this.done = null; f?.(); } };
  }
  // Read a notebook entry aloud, from whichever chapter it belongs to.
  canRead(n) { return this.voiced && !!VOICES[n.f]?.[n.v]; }
  read(n, done) { const from = this.voices.ch === n.f ? this.voices : this.book; from.load(n.f); return this.speak({ id: n.v }, from, done); }
  hush() { this.tok++; this.pending = null; const f = this.done; this.done = null; f?.(); if (this.say) { const s = this.say.s; this.say = null; try { s.stop(); } catch { /* done */ } this.duck(false); } }
  speaking(id) { return this.c?.state === 'running' && (this.pending === id || (this.say?.id === id && this.c.currentTime < this.say.end)); }
  level() {
    if (!this.say) return this.voiced && this.voices.blob ? 0 : undefined;
    this.an.getFloatTimeDomainData(this.anBuf); let e = 0; for (let i = 0; i < 512; i += 4) e += this.anBuf[i] ** 2;
    return Math.min(1, Math.sqrt(e / 128) * 7 / Math.max(0.3, this.prefs.voice));
  }

  load(n) { return (this.bufs[n] ||= fetch(url(`audio/${n}.mp3`)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then(b => this.c.decodeAudioData(b)).catch(() => { delete this.bufs[n]; return null; })); }
  async score(n) {
    if (n && !TRACKS[n]) n = 'theme';
    this.want = n; if (!this.c || this.cur?.n === n) return;
    if (this.cur) { const o = this.cur; o.g.gain.setTargetAtTime(0, this.c.currentTime, 0.7); o.s.stop(this.c.currentTime + 3.5); this.cur = null; }
    if (!n) return;
    const b = await this.load(n); if (!b || this.want !== n || this.cur) return;
    for (const k in this.bufs) if (k !== n && k !== 'theme' && Object.keys(this.bufs).length > 3) delete this.bufs[k];
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.loop = true; s.loopStart = 0.5; s.loopEnd = Math.min(b.duration, 0.5 + TRACKS[n]);
    g.gain.value = 0; g.gain.setTargetAtTime(1, this.c.currentTime, 0.8); s.connect(g).connect(this.music); s.start(0, 0.5);
    this.cur = { n, s, g };
  }
  play(name, v = 1, r = 1) {
    if (!this.syn || this.prefs.muted) return;
    const t = this.c.currentTime; if (t - (this.last[name] || -1) < 0.05) return; this.last[name] = t;
    this.syn.play(name, t, v, r);
  }
  update(g, evs, dt, look) {
    if (!this.c) return;
    const t = this.c.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.3);
    if (!g) { for (const b of [this.wind, this.rain, this.slide, this.fire]) set(b.g.gain, 0); set(this.engG.gain, 0); return; }
    for (const e of evs) for (const [n, v, r] of cuesFor(g, e)) this.play(n, v, r);
    const L = g.L, w = look?.weather, m = g.mode && g.mode !== g.idle ? g.mode : null, out = !L.indoor && !L.void;
    set(this.rain.g.gain, w === 'rain' ? 0.05 : 0);
    const swell = 0.75 + 0.25 * Math.sin(t * 0.4) * Math.sin(t * 0.23), air = m?.k === 'fly' && !m.s.space;
    set(this.wind.g.gain, (air ? 0.14 : out ? (L.snowy ? 0.12 : 0.05) : 0) * swell);
    set(this.wind.fl.frequency, 350 + Math.sin(t * 0.3) * 120 + (m?.v || 0) * 15);
    const fire = L.fx.some(f => f.kind === 'hearth' || f.kind === 'fire'), war = L.extras.some(e => e.k === 'barrage');
    set(this.fire.g.gain, fire ? 0.08 : war ? 0.15 : 0);
    if (fire && Math.random() < dt * 4) this.syn.hiss(t, 0.02, 0.04 + Math.random() * 0.05, 'highpass', 2000 + Math.random() * 3000, 2000, { dest: this.amb, wet: 0 });
    if (war && Math.random() < dt * 0.3) this.syn.hiss(t, 2.5, 0.5, 'lowpass', 300, 50, { dest: this.amb, wet: 0.6, a: 0.05 });
    if (out && L.grass && !war && ['summer', 'golden', 'dawn'].includes(look?.key) && Math.random() < dt * 0.5) for (let i = 0; i < 3; i++) { const f = 2500 + Math.random() * 1500; this.syn.tone(t + i * 0.12, f, f * 1.3, 0.08, 0.012, 'sine', { dest: this.amb, wet: 0.6 }); }
    const wagon = m?.s.wagon && m.v > 0.5;
    set(this.slide.g.gain, wagon ? Math.min(0.08, m.v * 0.012) : m?.k === 'drive' ? 0.03 : 0);
    set(this.slide.fl.frequency, m?.surf === 'rough' ? 700 : 300);
    if (wagon) { this.stepT -= dt * m.v; if (this.stepT <= 0) { this.stepT = 0.9; this.syn.play('hoof', t, 0.6, 0.8 + Math.random() * 0.4); } }
    const eng = m?.k === 'drive' || m?.k === 'fly';
    set(this.engG.gain, eng ? (m.s.space ? 0.05 : 0.06) : 0); set(this.eng.frequency, m?.s.space ? 40 + m.v * 0.6 : 45 + (m?.v || 0) * (m?.k === 'fly' ? 1.5 : 3));
    if (g.p.speed > 1 && !g.p.hidden) { this.stepT -= dt * Math.min(g.p.speed, 6); if (this.stepT <= 0) { this.stepT = 1.5; this.play(L.snowy ? 'crunch' : 'step', 1, 0.85 + Math.random() * 0.3); } }
  }
}
