// Voices, score, ambience and synthesized effects.
import { audioSession } from '../../audio-session.js';
import { TRACKS } from './tracks.js';
import { Voices, duration } from './voice.js';
import { T } from './tuning.js';

const REV = 'beb3e8cf'; // content hash, written by tests/rendezvous-with-rama/stamp.mjs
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
      case 'laser': O(0, 1800, 1700, 1.5, 0.03 * v, 'sawtooth', { lp: 4000, a: 0.05 }); H(0, 1.6, 0.12 * v, 'highpass', 4000, 3000, { a: 0.05 }); break;
      case 'whistle': [[84, 0], [88, 0.25], [91, 0.5], [88, 0.9], [89, 1.15], [93, 1.4]].forEach(([m, d]) => O(d, hz(m) * 0.97, hz(m), 0.25, 0.05 * v, 'sine', { a: 0.04, glide: 0.05, wet: 0.1 })); break;
      case 'siren': for (let i = 0; i < 3; i++) { O(i * 1.6, 2400, 500, 1.3, 0.06 * v, 'sine', { a: 0.1, wet: 0.8 }); O(i * 1.6 + 0.05, 2450, 520, 1.3, 0.03 * v, 'triangle', { a: 0.1, wet: 0.8 }); } break;
      case 'flutter': O(0, 1000, 1000, 3, 0.03 * v, 'sine', { a: 0.3 }); for (let i = 0; i < 28; i++) O(i * 0.1, 90, 70, 0.08, 0.15 * v * Math.sin(i / 28 * 3.14), 'sine', { wet: 0.3 }); break;
      case 'crash': this.play('thud', t, v); H(0, 1.2, 0.4 * v, 'bandpass', 1200, 200); for (let i = 0; i < 6; i++) this.play('ratchet', t + i * 0.09, 1.5 * v, 0.5 + i * 0.2); break;
      case 'splash': H(0, 1.2, 0.4 * v, 'lowpass', 4000, 300, { a: 0.02 }); O(0, 160, 50, 0.3, 0.4 * v); for (let i = 0; i < 8; i++) O(0.4 + i * 0.13, 400 + (i * 137) % 500, 900 + (i * 91) % 400, 0.06, 0.05 * v); break;
      case 'wave': H(0, 4, 0.5 * v, 'lowpass', 200, 2500, { a: 1.5, wet: 0.5 }); O(0, 50, 35, 4, 0.35 * v, 'sine', { a: 1 }); break;
      case 'sonar': O(0, 1500, 1500, 1.2, 0.08 * v, 'sine', { wet: 0.9 }); O(0.6, 1500, 1500, 0.8, 0.03 * v, 'sine', { wet: 0.9 }); break;
      case 'motor': O(0, 60, 140, 1.2, 0.12 * v, 'sawtooth', { lp: 600, a: 0.2 }); break;
      case 'falls': H(0, 5, 0.25 * v, 'lowpass', 700, 500, { a: 1.5, wet: 0.5 }); break;
      case 'whoosh': H(0, 1.5, 0.15 * v, 'bandpass', 300, 2000, { a: 0.6, wet: 0.5 }); break;
      case 'creak': O(0, 90, 140, 1.5, 0.08 * v, 'sawtooth', { lp: 500, a: 0.4, wet: 0.5 }); H(0, 1.5, 0.1 * v, 'bandpass', 300, 700, { q: 6, a: 0.4 }); break;
      case 'drive': O(0, 30, 55, 5, 0.5 * v, 'sine', { a: 1.5 }); this.swell(t, [33, 40, 45, 52], 5, 0.3 * v); H(0, 5, 0.2 * v, 'lowpass', 100, 600, { a: 2, wet: 0.6 }); break;
      case 'three': [0, 0.8, 1.6].forEach(d => { B(d, 74, 0.09, 3.5); O(d, hz(38), hz(38), 3, 0.25 * v, 'sine', { wet: 0.6 }); }); break;
      case 'radio': O(0, 2525, 2525, 0.12, 0.02 * v, 'sine', { wet: 0 }); H(0, 0.12, 0.03 * v, 'bandpass', 2000, 2000, { wet: 0 }); break;
    }
  }
}

export const FX = {
  breakup: 'boom', impact: 'boom', alert: 'alert', reveal: 'reveal', touchdown: 'land', wheelout: 'metal', hatch: 'hatch', crank: 'metal', whistle: 'whistle', tap: 'knock', dejavu: 'eerie',
  beamny: 'shimmer', chip: 'glass', crack: 'crack', slab: 'rumble', dawn: 'dawn', clip: 'clink', roll: 'whoosh', mist: 'eerie', fog: 'gust', falls: 'falls', motor: 'motor', stick: 'clink',
  voice: 'flutter', brush: 'thunder', gust: 'gust', bolt: 'thunder', crown: 'crackle', crown2: 'crackle', calm: 'whoosh', crash: 'crash', grab: 'whoosh', dump: 'clink', greet: 'creak',
  phantom: 'eerie', flower: 'shimmer', wither: 'creak', toss: 'throw', splash: 'splash', wave0: 'wave', anchor: 'sonar', ride: 'wave', starfish: 'creak', spidergo: 'whoosh', zap: 'zap',
  canister: 'clink', read: 'alert', seen: 'eerie', flip: 'jet', grapple: 'clink', cut: 'snip', thrust: 'burn', push: 'burn', laser: 'laser', slabfall: 'thud', quake: 'rumble', beam: 'lock',
  siren: 'siren', beads: 'crackle', quiet: 'whoosh', drive: 'drive', haze: 'eerie', cocoon: 'dawn', stretch: 'whoosh', tube: 'shimmer', feed: 'drive', depart: 'reveal', fade: 'eerie', three: 'three',
};
const LOUD = new Set(['boom', 'thunder', 'crack', 'crash', 'wave', 'drive', 'rumble']);

// Which effects a simulation event makes: [name, volume, pitch].
export function cuesFor(g, e) {
  const r = 0.92 + Math.random() * 0.16;
  switch (e.type) {
    case 'fx': { const n = !e.again && FX[e.fx]; return n ? [[n, LOUD.has(n) ? 0.8 : 1, e.fx === 'breakup' ? 1.4 : 1]] : []; }
    case 'step': return [[e.surf === 'rung' ? 'rung' : e.surf === 'ice' || e.surf === 'crystal' ? 'ice' : e.surf === 'soil' || e.surf === 'sponge' ? 'soft' : 'step', e.k, r]];
    case 'jump': return [['jump', 1, r]];
    case 'land': return [['land', 0.3 + e.k * 0.7, r]];
    case 'jet': return [['jet', 1, r]];
    case 'glide': return [['whoosh', 0.6, 1]];
    case 'work': return [[g.o.look === 'cut' ? 'laser' : g.o.look === 'crawl' ? 'soft' : 'work', 1, r]];
    case 'task': return [[e.t.opt ? 'find' : 'task', 1, 1]];
    case 'gate': return [['gate', 1, [0, 2, 4, 7, 9][Math.min(4, Math.max(0, g.stats.perfect - 1))]]];
    case 'terrace': return [['land', 0.6, r], ['gate', 0.5, 0]];
    case 'right': case 'wrong': case 'deny': case 'scan': case 'lock': case 'flare': case 'throw': case 'stumble': case 'winded': case 'gust': case 'burn': case 'aid': case 'tick': case 'fail': return [[e.type, 1, 1]];
    case 'ratchet': return [['ratchet', 1, r]];
    case 'zoom': return [['zoom', 1, e.on ? 1 : 0.7]];
    case 'gustwarn': return [['warn', 1, 1]];
    case 'warn': return [['warn', 0.6, 1]];
    case 'wrap': return g.mode === 'talk' ? [] : [['clear', 1, 1]];
  }
  return [];
}

// The music under each beat.
export function scoreFor(b) {
  const n = b.ch.n, k = b.o.kind, l = b.o.light;
  if (b.i === 200) return 'flight';
  if (b.o.fx === 'meteor' || [17, 27, 28, 32, 43].includes(n) || k === 'escape') return 'peril';
  if (n === 45 || n === 18) return 'dawn';
  if (n === 46 || n === 41) return 'farewell';
  if (b.mode === 'fly' || b.mode === 'sail' || b.mode === 'fall') return 'flight';
  if ([35, 37, 38, 39, 40, 44].includes(n)) return 'peril';
  if (b.set === 'council') return 'council';
  if (['cabin', 'cabin2', 'lab', 'bridge', 'scope'].includes(b.set)) return n === 4 || n === 31 ? 'voyage' : 'council';
  if (l === 'dark' || l === 'beam' || l === 'arcs' || b.set === 'temple' || b.set === 'lock' || n === 29 || n === 33) return 'deep';
  if (n <= 5) return 'voyage';
  return 'wonder';
}

// Speakers heard over a radio link.
const RADIO = new Set(['Hub Control', 'Bridge', 'Hendrix', 'London', 'Rome', 'Spaceguard', 'Council']);
const AWAY = { 26: ['Norton'], 27: ['Norton'], 29: ['Norton'], 30: ['Norton'], 31: ['Norton', 'Mercer'], 35: ['Kirchoff'], 42: ['Rousseau'], 43: ['Rousseau'] };
export function onRadio(g, l) {
  if (!l.w) return false;
  if (RADIO.has(l.w)) return !(l.w === 'Bridge' && g.beat.set === 'bridge');
  if (g.mode === 'eva' && g.beat.set === 'pole') return l.w !== 'Norton';
  const n = g.beat.ch.n;
  if (n === 31 && g.beat.set !== 'south') return false;
  return !!AWAY[n]?.includes(l.w);
}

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
    if (radio) this.play('radio', 0.8);
    const off = Math.min(at, Math.max(0, b.duration - 0.05));
    s.start(0, off); L.src = s; L.g = g; L.t0 = this.c.currentTime - off; L.len = b.duration; this.spoken++;
    s.onended = () => { if (this.line === L) { this.line = null; this.apply(); end?.(); } };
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
      const m = g.m, set_ = g.beat.set, live = g.phase === 'play';
      if (['bridge', 'cabin', 'cabin2', 'lab', 'scope'].includes(set_)) { h = 0.025; hf = 60; a = 0.03; af = 300; }
      else if (set_ === 'council') { a = 0.02; af = 500; }
      else if (set_ === 'temple') { h = 0.02; hf = 110; hc = 500; b = 0.01; bf = 3000; }
      else if (['deep', 'pole', 'bomb', 'eclipse', 'earth', 'orrery', 'sun'].includes(set_)) { a = 0.025; af = 160; }
      else { a = g.o.light === 'dark' || g.o.light === 'beam' ? 0.015 : 0.04; af = 350; }
      if (g.mode === 'eva') { a = 0.03; af = 250; b = 0.05 * (m.thrust || 0); bf = 2200; }
      else if (g.mode === 'fly') { a = 0.04 + m.v / 400 + (m.gust || 0) * 0.1; af = 300 + m.v * 18; h = (m.cad || 0) * 0.002; hf = 40 + (m.cad || 0) * 4; hc = 300; if (m.field) { b = m.field * 0.04; bf = 1000; } }
      else if (g.mode === 'sail') { const v = Math.abs(m.p.v); a = 0.05 + v / 300; af = 500 + v * 30; h = 0.02 + Math.abs(m.thr) * 0.03; hf = 70 + v * 4; hc = 500; if (m.kind === 'wave' && g.next?.id === 'ride') { const k = Math.max(0, 1 - (m.wave - m.p.x) / 700); a += k * 0.3; af += k * 900; } }
      else if (g.mode === 'stairs') { if (m.kind === 'slide') { a = m.v / 200; af = 300 + m.v * 40; b = m.v / 500; bf = 2500; } if (m.gust > 0) { a = 0.25; af = 800; } }
      else if (g.mode === 'ship') { const k = live ? m.thr || 0 : 0; a = 0.03 + k * 0.12; af = 200 + k * 500; h = k * 0.06; hf = 45 + k * 20; }
      else if (g.mode === 'fall') { if (m.stage === 'air') { a = 0.05 + Math.abs(m.p.vy) / 120; af = 400 + Math.abs(m.p.vy) * 40; } else if (m.stage === 'swim') { a = 0.2; af = 200; } }
      else if (g.mode === 'rig' && m.kind === 'tune' && live) { h = 0.012; hf = 200 + m.signal * 400; hc = 1200; }
      if (set_ === 'sea' && g.mode !== 'sail') { a = 0.07; af = 600; }
    }
    set(this.air.g.gain, a); set(this.air.fl.frequency, af); set(this.air2.g.gain, b); set(this.air2.fl.frequency, bf);
    set(this.humG.gain, h); set(this.hum.frequency, hf); set(this.humF.frequency, hc);
  }
}
