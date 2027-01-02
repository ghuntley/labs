// Score, ambience and synthesized effects.
import { audioSession } from '../../../audio-session.js';
import { TRACKS } from './tracks.js';
import { SONGS } from '../core/clues.js';

const REV = 'b5baedd3'; // set by tests/gravitys-rainbow/stamp.mjs
const url = n => new URL(`../../assets/audio/${n}.mp3?v=${REV}`, import.meta.url).href;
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
    const pluck = (dt, m, g = 0.1, d = 0.6) => { const f = hz(m); T(dt, f, f, d, g * v, 'triangle', { wet: 0.25 }); T(dt, f * 2, f * 2, d * 0.4, g * 0.4 * v, 'sine'); H(dt, 0.02, g * 0.5 * v, 'highpass', 2500); };
    switch (name) {
      // story
      case 'phone': for (const d of [0, 0.6, 2.2, 2.8]) for (let i = 0; i < 9; i++) { T(d + i * 0.045, 1250, 1250, 0.09, 0.035 * v, 'triangle'); T(d + i * 0.045, 1560, 1560, 0.07, 0.025 * v); } break;
      case 'hangup': T(0, 180, 90, 0.08, 0.3 * v); H(0, 0.05, 0.2 * v, 'bandpass', 1800); B(0.02, 96, 0.03, 0.4); break;
      case 'uke': [67, 60, 64, 69].forEach((m, i) => pluck(i * 0.03, m, 0.09, 0.9)); [67, 60, 64, 69].forEach((m, i) => pluck(0.3 + i * 0.025, m + 2, 0.07, 0.9)); break;
      case 'harp': [[62, 0, 0.5], [66, 0.5, 0.4], [69, 0.9, 1.1], [67, 2.1, 0.5], [66, 2.6, 1.4]].forEach(([m, d, l]) => { T(d, hz(m), hz(m) * 1.003, l, 0.05 * v, 'square', { lp: 1800, a: 0.06, wet: 0.4 }); T(d, hz(m) * 2, hz(m) * 2, l, 0.015 * v, 'sawtooth', { lp: 2500, a: 0.06 }); }); break;
      case 'bell': for (const d of [0, 1.6]) { B(d, 57, 0.16, 3.5); T(d, hz(45), hz(45), 3, 0.12 * v, 'sine', { wet: 0.7 }); } break;
      case 'gust': H(0, 1.8, 0.3 * v, 'bandpass', 300, 1400, { a: 0.5, q: 2, wet: 0.5 }); H(0.6, 1.6, 0.2 * v, 'bandpass', 1200, 250, { a: 0.3, q: 3, wet: 0.5 }); break;
      case 'alarm': for (let i = 0; i < 3; i++) { T(i * 1.1, 420, 760, 0.6, 0.06 * v, 'sawtooth', { lp: 1600, a: 0.15, wet: 0.6 }); T(i * 1.1 + 0.6, 760, 420, 0.5, 0.05 * v, 'sawtooth', { lp: 1600, wet: 0.6 }); } break;
      case 'crash': T(0, 110, 32, 0.9, 0.7 * v); H(0, 1.2, 0.5 * v, 'lowpass', 3000, 100, { wet: 0.5 }); [220, 347, 563, 811].forEach((f, i) => T(i * 0.04, f, f * 0.98, 1 - i * 0.15, 0.08 * v, 'triangle', { wet: 0.5 })); for (let i = 0; i < 8; i++) H(0.2 + i * 0.09, 0.06, 0.15 * v, 'bandpass', 900 + i * 300); break;
      case 'burner': H(0, 2, 0.35 * v, 'lowpass', 500, 900, { a: 0.15 }); H(0, 2, 0.12 * v, 'bandpass', 2500, 3000, { a: 0.2 }); break;
      case 'plane': T(0, 70, 110, 1.6, 0.12 * v, 'sawtooth', { lp: 500, a: 0.8, wet: 0.3 }); T(1.8, 110, 65, 1.8, 0.12 * v, 'sawtooth', { lp: 450, a: 0.05 }); H(0, 3, 0.1 * v, 'bandpass', 400, 900, { a: 1.2 }); break;
      case 'snap': H(0, 0.04, 0.5 * v, 'highpass', 1500); T(0, 900, 200, 0.06, 0.2 * v); for (let i = 0; i < 14; i++) H(0.1 + i * (0.07 + i * 0.012), 0.03, 0.18 * v * (1 - i / 15), 'bandpass', 1200); break;
      case 'strike': T(0, 80, 26, 2.2, 0.8 * v, 'sine', { wet: 0.5 }); H(0, 0.3, 0.5 * v, 'highpass', 900, 300, { wet: 0.6 }); H(0.02, 3.2, 0.7 * v, 'lowpass', 1800, 60, { wet: 0.7 }); H(1.4, 2.2, 0.18 * v, 'bandpass', 2400, 500, { a: 0.8, q: 1.5, wet: 0.6 }); break; // the blast first, the sound of its coming after
      case 'rumble': H(0, 2.5, 0.4 * v, 'lowpass', 300, 50, { a: 0.4, wet: 0.6 }); break;
      case 'door': T(0, 120, 55, 0.25, 0.4 * v); H(0, 0.15, 0.25 * v, 'lowpass', 900, 200, { wet: 0.3 }); break;
      // steps
      case 'step_wood': T(0, 130 * r, 80, 0.07, 0.12 * v, 'sine', { wet: 0.05 }); H(0, 0.05, 0.07 * v, 'bandpass', 700 * r, 400, { wet: 0.05 }); break;
      case 'step_stone': H(0, 0.05, 0.08 * v, 'bandpass', 1400 * r, 700, { wet: 0.1 }); T(0, 100, 70, 0.04, 0.06 * v, 'sine', { wet: 0 }); break;
      case 'step_dirt': H(0, 0.09, 0.08 * v, 'lowpass', 900 * r, 300, { wet: 0 }); break;
      case 'step_grass': H(0, 0.12, 0.05 * v, 'bandpass', 2600 * r, 1500, { a: 0.02, wet: 0 }); break;
      case 'step_metal': T(0, 210 * r, 200 * r, 0.12, 0.05 * v, 'triangle'); H(0, 0.05, 0.08 * v, 'bandpass', 2000 * r); break;
      case 'step_sand': H(0, 0.14, 0.06 * v, 'bandpass', 1800 * r, 900, { a: 0.03, wet: 0 }); break;
      // play
      case 'pickup': H(0, 0.08, 0.08 * v, 'bandpass', 1500, 2500); pluck(0.02, 69 + step(r), 0.08, 0.5); pluck(0.09, 76 + step(r), 0.06, 0.7); break;
      case 'place': case 'paper': H(0, 0.16, 0.09 * v, 'bandpass', 3200, 1800, { a: 0.03 }); H(0.1, 0.1, 0.06 * v, 'bandpass', 2400, 1600); break;
      case 'thread': T(0, 220 * r, 330 * r, 0.18, 0.07 * v, 'triangle', { wet: 0.3 }); H(0, 0.12, 0.05 * v, 'bandpass', 3000, 5000, { q: 4 }); break;
      case 'cut': H(0, 0.05, 0.3 * v, 'highpass', 3000); T(0, 600, 120, 0.3, 0.12 * v, 'triangle', { wet: 0.5 }); B(0.1, 86, 0.04, 1.6); break;
      case 'wrong': T(0, 233, 220, 0.35, 0.08 * v, 'sawtooth', { lp: 900 }); T(0, 247, 233, 0.35, 0.08 * v, 'sawtooth', { lp: 900 }); T(0, 90, 60, 0.3, 0.2 * v); break;
      case 'right': [62, 69, 74, 77].forEach((m, i) => pluck(i * 0.06, m + 12, 0.07, 1)); B(0.2, 86, 0.03, 1.4); break;
      case 'suspect_in': T(0, 160, 480, 0.5, 0.05 * v, 'sine', { a: 0.15, wet: 0.6 }); H(0, 0.5, 0.06 * v, 'bandpass', 600, 3200, { a: 0.2, q: 4, wet: 0.5 }); T(0, 1975, 1975, 0.6, 0.012 * v, 'sine', { a: 0.2, wet: 0.8 }); break;
      case 'suspect_out': T(0, 420, 160, 0.35, 0.035 * v, 'sine', { wet: 0.5 }); H(0, 0.3, 0.04 * v, 'bandpass', 2500, 600, { q: 3 }); break;
      case 'reveal': B(0, 81, 0.05, 1.2); B(0.08, 82, 0.03, 1.2); break;
      case 'spotted': [73, 74].forEach(m => T(0, hz(m), hz(m), 0.6, 0.05 * v, 'sawtooth', { lp: 2500, a: 0.03, wet: 0.4 })); T(0, 110, 80, 0.3, 0.25 * v); break;
      case 'warn': T(0, 300, 520, 0.4, 0.05 * v, 'triangle', { a: 0.1 }); H(0, 0.5, 0.08 * v, 'lowpass', 400, 900, { a: 0.2 }); break;
      case 'hit': T(0, 160 * r, 45, 0.22, 0.55 * v); H(0, 0.12, 0.35 * v, 'lowpass', 2500, 300); break;
      case 'thud': T(0, 100 * r, 35, 0.5, 0.6 * v); H(0, 0.6, 0.4 * v, 'lowpass', 1400, 100, { wet: 0.4 }); for (let i = 0; i < 6; i++) H(0.1 + i * 0.07 + Math.random() * 0.05, 0.05, 0.12 * v, 'bandpass', 600 + Math.random() * 1500); break;
      case 'throw': case 'whoosh': H(0, 0.22, 0.16 * v, 'bandpass', 500 * r, 2200 * r, { a: 0.06, q: 1.5 }); break;
      case 'jump': H(0, 0.25, 0.14 * v, 'bandpass', 400, 1500, { a: 0.05 }); break;
      case 'splat': H(0, 0.25, 0.4 * v, 'lowpass', 2500, 200); T(0, 300, 70, 0.15, 0.4 * v); T(0.08, 200, 500, 0.08, 0.12 * v); T(0.16, 260, 600, 0.06, 0.08 * v); break;
      case 'splash': H(0, 0.8, 0.35 * v, 'bandpass', 1800, 500, { wet: 0.3 }); T(0, 200, 500, 0.1, 0.15 * v); for (let i = 0; i < 6; i++) T(0.1 + i * 0.07, 600 + i * 170, 1200 + i * 100, 0.05, 0.04 * v); break;
      case 'switch': [310, 467].forEach(f => T(0, f, f, 0.25, 0.06 * v, 'triangle')); T(0, 120, 70, 0.1, 0.3 * v); H(0, 0.2, 0.12 * v, 'bandpass', 2500, 1500, { q: 3 }); break;
      case 'zap': T(0, 1800 * r, 200, 0.15, 0.07 * v, 'sawtooth', { lp: 4000 }); H(0, 0.12, 0.12 * v, 'highpass', 3000); break;
      case 'light': T(0, 100, 100, 0.4, 0.06 * v, 'sawtooth', { lp: 600 }); [76, 83, 88].forEach((m, i) => B(i * 0.05, m, 0.05, 1)); break;
      case 'pin': T(0, 900, 500, 0.04, 0.15 * v, 'triangle'); H(0, 0.03, 0.15 * v, 'highpass', 2500); pluck(0.02, 72 + step(r), 0.05, 0.4); break;
      case 'typewriter': for (let i = 0; i < 5; i++) { H(i * 0.08 + (i % 2) * 0.02, 0.025, 0.14 * v, 'bandpass', 2200 + i * 150, 2000, { q: 2 }); T(i * 0.08, 200, 120, 0.03, 0.1 * v); } break;
      case 'tick': T(0, 1200, 1100, 0.03, 0.05 * v, 'square', { lp: 3000 }); break;
      case 'coin': [2900, 4100].forEach(f => { T(0, f, f, 0.3, 0.05 * v, 'sine', { wet: 0.5 }); T(0.18, f, f, 0.2, 0.03 * v); T(0.3, f, f, 0.15, 0.02 * v); }); break;
      case 'cheer': for (let i = 0; i < 40; i++) H(i * 0.05 + Math.random() * 0.05, 0.04, 0.1 * v * (1 - i / 50), 'bandpass', 1200 + Math.random() * 1500, 1500, { wet: 0.4 }); break;
      case 'fail': [62, 61, 57].forEach((m, i) => T(i * 0.18, hz(m), hz(m) * 0.98, 0.6, 0.08 * v, 'triangle', { wet: 0.4 })); T(0, 90, 40, 0.6, 0.3 * v); break;
      case 'success': [62, 66, 69, 74].forEach((m, i) => pluck(i * 0.08, m + 12, 0.07, 1.2)); B(0.3, 86, 0.04, 1.8); break;
      case 'done': pluck(0, 74, 0.07, 0.8); pluck(0.1, 81, 0.07, 1.1); break;
      case 'heartbeat': T(0, 70, 45, 0.12, 0.35 * v, 'sine', { wet: 0 }); T(0.2, 65, 40, 0.14, 0.28 * v, 'sine', { wet: 0 }); break;
      case 'wave': case 'aid': [69, 76, 81].forEach((m, i) => B(i * 0.08, m, 0.05, 1.2)); break;
      case 'strum': [0, 4, 7, 12].forEach((k, i) => pluck(i * 0.015, r + k, 0.05, 0.5)); break;
      case 'beat': T(0, 140, 60, 0.1, 0.25 * v, 'sine', { wet: 0 }); H(0, 0.05, 0.12 * v, 'bandpass', 2000 + r * 600); pluck(0, [72, 76, 79][r] || 72, 0.06, 0.4); break;
      case 'miss': T(0, 150, 110, 0.1, 0.06 * v, 'triangle'); break;
      case 'nope': T(0, 170, 140, 0.09, 0.05 * v, 'triangle'); break;
      case 'ui_move': T(0, 500, 520, 0.03, 0.03 * v, 'triangle'); break;
      case 'ui_ok': H(0, 0.03, 0.12 * v, 'bandpass', 2400, 2000, { q: 2 }); T(0, 240, 160, 0.05, 0.12 * v); break;
      case 'ui_back': T(0, 300, 220, 0.06, 0.08 * v, 'triangle'); break;
      case 'ghost': [57, 64, 70].forEach((m, i) => T(i * 0.1, hz(m), hz(m + 1), 1.4, 0.04 * v, 'sine', { a: 0.3, wet: 0.9 })); break;
      // ambience
      case 'bird': for (let i = 0; i < 3; i++) T(i * 0.13, 2800 * r, 3600 * r, 0.08, 0.015 * v, 'sine', { wet: 0.5 }); break;
      case 'gull': T(0, 1500 * r, 1000 * r, 0.35, 0.015 * v, 'triangle', { wet: 0.6 }); T(0.4, 1400 * r, 950 * r, 0.3, 0.012 * v, 'triangle', { wet: 0.6 }); break;
      case 'clink': B(0, 94 + Math.floor(r * 5), 0.012, 0.3); break;
      case 'clack': T(0, 90, 60, 0.08, 0.14 * v); T(0.14, 90, 60, 0.08, 0.12 * v); H(0, 0.04, 0.06 * v, 'bandpass', 1500); break;
      case 'drip': T(0, 900 * r, 1600 * r, 0.06, 0.03 * v, 'sine', { wet: 0.9 }); break;
      case 'crackle': H(0, 0.02, 0.08 * v, 'highpass', 2000 * r); break;
      case 'murmur': H(0, 0.8, 0.04 * v, 'bandpass', 400 * r, 600 * r, { a: 0.3, q: 3, wet: 0.5 }); break;
      case 'clock': T(0, 1800, 1700, 0.02, 0.02 * v, 'square', { lp: 3000, wet: 0.4 }); break;
      case 'creak': T(0, 180 * r, 240 * r, 0.4, 0.012 * v, 'sawtooth', { lp: 900, a: 0.15 }); break;
      case 'far': H(0, 2, 0.12 * v, 'lowpass', 200, 50, { a: 0.2, wet: 0.8 }); break;
      case 'buzz': T(0, 100, 100, 0.3, 0.015 * v, 'square', { lp: 1200 }); H(0, 0.05, 0.04 * v, 'highpass', 4000); break;
      case 'reel': for (let i = 0; i < 12; i++) H(i / 24, 0.015, 0.03 * v, 'bandpass', 1800); break;
    }
  }
}

const AMB = { // wind, wind colour, hum, hum pitch, rain, incidental, gap
  roof: [0.07, 450, 0, 50, 0, 'bird', 6], london: [0.06, 350, 0, 50, 0.05, 'far', 11], visitation: [0.03, 300, 0, 50, 0, 'clock', 1],
  riviera: [0.1, 650, 0, 50, 0, 'gull', 7], zurich: [0.04, 350, 0, 50, 0, 'drip', 4], tunnels: [0.04, 220, 0.015, 50, 0, 'drip', 2.2],
  ride: [0.12, 400, 0.03, 45, 0, 'clack', 0.55], sky: [0.12, 500, 0, 50, 0, 'creak', 5], berlin: [0.06, 380, 0, 50, 0, 'far', 9],
  grid: [0.02, 300, 0.03, 50, 0, 'buzz', 2.5], heath: [0.08, 550, 0, 50, 0, 'bird', 3.5], theatre: [0.02, 250, 0.01, 60, 0, 'reel', 0.5],
};

function graph(c, out) {
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(out);
  const g = v => { const n = c.createGain(); n.gain.value = v; return n; };
  const music = g(0.5), duck = g(1), sfx = g(0.8), voice = g(1), amb = g(1);
  music.connect(duck).connect(comp); sfx.connect(comp); amb.connect(sfx); voice.connect(out);
  return { music, duck, sfx, voice, amb, syn: new Synth(c, sfx) };
}
const decode = (c, b) => new Promise((res, rej) => { const p = c.decodeAudioData(b, res, rej); p?.then?.(res, rej); });
const bytes = {};
const fetchTrack = n => (bytes[n] ||= fetch(url(n)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).catch(e => { delete bytes[n]; throw e; }));
function loop(c, b, n, dest) { const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; s.loopStart = 0.5; s.loopEnd = Math.min(b.duration, 0.5 + TRACKS[n]); s.connect(g).connect(dest); return { n, s, g }; }

export function createAudio({ muted = false, onReady } = {}) {
  let c = null, G = null, cur = null, want = null, amb = null, bed = null, incT = 2, ambT = -1, k = 0, beatT = 0, song = null, ducked = false;
  const vol = { voice: 1, music: 0.7, sfx: 0.8 }, bufs = {}, last = {};
  const load = n => (bufs[n] ||= fetchTrack(n).then(b => decode(c, b.slice(0))).catch(() => { delete bufs[n]; return null; }));
  const apply = () => { if (!c) return; const t = c.currentTime; G.music.gain.setTargetAtTime(vol.music * 0.7, t, 0.05); G.sfx.gain.setTargetAtTime(vol.sfx, t, 0.05); G.voice.gain.setTargetAtTime(vol.voice * 1.1, t, 0.03); };
  const session = audioSession({ muted, gain: 0.9, connect(ctx, out) {
    c = ctx; G = graph(c, out);
    const noise = (type, f) => { const s = c.createBufferSource(); s.buffer = G.syn.noise; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(G.amb); s.start(0, Math.random()); return { fl, g }; };
    const hum = c.createOscillator(); hum.type = 'sawtooth'; const hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 200; const hg = c.createGain(); hg.gain.value = 0; hum.connect(hf).connect(hg).connect(G.amb); hum.start();
    bed = { wind: noise('lowpass', 500), rain: noise('highpass', 2200), hum, hg };
    apply(); if (want) A.music(want); onReady?.();
  } });
  const fadeOut = (o, s = 0.6) => { if (!o) return; o.g.gain.setTargetAtTime(0, c.currentTime, s); o.s.stop(c.currentTime + s * 5); };
  const A = {
    get ctx() { return c; },
    get out() { return G; },
    tracks: Object.keys(TRACKS),
    unlock() { if (c && c.state !== 'running') c.resume?.().catch?.(() => {}); },
    mute(m) { session.mute(m); },
    volume(bus, v) { vol[bus] = v; apply(); },
    async music(n, { fade = 0.8 } = {}) {
      if (n && !TRACKS[n]) n = 'title';
      want = n || null; if (!c || cur?.n === want) return;
      fadeOut(cur); cur = null; if (!want) return;
      const b = await load(n); if (!b || want !== n || cur) return;
      for (const q in bufs) if (q !== n && Object.keys(bufs).length > 5) delete bufs[q];
      cur = loop(c, b, n, G.music); cur.g.gain.value = 0; cur.g.gain.setTargetAtTime(song ? 0 : 1, c.currentTime, fade); cur.s.start(0, 0.5);
    },
    preload(n) { if (c && TRACKS[n]) load(n); },
    intensity(v) { k = v; },
    ambience(set) { amb = set; },
    sfx(name, { vol: v = 1, rate = 1 } = {}) {
      if (!G) return; const t = c.currentTime; if (t - (last[name] ?? -1) < 0.04) return; last[name] = t;
      try { G.syn.play(name, t, v, rate); } catch { /* a sound must never stop play */ }
    },
    // Accompaniment for a song. `offset` is where in the song the caller already is.
    song(name) {
      const n = 'song_' + name, S = SONGS[name] || SONGS.banana; let o = null, t0 = 0, live = false;
      if (c && TRACKS[n]) load(n);
      return { bpm: S.bpm, beats: S.beats,
        async start(at = () => 0) { live = true; song = this; if (!c) return; if (cur) cur.g.gain.setTargetAtTime(0, c.currentTime, 0.3); const b = TRACKS[n] && await load(n); if (!b || !live) return; o = loop(c, b, n, G.music); const off = ((at() % TRACKS[n]) + TRACKS[n]) % TRACKS[n]; o.g.gain.value = 0; o.g.gain.setTargetAtTime(1.2, c.currentTime, 0.1); t0 = c.currentTime - at(); o.s.start(0, 0.5 + off); },
        stop() { live = false; fadeOut(o, 0.4); o = null; if (song === this) { song = null; if (cur) cur.g.gain.setTargetAtTime(1, c.currentTime, 1); } },
        time: () => (c ? c.currentTime - t0 : 0) };
    },
    duck(on) { if (!c || on === ducked) return; ducked = on; G.duck.gain.setTargetAtTime(on ? (song ? 0.75 : 0.42) : 1, c.currentTime, on ? 0.15 : 0.6); G.amb.gain.setTargetAtTime(on ? 0.6 : 1, c.currentTime, 0.3); },
    suspend() { A.ambience(null); A.update(0); },
    resume() {},
    // Called every frame: keeps the ambience and the pulse of danger alive.
    update(dt, inside = false) {
      if (!c) return; const t = c.currentTime, a = AMB[amb], set = (p, v) => p.setTargetAtTime(v, t, 0.4);
      if (t - ambT > 0.1) {
        ambT = t; const [w, f, h, hf, rain] = a || [0, 400, 0, 50, 0], m = inside ? 0.35 : 1, sw = amb === 'riviera' ? 0.6 + 0.4 * Math.sin(t * 0.7) : 0.8 + 0.2 * Math.sin(t * 0.4);
        set(bed.wind.g.gain, w * sw * m); set(bed.wind.fl.frequency, f * (0.85 + 0.25 * Math.sin(t * 0.23))); set(bed.rain.g.gain, rain * m); set(bed.hg.gain, h); set(bed.hum.frequency, hf);
      }
      if (!a) return;
      if ((incT -= dt) <= 0) { const gap = a[6]; incT = gap <= 1 ? gap : gap * (0.5 + Math.random()); if (!(inside && gap > 1)) A.sfx(a[5], { vol: 0.5 + Math.random() * 0.5, rate: 0.8 + Math.random() * 0.4 }); }
      if (k > 0.3 && (beatT -= dt) <= 0) { beatT = 1.1 - k * 0.6; A.sfx('heartbeat', { vol: k }); }
    },
    // Offline mix for capture: cues [{t, music, vol}|{t, sfx, vol, rate}|{t, buffer, vol}].
    async render(cues, seconds, rate = 48000) {
      const oc = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), g = graph(oc, oc.destination); g.music.gain.value = 0.5;
      let prev = null;
      for (const q of [...cues].sort((a, b) => a.t - b.t)) {
        if (q.t >= seconds) continue;
        if (q.sfx) g.syn.play(q.sfx, q.t, q.vol ?? 1, q.rate ?? 1);
        else if (q.buffer) { const s = oc.createBufferSource(), v = oc.createGain(); s.buffer = q.buffer; v.gain.value = q.vol ?? 1; s.connect(v).connect(g.voice); s.start(q.t); }
        else if (q.music && TRACKS[q.music]) { if (prev) prev.g.gain.setTargetAtTime(0, q.t, 0.3); const o = prev = loop(oc, await decode(oc, (await fetchTrack(q.music)).slice(0)), q.music, g.music); o.g.gain.value = q.vol ?? 1; o.s.start(q.t, 0.5); }
      }
      return oc.startRendering();
    },
  };
  return A;
}
