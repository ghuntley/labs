// Score, ambience, synthesized effects and the recorded voices.
import { audioSession } from '../../audio-session.js';
import { TRACKS } from './tracks.js';
import { Voices } from './voice.js';
import { ABIL } from './data.js';

const REV = '56775cd9'; // set by tests/tomb-of-annihilation/stamp.mjs
const url = n => new URL(`../assets/audio/${n}.mp3?v=${REV}`, import.meta.url).href;
const hz = m => 440 * 2 ** ((m - 69) / 12);
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24]; // D minor pentatonic, the key of the score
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
  // Struck wood, like a marimba bar.
  bar(t, m, g = 0.1, dur = 0.5) { const f = hz(m); this.tone(t, f, f, dur, g, 'sine', { wet: 0.3 }); this.tone(t, f * 4, f * 4, dur * 0.15, g * 0.3, 'sine'); }
  metal(t, f, g, dur = 0.5) { for (const [k, a] of [[1, 1], [1.47, 0.7], [2.09, 0.5], [2.76, 0.35], [3.9, 0.2]]) this.tone(t, f * k, f * k * 0.995, dur / Math.sqrt(k), g * a, 'sine', { wet: 0.3 }); }
  play(name, t = this.c.currentTime, v = 1, r = 1) {
    const T = (dt, ...a) => this.tone(t + dt, ...a), H = (dt, ...a) => this.hiss(t + dt, ...a), B = (dt, m, g = 0.08, d = 1.2) => this.bell(t + dt, m, g * v, d), W = (dt, m, g = 0.1, d = 0.5) => this.bar(t + dt, m, g * v, d);
    switch (name) {
      // interface
      case 'click': W(0, 74, 0.07, 0.15); break;
      case 'hover': W(0, 86, 0.02, 0.08); break;
      case 'open': W(0, 69, 0.07); W(0.06, 74, 0.07); H(0, 0.15, 0.04 * v, 'bandpass', 1500, 2500); break;
      case 'close': W(0, 74, 0.06); W(0.06, 69, 0.06); break;
      case 'page': H(0, 0.14, 0.05 * v, 'bandpass', 2500, 1500, { a: 0.03, wet: 0.05 }); break;
      case 'deny': T(0, 160, 140, 0.1, 0.08 * v, 'triangle'); T(0.1, 150, 130, 0.1, 0.06 * v, 'triangle'); break;
      case 'dice': for (let i = 0; i < 7; i++) { const d = i * 0.07 + i * i * 0.008; H(d, 0.03, 0.16 * v * (1 - i / 9), 'bandpass', 2500 + (i % 3) * 700, 2000, { q: 4 }); T(d, 900 + (i % 4) * 130, 700, 0.03, 0.05 * v, 'triangle'); } break;
      case 'pass': [74, 78, 81, 86].forEach((m, i) => B(i * 0.07, m, 0.07, 1)); break;
      case 'fail': [69, 65, 62].forEach((m, i) => W(i * 0.12, m, 0.12, 0.6)); T(0, 110, 80, 0.5, 0.15 * v); break;
      // rewards
      case 'coin': this.metal(t, 2600 * r, 0.05 * v, 0.4); this.metal(t + 0.07, 3300 * r, 0.05 * v, 0.5); this.metal(t + 0.16, 2900 * r, 0.03 * v, 0.4); break;
      case 'item': W(0, 74, 0.1); W(0.08, 81, 0.1); B(0.16, 86, 0.05, 1); break;
      case 'xp': W(0, 81, 0.05, 0.3); W(0.06, 86, 0.05, 0.3); break;
      case 'level': [62, 69, 74, 78, 81].forEach((m, i) => { B(i * 0.09, m + 12, 0.07, 1.6); T(i * 0.09, hz(m), hz(m), 1.6, 0.05 * v, 'sawtooth', { lp: 1400, a: 0.1, wet: 0.5 }); }); break;
      case 'bond': B(0, 81, 0.05, 0.9); B(0.1, 86, 0.05, 1.1); break;
      case 'rift': W(0, 65, 0.09); W(0.12, 61, 0.09); break;
      case 'love': [74, 78, 81, 85, 88].forEach((m, i) => B(i * 0.12, m, 0.06, 2)); [62, 69, 73].forEach(m => T(0, hz(m), hz(m), 2.5, 0.04 * v, 'triangle', { a: 0.6, wet: 0.7 })); break;
      case 'charm': [0, 2, 4, 5, 7, 9].forEach((k, i) => B(i * 0.06, 74 + step(k), 0.05, 1.2)); H(0, 0.8, 0.05 * v, 'highpass', 6000, 9000, { a: 0.2, wet: 0.6 }); break;
      case 'map': H(0, 0.3, 0.08 * v, 'bandpass', 1800, 3000, { a: 0.08 }); W(0.15, 77, 0.08); W(0.25, 81, 0.08); break;
      case 'cube': T(0, 80, 40, 1.2, 0.5 * v, 'sine', { wet: 0.5 }); [50, 57, 62, 65].forEach(m => T(0.1, hz(m), hz(m), 2.2, 0.05 * v, 'sawtooth', { lp: 900, a: 0.4, wet: 0.7 })); B(0.2, 86, 0.06, 2); break;
      // battle
      case 'swing': H(0, 0.18, 0.16 * v, 'bandpass', 600 * r, 2400 * r, { a: 0.06, q: 1.5 }); break;
      case 'hit': T(0, 170 * r, 55, 0.16, 0.5 * v); H(0, 0.09, 0.32 * v, 'lowpass', 3000, 400); this.metal(t, 700 * r, 0.03 * v, 0.25); break;
      case 'claw': T(0, 150 * r, 50, 0.15, 0.45 * v); for (let i = 0; i < 3; i++) H(i * 0.03, 0.07, 0.2 * v, 'bandpass', 3000 * r, 1200, { q: 2 }); break;
      case 'crit': this.play('hit', t, v * 1.3, r * 0.8); this.metal(t, 1100, 0.07 * v, 0.8); T(0, 90, 35, 0.5, 0.6 * v); break;
      case 'miss': H(0, 0.22, 0.14 * v, 'bandpass', 1800 * r, 500, { a: 0.05, q: 2 }); break;
      case 'block': this.metal(t, 520 * r, 0.08 * v, 0.6); T(0, 200, 120, 0.1, 0.3 * v); break;
      case 'bow': T(0, 220 * r, 140, 0.15, 0.2 * v, 'triangle'); H(0.02, 0.2, 0.1 * v, 'highpass', 3000, 5000); break;
      case 'fire': H(0, 0.6, 0.3 * v, 'lowpass', 400, 2500, { a: 0.08, wet: 0.3 }); H(0.1, 0.5, 0.2 * v, 'bandpass', 1200, 300); T(0, 120, 60, 0.4, 0.3 * v); break;
      case 'frost': [0, 1, 2, 3].forEach(i => this.metal(t + i * 0.04, 2200 + i * 450, 0.025 * v, 0.5)); H(0, 0.5, 0.12 * v, 'highpass', 4000, 7000, { a: 0.05 }); break;
      case 'storm': H(0, 0.15, 0.4 * v, 'highpass', 2000, 800); H(0.03, 1.2, 0.5 * v, 'lowpass', 1500, 60, { wet: 0.5 }); T(0, 80, 30, 0.8, 0.5 * v); break;
      case 'arcane': T(0, 500 * r, 1400 * r, 0.25, 0.12 * v, 'sine', { wet: 0.5 }); T(0.03, 750 * r, 2100, 0.25, 0.06 * v, 'triangle', { wet: 0.5 }); B(0.15, 93, 0.04, 0.6); break;
      case 'holy': [74, 81, 86].forEach((m, i) => { T(i * 0.03, hz(m), hz(m), 0.8, 0.06 * v, 'triangle', { a: 0.05, wet: 0.6 }); }); B(0, 93, 0.05, 1); break;
      case 'shadow': T(0, 300 * r, 70, 0.5, 0.15 * v, 'sawtooth', { lp: 900, wet: 0.5 }); T(0, 317 * r, 66, 0.5, 0.1 * v, 'sawtooth', { lp: 700 }); H(0, 0.5, 0.12 * v, 'bandpass', 900, 200, { q: 3 }); break;
      case 'poison': for (let i = 0; i < 5; i++) T(i * 0.05, 300 + i * 90, 700 + i * 60, 0.06, 0.1 * v); H(0, 0.4, 0.1 * v, 'highpass', 5000); break;
      case 'heal': [69, 74, 78, 81].forEach((m, i) => B(i * 0.07, m + 12, 0.05, 1)); T(0, 440, 880, 0.6, 0.05 * v, 'sine', { a: 0.2, wet: 0.6 }); break;
      case 'buff': [62, 69, 74].forEach((m, i) => W(i * 0.06, m + 12, 0.1)); T(0, 200, 400, 0.4, 0.08 * v, 'triangle', { a: 0.1 }); break;
      case 'hex': T(0, 600, 300, 0.4, 0.1 * v, 'triangle'); T(0.05, 640, 290, 0.4, 0.08 * v, 'sine'); break;
      case 'song': [74, 78, 81].forEach((m, i) => T(i * 0.05, hz(m), hz(m), 0.7, 0.1 * v, 'triangle', { wet: 0.4 })); break;
      case 'boom': T(0, 90 * r, 28, 1.2, 0.8 * v, 'sine', { wet: 0.4 }); H(0, 1.4, 0.6 * v, 'lowpass', 2400, 80, { wet: 0.5 }); break;
      case 'doom': T(0, 110, 104, 0.9, 0.12 * v, 'sawtooth', { lp: 600, a: 0.2 }); T(0, 116.5, 110, 0.9, 0.1 * v, 'sawtooth', { lp: 600, a: 0.2 }); T(0, 70, 40, 0.4, 0.5 * v); break;
      case 'die': T(0, 130 * r, 35, 0.6, 0.6 * v); H(0, 0.5, 0.3 * v, 'lowpass', 1500, 100, { wet: 0.4 }); break;
      case 'down': [62, 58, 57].forEach((m, i) => T(i * 0.1, hz(m), hz(m), 0.5, 0.08 * v, 'sawtooth', { lp: 800 })); T(0, 100, 40, 0.4, 0.5 * v); break;
      case 'roar': this.cry(t, [110 * r, 150 * r, 120 * r, 70 * r], 1.3, 0.9 * v, [[500, 350, 1.2], [1100, 700, 0.8], [2400, 1800, 0.3]], { vib: 31, depth: 0.25, a: 0.12, wet: 0.5 }); H(0, 1.2, 0.3 * v, 'bandpass', 700, 300, { a: 0.1, wet: 0.5 }); break;
      case 'growl': this.cry(t, [90 * r, 115 * r, 85], 0.6, 0.6 * v, [[450, 550, 1.2], [1000, 800, 0.5]], { vib: 28, depth: 0.3, a: 0.08 }); break;
      case 'turn': W(0, 74, 0.08); W(0.07, 81, 0.08); break;
      case 'battle': for (const d of [0, 0.18, 0.36]) { T(d, 110, 45, 0.4, 0.7 * v); H(d, 0.15, 0.2 * v, 'lowpass', 1200, 200); } [50, 57].forEach(m => T(0.36, hz(m), hz(m), 1.2, 0.08 * v, 'sawtooth', { lp: 1000, a: 0.05, wet: 0.5 })); break;
      case 'won': [62, 66, 69, 74].forEach((m, i) => { B(i * 0.1, m + 12, 0.07, 1.8); T(i * 0.1, hz(m), hz(m), 1.6, 0.05 * v, 'sawtooth', { lp: 1300, a: 0.1, wet: 0.6 }); }); T(0.3, 100, 45, 0.6, 0.6 * v); break;
      case 'lost': [62, 58, 57, 50].forEach((m, i) => T(i * 0.3, hz(m), hz(m) * 0.98, 1.3, 0.08 * v, 'sawtooth', { lp: 700, a: 0.1, wet: 0.6 })); break;
      // story and world
      case 'step': H(0, 0.06, 0.06 * v, 'lowpass', 500 * r, 200, { wet: 0.05 }); break;
      case 'shake': H(0, 1.6, 0.6 * v, 'lowpass', 300, 60, { a: 0.1, wet: 0.4 }); T(0, 55, 30, 1.4, 0.6 * v); break;
      case 'shatter': T(0, 100, 30, 1.5, 0.8 * v); H(0, 1.5, 0.4 * v, 'highpass', 3000, 1500, { wet: 0.6 }); for (let i = 0; i < 10; i++) this.metal(t + i * 0.06, 1800 + (i * 577) % 2500, 0.03 * v, 0.8); this.play('charm', t + 0.8, v); break;
      case 'teleport': T(0, 200, 1600, 0.8, 0.12 * v, 'sine', { a: 0.3, wet: 0.7 }); T(0, 300, 2400, 0.8, 0.06 * v, 'triangle', { a: 0.3, wet: 0.7 }); H(0, 1, 0.2 * v, 'bandpass', 400, 5000, { a: 0.4, q: 2, wet: 0.7 }); break;
      case 'stone': H(0, 0.9, 0.3 * v, 'lowpass', 250, 600, { a: 0.15, wet: 0.4 }); T(0.8, 90, 45, 0.3, 0.4 * v); break;
      // challenges
      case 'good': W(0, 74 + step(r), 0.12); W(0.06, 81 + step(r), 0.07); break;
      case 'bad': T(0, 140, 60, 0.25, 0.45 * v, 'triangle'); H(0, 0.2, 0.3 * v, 'lowpass', 1200, 200); break;
      case 'beat': T(0, 150, 60, 0.18, 0.4 * v); H(0, 0.03, 0.08 * v, 'bandpass', 1800); break;
      case 'jump': H(0, 0.2, 0.12 * v, 'bandpass', 400, 1400, { a: 0.04 }); break;
      case 'show': W(0, 69 + step(r), 0.14, 0.7); break;
      // ambience
      case 'bird': for (let i = 0; i < 3; i++) T(i * 0.13, 2400 * r, 3300 * r, 0.09, 0.02 * v, 'sine', { wet: 0.6 }); break;
      case 'parrot': this.cry(t, [900 * r, 1300 * r, 800 * r], 0.25, 0.05 * v, [[1800, 2400, 1], [3000, 2600, 0.5]], { vib: 50, depth: 0.1, wet: 0.7 }); break;
      case 'gull': for (const d of [0, 0.35]) this.cry(t + d, [1300 * r, 1700 * r, 1100 * r], 0.28, 0.04 * v, [[1800, 1500, 1]], { wet: 0.6 }); break;
      case 'frog': for (const d of [0, 0.16]) this.cry(t + d, [180 * r, 240 * r], 0.1, 0.12 * v, [[600, 800, 1]], { vib: 40, depth: 0.3, wet: 0.4 }); break;
      case 'cricket': for (let i = 0; i < 4; i++) T(i * 0.05, 4300 * r, 4300 * r, 0.03, 0.008 * v, 'sine', { wet: 0.3 }); break;
      case 'crackle': H(0, 0.02, 0.08 * v, 'highpass', 1500 * r, 1500, { wet: 0.1 }); break;
      case 'drip': T(0, 900 * r, 1800 * r, 0.06, 0.05 * v, 'sine', { wet: 1 }); break;
      case 'clank': this.metal(t, 300 * r, 0.03 * v, 0.8); T(0, 80, 50, 0.2, 0.15 * v); break;
      case 'bubble': T(0, 300 * r, 800 * r, 0.08, 0.05 * v); break;
      case 'chatter': for (let i = 0; i < 4; i++) this.cry(t + i * 0.14, [160 * r, 190 * r, 150 * r], 0.12, 0.03 * v, [[600 + i * 80, 700, 1], [1300, 1100, 0.5]], { wet: 0.6 }); break;
    }
  }
}

// wind level, wind colour, rain or surf, hum, hum pitch, incidental sounds, seconds between them
const AMB = {
  jungle: [0.05, 600, 0.004, 0, 50, ['bird', 'bird', 'parrot', 'cricket'], 1.6], swamp: [0.04, 400, 0, 0, 50, ['frog', 'frog', 'cricket', 'bird'], 1.2],
  night: [0.03, 350, 0, 0, 50, ['cricket', 'crackle', 'crackle', 'frog'], 0.4], city: [0.04, 500, 0, 0, 50, ['chatter', 'chatter', 'bird'], 1.1],
  harbor: [0.08, 450, 0.012, 0, 50, ['gull', 'chatter'], 3], wind: [0.12, 420, 0, 0, 50, [], 5], room: [0.015, 300, 0, 0, 50, ['crackle'], 0.3],
  tomb: [0.04, 200, 0, 0.025, 41, ['drip'], 3], cave: [0.05, 220, 0, 0.02, 46, ['drip'], 2], fire: [0.1, 180, 0, 0.03, 38, ['crackle', 'bubble'], 0.5],
  gears: [0.05, 200, 0, 0.03, 44, ['clank'], 1.5], under: [0.1, 160, 0, 0.02, 50, ['bubble'], 0.8],
};
const FXSND = { steel: 'swing', claw: 'swing', arrow: 'bow', fire: 'fire', frost: 'frost', storm: 'storm', arcane: 'arcane', holy: 'holy', shadow: 'shadow', void: 'shadow', poison: 'poison', heal: 'heal', song: 'song', vine: 'swing', web: 'bow', mark: 'hex', gaze: 'hex', quake: 'boom', ward: 'block' };
export const soundFor = fx => FXSND[fx] || 'swing';

// Sounds for a battle event: [name, volume, rate].
const vary = () => 0.9 + Math.random() * 0.2;
export function fightCues({ e, v }) {
  const out = [], sfx = (n, v = 1, r = 1) => out.push([n, v, r]);
  const a = ABIL[e.id];
  switch (e.type) {
    case 'turn': if (v.u.ctl) sfx('turn', 0.6); break;
    case 'act': if (a.k === 'guard') sfx('block', 0.5); else if (a.k === 'doom') sfx('doom'); else if (a.k === 'buff') sfx('buff'); else if (a.k !== 'wait' && a.k !== 'heal' && a.k !== 'potion') sfx(soundFor(a.fx), 0.8, vary()); break;
    case 'land': sfx('boom'); sfx(soundFor(a.fx)); break;
    case 'hurt': sfx(e.crit ? 'crit' : e.fx === 'claw' ? 'claw' : 'hit', e.by ? 0.9 : 0.4, vary()); break;
    case 'miss': sfx('miss', 0.8, vary()); break;
    case 'heal': sfx('heal', 0.7); break;
    case 'status': if (e.st !== 'guard') sfx(['ward', 'fury', 'bless'].includes(e.st) ? 'buff' : 'hex', 0.5); break;
    case 'die': sfx('die', v.u.boss ? 1.2 : 0.8, v.u.big ? 0.6 : vary()); break;
    case 'down': sfx('down'); break;
    case 'leap': sfx(e.blink ? 'shadow' : 'jump'); break;
    case 'over': sfx(e.won ? 'won' : 'lost'); break;
  }
  return out;
}
export function trialCues(ev) {
  const out = [], sfx = (n, v = 1, r = 1) => out.push([n, v, r]), e = { e: ev };
  const t = e.e.type;
  if (t === 'good') sfx('good', 0.9, Math.min(8, e.e.n)); else if (t === 'bad') { sfx('bad'); }
  else if (t === 'beat') sfx('beat', e.e.n % 4 === 0 ? 1 : 0.6); else if (t === 'show') sfx('show', 1, e.e.n);
  else if (t === 'jump') sfx('jump'); else if (t === 'land') sfx('step', 1.5); else if (t === 'lane' || t === 'pick' || t === 'undo') sfx('click', 0.7);
  else if (t === 'miss') sfx('miss', 0.6); else if (t === 'deny') sfx('deny', 0.6); else if (t === 'won') sfx('won', 0.8); else if (t === 'lost') sfx('lost', 0.8); else if (t === 'hint') sfx('charm', 0.5);
  return out;
}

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
    const t = this.c.currentTime; if (t - (this.last[name] || -1) < 0.04) return; this.last[name] = t;
    try { this.syn.play(name, t, v, r); } catch { /* a sound must never stop play */ }
  }
  update(amb, dt, speed = 0, surface = 'grass') {
    if (!this.c) return;
    const t = this.c.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.4);
    const duck = this.voices.speaking;
    if (duck !== this.duck) { this.duck = duck; this.apply(); }
    const A = AMB[amb];
    if (t - (this.ambT ?? -1) > 0.15 || t < this.ambT) { // a few updates a second keep Safari's audio thread light
      this.ambT = t;
      const [w, f, rain, hum, hf] = A || [0, 300, 0, 0, 50];
      set(this.wind.g.gain, w * (0.8 + 0.2 * Math.sin(t * 0.4))); set(this.wind.fl.frequency, f * (0.85 + 0.25 * Math.sin(t * 0.23)));
      set(this.rain.g.gain, rain); set(this.humG.gain, hum); set(this.hum.frequency, hf);
    }
    if (!A) return;
    const inc = A[5];
    if (inc.length && (this.incT -= dt) <= 0) { this.incT = A[6] * (0.4 + Math.random() * 1.4); this.play(inc[Math.floor(Math.random() * inc.length)], 0.5 + Math.random() * 0.5, 0.8 + Math.random() * 0.4); }
    if (speed > 1.2) { this.stepT -= dt * speed; if (this.stepT <= 0) { this.stepT = 1.6; this.play('step', surface === 'grass' || surface === 'sand' ? 0.5 : 0.9, ({ stone: 2.2, wood: 1.5 }[surface] || 0.9) * (0.85 + Math.random() * 0.3)); } }
  }
}
