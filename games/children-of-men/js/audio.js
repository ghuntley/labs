// Score, ambience, effects and the mixer the voices play through.
import { audioSession } from '../../audio-session.js';
import { TRACKS } from './tracks.js';
import { T } from './core/tuning.js';

const REV = '3d170b2d';
export const audioUrl = n => new URL(`../assets/music/${n}.mp3?v=${REV}`, import.meta.url).href;
const hz = m => 440 * 2 ** ((m - 69) / 12);
export const SAMPLES = ['gasp', 'cry', 'whoop', 'baby', 'murmur'];

// Captions for sounds that carry meaning.
export const CAPTIONS = { knock: 'Knocking', knock2: 'Two knocks', knock4: 'One knock, then three', phone: 'Telephone ringing', bell: 'Doorbell', shot: 'Gunshot', smash: 'Smashing', crash: 'Crash',
  burst: 'Tyre bursts', baby: 'A baby cries', cry: 'A cry', gasp: 'A gasp', whoop: 'Whooping', boom: 'Flames roar up', thud: 'A heavy blow', brake: 'Brakes squeal', splashbig: 'A great splash', birds: 'Birds take flight', door: 'Door', lock: 'Lock turns', warn: 'Danger approaching' };

export const decodeAudio = (c, b) => new Promise((ok, no) => { const r = c.decodeAudioData(b, ok, no); r?.catch?.(no); });

export class Synth {
  constructor(c, out) {
    this.c = c; this.out = out; this.samples = {};
    let s = 11; const rnd = () => { s = (s * 16807) % 2147483647; return s / 1073741823 - 1; };
    const n = c.sampleRate * 3; this.noise = c.createBuffer(1, n, c.sampleRate); this.brown = c.createBuffer(1, n, c.sampleRate);
    const d = this.noise.getChannelData(0), b = this.brown.getChannelData(0); let acc = 0;
    for (let i = 0; i < n; i++) { d[i] = rnd(); acc = (acc + 0.02 * d[i]) / 1.02; b[i] = acc * 3.5; }
    this.verb = c.createConvolver(); const len = Math.floor(c.sampleRate * 2.2), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); for (let i = 0; i < len; i++) a[i] = rnd() * (1 - i / len) ** 3.2; }
    this.verb.buffer = ir; this.vg = c.createGain(); this.vg.gain.value = 0.3; this.verb.connect(this.vg).connect(out);
    this.seed = 5;
  }
  r() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  env(t, a, dur, g, wet = 0.2) {
    const e = this.c.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(Math.max(0.0002, g), t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    e.connect(this.out);
    if (wet) { const w = this.c.createGain(); w.gain.value = wet; e.connect(w).connect(this.verb); }
    return e;
  }
  tone(t, f0, f1, dur, g = 0.2, type = 'sine', o = {}) {
    const s = this.c.createOscillator(), a = o.a || 0.004; s.type = type; s.frequency.setValueAtTime(f0, t); if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + (o.glide || dur));
    let node = s;
    if (o.lp) { const f = this.c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; s.connect(f); node = f; }
    node.connect(this.env(t, a, dur, g, o.wet ?? 0.2)); s.start(t); s.stop(t + a + dur + 0.05);
  }
  hiss(t, dur, g = 0.2, type = 'bandpass', f0 = 1000, f1 = f0, o = {}) {
    const s = this.c.createBufferSource(), a = o.a || 0.005; s.buffer = o.brown ? this.brown : this.noise; s.loop = true;
    const f = this.c.createBiquadFilter(); f.type = type; f.Q.value = o.q || 1; f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + a + dur);
    s.connect(f).connect(this.env(t, a, dur, g, o.wet ?? 0.2)); s.start(t, this.r() * 2.5); s.stop(t + a + dur + 0.05);
  }
  bell(t, m, g = 0.1, dur = 1.4) { const f = hz(m); this.tone(t, f, f, dur, g, 'sine', { wet: 0.5 }); this.tone(t, f * 2.76, f * 2.76, dur * 0.35, g * 0.25, 'sine', { wet: 0.5 }); this.tone(t, f * 2, f * 2, dur * 0.5, g * 0.2, 'triangle', { wet: 0.5 }); }
  keys(t, m, g = 0.1, dur = 2) { const f = hz(m); [[1, 1, 1], [2, 0.4, 0.6], [3, 0.18, 0.4], [4, 0.08, 0.25]].forEach(([h, a, d]) => this.tone(t, f * h, f * h, dur * d, g * a, 'sine', { wet: 0.45 })); }
  knock(t, v) { this.tone(t, 150, 90, 0.09, 0.5 * v, 'sine', { wet: 0.25 }); this.hiss(t, 0.05, 0.35 * v, 'bandpass', 700, 400, { q: 2 }); }
  chirp(t, v, base = 3200) { const n = 2 + Math.floor(this.r() * 4); for (let i = 0; i < n; i++) { const f = base * (0.8 + this.r() * 0.5); this.tone(t + i * 0.11, f, f * (this.r() > 0.5 ? 1.3 : 0.75), 0.07, 0.025 * v, 'sine', { a: 0.01, wet: 0.5 }); } }

  play(name, t = this.c.currentTime, v = 1, r = 1) {
    const smp = this.samples[name];
    if (smp) { const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = smp; s.playbackRate.value = r; g.gain.value = v; s.connect(g).connect(this.out); g.connect(this.verb); s.start(t); return; }
    const O = (dt, ...a) => this.tone(t + dt, ...a), N = (dt, ...a) => this.hiss(t + dt, ...a), R = () => this.r();
    switch (name) {
      case 'ui': O(0, 520, 480, 0.05, 0.05 * v, 'triangle', { wet: 0.05 }); break;
      case 'back': O(0, 400, 330, 0.06, 0.05 * v, 'triangle', { wet: 0.05 }); break;
      case 'page': case 'paper': N(0, 0.16, 0.09 * v, 'bandpass', 3200 * r, 1800, { a: 0.03, wet: 0.05 }); N(0.08, 0.1, 0.05 * v, 'highpass', 4000); break;
      case 'pen': for (let i = 0; i < 4; i++) N(i * 0.06, 0.05, 0.06 * v, 'bandpass', 3500 + R() * 1500, 2500, { q: 3, wet: 0 }); break;
      case 'step': N(0, 0.07, 0.09 * v, 'lowpass', 600 * r, 200, { wet: 0.08 }); O(0, 90 * r, 60, 0.05, 0.06 * v, 'sine', { wet: 0 }); break;
      case 'stepOut': N(0, 0.12, 0.06 * v, 'bandpass', 1400 * r, 700, { a: 0.02, wet: 0.03 }); N(0, 0.06, 0.06 * v, 'lowpass', 300, 150, { wet: 0 }); break;
      case 'stepWet': N(0, 0.25, 0.1 * v, 'bandpass', 900 * r, 400, { a: 0.03 }); break;
      case 'use': this.keys(t, 76, 0.05 * v, 1.2); break;
      case 'lore': this.keys(t, 79, 0.05 * v, 1.4); this.keys(t + 0.1, 83, 0.04 * v, 1.6); break;
      case 'take': N(0, 0.12, 0.12 * v, 'bandpass', 1200 * r, 600, { a: 0.02 }); O(0.02, 300, 220, 0.08, 0.06 * v); break;
      case 'nothing': O(0, 180, 160, 0.06, 0.03 * v, 'sine', { wet: 0 }); break;
      case 'goal': this.keys(t, 64, 0.06 * v, 2); this.keys(t + 0.14, 71, 0.05 * v, 2.4); break;
      case 'good': this.keys(t, 67, 0.06 * v); this.keys(t + 0.09, 74, 0.06 * v); break;
      case 'mid': this.keys(t, 64, 0.05 * v, 1.2); break;
      case 'bad': O(0, 130, 110, 0.5, 0.12 * v, 'triangle', { lp: 500 }); O(0, 138, 116, 0.5, 0.08 * v, 'triangle', { lp: 500 }); break;
      case 'hit': this.keys(t, 64 + [0, 2, 4, 7, 9, 12, 14, 16][Math.round(r) % 8], 0.07 * v, 1); break;
      case 'perfect': this.play('hit', t, v, r); this.bell(t + 0.04, 88, 0.04 * v, 1); break;
      case 'miss': O(0, 120, 95, 0.18, 0.12 * v, 'triangle'); break;
      case 'push': N(0, 0.12, 0.1 * v, 'lowpass', 500 * r, 250, { a: 0.02 }); break;
      case 'tick': O(0, 1800 * r, 1500, 0.03, 0.08 * v, 'triangle', { wet: 0.1 }); N(0, 0.02, 0.1 * v, 'highpass', 3000); break;
      case 'click': N(0, 0.015, 0.25 * v, 'highpass', 2500, 2500, { wet: 0.1 }); N(0.05, 0.015, 0.15 * v, 'bandpass', 1800); break;
      case 'lock': N(0, 0.03, 0.25 * v, 'bandpass', 2500, 2000, { q: 4 }); O(0.08, 900, 700, 0.05, 0.1 * v, 'square', { lp: 2500 }); N(0.1, 0.05, 0.3 * v, 'bandpass', 1200, 900, { q: 3 }); break;
      case 'clank': [1, 1.52, 2.31, 3.1].forEach((h, i) => O(0, 420 * h * r, 415 * h * r, 0.4 - i * 0.07, 0.07 * v, 'triangle')); N(0, 0.05, 0.3 * v, 'bandpass', 2000); O(0, 120, 70, 0.1, 0.3 * v); break;
      case 'knock': for (let i = 0; i < 3; i++) this.knock(t + i * 0.22, v); break;
      case 'knock2': this.knock(t, v); this.knock(t + 0.3, v); break;
      case 'knock4': this.knock(t, v); for (let i = 0; i < 3; i++) this.knock(t + 0.8 + i * 0.16, v); break;
      case 'door': N(0, 0.04, 0.2 * v, 'bandpass', 1500); O(0.05, 300, 420, 0.4, 0.025 * v, 'sawtooth', { lp: 900, a: 0.1 }); O(0.5, 110, 60, 0.2, 0.4 * v); N(0.5, 0.12, 0.25 * v, 'lowpass', 800, 200); break;
      case 'bell': this.bell(t, 76, 0.14 * v, 1.5); this.bell(t + 0.45, 72, 0.14 * v, 2); break;
      case 'phone': for (let k = 0; k < 2; k++) for (let i = 0; i < 16; i++) { const tt = k * 0.6 + i * 0.025; O(tt, 1250, 1250, 0.03, 0.05 * v, 'triangle'); O(tt, 1560, 1560, 0.03, 0.04 * v, 'square', { lp: 3000 }); } break;
      case 'shot': N(0, 0.25, 0.9 * v, 'lowpass', 6000, 300, { a: 0.001, wet: 0.8 }); O(0, 160, 40, 0.3, 0.8 * v, 'sine', { a: 0.001 }); N(0.05, 1.6, 0.25 * v, 'lowpass', 900, 100, { wet: 1 }); break;
      case 'thud': O(0, 110 * r, 38, 0.35, 0.8 * v); N(0, 0.25, 0.5 * v, 'lowpass', 900, 100); break;
      case 'bump': O(0, 90, 40, 0.25, 0.6 * v); N(0, 0.2, 0.4 * v, 'lowpass', 1200, 200); N(0.08, 0.1, 0.15 * v, 'bandpass', 2500); break;
      case 'smash': N(0, 0.4, 0.5 * v, 'highpass', 2500, 5000, { wet: 0.4 }); for (let i = 0; i < 14; i++) { const f = 2500 + R() * 5000; O(R() * 0.5, f, f, 0.08 + R() * 0.15, 0.05 * v, 'sine', { wet: 0.4 }); } O(0, 140, 60, 0.15, 0.4 * v); break;
      case 'crash': O(0, 90, 30, 0.7, 0.9 * v); N(0, 0.9, 0.7 * v, 'lowpass', 3000, 150, { wet: 0.5 }); this.play('clank', t + 0.03, v, 0.6); N(0.1, 0.5, 0.2 * v, 'bandpass', 1800, 900, { q: 2 }); break;
      case 'burst': N(0, 0.15, 0.9 * v, 'lowpass', 5000, 400, { a: 0.001, wet: 0.6 }); O(0, 120, 40, 0.25, 0.8 * v); N(0.1, 1.2, 0.15 * v, 'highpass', 3000); for (let i = 0; i < 6; i++) O(0.3 + i * 0.18, 80, 50, 0.08, 0.3 * v); break;
      case 'brake': O(0, 1900, 1500, 0.9, 0.05 * v, 'sawtooth', { lp: 3000, a: 0.05 }); N(0, 1, 0.2 * v, 'bandpass', 2200, 1400, { q: 6, a: 0.05 }); break;
      case 'engine': O(0, 45, 95, 0.9, 0.25 * v, 'sawtooth', { lp: 400, a: 0.1 }); O(0, 90, 190, 0.9, 0.08 * v, 'square', { lp: 500, a: 0.1 }); N(0, 0.9, 0.3 * v, 'lowpass', 300, 600, { brown: true, a: 0.1 }); break;
      case 'boom': O(0, 80, 28, 1.4, 0.9 * v, 'sine', { wet: 0.4 }); N(0, 2.2, 0.8 * v, 'lowpass', 2000, 80, { a: 0.05, wet: 0.5 }); break;
      case 'fire': N(0, 1.2, 0.4 * v, 'lowpass', 200, 1200, { a: 0.3 }); for (let i = 0; i < 12; i++) N(0.3 + R() * 1.5, 0.015, 0.15 * v, 'highpass', 2000); break;
      case 'crackle': N(0, 0.012, 0.08 * v, 'highpass', 1500 + R() * 3000, 2000, { wet: 0.05 }); break;
      case 'match': N(0, 0.12, 0.25 * v, 'bandpass', 3000, 5000, { q: 2 }); N(0.1, 0.5, 0.2 * v, 'lowpass', 1500, 400, { a: 0.05 }); break;
      case 'pour': for (let i = 0; i < 10; i++) { const f = 400 + i * 40 + R() * 200; O(i * 0.07, f, f * 1.5, 0.05, 0.05 * v); } N(0, 0.8, 0.1 * v, 'bandpass', 1200, 1800, { a: 0.1 }); break;
      case 'flush': N(0, 2.2, 0.35 * v, 'bandpass', 1500, 300, { a: 0.15, wet: 0.4 }); N(0.2, 1.8, 0.3 * v, 'lowpass', 600, 200, { brown: true, a: 0.2 }); break;
      case 'splash': N(0, 0.5, 0.3 * v, 'bandpass', 1800 * r, 500, { a: 0.01 }); for (let i = 0; i < 6; i++) { const f = 500 + R() * 900; O(0.05 + R() * 0.3, f, f * 1.6, 0.04, 0.04 * v); } break;
      case 'splashbig': N(0, 1.8, 0.7 * v, 'lowpass', 3000, 200, { a: 0.03, wet: 0.5 }); O(0, 90, 35, 0.6, 0.6 * v); this.play('splash', t + 0.1, v, 0.7); break;
      case 'wave': N(0, 1.8, 0.5 * v, 'lowpass', 2500, 300, { a: 0.15, wet: 0.3 }); N(0, 1.5, 0.5 * v, 'lowpass', 300, 120, { brown: true, a: 0.1 }); break;
      case 'swell': N(0, 0.6, 0.25 * v, 'lowpass', 200, 900, { a: 0.7, brown: true }); break;
      case 'earth': N(0, 0.25, 0.3 * v, 'lowpass', 700 * r, 200, { a: 0.02 }); for (let i = 0; i < 5; i++) N(R() * 0.2, 0.03, 0.1 * v, 'bandpass', 1500); break;
      case 'heart': O(0, 70, 40, 0.15, 0.7 * v, 'sine', { wet: 0 }); O(0.28, 62, 38, 0.18, 0.5 * v, 'sine', { wet: 0 }); break;
      case 'drum': O(0, 110 * r, 55, 0.4, 0.7 * v); N(0, 0.08, 0.3 * v, 'bandpass', 800, 300); break;
      case 'birds': for (let i = 0; i < 24; i++) N(i * 0.07 + R() * 0.05, 0.06, 0.18 * v * (1 - i / 28), 'lowpass', 900, 400, { a: 0.02 }); for (let i = 0; i < 4; i++) this.chirp(t + R(), v * 2, 2500); break;
      case 'chirp': this.chirp(t, v, 2800 * r); break;
      case 'owl': O(0, 420, 400, 0.5, 0.04 * v, 'sine', { a: 0.1, wet: 0.8 }); O(0.9, 400, 380, 0.2, 0.03 * v, 'sine', { a: 0.05, wet: 0.8 }); O(1.15, 410, 370, 0.7, 0.04 * v, 'sine', { a: 0.08, wet: 0.8 }); break;
      case 'gull': for (let i = 0; i < 3; i++) O(i * 0.3, 1500, 1000, 0.22, 0.02 * v, 'sawtooth', { lp: 2500, a: 0.04, wet: 0.7 }); break;
      case 'sting': [40, 41, 47, 52].forEach(m => O(0, hz(m), hz(m), 2.5, 0.08 * v, 'sawtooth', { lp: 700, a: 0.02, wet: 0.7 })); O(0, 70, 30, 1.5, 0.6 * v); break;
      case 'memory': [64, 71, 76, 79, 83].forEach((m, i) => this.bell(t + i * 0.12, m, 0.05 * v, 2.5)); N(0, 1.5, 0.08 * v, 'bandpass', 500, 3000, { a: 0.8, wet: 0.8 }); break;
      case 'gasp': N(0, 0.3, 0.25 * v, 'bandpass', 900, 1800, { a: 0.08, q: 2 }); break;
      case 'cry': case 'whoop': case 'baby': this.play('sting', t, v * 0.4); break;
      case 'notice': O(0, 330, 392, 0.25, 0.07 * v, 'triangle'); break;
      case 'spotted': [52, 58, 64].forEach(m => O(0, hz(m), hz(m), 0.8, 0.1 * v, 'sawtooth', { lp: 1500, wet: 0.5 })); O(0, 90, 40, 0.5, 0.5 * v); break;
      case 'lost': O(0, 392, 294, 0.4, 0.05 * v, 'triangle'); break;
      case 'lure': N(0, 0.2, 0.08 * v, 'bandpass', 600, 1500, { a: 0.08 }); this.play('clank', t + 0.4, 0.6 * v, 1.4); break;
      case 'deny': O(0, 150, 130, 0.1, 0.08 * v, 'triangle'); break;
      case 'warn': for (let i = 0; i < 3; i++) O(i * 0.35, 220, 220, 0.25, 0.12 * v, 'sawtooth', { lp: 900, a: 0.03 }); break;
      case 'clear': this.keys(t, 62, 0.05 * v); this.keys(t + 0.12, 69, 0.05 * v); break;
      case 'aid': [64, 71, 76].forEach((m, i) => this.bell(t + i * 0.1, m, 0.07 * v, 1.5)); break;
      case 'done': [52, 59, 64, 67, 71].forEach((m, i) => { this.keys(t + i * 0.16, m + 12, 0.07 * v, 3); O(i * 0.1, hz(m), hz(m), 2.5, 0.025 * v, 'sawtooth', { lp: 900, a: 0.6, wet: 0.7 }); }); break;
      case 'fail': [59, 55, 52].forEach((m, i) => this.keys(t + i * 0.3, m, 0.09 * v, 2)); O(0, 80, 35, 1.2, 0.3 * v); break;
      case 'count': O(0, 1200, 1200, 0.02, 0.025 * v, 'sine', { wet: 0 }); break;
    }
  }
}

// Which sounds an event from the director makes: [name, volume, rate].
export function cuesFor(d, e, x) {
  const st = d.step || {};
  switch (e) {
    case 'sfx': return [[x, 1, 1]];
    case 'use': return x.remote ? [['use', 0.5, 1]] : [[st.take || x.it.take || st.k === 'stealth' ? 'take' : x.it.opt ? 'lore' : 'use', 1, 1]];
    case 'nothing': return [['nothing', 1, 1]];
    case 'done': return x && x.k !== 'debate' ? [['goal', 0.8, 1]] : [];
    case 'answer': return [[x.q === 2 ? 'good' : x.q === 1 ? 'mid' : 'bad', 1, 1]];
    case 'pick': return [['ui', 1, 1]];
    case 'page': return d.dlg?.kind === 'doc' ? [['page', 1, 1]] : [];
    case 'fail': return [['fail', 1, 1]];
    case 'end': return [['done', 1, 1]];
    case 'lure': return [['lure', 1, 1]];
    case 'ally': return [['use', 0.5, 1]];
    case 'roundEnd': return [[x.won ? 'done' : 'fail', 1, 1]];
    case 'ch': {
      const k = x.e;
      if (st.k === 'aim') return k === 'hit' || k === 'miss' ? [['shot', 0.9, 1], ...(k === 'hit' && st.prop ? [['hit', 0.7, 3]] : [])] : [];
      if (k === 'hit' || k === 'perfect') return [[k, 0.8, (x.d || 1) - 1], ...(st.sfx ? [[st.sfx, 0.8, 1]] : [])];
      if (k === 'push') return [[st.sfx || 'push', 0.5, 1]];
      if (k === 'warn') return [[st.k === 'surf' ? 'swell' : 'warn', 1, 1]];
      if (k === 'struck' || k === 'braced') return [['wave', k === 'struck' ? 1 : 0.6, 1]];
      if (k === 'reset') return [['thud', 0.5, 1]];
      return ['miss', 'notice', 'spotted', 'lost', 'lure', 'deny', 'bump', 'clear'].includes(k) ? [[k, 1, 1]] : [];
    }
  }
  return [];
}

// low bed, high bed, and the small sounds scattered over them
const AMB = {
  room: [0.05, 180, 0, 0], hall: [0.08, 260, 0.004, 900], chapel: [0.07, 220, 0.003, 700], murmur: [0.05, 200, 0.01, 600, 'murmur'], crowd: [0.08, 300, 0.015, 800, 'murmur'],
  wind: [0.16, 420, 0.012, 1800, 'gust'], winter: [0.14, 380, 0.01, 2200, 'gust'], birds: [0.07, 350, 0.006, 2500, 'chirp'], forest: [0.1, 400, 0.01, 2800, 'chirp'],
  river: [0.08, 350, 0.03, 1400, 'chirp'], rain: [0.14, 500, 0.06, 3500], rainIn: [0.12, 300, 0.012, 1500], city: [0.14, 240, 0.008, 900, 'murmur'],
  night: [0.08, 260, 0.004, 3000, 'owl'], sea: [0.2, 500, 0.02, 1500, 'sea'], fire: [0.06, 200, 0, 0, 'crackle'], drone: [0.16, 120, 0.004, 400, 'drone'],
};

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.bufs = {}; this.last = {}; this.duck = false; this.stepT = 0; this.evT = 2; this.onReady = null;
    this.session = audioSession({ muted: prefs.muted, connect: (c, o) => this.connect(c, o) });
  }
  connect(c, out) {
    this.c = c;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 3; comp.connect(out);
    const bus = to => { const g = c.createGain(); g.connect(to); return g; };
    this.under = bus(comp); this.music = bus(this.under); this.sfx = bus(comp); this.amb = bus(this.under); this.voice = bus(comp);
    this.syn = new Synth(c, this.sfx); this.asyn = new Synth(c, this.amb);
    this.room = c.createGain(); this.room.gain.value = 0.08; this.spoken = c.createGain(); this.spoken.connect(this.voice); const rv = c.createConvolver(), rg = bus(this.voice); rv.buffer = this.syn.verb.buffer; rg.gain.value = 0.3; this.spoken.connect(this.room).connect(rv).connect(rg);
    const bed = (type, buf) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; const g = bus(this.amb); g.gain.value = 0; s.connect(fl).connect(g); s.start(0, Math.random() * 2); return { fl, g }; };
    this.low = bed('lowpass', this.syn.brown); this.high = bed('bandpass', this.syn.noise); this.road = bed('lowpass', this.syn.brown);
    this.eng = c.createOscillator(); this.eng.type = 'sawtooth'; this.eng.frequency.value = 40; const ef = c.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 260; this.engG = bus(this.amb); this.engG.gain.value = 0; this.eng.connect(ef).connect(this.engG); this.eng.start();
    this.chop = c.createOscillator(); this.chop.frequency.value = 11; this.chopG = c.createGain(); this.chopG.gain.value = 0; this.chop.connect(this.chopG).connect(this.road.g.gain); this.chop.start();
    this.apply(); if (this.want) this.score(this.want);
    for (const n of SAMPLES) this.load(n).then(b => { if (b) this.syn.samples[n] = b; });
    this.onReady?.();
  }
  apply() {
    this.session.mute(this.prefs.muted);
    if (!this.c) return;
    const t = this.c.currentTime, p = this.prefs;
    this.music.gain.setTargetAtTime(p.music * 0.7, t, 0.1); this.sfx.gain.setTargetAtTime(p.sfx * 0.8, t, 0.05); this.amb.gain.setTargetAtTime(p.sfx * 0.9, t, 0.1);
    this.voice.gain.setTargetAtTime(p.voice * 1.1, t, 0.05);
    this.under.gain.setTargetAtTime(this.duck ? 10 ** (-T.duckDb / 20) : 1, t, this.duck ? 0.12 : 0.6);
  }
  setDuck(d) { if (d !== this.duck) { this.duck = d; this.apply(); } }
  load(n) {
    const have = this.bufs[n]; if (have) { delete this.bufs[n]; return (this.bufs[n] = have); }
    const tracks = Object.keys(this.bufs).filter(k => TRACKS[k]);
    while (tracks.length >= 3) delete this.bufs[tracks.shift()]; // decoded music is large; keep the latest few
    return (this.bufs[n] = fetch(audioUrl(n)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then(b => decodeAudio(this.c, b)).catch(() => { delete this.bufs[n]; return null; }));
  }
  async score(n) {
    n = TRACKS[n] ? n : null;
    this.want = n; if (!this.c || (this.cur?.n || null) === n) return;
    if (this.cur) { const o = this.cur; o.g.gain.setTargetAtTime(0, this.c.currentTime, T.musicFadeSec / 3); o.s.stop(this.c.currentTime + T.musicFadeSec * 2); this.cur = null; }
    if (!n) return;
    const b = await this.load(n); if (!b || this.want !== n || this.cur) return;
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.loop = true; s.loopStart = 0.5; s.loopEnd = Math.min(b.duration, 0.5 + TRACKS[n]);
    g.gain.value = 0; g.gain.setTargetAtTime(1, this.c.currentTime, T.musicFadeSec / 3); s.connect(g).connect(this.music); s.start(0, 0.5);
    this.cur = { n, s, g };
  }
  play(name, v = 1, r = 1) {
    if (!this.syn || this.prefs.muted) return;
    const t = this.c.currentTime, gap = name === 'engine' ? 0.8 : name === 'push' ? 0.12 : 0.04; if (t - (this.last[name] || -9) < gap) return; this.last[name] = t;
    this.syn.play(name, t, v, /^(hit|perfect)$/.test(name) ? r : r * (1 + (Math.random() - 0.5) * 2 * T.pitchJitter));
  }
  handle(d, e, x) { for (const [n, v, r] of cuesFor(d, e, x)) this.play(n, v, r); }

  update(d, dt) {
    if (!this.c) return;
    const t = this.c.currentTime, seen = this.seen ||= new Map();
    const set = (p, v, k = 0.4) => { const o = seen.get(p); if (o !== undefined && Math.abs(o - v) <= Math.abs(o) * 0.02 + 1e-4) return; seen.set(p, v); p.setTargetAtTime(v, t, k); };
    const A = d && d.mode !== 'load' ? AMB[d.sc.amb] || AMB[d.w.indoor ? 'room' : 'wind'] : null;
    const kind = A?.[4], swell = kind === 'sea' ? 0.6 + 0.4 * Math.sin(t * 0.8) : kind === 'gust' ? 0.75 + 0.25 * Math.sin(t * 0.37) + 0.1 * Math.sin(t * 1.3) : 1;
    set(this.low.g.gain, A ? A[0] * swell * 2 : 0); set(this.high.g.gain, A ? A[2] * swell : 0);
    if (A) { set(this.low.fl.frequency, A[1] * (0.8 + swell * 0.3)); set(this.high.fl.frequency, A[3] || 1000); }
    const mur = kind === 'murmur' && this.syn.samples.murmur;
    if (mur && !this.mur) { const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = mur; s.loop = true; g.gain.value = 0; s.connect(g).connect(this.amb); s.start(); this.mur = { s, g }; }
    if (this.mur) set(this.mur.g.gain, mur ? (d.sc.amb === 'crowd' ? 0.35 : d.sc.amb === 'city' ? 0.1 : 0.22) : 0);
    const c = d?.ch_, st = d?.step, car = st?.k === 'drive' && c?.car;
    const sweep = st?.k === 'hide' && c && c.phase !== 'calm';
    set(this.engG.gain, car ? 0.07 + Math.abs(car.v) * 0.003 : sweep && st.kind === 'car' ? 0.08 : 0, 0.15);
    if (car) set(this.eng.frequency, 38 + (Math.abs(car.v) % 9) * 5 + Math.abs(car.v) * 1.5, 0.1);
    const heli = sweep && st.kind === 'heli';
    set(this.road.g.gain, car ? Math.min(0.4, Math.abs(car.v) * 0.02) : heli ? 0.5 : 0, 0.3); set(this.road.fl.frequency, heli ? 400 : car?.off ? 900 : 500); set(this.chopG.gain, heli ? 0.45 : 0, 0.2);
    if (!A) return;
    set(this.room.gain, d.sc.amb === 'chapel' || d.sc.amb === 'hall' ? 0.3 : d.w.indoor ? 0.1 : 0.03);
    this.evT -= dt;
    if (this.evT <= 0) {
      const fire = kind === 'crackle' || Object.keys(d.fires || {}).length;
      this.evT = fire ? 0.05 + Math.random() * 0.4 : 2 + Math.random() * 5;
      if (fire) this.asyn.play('crackle', t, 0.5 + Math.random());
      else if (kind === 'chirp') this.asyn.play('chirp', t, 0.8, 0.8 + Math.random() * 0.5);
      else if (kind === 'owl' && Math.random() < 0.3) this.asyn.play('owl', t, 0.8);
      else if (kind === 'sea' && Math.random() < 0.4) this.asyn.play('gull', t, 0.8);
    }
    const b = d.me.b;
    if (!car && b.speed > 0.8 && d.free) {
      this.stepT -= dt * b.speed;
      if (this.stepT <= 0) { this.stepT = b.speed > 3 ? 1.3 : 0.8; this.play(d.w.depth(b.x, b.z) > 0.15 ? 'stepWet' : d.w.indoor ? 'step' : 'stepOut', d.sneak ? 0.4 : 1, 0.85 + Math.random() * 0.3); }
    }
  }
}
