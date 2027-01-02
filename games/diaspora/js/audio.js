// Score, ambience, synthesized effects and the recorded voices.
import { audioSession } from '../../audio-session.js';
import { TRACKS } from './tracks.js';
import { Voices } from './voice.js';

const REV = '9b338108'; // set by tests/diaspora/stamp.mjs
const url = n => new URL(`../assets/audio/${n}.mp3?v=${REV}`, import.meta.url).href;
const hz = m => 440 * 2 ** ((m - 69) / 12);
const SCALE = [0, 2, 3, 7, 9, 12, 14, 15, 19, 21, 24];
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
  play(name, t = this.c.currentTime, v = 1, r = 1) {
    const T = (dt, ...a) => this.tone(t + dt, ...a), H = (dt, ...a) => this.hiss(t + dt, ...a), B = (dt, m, g = 0.08, d = 1.2) => this.bell(t + dt, m, g * v, d);
    switch (name) {
      // story
      case 'thunder': H(0, 0.25, 0.35 * v, 'highpass', 1200, 400); H(0.02, 3, 0.7 * v, 'lowpass', 1000, 50, { wet: 0.6 }); H(0.5, 2.2, 0.4 * v, 'lowpass', 400, 50, { a: 0.3, wet: 0.6 }); T(0, 70, 30, 1.5, 0.4 * v); break;
      case 'chime': B(0, 81, 0.1, 1.6); B(0.12, 88, 0.06, 1.6); break;
      case 'chimes3': [86, 81, 74].forEach((m, i) => B(i * 0.5, m, 0.12, 2)); break;
      case 'sizzle': H(0, 1.8, 0.16 * v, 'highpass', 3500, 5000, { a: 0.05 }); for (let i = 0; i < 14; i++) H(i * 0.11 + (i % 3) * 0.03, 0.02, 0.2 * v, 'highpass', 2000, 2000, { wet: 0.05 }); break;
      case 'erase': [9, 7, 5, 4, 2, 1, 0].forEach((k, i) => B(i * 0.12, 74 + step(k), 0.05, 1.2)); H(0, 1.4, 0.08 * v, 'bandpass', 4000, 300, { a: 0.2, wet: 0.6 }); break;
      case 'cut': T(0, 900, 1400, 0.9, 0.07 * v, 'sawtooth', { lp: 3000 }); T(0, 95, 90, 0.9, 0.15 * v, 'square', { lp: 900 }); H(0, 1, 0.25 * v, 'bandpass', 3000, 5000, { q: 2 }); T(0.95, 140, 50, 0.3, 0.5 * v); break;
      case 'off': H(0, 0.15, 0.3 * v, 'highpass', 1500); T(0, 1200, 60, 0.25, 0.15 * v); T(0.05, 100, 40, 0.2, 0.4 * v); break;
      case 'burst': T(0, 80, 24, 3, 0.9 * v, 'sine', { wet: 0.5 }); H(0, 3.5, 0.6 * v, 'lowpass', 5000, 60, { wet: 0.7 }); for (let i = 0; i < 24; i++) H(i * 0.09, 0.05, 0.3 * v * (1 - i / 26), 'highpass', 1200 + (i * 977) % 3000); break;
      case 'burstsoft': case 'unfold': T(0, 110, 440, 2, 0.1 * v, 'sine', { a: 0.6, wet: 0.8 }); T(0, 165, 660, 2, 0.06 * v, 'triangle', { a: 0.6, wet: 0.8 }); H(0, 2, 0.15 * v, 'bandpass', 200, 4000, { a: 0.8, q: 2, wet: 0.7 }); [0, 3, 5, 8].forEach((k, i) => B(0.6 + i * 0.15, 74 + step(k), 0.05, 2)); break;
      case 'crash': T(0, 100, 30, 1.2, 0.8 * v); H(0, 2, 0.6 * v, 'lowpass', 1800, 80, { wet: 0.5 }); for (let i = 0; i < 8; i++) H(0.2 + i * 0.17, 0.15, 0.25 * v, 'lowpass', 900 - i * 60, 200); break;
      case 'zero': T(0, 220, 40, 1.8, 0.14 * v, 'sawtooth', { lp: 600, wet: 0.5 }); T(0, 110, 30, 2, 0.3 * v); break;
      case 'boil': H(0, 3, 0.35 * v, 'highpass', 1500, 3000, { a: 0.5, wet: 0.4 }); H(0, 3, 0.4 * v, 'lowpass', 300, 120, { a: 0.4 }); for (let i = 0; i < 16; i++) T(i * 0.15, 200 + (i * 131) % 300, 600, 0.08, 0.08 * v); break;
      case 'boom': T(0, 90 * r, 28, 1.6, 0.8 * v, 'sine', { wet: 0.4 }); H(0, 2, 0.6 * v, 'lowpass', 2400, 80, { wet: 0.5 }); break;
      case 'appear': [0, 3, 5, 8].forEach((k, i) => B(i * 0.05, 81 + step(k), 0.035, 0.8)); H(0, 0.5, 0.05 * v, 'highpass', 5000, 9000, { a: 0.15, wet: 0.6 }); break;
      case 'vanish': [8, 5, 3, 0].forEach((k, i) => B(i * 0.05, 81 + step(k), 0.035, 0.8)); break;
      case 'awaken': for (let i = 0; i < 11; i++) B(i * 0.08, 62 + step(i), 0.06, 1.8); [50, 57, 62, 66, 69].forEach(m => T(0.2, hz(m), hz(m), 3, 0.04 * v, 'sawtooth', { lp: 1400, a: 0.8, wet: 0.8 })); break;
      case 'vision': T(0, 300, 600, 1.2, 0.07 * v, 'sine', { a: 0.3, wet: 0.8 }); B(0.1, 86, 0.05, 2); B(0.3, 93, 0.04, 2); break;
      case 'gift': [62, 69, 74, 78, 81].forEach((m, i) => B(i * 0.1, m + 12, 0.06, 1.6)); [50, 57, 66].forEach(m => T(0, hz(m), hz(m), 2, 0.04 * v, 'triangle', { a: 0.4, wet: 0.6 })); break;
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
      case 'heart': T(0, 70, 40, 0.18, 0.6 * v); T(0.24, 62, 38, 0.22, 0.4 * v); break;
      case 'shift': T(0, 300 * r, 1200 * r, 0.35, 0.1 * v, 'sine', { wet: 0.6 }); T(0, 450 * r, 1800 * r, 0.3, 0.05 * v, 'triangle', { wet: 0.6 }); H(0, 0.4, 0.12 * v, 'bandpass', 800, 5000, { a: 0.08, q: 3, wet: 0.5 }); break;
      case 'in': B(0, 86, 0.04, 0.6); B(0.05, 93, 0.03, 0.6); break;
      case 'hop': T(0, 400 * r, 800 * r, 0.15, 0.07 * v, 'sine', { wet: 0.4 }); break;
      case 'cursor': T(0, 1200, 1200, 0.03, 0.025 * v, 'sine', { wet: 0 }); break;
      case 'launch': T(0, 120, 600, 0.5, 0.12 * v, 'triangle'); H(0, 0.6, 0.12 * v, 'bandpass', 400, 2500, { a: 0.1 }); break;
      case 'fall': T(0, 500, 60, 0.7, 0.1 * v, 'triangle', { wet: 0.4 }); T(0.5, 100, 40, 0.3, 0.3 * v); break;
      case 'graze': H(0, 0.3, 0.12 * v, 'bandpass', 2500, 600, { a: 0.05, q: 2 }); break;
      case 'rush': T(0, 100, 800, 1.2, 0.06 * v, 'sawtooth', { lp: 1200, a: 0.3, wet: 0.5 }); H(0, 1.2, 0.1 * v, 'bandpass', 300, 4000, { a: 0.3 }); break;
      case 'hum': T(0, 220 * r, 220 * r, 0.25, 0.025 * v, 'sine', { a: 0.05, wet: 0.4 }); break;
      case 'miss': T(0, 120, 95, 0.15, 0.1 * v, 'triangle'); break;
      case 'right': [74, 81, 86, 90].forEach((m, i) => B(i * 0.07, m, 0.07, 1)); break;
      case 'wrong': T(0, 180, 150, 0.25, 0.12 * v, 'triangle'); T(0.12, 170, 140, 0.3, 0.1 * v, 'triangle'); break;
      case 'gate': [0, 3, 5].forEach((k, i) => B(i * 0.05, 72 + step(k + Math.min(5, r)), 0.06, 1)); H(0, 0.5, 0.12 * v, 'bandpass', 600, 3000, { a: 0.1 }); break;
      case 'pick': B(0, 77 + step(r), 0.08, 0.9); B(0.07, 84 + step(r), 0.05, 0.9); break;
      case 'hurt': T(0, 140, 60, 0.25, 0.5 * v, 'triangle'); H(0, 0.2, 0.3 * v, 'lowpass', 1200, 200); break;
      case 'dash': H(0, 0.25, 0.14 * v, 'bandpass', 500, 2000, { a: 0.04 }); break;
      case 'strike': T(0, 120, 40, 0.4, 0.35 * v); H(0, 0.3, 0.2 * v, 'bandpass', 2000, 300); break;
      case 'won': [62, 69, 74, 78].forEach((m, i) => { B(i * 0.1, m + 12, 0.07, 1.8); T(i * 0.1, hz(m), hz(m), 1.8, 0.04 * v, 'sawtooth', { lp: 1200, a: 0.2, wet: 0.6 }); }); break;
      case 'lost': [62, 58, 53].forEach((m, i) => T(i * 0.25, hz(m), hz(m) * 0.98, 1.2, 0.09 * v, 'sawtooth', { lp: 700, a: 0.1, wet: 0.6 })); break;
      case 'courage': [69, 74, 81, 86].forEach((m, i) => B(i * 0.09, m, 0.07, 1.4)); break;
      case 'aid': B(0, 91, 0.03, 0.5); break;
      case 'bird': for (let i = 0; i < 3; i++) T(i * 0.13, 2800 * r, 3600 * r, 0.08, 0.02 * v, 'sine', { wet: 0.5 }); break;
      case 'cricket': for (let i = 0; i < 4; i++) T(i * 0.05, 4300 * r, 4300 * r, 0.03, 0.008 * v, 'sine', { wet: 0.3 }); break;
      case 'drip': T(0, 900 * r, 1800 * r, 0.08, 0.03 * v, 'sine', { wet: 0.9 }); break;
      case 'ping': B(0, 74 + step(Math.floor(r * 20) % 10), 0.015, 2); break;
      case 'clank': T(0, 180 * r, 170 * r, 0.4, 0.02 * v, 'square', { lp: 900, wet: 0.8 }); H(0, 0.1, 0.04 * v, 'bandpass', 1200 * r, 900, { wet: 0.8 }); break;
      case 'beep': T(0, 1400 * r, 1400 * r, 0.05, 0.012 * v, 'sine'); T(0.1, 1800 * r, 1800 * r, 0.05, 0.01 * v, 'sine'); break;
      case 'bubble': T(0, 300 * r, 700 * r, 0.1, 0.03 * v, 'sine', { wet: 0.5 }); break;
      case 'call': T(0, 500 * r, 900 * r, 0.5, 0.02 * v, 'sine', { a: 0.1, wet: 0.8 }); T(0.5, 900 * r, 600 * r, 0.6, 0.015 * v, 'sine', { a: 0.1, wet: 0.8 }); break;
      case 'crackle': H(0, 0.02, 0.08 * v, 'highpass', 1500 * r, 1500, { wet: 0.1 }); break;
    }
  }
}

const FX = { mirror: 'vision', awaken: 'awaken', remember: 'vision', lotus: 'gift' };
// Which effects a simulation event makes: [name, volume, pitch].
export function cuesFor(g, e) {
  const r = 0.92 + Math.random() * 0.16, G = g.game, one = (n, v = 1, p = 1) => [[n, v, p]];
  switch (e.type) {
    case 'sfx': return one(e.n);
    case 'fx': return FX[e.n] ? one(FX[e.n]) : [];
    case 'show': return one('appear');
    case 'hide': return one('vanish');
    case 'tagshow': return one('in', 0.8);
    case 'tag': return e.on ? one('awaken', 0.8) : [];
    case 'near': return e.sp ? one('near') : [];
    case 'visited': return one(e.sp.kind === 'see' ? 'secret' : 'visit');
    case 'deny': return one('deny');
    case 'chose': return one('click');
    case 'go': return one('go');
    case 'shift': return one('shift', 1, 1 + (e.slice || 0) * 0.3);
    case 'rush': return e.on ? one('rush') : [];
    case 'steady': return one('steady', e.perfect ? 1.3 : 0.7, e.streak % 8);
    case 'in': return one('in');
    case 'out': return one('out');
    case 'warn': return one('warn', g.explore ? 0.5 : 1);
    case 'shove': return one('shove');
    case 'miss': case 'missgate': return one('miss');
    case 'right': return one('pick', 0.8, (e.streak || 0) % 6);
    case 'locked': return one('right');
    case 'wrong': return one('wrong');
    case 'gate': return one('gate', e.perfect ? 1.2 : 1, e.streak);
    case 'graze': return one('graze');
    case 'heal': return one('courage', 0.5);
    case 'pick': return one('pick', 1, (e.streak || 0) % 6);
    case 'ally': return one('aid');
    case 'hop': return one('hop', 1, 0.8 + (e.node % 6) * 0.08);
    case 'cursor': return one('cursor');
    case 'launch': return one('launch');
    case 'crash': return one('fall');
    case 'hurt': return one('hurt');
    case 'dash': return one('dash', 1, r);
    case 'strike': return one('strike', 0.7);
    case 'universe': return e.lv > 1 ? one('unfold', 0.8) : [];
    case 'held': return one('won', 0.8);
    case 'through': return one('unfold');
    case 'slipped': case 'lost': return one('lost');
    case 'runEnd': return one(e.held ? 'awaken' : 'lost');
    case 'won': return G?.id === 'binary' ? [['boom', 1, 0.7], ['awaken', 1, 1]] : one('won');
    case 'courage': return one('courage');
    case 'aid': return one('aid');
  }
  return [];
}

// wind level, wind colour, rain, hum, hum pitch, incidental sound
const AMB = {
  cosmos: [0.03, 200, 0, 0.035, 49, 'ping'], mind: [0.04, 260, 0, 0.03, 73.4, 'ping'], library: [0.02, 300, 0, 0.02, 98, 'beep'], forum: [0.06, 500, 0, 0, 50, 'ping'], crowd: [0.1, 600, 0, 0.01, 110],
  savanna: [0.07, 600, 0, 0, 50, 'cricket'], forest: [0.05, 500, 0, 0, 50, 'bird'], jungle: [0.05, 700, 0.01, 0, 50, 'bird'], garden: [0.03, 600, 0, 0, 50, 'bird'], town: [0.05, 400, 0, 0, 50, 'bird'],
  room: [0.015, 300, 0, 0.01, 60], night: [0.04, 350, 0, 0, 50, 'cricket'], works: [0.06, 300, 0, 0.05, 55, 'clank'], void: [0.04, 150, 0, 0.04, 41], station: [0.03, 220, 0, 0.04, 60, 'beep'],
  cave: [0.05, 200, 0, 0.02, 55, 'drip'], crystal: [0.03, 300, 0, 0.02, 110, 'ping'], desert: [0.1, 450, 0, 0, 50], sea: [0.12, 250, 0, 0.02, 49, 'bubble'], alien: [0.07, 350, 0, 0.025, 65, 'call'],
  heart: [0.06, 180, 0, 0.04, 41, 'heart'], storm: [0.18, 450, 0.06, 0, 50],
};
const EVERY = { crackle: [0.05, 0.4], heart: [1.4, 0], cricket: [0.8, 2], bird: [2, 5], ping: [3, 6], beep: [4, 8], clank: [2, 5], drip: [1, 3], bubble: [0.6, 2], call: [4, 7] };
const STEP = { stone: 2.2, wood: 1.5, metal: 3 };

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
    this.music.gain.setTargetAtTime(this.prefs.music * 0.7 * (this.duck ? 0.4 : 1), t, this.duck ? 0.15 : 0.6);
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
  update(g, evs, dt) {
    for (const e of evs) {
      if (e.type === 'line') this.say(e.line);
      else if (e.type === 'cue') this.say(e.line);
      else if (e.type === 'talkEnd' || e.type === 'skipped' || e.type === 'hush' || e.type === 'choice') this.say(null);
      else if (e.type === 'music') this.score(e.n);
    }
    if (!this.c) return;
    const t = this.c.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.4);
    const duck = this.voices.speaking;
    if (duck !== this.duck) { this.duck = duck; this.apply(); }
    if (!g) { this.ambT = -1; set(this.wind.g.gain, 0); set(this.rain.g.gain, 0); set(this.humG.gain, 0); return; }
    for (const e of evs) for (const [n, v, r] of cuesFor(g, e)) this.play(n, v, r);
    const G = g.game, fly = G?.kind === 'fly' || G?.kind === 'pursuit';
    const [w, f, rain, hum, hf, inc] = AMB[g.L.env?.storm ? 'storm' : g.L.amb] || AMB.room;
    if (t - (this.ambT ?? -1) > 0.1 || t < this.ambT) { // a few updates a second keep Safari's audio thread light
      this.ambT = t;
      const air = fly ? Math.max(w, 0.07) * (G.boosting ? 1.8 : 1) : g.st.rush ? 0.12 : w;
      set(this.wind.g.gain, air * (0.8 + 0.2 * Math.sin(t * 0.4))); set(this.wind.fl.frequency, (fly || g.st.rush ? Math.max(f, 600) : f) * (0.85 + 0.25 * Math.sin(t * 0.23)));
      set(this.rain.g.gain, rain); set(this.humG.gain, hum); set(this.hum.frequency, hf);
    }
    if (inc && (this.incT -= dt) <= 0) { const [a, b] = EVERY[inc]; this.incT = a + Math.random() * b; this.play(inc, inc === 'heart' ? 0.4 : 0.5 + Math.random() * 0.5, 0.8 + Math.random() * 0.4); }
    // the resonance of a puzzle can be heard as well as seen
    if (G?.kind === 'tune' && g.phase === 'play' && !G.solved && (this.humT = (this.humT || 0) - dt) <= 0) { this.humT = 0.5 - G.res * 0.3; this.play('hum', 0.4 + G.res, 1 + Math.round(G.res * 12) / 12); }
    const s = g.L.surface;
    if (g.explore && g.p.speed > 1.2 && !g.talk && !g.L.float && !g.L.hover && s !== 'none') { this.stepT -= dt * g.p.speed; if (this.stepT <= 0) { this.stepT = 1.5; this.play('step', s === 'soft' || s === 'grass' ? 0.5 : 1, (STEP[s] || 0.9) * (0.85 + Math.random() * 0.3)); } }
  }
}
