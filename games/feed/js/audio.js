// Score, voices, ambience and synthesized effects.
import { audioSession } from '../../audio-session.js';
import { TRACKS } from './tracks.js';
import { T } from './tuning.js';
import { VOICES } from './voices.js';

const REV = '26bc3a89'; // set by tests/feed/stamp.mjs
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
  // A bright, synthetic pluck: the sound of the feed.
  blip(t, m, g = 0.08, dur = 0.25, type = 'square') { const f = hz(m); this.tone(t, f, f, dur, g * 0.5, type, { lp: 3500, wet: 0.25 }); this.tone(t, f * 2, f * 2, dur * 0.6, g * 0.4, 'sine', { wet: 0.3 }); }
  glitch(t, n, g, len = 0.5) { for (let i = 0; i < n; i++) { const at = t + (i / n) * len + Math.random() * 0.03, f = 200 + Math.random() * 2400; this.tone(at, f, f * (0.5 + Math.random() * 2), 0.04, g, 'square', { lp: 5000, wet: 0.05 }); if (i % 3 === 0) this.hiss(at, 0.05, g * 2, 'highpass', 3000, 3000, { wet: 0 }); } }
  play(name, t = this.c.currentTime, v = 1, r = 1) {
    const T = (dt, ...a) => this.tone(t + dt, ...a), H = (dt, ...a) => this.hiss(t + dt, ...a), B = (dt, m, g = 0.08, d = 1.2) => this.bell(t + dt, m, g * v, d), P = (dt, m, g = 0.08, d = 0.25, ty) => this.blip(t + dt, m, g * v, d, ty);
    switch (name) {
      // staged
      case 'thud': T(0, 90 * r, 35, 0.5, 0.7 * v); H(0, 0.5, 0.4 * v, 'lowpass', 900, 100, { wet: 0.4 }); break;
      case 'thunder': H(0, 0.25, 0.3 * v, 'highpass', 1200, 400); H(0.02, 2.8, 0.6 * v, 'lowpass', 1200, 60, { wet: 0.6 }); T(0, 70, 30, 1.5, 0.4 * v); break;
      case 'drop': T(0, 500, 50, 1.4, 0.14 * v, 'sawtooth', { lp: 1200, wet: 0.5 }); H(0, 1.6, 0.4 * v, 'lowpass', 3000, 80, { a: 0.1, wet: 0.5 }); T(0.05, 80, 30, 1.2, 0.6 * v); break;
      case 'zap': T(0, 3000, 60, 0.5, 0.14 * v, 'sawtooth', { lp: 5000 }); this.glitch(t, 14, 0.05 * v, 0.6); H(0, 0.6, 0.3 * v, 'highpass', 2000, 300); T(0, 120, 40, 0.5, 0.5 * v); break;
      case 'off': T(0, 900, 30, 1.2, 0.14 * v, 'sawtooth', { lp: 2500, wet: 0.4 }); H(0, 0.8, 0.25 * v, 'bandpass', 4000, 200); T(1.1, 60, 40, 0.2, 0.4 * v); break;
      case 'on': T(0, 80, 1200, 0.9, 0.08 * v, 'sawtooth', { lp: 3000, a: 0.3 }); [72, 76, 79, 84, 88, 91].forEach((m, i) => P(0.6 + i * 0.07, m, 0.08, 0.5)); break;
      case 'hush': H(0, 1.2, 0.12 * v, 'lowpass', 2000, 100, { a: 0.05 }); break;
      case 'knock': for (let i = 0; i < 3; i++) { T(i * 0.22, 180, 90, 0.1, 0.4 * v); H(i * 0.22, 0.05, 0.2 * v, 'bandpass', 700); } break;
      case 'door': H(0, 0.5, 0.15 * v, 'bandpass', 400, 1500, { a: 0.1 }); T(0.4, 120, 70, 0.15, 0.3 * v); break;
      case 'spin': for (let i = 0; i < 14; i++) T(i * i * 0.008 + i * 0.03, 1800, 1500, 0.03, 0.06 * v, 'square', { lp: 4000, wet: 0.05 }); break;
      case 'glitch': this.glitch(t, 16, 0.05 * v, 0.8); H(0, 0.7, 0.15 * v, 'bandpass', 1500, 5000, { q: 3 }); break;
      case 'ping': B(0, 88, 0.1, 1.5); B(0.15, 88, 0.05, 1.5); break;
      case 'send': H(0, 0.5, 0.15 * v, 'bandpass', 500, 5000, { a: 0.2 }); P(0.35, 91, 0.07, 0.4, 'sine'); break;
      case 'erase': H(0, 1.6, 0.25 * v, 'bandpass', 5000, 150, { q: 2 }); this.glitch(t, 10, 0.03 * v, 1.2); T(0, 400, 40, 1.6, 0.1 * v, 'sine', { wet: 0.6 }); break;
      case 'float': T(0, 200, 500, 1.5, 0.08 * v, 'sine', { a: 0.4, wet: 0.7 }); H(0, 1.5, 0.1 * v, 'bandpass', 300, 1200, { a: 0.5 }); break;
      // the feed
      case 'card': P(0, 84, 0.06, 0.12); P(0.08, 91, 0.06, 0.2); break;
      case 'cardNews': [76, 76, 83].forEach((m, i) => P(i * 0.1, m, 0.06, 0.15, 'triangle')); break;
      case 'cardChat': T(0, 700, 1100, 0.1, 0.08 * v, 'sine'); T(0.1, 1100, 1300, 0.12, 0.06 * v, 'sine'); break;
      case 'buy': H(0, 0.05, 0.15 * v, 'highpass', 5000); [84, 88, 91, 96].forEach((m, i) => P(0.04 + i * 0.05, m, 0.08, 0.3)); B(0.2, 100, 0.05, 0.8); break;
      case 'news': [67, 74].forEach((m, i) => B(i * 0.1, m + 12, 0.06, 1.2)); break;
      case 'reply': T(0, 600, 1200, 0.12, 0.08 * v); T(0.1, 1200, 1600, 0.15, 0.06 * v); break;
      case 'dismiss': H(0, 0.18, 0.1 * v, 'bandpass', 2500, 600); T(0, 500, 300, 0.1, 0.04 * v, 'triangle'); break;
      case 'chat': T(0, 900, 1200, 0.08, 0.025 * v, 'sine', { wet: 0.4 }); break;
      case 'mem': T(0, 330, 332, 1.4, 0.04 * v, 'sine', { a: 0.4, wet: 0.9 }); T(0, 495, 494, 1.4, 0.025 * v, 'sine', { a: 0.5, wet: 0.9 }); break;
      // play
      case 'step': H(0, 0.06, 0.06 * v, 'lowpass', 700 * r, 200, { wet: 0.05 }); break;
      case 'crunch': H(0, 0.09, 0.07 * v, 'bandpass', 1400 * r, 700, { q: 0.8, wet: 0.03, a: 0.02 }); break;
      case 'hurt': T(0, 140, 60, 0.22, 0.45 * v, 'triangle'); H(0, 0.2, 0.3 * v, 'lowpass', 1400, 200); break;
      case 'crash': T(0, 110, 35, 0.6, 0.8 * v); H(0, 0.8, 0.6 * v, 'lowpass', 2500, 100, { wet: 0.5 }); H(0.1, 0.3, 0.2 * v, 'bandpass', 2500); break;
      case 'warn': T(0, 660, 880, 0.14, 0.06 * v, 'square', { lp: 2500 }); T(0.14, 880, 990, 0.14, 0.05 * v, 'square', { lp: 2500 }); break;
      case 'gust': H(0, 2.6, 0.35 * v, 'bandpass', 300, 1000, { a: 0.5, q: 1.2 }); break;
      case 'pick': P(0, 84 + SCALE[Math.round(r) % 6], 0.08, 0.2); P(0.06, 91 + SCALE[Math.round(r) % 6], 0.07, 0.3); break;
      case 'soft': B(0, 76 + SCALE[Math.round(r) % 6], 0.07, 1.6); break;
      case 'blast': T(0, 1400 * r, 120, 0.2, 0.08 * v, 'square', { lp: 4000 }); H(0.05, 0.3, 0.25 * v, 'lowpass', 3000, 200); T(0.05, 150, 50, 0.25, 0.4 * v); break;
      case 'shove': H(0, 0.3, 0.25 * v, 'bandpass', 2000, 300, { a: 0.02 }); T(0, 200, 60, 0.3, 0.3 * v); break;
      case 'warm': [64, 71, 76].forEach((m, i) => { B(i * 0.08, m + 12, 0.05, 1); T(i * 0.08, hz(m), hz(m), 0.8, 0.05 * v, 'sine', { a: 0.1 }); }); break;
      case 'gate': [79, 84, 88].forEach((m, i) => P(i * 0.05, m + SCALE[Math.min(5, Math.round(r))], 0.07, 0.4, 'triangle')); H(0, 0.5, 0.14 * v, 'bandpass', 600, 3000, { a: 0.1 }); break;
      case 'boost': H(0, 0.9, 0.2 * v, 'bandpass', 300, 2400, { a: 0.1 }); T(0, 80, 200, 0.7, 0.12 * v, 'sawtooth', { lp: 800, a: 0.05 }); break;
      case 'whoosh': H(0, 0.35, 0.18 * v, 'bandpass', 1800 * r, 400, { a: 0.08, q: 1.2 }); break;
      case 'dash': H(0, 0.25, 0.16 * v, 'bandpass', 500 * r, 2000 * r, { a: 0.04, q: 1.5 }); break;
      case 'launch': T(0, 150, 600, 0.3, 0.14 * v, 'sine'); H(0, 0.4, 0.12 * v, 'bandpass', 400, 1600, { a: 0.05 }); break;
      case 'boing': T(0, 180 * r, 320 * r, 0.3, 0.12 * v, 'sine', { glide: 0.08 }); T(0.08, 320 * r, 220 * r, 0.3, 0.08 * v); break;
      case 'slam': T(0, 160 * r, 45, 0.3, 0.7 * v); H(0, 0.15, 0.4 * v, 'lowpass', 3000, 300); P(0.05, 84, 0.07); P(0.1, 91, 0.07); break;
      case 'charge': T(0, 300, 1200, 0.9, 0.04 * v, 'square', { lp: 2000, a: 0.5 }); break;
      case 'toon': T(0, 1200, 150, 0.25, 0.1 * v, 'square', { lp: 3000 }); H(0, 0.3, 0.3 * v, 'lowpass', 2000, 150); break;
      case 'kick': T(0, 150, 45, 0.25, 0.55 * v, 'sine', { glide: 0.1, wet: 0 }); break;
      case 'hat': H(0, 0.04, 0.08 * v, 'highpass', 7000, 7000, { wet: 0 }); break;
      case 'clap': H(0, 0.12, 0.18 * v, 'bandpass', 1500, 1200, { wet: 0.2 }); break;
      case 'note': P(0, [72, 76, 79, 84][Math.round(r) % 4] + 12, 0.09, 0.3, 'sawtooth'); break;
      case 'deal': H(0, 0.12, 0.08 * v, 'bandpass', 2000, 4000, { a: 0.03, wet: 0.05 }); break;
      case 'yes': P(0, 84, 0.07, 0.15); P(0.07, 88, 0.07, 0.25); break;
      case 'no': T(0, 160, 150, 0.25, 0.08 * v, 'square', { lp: 900 }); break;
      case 'ready': B(0, 88, 0.08, 0.8); B(0.08, 93, 0.06, 0.8); break;
      case 'tapw': T(0, 900 * r, 700, 0.06, 0.2 * v, 'triangle'); H(0, 0.03, 0.15 * v, 'bandpass', 2500); break;
      case 'pfft': H(0, 0.12, 0.25 * v, 'bandpass', 1500, 900, { q: 1 }); T(0.35, 300, 200, 0.06, 0.2 * v); break;
      case 'stroke': H(0, 0.6, 0.2 * v, 'bandpass', 700 * r, 1600, { a: 0.08, q: 0.7 }); break;
      case 'lock': [79, 84, 88].forEach((m, i) => T(i * 0.06, hz(m), hz(m), 0.3, 0.06 * v, 'sine', { wet: 0.5 })); break;
      case 'thread': B(0, [72, 76, 79, 84][Math.round(r) % 4], 0.07, 1); break;
      case 'weave': P(0, [72, 76, 79, 84][Math.round(r) % 4] + 12, 0.07, 0.3, 'triangle'); break;
      case 'collapse': T(0, 600, 80, 1.2, 0.12 * v, 'sine', { wet: 0.7 }); H(0, 0.8, 0.1 * v, 'highpass', 3000); break;
      // interface
      case 'click': T(0, 900, 1200, 0.05, 0.05 * v, 'sine', { wet: 0.05 }); break;
      case 'page': P(0, 88, 0.04, 0.2, 'sine'); P(0.1, 93, 0.04, 0.3, 'sine'); break;
      case 'visit': B(0, 72, 0.07, 1.2); B(0.1, 79, 0.05, 1.2); break;
      case 'right': [76, 79, 84].forEach((m, i) => B(i * 0.08, m, 0.07, 1.2)); break;
      case 'wrong': T(0, 196, 185, 0.4, 0.1 * v, 'triangle'); T(0.14, 185, 165, 0.5, 0.08 * v, 'triangle'); break;
      case 'deny': T(0, 150, 130, 0.1, 0.07 * v, 'triangle'); break;
      case 'miss': T(0, 140, 100, 0.15, 0.1 * v, 'triangle'); break;
      case 'done': [60, 64, 67, 72, 76].forEach((m, i) => P(i * 0.07, m + 12, 0.07, 0.5, 'triangle')); [60, 64, 67].forEach(m => T(0.3, hz(m), hz(m), 1.4, 0.03 * v, 'sawtooth', { lp: 1500, a: 0.05, wet: 0.6 })); break;
      case 'fail': [64, 60, 57].forEach((m, i) => T(i * 0.25, hz(m), hz(m) * 0.97, 1.2, 0.07 * v, 'sawtooth', { lp: 800, a: 0.05, wet: 0.6 })); break;
    }
  }
}

const RITE_SFX = { kick: 'thud', spork: 'tapw', dart: 'pfft', spin: 'spin', row: 'stroke', drop: 'drop', erase: 'shove', signal: 'lock', grid: 'lock', boot: 'lock', bird: 'pick', wait: 'pick', sign: 'buy', spot: 'visit', limbo: 'whoosh', fidget: 'tapw', volley: 'boing', hoops: 'whoosh' };

// Which effects a simulation event makes: [name, volume, pitch].
export function cuesFor(g, e) {
  const r = 0.92 + Math.random() * 0.16, m = g.mode, n = m ? m.chain || 0 : 0;
  switch (e.type) {
    case 'sfx': return [[e.n, 1, 1]];
    case 'float': return e.on ? [['float', 1, 1]] : [];
    case 'line': case 'bark': return e.l.fx === 'chat' ? [['chat', 1, 1]] : e.l.fx === 'mem' ? [['mem', 1, 1]] : [];
    case 'card': return [[e.c.kind === 'news' ? 'cardNews' : e.c.kind === 'crew' ? 'cardChat' : 'card', 0.8, 1]];
    case 'buy': return [['buy', 1, 1]];
    case 'news': return [['news', 1, 1]];
    case 'reply': return [['reply', 1, 1]];
    case 'dismiss': return [['dismiss', 1, 1]];
    case 'miss': return [['miss', m?.k === 'dance' ? 0.5 : 0.7, 1]];
    case 'deny': return [['deny', 1, 1]];
    case 'hurt': return m?.k === 'fly' ? [['crash', 0.7, 1]] : [['hurt', 1, 1]];
    case 'gustWarn': case 'warn': return [['warn', 0.8, 1]];
    case 'gust': return [['gust', 1, 1]];
    case 'task': return [[e.skin === 'banners' ? 'shove' : e.skin === 'memory' || e.skin === 'sardines' ? 'soft' : 'pick', 1, n]];
    case 'caved': return [['buy', 1, 1], ['wrong', 1, 1]];
    case 'dash': return [['dash', 1, r]];
    case 'near': return [['whoosh', 1, r]];
    case 'caught': return [['zap', 0.6, 1]];
    case 'incoming': return [['charge', 1, 1]];
    case 'blast': return [['toon', 1, 1]];
    case 'launch': return [['launch', 1, 1]];
    case 'boing': return [['boing', 0.7, r]];
    case 'land': return [['step', 3, 0.8]];
    case 'slam': return [['slam', 1, r]];
    case 'grab': return [[e.skin === 'mutant' ? 'blast' : e.push ? 'shove' : m?.def?.calm ? 'soft' : 'pick', 1, e.push ? r : n]];
    case 'decoy': return [['no', 1, 1]];
    case 'escaped': return e.push ? [['hurt', 0.5, 1]] : [];
    case 'deal': return [['deal', 1, 1]];
    case 'sifted': return e.free ? [[e.keep ? 'pick' : 'dismiss', 0.7, 0]] : [[e.ok ? 'yes' : 'no', 1, 1]];
    case 'beat': if (g.scored) return []; return e.b % 2 ? [['kick', 0.8, 1], ['clap', 0.8, 1], ['hat', 1, 1]] : [['kick', 0.9, 1], ['hat', 1, 1]];
    case 'step': return [['note', e.perfect ? 1 : 0.7, e.lane]];
    case 'ready': return [['ready', 1, 1]];
    case 'aid': return [['warm', 1, 1]];
    case 'gate': return [['gate', 1, e.chain - 1]];
    case 'sponsor': return [['buy', 1, 1]];
    case 'boost': case 'hypeBoost': return [['boost', 0.8, 1]];
    case 'swap': return [['on', 0.8, 1]];
    case 'clearing': return [['warm', 1, 1]];
    case 'rite': { const s = RITE_SFX[e.skin] || 'warm'; return [[s, s === 'thud' || s === 'drop' ? 0.6 : 1, s === 'pick' ? e.n : r]]; }
    case 'thread': return [['thread', 1, e.d]];
    case 'weave': return [['weave', 1, e.d]];
    case 'collapse': return [['collapse', 1, 1]];
    case 'visit': return [['visit', 0.8, 1]];
    case 'note': return [['page', 1.2, 1]];
    case 'right': return [['right', 1, 1]];
    case 'wrong': return [['wrong', 1, 1]];
    case 'even': return [['click', 1.5, 1]];
    case 'insight': return [['mem', 1.5, 1]];
    case 'chatEnd': return e.won && g.chat?.need ? [['done', 0.6, 1]] : [];
    case 'cleared': return e.k === 'rite' || ['sad', 'dread', 'cold', 'none', 'tender', 'quiet', 'end'].includes(g.scene.music) ? [] : [['done', 0.7, 1]];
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
    this.prefs = prefs; this.bufs = {}; this.want = null; this.cur = null; this.stepT = 0; this.last = {}; this.voices = new Voices(); this.bank = new Voices(); this.aside = null; this.say = null; this.tok = 0;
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
    this.wind = bed('bandpass', 400, 0.8); this.rain = bed('highpass', 2500); this.hum = bed('bandpass', 600, 1.5); this.fire = bed('lowpass', 300);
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
  duck(on, k = 0.45) { if (this.c) this.bedG.gain.setTargetAtTime(on ? k : 1, this.c.currentTime, on ? 0.12 : 0.6); }

  // The feed's own chatter, which always gives way to the story.
  async murmur(l, force) {
    if (!this.voiced || !l?.id || this.say || this.pending || this.prefs.chatter === false) return;
    if (this.aside && !force) return;
    this.quiet(); const tok = this.atok;
    const b = await this.bank.buffer(this.c, l.id);
    if (tok !== this.atok || !b || this.say || this.pending) return;
    const s = this.c.createBufferSource(), gn = this.c.createGain(); gn.gain.value = 0.6; s.buffer = b; s.connect(gn).connect(this.vox); s.start();
    const cur = this.aside = { s, id: l.id }; this.duck(true, 0.7);
    s.onended = () => { if (this.aside === cur) { this.aside = null; if (!this.say) this.duck(false); } };
  }
  quiet() { this.atok = (this.atok || 0) + 1; if (this.aside) { const s = this.aside.s; this.aside = null; try { s.stop(); } catch { /* done */ } } }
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
    const cur = this.say = { s, id: l.id, end: this.c.currentTime + b.duration };
    this.duck(true);
    s.onended = () => { if (this.say === cur) { this.say = null; this.duck(false); } };
  }
  hush() { this.quiet(); if (this.aside === null && !this.say) this.duck(false); this.tok++; this.pending = null; if (this.say) { const s = this.say.s; this.say = null; try { s.stop(); } catch { /* done */ } this.duck(false); } }
  speaking(id) { return this.c?.state === 'running' && (this.pending === id || (this.say?.id === id && this.c.currentTime < this.say.end)); }
  level() {
    if (!this.say) return this.voiced && this.voices.blob ? 0 : undefined;
    this.an.getFloatTimeDomainData(this.anBuf); let e = 0; for (let i = 0; i < 512; i += 4) e += this.anBuf[i] ** 2;
    return Math.min(1, Math.sqrt(e / 128) * 7 / Math.max(0.3, this.prefs.voice));
  }

  load(n) { return (this.bufs[n] ||= fetch(url(`audio/${n}.mp3`)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then(b => this.c.decodeAudioData(b)).catch(() => { delete this.bufs[n]; return null; })); }
  // from(): start at once, that many seconds into the loop.
  async score(n, from) {
    if (n === 'none') n = null; else if (n && !TRACKS[n]) n = 'theme';
    this.want = n; if (!this.c || (this.cur?.n === n && !from)) return;
    if (this.cur) { const o = this.cur; o.g.gain.setTargetAtTime(0, this.c.currentTime, from ? 0.1 : 0.7); o.s.stop(this.c.currentTime + 3.5); this.cur = null; }
    if (!n) return;
    const b = await this.load(n); if (!b || this.want !== n || this.cur) return;
    for (const k in this.bufs) if (k !== n && k !== 'theme' && Object.keys(this.bufs).length > 3) delete this.bufs[k];
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.loop = true; s.loopStart = 0.5; s.loopEnd = Math.min(b.duration, 0.5 + TRACKS[n]);
    const at = from ? ((from() % TRACKS[n]) + TRACKS[n]) % TRACKS[n] : 0;
    g.gain.value = 0; g.gain.setTargetAtTime(1, this.c.currentTime, from ? 0.05 : 0.8); s.connect(g).connect(this.music); s.start(0, 0.5 + at);
    this.cur = { n, s, g, t0: this.c.currentTime - at, synced: !!from };
  }
  // Dance tracks run at 120 beats a minute; keep one locked to the game's beat.
  sync(g) {
    const m = g.live;
    if (m?.k !== 'dance') { g.scored = false; this.syncing = null; return; }
    const n = m.skin === 'club' ? 'club' : 'party', at = () => 8 + m.beat * T.beatS, c = this.cur;
    g.scored = !!c?.synced && c.n === n && this.prefs.music > 0.05;
    if (this.syncing === m && !(c?.synced && c.n === n)) return;
    if (c?.synced && c.n === n && this.syncing === m) {
      const d = (((this.c.currentTime - c.t0 - at()) % TRACKS[n]) + TRACKS[n] * 1.5) % TRACKS[n] - TRACKS[n] / 2;
      if (Math.abs(d) < 0.12) return;
    }
    this.syncing = m; this.score(n, at);
  }
  play(name, v = 1, r = 1) {
    if (!this.syn || this.prefs.muted) return;
    const t = this.c.currentTime; if (t - (this.last[name] || -1) < 0.05) return; this.last[name] = t;
    this.syn.play(name, t, v, r);
  }
  update(g, evs, dt, look) {
    if (!this.c) return;
    const t = this.c.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.3);
    if (!g) { for (const b of [this.wind, this.rain, this.hum, this.fire]) set(b.g.gain, 0); set(this.engG.gain, 0); return; }
    this.sync(g);
    for (const e of evs) for (const [n, v, r] of cuesFor(g, e)) this.play(n, v, r);
    const L = g.L, w = look?.weather, m = g.live, out = !L.indoor && !L.void && look?.sky !== 'space';
    const fly = m?.k === 'fly', gust = fly && m.gust.st === 'blow';
    set(this.rain.g.gain, w === 'rain' ? (L.indoor ? 0.025 : 0.05) : 0);
    const swell = 0.75 + 0.25 * Math.sin(t * 0.4) * Math.sin(t * 0.23);
    set(this.wind.g.gain, fly ? (gust ? 0.35 : 0.1 + (m.boosting ? 0.12 : 0)) : (out ? (L.water ? 0.14 : 0.05) : 0) * swell);
    set(this.wind.fl.frequency, (gust ? 700 : 350) + Math.sin(t * 0.3) * 120 + (fly ? m.v * 12 : 0));
    const fire = L.fx.some(f => f.kind === 'hearth');
    set(this.fire.g.gain, fire ? 0.1 : 0);
    if (fire && Math.random() < dt * 5) this.syn.hiss(t, 0.02, 0.05 + Math.random() * 0.06, 'highpass', 2000 + Math.random() * 3000, 2000, { dest: this.amb, wet: 0 });
    // the murmur of a crowd
    set(this.hum.g.gain, L.crowd.length > 8 ? 0.07 * (0.8 + 0.2 * Math.sin(t * 1.3)) : 0);
    set(this.engG.gain, fly ? 0.05 : L.scroll ? 0.025 : 0); set(this.eng.frequency, fly ? 50 + m.v * 1.6 : 60);
    if (g.p.speed > 1 && !g.p.hidden && !fly) { this.stepT -= dt * Math.min(g.p.speed, 6); if (this.stepT <= 0) { this.stepT = 1.5; this.play(L.indoor ? 'step' : 'crunch', 1, 0.85 + Math.random() * 0.3); } }
  }
}
