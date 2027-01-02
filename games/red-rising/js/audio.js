// Score, voices, ambience and synthesized effects.
import { audioSession } from '../../audio-session.js';
import { TRACKS } from './tracks.js';
import { VOICES } from './voices.js';

const REV = '7f44017d'; // set by tests/red-rising/stamp.mjs
const url = n => new URL(`../assets/${n}?v=${REV}`, import.meta.url).href;
const hz = m => 440 * 2 ** ((m - 69) / 12);
const SCALE = [0, 2, 3, 5, 7, 8, 10, 12];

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
  horn(t, m, dur, g) {
    const f = hz(m);
    for (const d of [0.997, 1.003]) this.tone(t, f * d * 0.97, f * d, dur, g, 'sawtooth', { lp: 700, a: 0.12, glide: 0.1, wet: 0.5 });
    this.tone(t, f / 2, f / 2, dur, g * 0.8, 'triangle', { a: 0.1, wet: 0.4 });
  }
  play(name, t = this.c.currentTime, v = 1, r = 1) {
    const T = (dt, ...a) => this.tone(t + dt, ...a), H = (dt, ...a) => this.hiss(t + dt, ...a), B = (dt, m, g = 0.08, d = 1.2) => this.bell(t + dt, m, g * v, d);
    switch (name) {
      // staged
      case 'horn': [50, 57, 62].forEach((m, i) => this.horn(t + i * 0.05, m, 1.8, 0.07 * v)); this.horn(t + 0.9, 69, 1.4, 0.05 * v); break;
      case 'howl': {
        for (const [d, k, g] of [[0, 1, 0.09], [0.12, 1.19, 0.05], [0.25, 0.84, 0.05]]) {
          const o = this.c.createOscillator(), lfo = this.c.createOscillator(), lg = this.c.createGain(), f = this.c.createBiquadFilter(), t0 = t + d;
          o.type = 'sawtooth'; o.frequency.setValueAtTime(260 * k, t0); o.frequency.exponentialRampToValueAtTime(520 * k, t0 + 0.5); o.frequency.linearRampToValueAtTime(560 * k, t0 + 1.3); o.frequency.exponentialRampToValueAtTime(380 * k, t0 + 1.9);
          lfo.frequency.value = 5.5; lg.gain.value = 9; lfo.connect(lg).connect(o.frequency);
          f.type = 'bandpass'; f.frequency.value = 700 * k; f.Q.value = 2.5;
          o.connect(f).connect(this.env(t0, 0.35, 1.6, g * 3 * v, null, 0.9)); o.start(t0); lfo.start(t0); o.stop(t0 + 2.1); lfo.stop(t0 + 2.1);
        }
        break;
      }
      case 'thunder': H(0, 0.25, 0.4 * v, 'highpass', 1200, 400); H(0.02, 2.8, 0.7 * v, 'lowpass', 1200, 60, { wet: 0.6 }); T(0, 70, 30, 1.5, 0.5 * v); break;
      case 'radio': H(0, 0.25, 0.06 * v, 'bandpass', 1800, 2600, { q: 2 }); T(0, 1200, 1500, 0.08, 0.03 * v); break;
      case 'sparks': for (let i = 0; i < 8; i++) H(i * 0.06 + (i % 3) * 0.02, 0.03, 0.15 * v, 'highpass', 4000); T(0, 1200, 200, 0.5, 0.05 * v, 'square', { lp: 3000 }); break;
      case 'sizzle': H(0, 1.4, 0.12 * v, 'highpass', 3500, 5000, { a: 0.1 }); for (let i = 0; i < 10; i++) H(i * 0.11 + (i % 3) * 0.03, 0.02, 0.12 * v, 'highpass', 2500); break;
      case 'fire': H(0, 1.8, 0.4 * v, 'lowpass', 200, 1400, { a: 0.3, wet: 0.4 }); H(0.2, 1.5, 0.1 * v, 'bandpass', 2000, 1200, { a: 0.4 }); break;
      case 'crash': T(0, 110, 35, 0.6, 0.8 * v); H(0, 0.8, 0.6 * v, 'lowpass', 2500, 100, { wet: 0.5 }); H(0.15, 0.3, 0.2 * v, 'bandpass', 1500); break;
      case 'knock': for (let i = 0; i < 3; i++) { T(i * 0.22, 180, 90, 0.1, 0.4 * v); H(i * 0.22, 0.05, 0.2 * v, 'bandpass', 700); } break;
      case 'blast': T(0, 90 * r, 28, 1.2, 0.8 * v, 'sine', { wet: 0.4 }); H(0, 1.6, 0.6 * v, 'lowpass', 2400, 80, { wet: 0.5 }); break;
      case 'crack': for (let i = 0; i < 6; i++) H(i * 0.05 + (i % 2) * 0.03, 0.06, 0.35 * v, 'highpass', 2000 + i * 300); T(0, 2400, 300, 0.4, 0.12 * v, 'sine', { wet: 0.6 }); T(0.05, 90, 40, 0.6, 0.5 * v); break;
      case 'chime': [74, 81, 86, 89].forEach((m, i) => B(i * 0.12, m, 0.07, 2)); break;
      case 'alarm': for (let i = 0; i < 2; i++) T(i * 0.4, 520, 700, 0.3, 0.05 * v, 'sawtooth', { lp: 1400, a: 0.05, wet: 0.4 }); break;
      case 'thud': T(0, 90 * r, 35, 0.5, 0.7 * v); H(0, 0.5, 0.4 * v, 'lowpass', 900, 100, { wet: 0.4 }); break;
      case 'engine': H(0, 3, 0.5 * v, 'lowpass', 150, 700, { a: 1, wet: 0.4 }); T(0, 40, 75, 3, 0.3 * v, 'sawtooth', { lp: 220, a: 1 }); break;
      case 'clang': [[1, 1, 1.2], [2.76, 0.6, 0.8], [5.4, 0.4, 0.5], [1.51, 0.5, 0.9]].forEach(([h, g, d]) => T(0, 520 * r * h, 515 * r * h, d, 0.08 * g * v, 'sine', { wet: 0.5 })); H(0, 0.05, 0.3 * v, 'highpass', 3000); break;
      case 'zap': T(0, 1800, 120, 0.5, 0.12 * v, 'sawtooth', { lp: 3000 }); H(0, 0.5, 0.2 * v, 'highpass', 3000, 800); T(0, 60, 60, 0.4, 0.15 * v, 'square', { lp: 900 }); break;
      case 'swish': H(0, 0.3, 0.25 * v, 'bandpass', 400, 2600, { a: 0.08, q: 2 }); break;
      case 'grip': H(0, 0.12, 0.2 * v, 'bandpass', 900, 500); T(0, 130, 90, 0.1, 0.25 * v); break;
      case 'slap': H(0, 0.08, 0.5 * v, 'bandpass', 1800, 1200, { wet: 0.4 }); break;
      case 'hoof': T(0, 150 * r, 70, 0.07, 0.22 * v, 'triangle', { wet: 0.05 }); H(0, 0.05, 0.12 * v, 'bandpass', 800 * r, 400, { wet: 0.05 }); break;
      case 'hooves': for (let i = 0; i < 6; i++) for (const o of [0, 0.09, 0.17]) this.play('hoof', t + i * 0.42 + o, v * (1 - i * 0.12), 0.9 + o); break;
      case 'arrows': for (let i = 0; i < 6; i++) { H(i * 0.07, 0.25, 0.08 * v, 'bandpass', 3000, 1200, { q: 4 }); T(0.2 + i * 0.07, 200, 90, 0.06, 0.15 * v); } break;
      // play
      case 'step': H(0, 0.06, 0.06 * v, 'lowpass', 600 * r, 200, { wet: 0.05 }); break;
      case 'crunch': H(0, 0.09, 0.07 * v, 'bandpass', 1400 * r, 700, { q: 0.8, wet: 0.03, a: 0.02 }); H(0.04, 0.06, 0.04 * v, 'highpass', 3000, 3000, { wet: 0 }); break;
      case 'heave': H(0, 0.25, 0.14 * v, 'bandpass', 500 * r, 1100 * r, { a: 0.05 }); T(0, 110 * r, 70, 0.15, 0.2 * v); break;
      case 'beat': T(0, 320, 300, 0.05, 0.05 * v, 'triangle', { wet: 0 }); break;
      case 'note': B(0, 74 + SCALE[Math.min(7, Math.round(r))], 0.06, 0.8); break;
      case 'hurt': T(0, 140, 60, 0.22, 0.45 * v, 'triangle'); H(0, 0.2, 0.3 * v, 'lowpass', 1400, 200); break;
      case 'warn': T(0, 660, 880, 0.14, 0.06 * v, 'triangle'); T(0.14, 880, 990, 0.14, 0.05 * v, 'triangle'); break;
      case 'gust': H(0, 2.6, 0.35 * v, 'bandpass', 300, 1000, { a: 0.5, q: 1.2 }); H(0.3, 2, 0.06 * v, 'bandpass', 1800, 2400, { a: 0.6, q: 8 }); break;
      case 'pick': B(0, 81, 0.08, 0.9); B(0.07, 86, 0.06, 0.9); break;
      case 'warm': [62, 69, 74].forEach((m, i) => { B(i * 0.08, m + 12, 0.05, 1); T(i * 0.08, hz(m), hz(m), 0.8, 0.05 * v, 'sine', { a: 0.1 }); }); break;
      case 'gate': [74, 81, 86].forEach((m, i) => B(i * 0.05, m + SCALE[Math.min(5, Math.round(r))], 0.06, 1)); H(0, 0.5, 0.12 * v, 'bandpass', 600, 3000, { a: 0.1 }); break;
      case 'mind': T(0, 220, 222, 1.2, 0.06 * v, 'sine', { a: 0.3, wet: 0.9 }); T(0, 331, 330, 1.2, 0.04 * v, 'sine', { a: 0.4, wet: 0.9 }); break;
      case 'charge': T(0, 200, 1400, 0.9, 0.05 * v, 'sine', { a: 0.6 }); break;
      case 'bolt': T(0, 1600, 80, 0.6, 0.15 * v, 'sawtooth', { lp: 2000 }); H(0, 0.5, 0.2 * v, 'bandpass', 2000, 300); T(0, 80, 35, 0.5, 0.5 * v); break;
      case 'boost': H(0, 0.8, 0.16 * v, 'bandpass', 300, 1600, { a: 0.15 }); break;
      case 'swing': H(0, 0.16, 0.16 * v, 'bandpass', 500 * r, 1800 * r, { a: 0.04, q: 1.5 }); break;
      case 'hit': T(0, 160 * r, 50, 0.16, 0.5 * v); H(0, 0.08, 0.3 * v, 'lowpass', 2500, 400); break;
      case 'slice': T(0, 150 * r, 50, 0.14, 0.4 * v); H(0, 0.12, 0.25 * v, 'highpass', 2500 * r, 1500); T(0, 1900 * r, 1850 * r, 0.25, 0.04 * v); break;
      case 'kill': T(0, 120, 40, 0.4, 0.6 * v); H(0.05, 0.4, 0.3 * v, 'lowpass', 900, 100); break;
      case 'fury': T(0, 70, 30, 1.2, 0.8 * v); H(0, 1.2, 0.5 * v, 'lowpass', 3000, 100, { wet: 0.6 }); this.horn(t, 38, 1, 0.1 * v); this.horn(t, 45, 1, 0.08 * v); break;
      case 'roll': H(0, 0.3, 0.14 * v, 'bandpass', 400, 900, { a: 0.08 }); break;
      case 'perfect': H(0, 0.6, 0.15 * v, 'bandpass', 3000, 400, { a: 0.05 }); B(0, 93, 0.06, 1); break;
      case 'chop': T(0, 220 * r, 110, 0.12, 0.5 * v); H(0, 0.1, 0.35 * v, 'bandpass', 1200 * r, 600, { q: 2 }); break;
      case 'drum': T(0, 85, 45, 0.5, 0.8 * v, 'sine', { wet: 0.6 }); H(0, 0.12, 0.25 * v, 'lowpass', 500, 150, { wet: 0.6 }); break;
      case 'dig': H(0, 0.2, 0.3 * v, 'bandpass', 900 * r, 400, { q: 0.6 }); T(0, 120, 70, 0.12, 0.3 * v); break;
      case 'lock': [74, 81, 86].forEach((m, i) => T(i * 0.06, hz(m), hz(m), 0.3, 0.06 * v, 'sine', { wet: 0.5 })); break;
      case 'vent': H(0, 1.5, 0.25 * v, 'highpass', 2500, 1200, { a: 0.05 }); break;
      case 'thread': B(0, [62, 65, 69, 72][Math.round(r) % 4] + 12, 0.07, 1.2); break;
      case 'weave': B(0, [62, 65, 69, 72][Math.round(r) % 4] + 24, 0.05, 1); T(0, 110, 55, 0.2, 0.3 * v); break;
      case 'spotted': T(0, hz(50), hz(51), 0.5, 0.1 * v, 'sawtooth', { lp: 800, a: 0.05 }); break;
      case 'stone': T(0.3, 500, 300, 0.06, 0.2 * v, 'triangle'); T(0.45, 600, 350, 0.05, 0.12 * v, 'triangle'); H(0, 0.2, 0.08 * v, 'bandpass', 600, 1400); break;
      // interface
      case 'click': T(0, 520, 480, 0.06, 0.06 * v, 'triangle', { wet: 0.1 }); break;
      case 'page': H(0, 0.14, 0.05 * v, 'bandpass', 2500, 1500, { a: 0.03, wet: 0.05 }); break;
      case 'visit': B(0, 62, 0.08, 1.6); B(0.12, 69, 0.06, 1.6); break;
      case 'right': [74, 78, 81].forEach((m, i) => B(i * 0.08, m, 0.07, 1.2)); break;
      case 'wrong': T(0, 196, 185, 0.4, 0.1 * v, 'triangle'); T(0.14, 185, 165, 0.5, 0.08 * v, 'triangle'); break;
      case 'deny': T(0, 150, 130, 0.1, 0.07 * v, 'triangle'); break;
      case 'miss': T(0, 120, 95, 0.15, 0.1 * v, 'triangle'); break;
      case 'done': [50, 57, 62, 66].forEach((m, i) => { B(i * 0.12, m + 24, 0.05, 2); T(i * 0.12, hz(m), hz(m), 2, 0.04 * v, 'sawtooth', { lp: 1000, a: 0.3, wet: 0.6 }); }); break;
      case 'fail': [57, 53, 50].forEach((m, i) => T(i * 0.3, hz(m), hz(m) * 0.98, 1.4, 0.08 * v, 'sawtooth', { lp: 700, a: 0.1, wet: 0.6 })); break;
    }
  }
}

const RITE_SFX = { cut: 'chop', dig: 'dig', dirge: 'drum', fire: 'sparks', catch: 'grip', scan: 'lock', cube: 'lock' };

// Which effects a simulation event makes: [name, volume, pitch].
export function cuesFor(g, e) {
  const r = 0.92 + Math.random() * 0.16, steel = e.arm === 'blade' || e.arm === 'razor';
  switch (e.type) {
    case 'sfx': return [[e.n, 1, 1]];
    case 'line': case 'bark': return e.l.fx === 'radio' ? [['radio', 1, 1]] : [];
    case 'beat': return [['beat', 0.8, 1]];
    case 'heave': return e.perfect ? [['heave', 1, r], ['note', 0.7, e.chain]] : [['heave', 0.8, r]];
    case 'blocked': return [['thud', 0.4, 1.3]];
    case 'miss': return [['miss', 0.7, 1]];
    case 'deny': return [['deny', 1, 1]];
    case 'hurt': return e.kind === 'gas' ? [['blast', 0.6, 1]] : [[e.kind === 'crash' ? 'crash' : 'hurt', e.kind === 'crash' ? 0.6 : 1, 1]];
    case 'tumble': return [['thud', 1, 1]];
    case 'gustWarn': case 'warn': return [['warn', 0.8, 1]];
    case 'gas': return [['alarm', 1, 1]];
    case 'gasMiss': return [['vent', 0.4, 1]];
    case 'overheat': return [['vent', 1, 1], ['wrong', 1, 1]];
    case 'haul': return [['note', 0.6, e.n % 8]];
    case 'gust': return [['gust', 1, 1]];
    case 'impact': return e.kind === 'bolt' ? [['thunder', 0.5, 1]] : e.kind === 'arrow' ? [['arrows', 1, 1]] : [['crash', 0.6, 1]];
    case 'pick': return [['pick', 1, 1]];
    case 'task': return e.burn ? [['fire', 1, 1], ['pick', 0.7, 1]] : [['pick', 1, 1]];
    case 'lure': return [['stone', 1, 1]];
    case 'aid': return [['warm', 1, 1]];
    case 'spotted': return [['spotted', 1, 1]];
    case 'gate': return [['gate', 1, e.chain - 1]];
    case 'vault': return [['note', 0.8, e.chain]];
    case 'burst': return [['boost', 0.8, 1]];
    case 'jump': return [['roll', 0.6, 1]];
    case 'land': return e.k === 'ride' ? [['thud', 0.4, 1.2]] : [['crunch', 2, 0.8]];
    case 'swing': return [['swing', e.heavy ? 1.5 : 1, e.heavy ? r * 0.7 : r]];
    case 'whiff': return [['swing', 0.8, r]];
    case 'rush': return [['swish', 1, 1]];
    case 'wind': return [['warn', 0.6, 1]];
    case 'hit': return [[steel ? 'slice' : 'hit', e.heavy ? 1.3 : 1, e.heavy ? r * 0.8 : r]];
    case 'clash': return [['clang', 0.15, 1.6 * r]];
    case 'block': return [['clang', 0.5, 1.5 * r]];
    case 'break': return [['clang', 0.8, 1.1], ['crack', 0.4, 1]];
    case 'guardUp': return [['clang', 0.3, 1.2]];
    case 'kill': return [['kill', e.ally ? 0.4 : 1, 1]];
    case 'slam': return [['blast', 0.5, 1.2]];
    case 'volley': return [['charge', 1, 1]];
    case 'bolt': return [['bolt', 0.7, 1]];
    case 'fury': return [['fury', 1, 1]];
    case 'furyReady': return [['warm', 1, 1]];
    case 'wave': case 'boss': return [['horn', 0.7, 1]];
    case 'dodge': return [['roll', 1, 1]];
    case 'perfect': return [['perfect', 1, 1]];
    case 'rite': return [[RITE_SFX[e.skin] || 'warm', 1, r]];
    case 'thread': return [['thread', 1, e.d]];
    case 'weave': return [['weave', 1, e.d]];
    case 'visit': return [['visit', 0.8, 1]];
    case 'note': return [['page', 1.5, 1]];
    case 'right': return [['right', 1, 1]];
    case 'wrong': return [['wrong', 1, 1]];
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
    this.prefs = prefs; this.bufs = {}; this.want = null; this.cur = null; this.stepT = 0; this.last = {}; this.voices = new Voices(); this.say = null; this.tok = 0;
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
    this.wind = bed('bandpass', 400, 0.8); this.rain = bed('highpass', 2500); this.slide = bed('lowpass', 400, 1); this.fire = bed('lowpass', 300);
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
  async speak(l) {
    this.hush();
    if (!this.voiced || !l?.id || !this.voices.dur(l.id)) return;
    const tok = ++this.tok; this.pending = l.id;
    if (!this.voices.blob) await this.voices.job;
    const b = await this.voices.buffer(this.c, l.id);
    if (tok !== this.tok) return;
    this.pending = null; if (!b) return;
    const s = this.c.createBufferSource(); s.buffer = b; s.connect(this.vox); s.start();
    const cur = this.say = { s, id: l.id, at: this.c.currentTime, end: this.c.currentTime + b.duration };
    this.duck(true);
    s.onended = () => { if (this.say === cur) { this.say = null; this.duck(false); } };
  }
  hush() { this.tok++; this.pending = null; if (this.say) { const s = this.say.s; this.say = null; try { s.stop(); } catch { /* done */ } this.duck(false); } }
  speaking(id) { return this.c?.state === 'running' && (this.pending === id || (this.say?.id === id && this.c.currentTime < this.say.end)); }
  // Seconds into line `id` on the audio clock: 0 while it decodes, undefined when it is not being played.
  clock(id) {
    if (!this.speaking(id)) return undefined;
    return this.pending === id ? 0 : this.c.currentTime - this.say.at;
  }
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
    const gust = m?.gust?.st === 'blow', air = m?.k === 'fly' || m?.k === 'drop' || m?.sky != null;
    const swell = 0.75 + 0.25 * Math.sin(t * 0.4) * Math.sin(t * 0.23);
    set(this.wind.g.gain, (gust ? 0.4 : air ? 0.25 : w === 'blizzard' ? 0.3 : out ? (L.snowy || L.high ? 0.12 : 0.05) + Math.min(0.08, (m?.v || 0) * 0.004) : 0) * swell);
    set(this.wind.fl.frequency, (gust ? 700 : 350) + Math.sin(t * 0.3) * 120 + (m?.v || 0) * 15);
    const fire = L.fx.some(f => f.kind === 'hearth' || (f.kind === 'fire' && Math.hypot(f.x - g.p.x, f.z - g.p.z) < 12));
    set(this.fire.g.gain, fire ? 0.12 : 0);
    if (fire && Math.random() < dt * 5) this.syn.hiss(t, 0.02, 0.05 + Math.random() * 0.06, 'highpass', 2000 + Math.random() * 3000, 2000, { dest: this.amb, wet: 0 });
    if (look?.lightning && Math.random() < dt * 0.1) this.play('thunder', 0.4);
    // the rumble of the mines, the drill and the tumbler
    const drill = m?.k === 'drill', deep = L.under || L.id === 'mine';
    set(this.slide.g.gain, drill ? (m.pushing ? 0.5 : 0.25) : m?.k === 'drive' ? 0.2 : deep ? 0.12 : 0);
    set(this.slide.fl.frequency, drill ? 300 + m.heat * 900 : m?.k === 'drive' ? 500 : 160);
    set(this.engG.gain, m?.k === 'drive' ? 0.05 : drill ? 0.05 : 0); set(this.eng.frequency, drill ? 45 + (m.pushing ? 25 : 0) + m.heat * 20 : 50 + (m?.v || 0) * 3);
    if (g.p.speed > 1 && !g.p.hidden && !g.p.air && !g.p.jump && (!m || m.flat !== false)) {
      if (g.p.horse) { this.stepT -= dt; if (this.stepT <= 0) { this.stepT = 0.45; for (const o of [0, 0.09, 0.17]) this.syn.play('hoof', t + o, 0.8, 0.9 + Math.random() * 0.2); } }
      else { this.stepT -= dt * Math.min(g.p.speed, 6); if (this.stepT <= 0) { this.stepT = 1.5; this.play(L.snowy ? 'crunch' : 'step', 1, 0.85 + Math.random() * 0.3); } }
    }
  }
}
