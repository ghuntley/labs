// Score, ambience, synthesized effects and the recorded voices.
import { audioSession } from '../../audio-session.js';
import { TRACKS } from './tracks.js';
import { Voices } from './voice.js';

const REV = '4730cc56'; // set by tests/live-free-or-die/stamp.mjs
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
  chord(t, notes, g, dur, gap = 0.08) { notes.forEach((m, i) => { this.bell(t + i * gap, m + 12, g, dur); this.tone(t + i * gap, hz(m), hz(m), dur, g * 0.5, 'sawtooth', { lp: 1400, a: 0.08, wet: 0.5 }); }); }
  blast(t, k, v) {
    this.tone(t, 110 / k, 26, 1.1 * k, 0.7 * v, 'sine', { wet: 0.4 }); this.hiss(t, 1.4 * k, 0.55 * v, 'lowpass', 3000, 70, { wet: 0.5 });
    this.hiss(t, 0.15, 0.25 * v, 'highpass', 1500, 800); for (let i = 0; i < 5 * k; i++) this.hiss(t + 0.1 + i * 0.09 * k, 0.05, 0.08 * v, 'bandpass', 900 + (i * 370) % 1500);
  }
  // r is a streak count for melodic sounds and a pitch factor for the rest.
  play(name, t = this.c.currentTime, v = 1, r = 1) {
    const T = (dt, ...a) => this.tone(t + dt, ...a), H = (dt, ...a) => this.hiss(t + dt, ...a), B = (dt, m, g = 0.07, d = 1) => this.bell(t + dt, m, g * v, d);
    const j = 0.94 + Math.random() * 0.12, n = Math.min(8, Math.max(0, Math.round(r)));
    switch (name) {
      case 'click': T(0, 900 * j, 700, 0.04, 0.05 * v, 'triangle', { wet: 0.05 }); break;
      case 'deny': T(0, 150, 130, 0.1, 0.08 * v, 'square', { lp: 600 }); T(0.1, 130, 120, 0.1, 0.06 * v, 'square', { lp: 600 }); break;
      case 'move': T(0, 320 * j, 420, 0.07, 0.07 * v, 'triangle'); break;
      case 'order': T(0, 520, 780, 0.08, 0.06 * v, 'square', { lp: 2000 }); T(0.07, 780, 780, 0.08, 0.05 * v, 'square', { lp: 2000 }); break;
      case 'swap': H(0, 0.25, 0.12 * v, 'bandpass', 800, 2400, { a: 0.05 }); T(0.2, 200, 120, 0.1, 0.2 * v); break;
      case 'good': B(0, 74 + step(n), 0.07, 0.7); B(0.07, 81 + step(n), 0.05, 0.8); break;
      case 'bad': T(0, 200, 160, 0.2, 0.12 * v, 'sawtooth', { lp: 700 }); T(0.12, 170, 130, 0.25, 0.1 * v, 'sawtooth', { lp: 600 }); break;
      case 'chime': B(0, 74 + step(n % 6), 0.07, 1.2); B(0.1, 86, 0.04, 1.2); break;
      case 'found': [0, 2, 4].forEach((k, i) => B(i * 0.07, 74 + step(k + (n % 4)), 0.07, 1)); break;
      case 'lock': T(0, 1200, 1200, 0.05, 0.06 * v, 'square', { lp: 3000 }); B(0.04, 74 + step(n), 0.07, 0.8); break;
      case 'ping': B(0, 88, 0.06, 1.4); break;
      case 'beep': T(0, 500 + r * 110, 500 + r * 110, 0.06, 0.08 * v, 'sine', { wet: 0.1 }); break;
      case 'scan': T(0, 300, 1400, 0.8, 0.06 * v, 'sine', { a: 0.1, wet: 0.5 }); T(0.1, 450, 2100, 0.7, 0.03 * v, 'triangle', { a: 0.1, wet: 0.5 }); break;
      case 'warn': T(0, 740, 740, 0.1, 0.06 * v, 'square', { lp: 2200 }); T(0.14, 740, 740, 0.1, 0.06 * v, 'square', { lp: 2200 }); break;
      case 'alarm': for (let i = 0; i < 3; i++) T(i * 0.45, 420, 640, 0.38, 0.07 * v, 'sawtooth', { lp: 1600, a: 0.05, wet: 0.4 }); break;
      case 'cash': B(0, 93, 0.05, 0.4); B(0.06, 98, 0.05, 0.6); H(0, 0.05, 0.08 * v, 'highpass', 5000); break;
      case 'bid': T(0, hz(69 + step(n)), hz(69 + step(n)), 0.12, 0.08 * v, 'triangle'); break;
      case 'gavel': for (const d of [0, 0.16]) { T(d, 260, 140, 0.08, 0.35 * v); H(d, 0.05, 0.3 * v, 'bandpass', 1400); } break;
      case 'stamp': case 'thud': T(0, 130 * j, 55, 0.2, 0.5 * v); H(0, 0.12, 0.3 * v, 'lowpass', 1200, 200); break;
      case 'page': H(0, 0.15, 0.08 * v, 'bandpass', 2500, 1500, { a: 0.03, wet: 0.05 }); break;
      case 'pour': for (let i = 0; i < 6; i++) T(i * 0.05, 300 + i * 60, 500 + i * 80, 0.05, 0.08 * v); H(0, 0.35, 0.06 * v, 'bandpass', 900, 1500, { q: 3 }); break;
      case 'cheer': H(0, 1.2, 0.15 * v, 'bandpass', 900, 1300, { a: 0.2, q: 0.8, wet: 0.5 }); this.chord(t, [62, 66, 69], 0.04, 0.8); break;
      case 'deal': this.chord(t, [62, 69, 74, 78], 0.06, 1.6); break;
      case 'fanfare': this.chord(t, [62, 66, 69, 74], 0.06, 1.4, 0.1); break;
      case 'won': this.chord(t, [62, 69, 74, 78, 81], 0.06, 2, 0.1); break;
      case 'lost': [62, 58, 55].forEach((m, i) => T(i * 0.25, hz(m), hz(m) * 0.98, 1.2, 0.09 * v, 'sawtooth', { lp: 700, a: 0.1, wet: 0.6 })); break;
      case 'aid': [67, 74, 79, 83].forEach((m, i) => B(i * 0.08, m, 0.06, 1.2)); break;
      case 'build': for (let i = 0; i < 3; i++) { T(i * 0.08, 500 + i * 130, 480 + i * 130, 0.15, 0.06 * v, 'square', { lp: 2500 }); H(i * 0.08, 0.04, 0.15 * v, 'bandpass', 2500); } T(0.25, 200, 400, 0.2, 0.08 * v, 'triangle'); break;
      case 'beamset': T(0, 200, 600, 0.18, 0.07 * v, 'sawtooth', { lp: 1500 }); break;
      case 'clunk': T(0, 140 + n * 15, 70, 0.15, 0.4 * v); T(0, 620 + n * 40, 600 + n * 40, 0.3, 0.05 * v, 'triangle'); H(0, 0.06, 0.25 * v, 'bandpass', 1800); break;
      case 'ratchet': H(0, 0.025, 0.2 * v, 'bandpass', 3000 * j, 3000, { q: 4, wet: 0.05 }); T(0, 900 * j, 700, 0.02, 0.04 * v, 'square'); break;
      case 'melt': H(0, 1.2, 0.2 * v, 'lowpass', 300, 1500, { a: 0.3, wet: 0.4 }); T(0, 80, 160, 1, 0.15 * v, 'sawtooth', { lp: 500, a: 0.2 }); break;
      case 'vent': H(0, 1, 0.25 * v, 'highpass', 2000, 5000, { a: 0.03, wet: 0.3 }); break;
      case 'overheat': H(0, 0.8, 0.2 * v, 'bandpass', 3000, 800); T(0, 800, 200, 0.6, 0.06 * v, 'sawtooth', { lp: 1500 }); break;
      case 'crack': H(0, 0.08, 0.5 * v, 'highpass', 1500); T(0, 180, 60, 0.2, 0.4 * v); for (let i = 0; i < 4; i++) H(0.05 + i * 0.04, 0.03, 0.2 * v, 'bandpass', 2000 + i * 500); break;
      case 'shatter': H(0, 0.9, 0.3 * v, 'highpass', 3000, 6000, { wet: 0.5 }); for (let i = 0; i < 10; i++) T(i * 0.04 + Math.random() * 0.05, 2500 + Math.random() * 4000, 2400, 0.25, 0.03 * v, 'triangle', { wet: 0.5 }); break;
      case 'chop': T(0, 190 * j, 80, 0.12, 0.6 * v); H(0, 0.1, 0.5 * v, 'bandpass', 1100 * j, 600, { q: 1.5 }); H(0.03, 0.15, 0.2 * v, 'highpass', 2500); if (n > 2) B(0.05, 74 + step(n), 0.025, 0.4); break;
      case 'gate': [0, 3, 5].forEach((k, i) => B(i * 0.05, 74 + step(k + (n % 5)), 0.05, 0.8)); H(0, 0.4, 0.12 * v, 'bandpass', 600, 3000, { a: 0.1 }); break;
      case 'pickup': B(0, 74 + step(n), 0.07, 0.7); T(0, 300, 900, 0.15, 0.06 * v); break;
      case 'dock': T(0, 120, 60, 0.25, 0.4 * v); H(0.05, 0.4, 0.1 * v, 'highpass', 3000); B(0.2, 81, 0.06); B(0.3, 86, 0.06); break;
      case 'boost': H(0, 0.9, 0.25 * v, 'bandpass', 300, 2200, { a: 0.15 }); T(0, 70, 160, 0.8, 0.15 * v, 'sawtooth', { lp: 600, a: 0.1 }); break;
      case 'dodge': case 'whoosh': H(0, 0.35, 0.2 * v, 'bandpass', 500 * j, 2200, { a: 0.08, q: 1.5 }); break;
      case 'cannon': T(0, 220 * j, 40, 0.35, 0.6 * v); H(0, 0.3, 0.4 * v, 'lowpass', 4000, 200, { wet: 0.3 }); T(0, 1400, 200, 0.2, 0.08 * v, 'sawtooth', { lp: 3000 }); break;
      case 'enemyfire': T(0, 700 * j, 180, 0.3, 0.07 * v, 'sawtooth', { lp: 1800, wet: 0.3 }); T(0, 707, 170, 0.3, 0.05 * v, 'square', { lp: 1200 }); break;
      case 'charge': T(0, 120, 900, 0.9, 0.07 * v, 'sawtooth', { lp: 2000, a: 0.6 }); break;
      case 'zap': T(0, 1800 * j, 300, 0.12, 0.07 * v, 'square', { lp: 4000 }); H(0, 0.1, 0.2 * v, 'highpass', 3000); break;
      case 'hit': T(0, 160 * j, 45, 0.3, 0.6 * v); H(0, 0.25, 0.4 * v, 'lowpass', 3000, 300); T(0, 430, 400, 0.4, 0.05 * v, 'square', { lp: 1500 }); break;
      case 'pop': this.blast(t, 0.5, 0.5 * v); break;
      case 'boom': this.blast(t, 1, 0.8 * v); break;
      case 'bigboom': case 'explode': this.blast(t, 2, v); this.blast(t + 0.5, 1.5, 0.7 * v); break;
      case 'launch': for (let i = 0; i < 4; i++) H(i * 0.12, 0.6, 0.15 * v, 'bandpass', 400, 2500, { a: 0.05 }); break;
      case 'drop': T(0, 1200, 200, 0.7, 0.06 * v, 'sine'); this.blast(t + 0.6, 0.5, 0.4 * v); break;
      case 'lance': T(0, 60, 55, 2.2, 0.4 * v, 'sawtooth', { lp: 900, a: 0.05, wet: 0.5 }); T(0, 90.5, 85, 2.2, 0.25 * v, 'sawtooth', { lp: 1500, a: 0.05 }); T(0, 1200, 300, 1.5, 0.06 * v, 'sine', { wet: 0.7 }); H(0, 2.2, 0.3 * v, 'bandpass', 2500, 400, { a: 0.05, wet: 0.5 }); this.blast(t, 1, 0.6 * v); break;
      // story
      case 'ring': for (const d of [0, 0.9]) for (let i = 0; i < 10; i++) T(d + i * 0.05, i % 2 ? 1300 : 1050, i % 2 ? 1300 : 1050, 0.05, 0.05 * v, 'triangle'); break;
      case 'hangup': H(0, 0.04, 0.3 * v, 'bandpass', 1500); T(0, 300, 150, 0.05, 0.2 * v); break;
      case 'door': H(0, 0.6, 0.15 * v, 'bandpass', 400, 1200, { a: 0.1 }); T(0.55, 110, 60, 0.15, 0.3 * v); break;
      case 'emerge': T(0, 40, 200, 2.5, 0.3 * v, 'sawtooth', { lp: 600, a: 1, wet: 0.6 }); H(0, 2.5, 0.2 * v, 'bandpass', 200, 3000, { a: 1.2, wet: 0.6 }); this.blast(t + 1.2, 1.2, 0.5 * v); break;
      case 'strike': for (let i = 0; i < 3; i++) this.blast(t + i * 2, 1.6, 0.6 * v); break;
      case 'noise': for (let i = 0; i < 40; i++) T(i * 0.05, 300 + Math.random() * 1500, 300 + Math.random() * 1500, 0.08, 0.03 * v, i % 2 ? 'square' : 'sawtooth', { lp: 2500 }); break;
      case 'reveal': this.chord(t, [50, 57, 62, 66, 69], 0.05, 3, 0.12); H(0, 2, 0.1 * v, 'bandpass', 300, 4000, { a: 0.8, wet: 0.6 }); break;
      case 'bird': for (let i = 0; i < 3; i++) T(i * 0.13, 2800 * r, 3600 * r, 0.08, 0.015 * v, 'sine', { wet: 0.5 }); break;
      case 'cricket': for (let i = 0; i < 4; i++) T(i * 0.05, 4300 * r, 4300 * r, 0.03, 0.007 * v, 'sine', { wet: 0.3 }); break;
      case 'blip': T(0, 1000 * r, 1000 * r, 0.06, 0.015 * v, 'sine', { wet: 0.4 }); break;
      case 'clank': T(0, 300 * r, 290 * r, 0.5, 0.015 * v, 'square', { lp: 1200, wet: 0.8 }); break;
    }
  }
}

// Which effects an event makes: [name, volume, streak or pitch].
export function cuesFor(e) {
  switch (e.type) {
    case 'sfx': return [[e.n, e.v ?? 1, e.r ?? 1]];
    case 'deny': return [['deny', 1, 1]];
    case 'won': return [['won', 1, 1]];
    case 'lost': return [['lost', 1, 1]];
    case 'aid': return [['aid', 0.8, 1]];
    case 'crash': return [['bigboom', 1, 1]];
    case 'shot': return [['enemyfire', 0.4, 1]];
    case 'stage': return [[e.n === 'click' ? 'hangup' : e.n === 'zap' ? 'lance' : e.n, e.n === 'zap' ? 0.6 : 0.8, 1]];
  }
  return [];
}
export const CAPTIONS = { ring: 'Phone ringing', hangup: 'Line goes dead', alarm: 'Alarm', boom: 'Explosion', explode: 'Huge explosion', bigboom: 'Huge explosion', emerge: 'Something comes through the gate', strike: 'Distant impacts', lance: 'The great beam fires', shatter: 'Shattering', noise: 'A roar of voices', door: 'Door opens', charge: 'Enemy guns charging', warn: 'Warning tone' };

// air level, air colour, hum level, hum pitch, incidental sound
const AMB = { room: [0.015, 300, 0, 50], woods: [0.05, 500, 0, 50, 'bird'], snow: [0.09, 420, 0, 50], night: [0.04, 350, 0, 50, 'cricket'], crowd: [0.05, 700, 0, 50], ship: [0.03, 220, 0.04, 55, 'blip'],
  works: [0.04, 300, 0.03, 60, 'clank'], cave: [0.05, 200, 0, 50, 'clank'], space: [0.03, 160, 0.035, 44] };
const WHERE = { woods: 'woods', farm: 'woods', daymap: 'woods', winter: 'snow', summit: 'snow', slope: 'snow', snowmap: 'snow', field: 'night', nightmap: 'night', pub: 'crowd', bar: 'crowd', con: 'crowd', diner: 'crowd', dinner: 'crowd', city: 'crowd', store: 'crowd',
  control: 'ship', warroom: 'ship', hold: 'ship', bridge: 'ship', lair: 'ship', aug: 'ship', lounge: 'ship', scope: 'ship', neural: 'ship', hangar: 'works', works: 'works', port: 'works', mine: 'cave', office: 'room', cabin: 'room', studio: 'room', clinic: 'room', hearing: 'room', range: 'snow' };

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.bufs = {}; this.want = null; this.cur = null; this.incT = 2; this.last = {}; this.voices = new Voices();
    this.session = audioSession({ muted: prefs.muted, gain: 0.9, connect: (c, o) => this.connect(c, o) });
  }
  connect(c, out) {
    this.c = c;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(out);
    this.music = c.createGain(); this.sfx = c.createGain(); this.amb = c.createGain(); this.voice = c.createGain();
    this.music.connect(comp); this.sfx.connect(comp); this.amb.connect(this.sfx); this.voice.connect(out);
    this.syn = new Synth(c, this.sfx);
    const bed = (type, f) => { const s = c.createBufferSource(); s.buffer = this.syn.noise; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(this.amb); s.start(0, Math.random()); return { fl, g }; };
    const osc = (type, f, lp) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; const g = c.createGain(); g.gain.value = 0; o.connect(fl).connect(g).connect(this.amb); o.start(); return { o, fl, g }; };
    this.air = bed('lowpass', 400); this.hum = osc('sawtooth', 55, 180);
    this.eng = osc('sawtooth', 60, 400); this.engN = bed('bandpass', 600); this.beam = osc('sawtooth', 110, 900); this.beamN = bed('bandpass', 1800);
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
  pause() { this.voices.pause(); this.update(null, []); }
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
    const t = this.c.currentTime; if (t - (this.last[name] || -1) < (name === 'enemyfire' || name === 'pop' ? 0.12 : 0.04)) return; this.last[name] = t;
    try { this.syn.play(name, t, v, r); } catch { /* a sound must never stop play */ }
  }
  // st: { set, m } or null for silence.
  update(st, evs) {
    if (!this.c) return;
    const t = this.c.currentTime, set = (p, v, k = 0.3) => p.setTargetAtTime(v, t, k);
    const duck = this.voices.speaking; if (duck !== this.duck) { this.duck = duck; this.apply(); }
    for (const e of evs) for (const [n, v, r] of cuesFor(e)) this.play(n, v, r);
    if (st && t - (this.ambT ?? -1) < 0.08 && t >= this.ambT) return;
    this.ambT = st ? t : -1;
    const [w, f, hum, hf, inc] = st ? AMB[WHERE[st.set] || 'space'] : [0, 300, 0, 50];
    set(this.air.g.gain, w * (0.8 + 0.2 * Math.sin(t * 0.4))); set(this.air.fl.frequency, f * (0.85 + 0.25 * Math.sin(t * 0.23))); set(this.hum.g.gain, hum); set(this.hum.o.frequency, hf);
    const m = st?.m && !st.m.over ? st.m : null;
    let eng = 0, ef = 60, beam = 0, bf = 110;
    if (m?.kind === 'fly') { const k = m.p.speed / m.top; eng = 0.05 + (m.boosting ? 0.05 : 0); ef = (m.ground ? 45 : 55) * (0.7 + k * 0.5); }
    else if (m?.kind === 'command') { const n = m.arrays.filter(a => a.on).length; beam = Math.min(0.05, n * 0.01); bf = 80 + n * 6; }
    else if (m?.kind === 'industry') beam = Math.min(0.02, m.usedBeams * 0.004);
    else if (m && m.on !== undefined && m.kind !== 'chop') { beam = m.on ? 0.06 : 0; bf = m.kind === 'pull' ? 70 + m.flex * 60 : 100 + (m.cx || 0) * 20 + (m.lock || 0) * 30; if (m.kind === 'spin') { eng = 0.03 + m.rate * 0.04; ef = 40 + m.rate * 90; } }
    set(this.eng.g.gain, eng, 0.1); set(this.eng.o.frequency, ef, 0.1); set(this.engN.g.gain, eng * 1.2, 0.1); set(this.engN.fl.frequency, ef * 10, 0.1);
    set(this.beam.g.gain, beam * 0.6, 0.05); set(this.beam.o.frequency, bf, 0.08); set(this.beamN.g.gain, beam, 0.05);
    if (inc && (this.incT -= 0.08) <= 0) { this.incT = inc === 'cricket' ? 0.8 + Math.random() * 2 : 2 + Math.random() * 5; this.play(inc, 0.5 + Math.random() * 0.5, 0.8 + Math.random() * 0.4); }
  }
}
