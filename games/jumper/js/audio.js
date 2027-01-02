// Score, ambience, synthesized effects and the recorded voices.
import { audioSession } from '../../audio-session.js';
import { TRACKS } from './tracks.js';
import { Voices } from './voice.js';

const REV = '9c863b7d'; // set by tests/jumper/stamp.mjs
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
  play(name, t = this.c.currentTime, v = 1, r = 1) {
    const T = (dt, ...a) => this.tone(t + dt, ...a), H = (dt, ...a) => this.hiss(t + dt, ...a), B = (dt, m, g = 0.08, d = 1.2) => this.bell(t + dt, m, g * v, d);
    switch (name) {
      // the jump: in the book it is silent, so this is the sound of arriving somewhere else
      case 'jump': H(0, 0.16, 0.16 * v, 'bandpass', 500 * r, 3200 * r, { a: 0.05, q: 1.5, wet: 0.3 }); T(0.04, 140 * r, 55, 0.18, 0.22 * v); T(0.03, hz(74) * r, hz(86) * r, 0.22, 0.025 * v, 'sine', { wet: 0.6 }); break;
      case 'far': H(0, 0.5, 0.22 * v, 'bandpass', 300, 4000, { a: 0.2, q: 1.2, wet: 0.5 }); T(0.2, 110, 40, 0.5, 0.35 * v); [62, 74, 81].forEach((m, i) => B(0.2 + i * 0.05, m, 0.035, 1.2)); break;
      case 'focus': T(0, 180, 520, 0.7, 0.05 * v, 'sine', { a: 0.3, wet: 0.5 }); H(0, 0.6, 0.05 * v, 'bandpass', 800, 3000, { a: 0.4, q: 3 }); break;
      case 'fizzle': T(0, 400, 90, 0.4, 0.08 * v, 'triangle'); H(0, 0.3, 0.08 * v, 'lowpass', 2000, 200); break;
      case 'yank': T(0, 500, 60, 0.25, 0.3 * v, 'sawtooth', { lp: 900 }); T(0.2, 100, 40, 0.3, 0.5 * v); break;
      case 'deny': T(0, 170, 140, 0.1, 0.07 * v, 'triangle'); break;
      // story
      case 'thunder': H(0, 0.25, 0.35 * v, 'highpass', 1200, 400); H(0.02, 3, 0.7 * v, 'lowpass', 1000, 50, { wet: 0.6 }); H(0.5, 2.2, 0.4 * v, 'lowpass', 400, 50, { a: 0.3, wet: 0.6 }); T(0, 70, 30, 1.5, 0.4 * v); break;
      case 'door': T(0, 120, 55, 0.25, 0.5 * v); H(0, 0.15, 0.3 * v, 'lowpass', 900, 200, { wet: 0.3 }); break;
      case 'knock': for (let i = 0; i < 4; i++) { T(i * 0.16, 150, 90, 0.1, 0.45 * v); H(i * 0.16, 0.05, 0.2 * v, 'bandpass', 700); } break;
      case 'snore': for (const d of [0, 1.6]) { T(d, 70, 85, 0.8, 0.12 * v, 'sawtooth', { lp: 400, a: 0.3 }); H(d, 0.8, 0.08 * v, 'bandpass', 500, 700, { a: 0.3 }); } break;
      case 'bus': case 'car': T(0, 45, 80, 1.6, 0.16 * v, 'sawtooth', { lp: 260, a: 0.4 }); H(0, 1.6, 0.12 * v, 'lowpass', 300, 700, { a: 0.5 }); if (name === 'bus') H(1.2, 0.5, 0.1 * v, 'highpass', 3000); break;
      case 'cash': B(0, 88, 0.07, 0.5); B(0.08, 93, 0.07, 0.8); H(0, 0.1, 0.1 * v, 'bandpass', 3000); break;
      case 'hit': T(0, 160 * r, 50, 0.16, 0.5 * v); H(0, 0.08, 0.3 * v, 'lowpass', 2500, 400); break;
      case 'thud': T(0, 110 * r, 40, 0.35, 0.6 * v); H(0, 0.3, 0.4 * v, 'lowpass', 1200, 100, { wet: 0.4 }); break;
      case 'splash': H(0, 0.7, 0.35 * v, 'bandpass', 1800, 500, { wet: 0.3 }); T(0, 200, 500, 0.1, 0.15 * v); for (let i = 0; i < 5; i++) T(0.1 + i * 0.07, 600 + i * 170, 1200 + i * 100, 0.05, 0.04 * v); break;
      case 'spill': H(0, 0.4, 0.2 * v, 'bandpass', 2500, 1200); T(0, 900, 700, 0.1, 0.08 * v, 'triangle'); break;
      case 'alarm': for (let i = 0; i < 16; i++) T(i * 0.09, 1900, 1850, 0.08, 0.05 * v, 'square', { lp: 4000 }); break;
      case 'siren': for (let i = 0; i < 2; i++) { T(i * 1.4, 650, 1300, 0.7, 0.05 * v, 'triangle', { a: 0.2, wet: 0.6 }); T(i * 1.4 + 0.7, 1300, 650, 0.7, 0.05 * v, 'triangle', { a: 0.1, wet: 0.6 }); } break;
      case 'tv': H(0, 0.4, 0.08 * v, 'highpass', 3000); T(0, 60, 60, 0.4, 0.05 * v, 'sawtooth', { lp: 500 }); break;
      case 'chime': B(0, 76, 0.12, 1.4); B(0.45, 72, 0.12, 1.8); break;
      case 'whistle': T(0, 1800, 2900, 0.25, 0.07 * v); T(0.3, 2000, 3000, 0.4, 0.07 * v); break;
      case 'pop': T(0, 300, 900, 0.08, 0.4 * v); H(0, 0.6, 0.2 * v, 'highpass', 3000); break;
      case 'applause': for (let i = 0; i < 40; i++) H(i * 0.05 + Math.random() * 0.05, 0.04, 0.12 * v * (1 - i / 50), 'bandpass', 1200 + Math.random() * 1500, 1500, { wet: 0.4 }); H(0, 2, 0.1 * v, 'bandpass', 1500, 1200, { a: 0.3, wet: 0.5 }); break;
      case 'steam': H(0, 1.8, 0.2 * v, 'highpass', 2500, 4000, { a: 0.1 }); break;
      case 'clang': [220, 347, 563, 811].forEach((f, i) => T(0, f, f * 0.99, 1.2 - i * 0.2, 0.1 * v, 'triangle', { wet: 0.5 })); T(0, 100, 40, 0.3, 0.5 * v); break;
      case 'ring': for (const d of [0, 1.1]) for (let i = 0; i < 14; i++) T(d + i * 0.05, i % 2 ? 1320 : 1100, i % 2 ? 1320 : 1100, 0.05, 0.05 * v, 'triangle'); break;
      case 'shatter': case 'crash': T(0, 120, 40, 0.3, 0.5 * v); H(0, 0.5, 0.35 * v, 'highpass', 2500, 1500, { wet: 0.4 }); for (let i = 0; i < 7; i++) T(i * 0.05, 2500 + i * 530, 2400 + i * 500, 0.2, 0.04 * v, 'triangle'); if (name === 'crash') H(0, 0.6, 0.4 * v, 'lowpass', 1500, 100); break;
      case 'shutter': H(0, 0.03, 0.3 * v, 'highpass', 2000); H(0.07, 0.04, 0.25 * v, 'bandpass', 1500); break;
      case 'slip': H(0, 0.6, 0.3 * v, 'lowpass', 1500, 300); for (let i = 0; i < 5; i++) T(0.2 + i * 0.11, 300 + i * 40, 200, 0.05, 0.1 * v, 'triangle'); break;
      case 'chopper': for (let i = 0; i < 30; i++) H(i * 0.09, 0.07, 0.25 * v * Math.sin(i / 30 * 3.14), 'lowpass', 400, 200); break;
      case 'dart': H(0, 0.12, 0.2 * v, 'bandpass', 4000, 1500); T(0.1, 200, 100, 0.08, 0.3 * v); break;
      case 'boom': T(0, 90, 28, 1.6, 0.8 * v, 'sine', { wet: 0.4 }); H(0, 2, 0.6 * v, 'lowpass', 2400, 80, { wet: 0.5 }); T(0.3, 3200, 3200, 2, 0.015 * v, 'sine', { a: 0.5 }); break;
      case 'shot': H(0, 0.3, 0.5 * v, 'lowpass', 5000, 300, { wet: 0.6 }); T(0, 150, 40, 0.2, 0.5 * v); break;
      case 'shots': for (const d of [0, 0.18, 0.3, 0.7, 0.85]) { H(d, 0.2, 0.25 * v, 'lowpass', 2500, 300, { wet: 0.6 }); T(d, 130, 50, 0.15, 0.25 * v); } break;
      case 'ricochet': H(0, 0.15, 0.3 * v, 'lowpass', 3000, 400); T(0.05, 3000, 900, 0.4, 0.06 * v); break;
      // play
      case 'click': T(0, 620, 700, 0.06, 0.05 * v, 'triangle'); break;
      case 'step': H(0, 0.06, 0.05 * v, 'lowpass', 600 * r, 200, { wet: 0.05 }); break;
      case 'pick': H(0, 0.1, 0.08 * v, 'bandpass', 1500, 2500); B(0.03, 74 + step(r), 0.05, 0.6); break;
      case 'use': T(0, 300, 420, 0.08, 0.06 * v, 'triangle'); H(0, 0.06, 0.06 * v, 'bandpass', 2000); break;
      case 'done': B(0, 74, 0.06, 0.9); B(0.1, 81, 0.06, 1.2); break;
      case 'perfect': [81, 86, 90].forEach((m, i) => B(i * 0.06, m, 0.05, 0.9)); break;
      case 'marked': [74, 78, 81, 86].forEach((m, i) => B(i * 0.07, m, 0.045, 1.2)); break;
      case 'note': H(0, 0.15, 0.06 * v, 'bandpass', 2500, 1500, { a: 0.03 }); B(0.05, 86, 0.03, 0.8); break;
      case 'notice': T(0, 500, 750, 0.15, 0.06 * v, 'triangle'); break;
      case 'warn': T(0, 330, 660, 0.5, 0.07 * v, 'sawtooth', { lp: 1500, a: 0.1 }); T(0, 80, 60, 0.4, 0.2 * v); break;
      case 'turn': H(0, 0.12, 0.05 * v, 'bandpass', 900, 600); break;
      case 'grab': H(0, 0.15, 0.15 * v, 'bandpass', 700, 400); T(0, 140, 90, 0.12, 0.2 * v); break;
      case 'signal': T(0, 880, 880, 0.25, 0.1 * v, 'triangle'); T(0, 1320, 1320, 0.2, 0.05 * v); break;
      case 'bang': T(0, 180, 50, 0.25, 0.6 * v); H(0, 0.15, 0.4 * v, 'bandpass', 1500, 500); break;
      case 'lost': [62, 58, 53].forEach((m, i) => T(i * 0.14, hz(m), hz(m), 0.5, 0.08 * v, 'triangle', { wet: 0.4 })); T(0, 90, 40, 0.5, 0.3 * v); break;
      case 'won': [62, 66, 69, 74, 78].forEach((m, i) => B(i * 0.1, m + 12, 0.06, 1.6)); break;
      case 'aid': [69, 76, 81].forEach((m, i) => B(i * 0.08, m, 0.05, 1.2)); break;
      case 'whoosh': H(0, 0.3, 0.12 * v, 'bandpass', 600, 1800, { a: 0.1 }); break;
      case 'tick': for (let i = 0; i < 6; i++) T(i * 0.12, 1500, 1400, 0.03, 0.05 * v, 'square', { lp: 3000 }); break;
      // ambience
      case 'bird': for (let i = 0; i < 3; i++) T(i * 0.13, 2800 * r, 3600 * r, 0.08, 0.015 * v, 'sine', { wet: 0.5 }); break;
      case 'cricket': for (let i = 0; i < 4; i++) T(i * 0.05, 4300 * r, 4300 * r, 0.03, 0.008 * v); break;
      case 'horn': T(0, 370 * r, 370 * r, 0.3, 0.012 * v, 'square', { lp: 900, wet: 0.7 }); T(0, 466 * r, 466 * r, 0.3, 0.01 * v, 'square', { lp: 900, wet: 0.7 }); break;
      case 'gull': T(0, 1500 * r, 1000 * r, 0.35, 0.015 * v, 'triangle', { wet: 0.6 }); T(0.4, 1400 * r, 950 * r, 0.3, 0.012 * v, 'triangle', { wet: 0.6 }); break;
      case 'clink': B(0, 96 + Math.floor(r * 5), 0.012, 0.3); break;
      case 'clack': T(0, 90, 60, 0.08, 0.12 * v); T(0.14, 90, 60, 0.08, 0.1 * v); break;
      case 'drip': T(0, 900 * r, 1600 * r, 0.06, 0.03 * v, 'sine', { wet: 0.9 }); break;
      case 'crackle': H(0, 0.02, 0.08 * v, 'highpass', 2000 * r); break;
      case 'rotor': H(0, 0.08, 0.2 * v, 'lowpass', 350, 150, { wet: 0 }); break;
      case 'beep': T(0, 980, 980, 0.1, 0.012 * v); break;
      case 'murmur': H(0, 0.8, 0.04 * v, 'bandpass', 400 * r, 600 * r, { a: 0.3, q: 3, wet: 0.5 }); break;
    }
  }
}

// The sounds an event of the simulation makes: [name, volume, rate].
export function cuesFor(g, e) {
  const one = (n, v = 1, r = 1) => [[n, v, r]];
  switch (e.type) {
    case 'jump': if (!e.a.me) return e.kind === 'carry' ? [] : one('jump', 0.3); return e.kind === 'yank' ? one('yank') : e.kind === 'recall' || e.kind === 'escape' || e.kind === 'eyes' ? one('far', 0.8) : one('jump', 1, 1 + (e.chain || 0) * 0.04);
    case 'arrive': return one('far');
    case 'escape': case 'send': return one('far', 0.8);
    case 'focus': return one('focus');
    case 'fizzle': return one('fizzle');
    case 'deny': case 'miss': return one('deny');
    case 'sfx': return one(e.name);
    case 'pick': return one('pick', 1, (g.task?.n || 0) % 6);
    case 'use': return one('use');
    case 'deliver': return one('pick', 1, 4);
    case 'taskDone': return one('done', 0.7);
    case 'perfect': return one('perfect');
    case 'marked': case 'site': return one('marked');
    case 'stage': case 'leg': return one('pick', 1, (e.n || 0) + 2);
    case 'note': return one('note');
    case 'notice': return one('notice');
    case 'wind': case 'spotted': return one('warn');
    case 'turn': return one('turn');
    case 'grab': return one('grab');
    case 'took': return e.quiet ? [] : e.sea ? [['far', 0.6, 1], ['splash', 0.5, 1]] : one('far', 0.6);
    case 'haunt': case 'disarm': return one('hit', 0.5, 1.3);
    case 'strike': return one('hit', 0.7);
    case 'signal': return one(e.bang ? 'bang' : 'signal');
    case 'lost': case 'stunned': return one('lost');
    case 'land': return e.drop > 1.5 ? one('thud', 0.4) : [];
    case 'splash': return one('splash');
    case 'thud': return one('thud');
    case 'throw': case 'duck': return one('whoosh');
    case 'wait': return one('tick');
    case 'caught': case 'evaded': return one('won', 0.8);
    case 'rescued': return one(e.mine ? 'perfect' : 'pick', e.mine ? 1 : 0.5);
    case 'wave': case 'phase': return one('signal', 0.6);
    case 'roundOver': return one(e.won ? 'won' : 'done');
    case 'fire': return one('whoosh', 1.5);
  }
  return [];
}

// wind level, wind colour, hum, hum pitch, incidental sound, gap between incidentals
const AMB = {
  room: [0.012, 300, 0, 50], suburb: [0.03, 500, 0, 50, 'bird', 4], library: [0.012, 250, 0, 50], road: [0.07, 450, 0, 50], station: [0.03, 300, 0.012, 60, 'murmur', 1.5],
  party: [0.04, 500, 0, 50, 'murmur', 0.5], town: [0.03, 450, 0, 50, 'bird', 6], park: [0.04, 550, 0, 50, 'bird', 3], desert: [0.08, 400, 0, 50],
  city: [0.08, 320, 0.015, 55, 'horn', 7], wind: [0.14, 500, 0, 50], hall: [0.03, 300, 0.008, 73, 'murmur', 3], vault: [0.015, 200, 0.02, 60], cafe: [0.04, 450, 0, 50, 'clink', 1.8],
  crowd: [0.06, 500, 0, 50, 'murmur', 0.5], clinic: [0.02, 300, 0.012, 60, 'beep', 2.5], pit: [0.04, 300, 0, 50, 'drip', 2.5], sea: [0.1, 600, 0, 50, 'gull', 7],
  airport: [0.05, 400, 0.01, 60, 'murmur', 1], tarmac: [0.1, 500, 0.03, 70], cabin: [0.08, 350, 0.03, 80], train: [0.08, 300, 0.02, 50, 'clack', 0.9], heli: [0.1, 500, 0.03, 90, 'rotor', 0.11], ship: [0.08, 450, 0.025, 45, 'gull', 9],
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
  update(g, evs, dt, look) {
    for (const e of evs) {
      if (e.type === 'line' || e.type === 'cue') this.say(e.l);
      else if (e.type === 'hush' || e.type === 'choice' || e.type === 'done') this.say(null);
    }
    if (!this.c) return;
    const t = this.c.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.4);
    const duck = this.voices.speaking;
    if (duck !== this.duck) { this.duck = duck; this.apply(); }
    if (!g) { this.ambT = -1; set(this.wind.g.gain, 0); set(this.rain.g.gain, 0); set(this.humG.gain, 0); return; }
    for (const e of evs) for (const [n, v, r] of cuesFor(g, e)) this.play(n, v, r);
    let [w, f, hum, hf, inc, gap] = AMB[g.L.amb] || AMB.room;
    const inside = !!g.L.zoneAt(g.p.x, g.p.y + 1);
    if (inc === 'bird' && look?.night > 0.6) { inc = 'cricket'; gap = 1.5; }
    if (g.fire && !g.away) { inc = 'crackle'; gap = 0.25; }
    if (t - (this.ambT ?? -1) > 0.1 || t < this.ambT) { // a few updates a second keep Safari's audio thread light
      this.ambT = t;
      const swell = g.L.amb === 'sea' ? 0.6 + 0.4 * Math.sin(t * 0.7) : 0.8 + 0.2 * Math.sin(t * 0.4);
      set(this.wind.g.gain, w * swell * (inside && !g.L.sealed ? 0.4 : 1) * (!g.p.ground ? 1.8 : 1)); set(this.wind.fl.frequency, f * (0.85 + 0.25 * Math.sin(t * 0.23)));
      set(this.rain.g.gain, look?.weather === 'rain' ? (inside ? 0.02 : 0.05) : 0); set(this.humG.gain, hum); set(this.hum.frequency, hf);
    }
    if (inc && (this.incT -= dt) <= 0) { this.incT = gap < 0.2 ? gap : gap * (0.5 + Math.random()); this.play(inc, 0.5 + Math.random() * 0.5, 0.8 + Math.random() * 0.4); }
    if (g.p.speed > 1.2 && g.p.ground && !g.p.hidden) { this.stepT -= dt * g.p.speed; if (this.stepT <= 0) { this.stepT = 1.4; const s = g.p.f?.surf || g.L.surface; this.play('step', s === 'grass' ? 0.5 : 1, (s === 'wood' ? 1.4 : s === 'hard' ? 2.2 : 0.9) * (0.85 + Math.random() * 0.3)); } }
  }
}
