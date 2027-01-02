// Synthesized effects. Works on a live or an offline context.
const hz = m => 440 * 2 ** ((m - 69) / 12);
const SCALE = [0, 2, 3, 5, 7, 9, 10, 12, 14, 15, 17, 19]; // D dorian, the key of the score

export class Synth {
  constructor(c, out) {
    this.c = c; this.out = out;
    let s = 11; const rnd = () => { s = (s * 16807) % 2147483647; return s / 1073741823 - 1; };
    const n = c.sampleRate * 2; this.noise = c.createBuffer(1, n, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = rnd();
    this.verb = c.createConvolver(); const len = Math.floor(c.sampleRate * 2.6), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { lp += (rnd() - lp) * 0.35; a[i] = lp * (1 - i / len) ** 3; } }
    this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.5; this.verb.connect(vg).connect(out);
    this.dest = out;
  }
  env(t, a, dur, g, wet = 0.2) {
    const e = this.c.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(Math.max(0.0002, g), t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    e.connect(this.dest);
    if (wet) { const w = this.c.createGain(); w.gain.value = wet; e.connect(w).connect(this.verb); }
    return e;
  }
  tone(t, f0, f1, dur, g = 0.2, type = 'sine', o = {}) {
    const s = this.c.createOscillator(); s.type = type; s.frequency.setValueAtTime(f0, t); if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + (o.glide || dur));
    let node = s;
    if (o.lp) { const f = this.c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; s.connect(f); node = f; }
    const a = o.a || 0.004; node.connect(this.env(t, a, dur, g, o.wet ?? 0.2)); s.start(t); s.stop(t + a + dur + 0.05);
  }
  hiss(t, dur, g = 0.2, type = 'bandpass', f0 = 1000, f1 = f0, o = {}) {
    const s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = this.c.createBiquadFilter(); f.type = type; f.Q.value = o.q || 1; f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const a = o.a || 0.005; s.connect(f).connect(this.env(t, a, dur, g, o.wet ?? 0.2)); s.start(t, Math.random() * 1.5); s.stop(t + a + dur + 0.05);
  }
  bell(t, m, g = 0.1, dur = 1.2) { const f = hz(m); this.tone(t, f, f, dur, g, 'sine', { wet: 0.5 }); this.tone(t, f * 2.76, f * 2.76, dur * 0.35, g * 0.3, 'sine', { wet: 0.5 }); this.tone(t, f * 2, f * 2, dur * 0.6, g * 0.25, 'triangle', { wet: 0.5 }); }
  pluck(t, m, g = 0.1, dur = 0.5) { const f = hz(m); this.tone(t, f, f, dur, g, 'triangle', { wet: 0.35 }); this.tone(t, f * 2, f * 2, dur * 0.4, g * 0.4, 'sawtooth', { lp: 2400, wet: 0.3 }); }
  gong(t, f, g, dur = 3) { for (const [k, a, d] of [[1, 1, 1], [1.48, 0.6, 0.8], [2.03, 0.5, 0.7], [2.74, 0.35, 0.5], [3.9, 0.2, 0.35]]) this.tone(t, f * k, f * k * 0.995, dur * d, g * a, 'sine', { wet: 0.6, a: 0.01 }); this.hiss(t, 0.4, g * 0.5, 'bandpass', 1800, 600, { wet: 0.6 }); }
  brass(t, m, dur, g) { for (const d of [0.997, 1.003]) this.tone(t, hz(m) * d, hz(m) * d, dur, g, 'sawtooth', { lp: 900, a: 0.08, wet: 0.5 }); }
  knock(t, f, g) { this.tone(t, f, f * 0.7, 0.07, g, 'sine', { wet: 0.25 }); this.hiss(t, 0.03, g * 0.8, 'bandpass', f * 5, f * 4, { q: 3, wet: 0.25 }); }
  clang(t, f, g) { for (const [k, a] of [[1, 1], [1.51, 0.7], [2.37, 0.5], [3.13, 0.3]]) this.tone(t, f * k, f * k, 0.35 / k + 0.1, g * a, 'triangle', { wet: 0.35 }); }

  play(name, t = this.c.currentTime, v = 1, r = 1) {
    const T = (dt, ...a) => this.tone(t + dt, ...a), H = (dt, ...a) => this.hiss(t + dt, ...a), B = (dt, m, g = 0.08, d = 1.2) => this.bell(t + dt, m, g * v, d), P = (dt, m, g = 0.08, d = 0.5) => this.pluck(t + dt, m, g * v, d);
    switch (name) {
      case 'click': this.knock(t, 520, 0.07 * v); break;
      case 'back': this.knock(t, 380, 0.07 * v); break;
      case 'open': P(0, 62, 0.06); P(0.07, 69, 0.06); break;
      case 'deny': T(0, 150, 130, 0.09, 0.12 * v, 'triangle'); T(0.09, 140, 120, 0.1, 0.1 * v, 'triangle'); break;
      case 'select': this.knock(t, 420 * r, 0.12 * v); P(0, 74, 0.05, 0.3); break;
      case 'deselect': this.knock(t, 300, 0.07 * v); break;
      case 'aim': this.clang(t, 900, 0.04 * v); T(0, 200, 260, 0.12, 0.06 * v, 'triangle'); break;
      case 'move': H(0, 0.35, 0.07 * v, 'bandpass', 500 * r, 1300 * r, { a: 0.08, q: 1.5 }); break;
      case 'land': this.knock(t, 170 * r, 0.28 * v); T(0, 110 * r, 60, 0.12, 0.2 * v); break;
      case 'swing': H(0, 0.18, 0.14 * v, 'bandpass', 400 * r, 2200, { a: 0.06, q: 2 }); break;
      case 'hit': T(0, 150 * r, 45, 0.25, 0.55 * v); H(0, 0.12, 0.35 * v, 'lowpass', 3500, 400, { wet: 0.3 }); this.clang(t, 420 * r, 0.09 * v); break;
      case 'kill': T(0, 120, 30, 0.7, 0.7 * v, 'sine', { wet: 0.4 }); H(0, 0.7, 0.4 * v, 'lowpass', 5000, 150, { wet: 0.5 }); this.clang(t, 300, 0.12 * v); for (let i = 0; i < 7; i++) T(0.05 + i * 0.06 + Math.random() * 0.03, 1800 + Math.random() * 2500, 1500, 0.12, 0.04 * v, 'triangle', { wet: 0.4 }); break;
      case 'dice': for (let i = 0; i < 5; i++) this.knock(t + i * 0.055 + Math.random() * 0.02, 700 + Math.random() * 500, 0.07 * v); break;
      case 'turn': [62, 66, 69, 74].forEach((m, i) => B(i * 0.07, m + 12, 0.06, 1)); T(0, 300, 600, 0.5, 0.05 * v, 'sine', { a: 0.1, wet: 0.6 }); break;
      case 'claim': P(0, 62 + SCALE[Math.min(11, r | 0)], 0.05, 0.4); break;
      case 'crux': this.gong(t, 196, 0.07 * v, 2); B(0.05, 74, 0.07, 1.5); B(0.15, 81, 0.06, 1.5); break;
      case 'card': H(0, 0.12, 0.14 * v, 'bandpass', 3000, 1500, { a: 0.02, q: 1.2, wet: 0.1 }); break;
      case 'lay': H(0, 0.2, 0.1 * v, 'bandpass', 1800, 500, { a: 0.04 }); T(0.1, 220, 180, 0.4, 0.08 * v, 'sine', { wet: 0.6 }); break;
      case 'trap': T(0, 900, 120, 0.3, 0.15 * v, 'square', { lp: 2500 }); T(0.05, 100, 35, 0.6, 0.6 * v); H(0.05, 0.5, 0.3 * v, 'lowpass', 3000, 200, { wet: 0.5 }); [0, 1, 6].forEach(k => this.brass(t + 0.05, 50 + k, 0.7, 0.03 * v)); break;
      case 'spell': [0, 2, 4, 7, 9].forEach((k, i) => B(i * 0.05, 74 + SCALE[k], 0.05, 0.9)); H(0, 0.5, 0.06 * v, 'highpass', 3000, 7000, { a: 0.15, wet: 0.5 }); break;
      case 'heal': [0, 4, 7].forEach((k, i) => B(i * 0.08, 74 + SCALE[k], 0.05, 1)); break;
      case 'spawn': T(0, 120, 240, 0.4, 0.12 * v, 'sine', { a: 0.1, wet: 0.5 }); this.knock(t + 0.3, 200, 0.2 * v); break;
      case 'bloom': for (let i = 0; i < 8; i++) B(i * 0.06, 62 + SCALE[i] + 12, 0.045, 1.1); T(0, 110, 220, 0.8, 0.1 * v, 'triangle', { a: 0.3, wet: 0.6 }); H(0, 0.6, 0.06 * v, 'bandpass', 800, 3000, { a: 0.2 }); break;
      case 'read': T(0, 500, 700, 0.25, 0.06 * v, 'sine', { a: 0.05, wet: 0.5 }); T(0.15, 700, 1050, 0.3, 0.05 * v, 'sine', { wet: 0.5 }); break;
      case 'fire': H(0, 1.2, 0.4 * v, 'lowpass', 300, 2500, { a: 0.15, wet: 0.4 }); H(0.2, 1, 0.25 * v, 'lowpass', 1500, 200, { wet: 0.4 }); for (let i = 0; i < 10; i++) H(0.1 + Math.random(), 0.02, 0.2 * v, 'highpass', 2500); break;
      case 'water': H(0, 1.1, 0.3 * v, 'bandpass', 600, 1800, { a: 0.2, q: 0.8, wet: 0.5 }); for (let i = 0; i < 8; i++) T(0.1 + i * 0.09, 400 + Math.random() * 500, 1200, 0.07, 0.06 * v, 'sine', { wet: 0.5 }); break;
      case 'earth': T(0, 70, 30, 1.1, 0.6 * v, 'sine', { a: 0.1 }); H(0, 1.1, 0.5 * v, 'lowpass', 400, 80, { a: 0.1, wet: 0.4 }); break;
      case 'air': H(0, 1.3, 0.3 * v, 'bandpass', 300, 1400, { a: 0.35, q: 2, wet: 0.5 }); H(0.3, 1, 0.12 * v, 'bandpass', 1600, 700, { a: 0.3, q: 5, wet: 0.5 }); break;
      case 'fall': this.gong(t, 98, 0.16 * v, 4); [50, 53, 56].forEach(m => this.brass(t, m, 1.8, 0.04 * v)); T(0, 90, 28, 1.4, 0.6 * v); break;
      case 'myturn': B(0, 74, 0.08, 1.2); B(0.12, 81, 0.08, 1.6); break;
      case 'endturn': B(0, 69, 0.06, 0.8); B(0.1, 62, 0.06, 1); break;
      case 'begin': this.gong(t, 130.8, 0.14 * v, 4); break;
      case 'pact': [62, 69, 74].forEach((m, i) => this.brass(t + i * 0.1, m, 0.9, 0.025 * v)); break;
      case 'betray': [62, 61, 56].forEach((m, i) => this.brass(t + i * 0.12, m, 0.8, 0.035 * v)); H(0, 0.3, 0.2 * v, 'highpass', 3000, 1000); break;
      case 'undo': T(0, 500, 300, 0.12, 0.07 * v, 'triangle'); break;
      case 'tick': T(0, 1200 * r, 1200 * r, 0.03, 0.04 * v, 'triangle', { wet: 0 }); break;
      case 'good': [74, 78, 81, 86].forEach((m, i) => B(i * 0.08, m, 0.07, 1.2)); break;
      case 'bad': [69, 65, 62].forEach((m, i) => P(i * 0.14, m, 0.08, 0.6)); break;
      case 'stone': this.knock(t, 600 * r, 0.2 * v); break;
      case 'step': H(0, 0.06, 0.07 * v, 'lowpass', 700 * r, 250, { wet: 0.15 }); break;
      case 'view': H(0, 0.6, 0.08 * v, 'bandpass', 300, 1200, { a: 0.2 }); break;
      case 'spot': B(0, 86, 0.06, 0.6); B(0.08, 87, 0.05, 0.6); break;
      case 'shot': T(0, 2400, 200, 0.35, 0.25 * v, 'sawtooth', { lp: 4000, wet: 0.5 }); H(0, 0.4, 0.5 * v, 'highpass', 1500, 400, { wet: 0.6 }); T(0, 100, 40, 0.4, 0.6 * v); break;
      case 'boom': T(0, 90 * r, 26, 1.8, 0.8 * v, 'sine', { wet: 0.5 }); H(0, 2.2, 0.6 * v, 'lowpass', 2400, 70, { wet: 0.6 }); break;
      case 'glass': for (let i = 0; i < 14; i++) T(Math.random() * 0.6, 2500 + Math.random() * 4000, 2400, 0.25, 0.05 * v, 'triangle', { wet: 0.5 }); H(0, 0.8, 0.3 * v, 'highpass', 3000, 2000, { wet: 0.5 }); break;
      case 'crackle': H(0, 0.02 + Math.random() * 0.03, 0.08 * v, 'bandpass', 1500 + Math.random() * 3000, 1500, { q: 2, wet: 0.1 }); break;
      case 'cheer': for (let i = 0; i < 6; i++) H(i * 0.05, 1.4, 0.05 * v, 'bandpass', 500 + i * 230, 600 + i * 200, { a: 0.3, q: 3, wet: 0.6 }); break;
      case 'gasp': for (let i = 0; i < 5; i++) H(0, 0.7, 0.05 * v, 'bandpass', 700 + i * 180, 500 + i * 150, { a: 0.12, q: 4, wet: 0.6 }); break;
      case 'emote': P(0, 69, 0.06); P(0.1, 74, 0.06); break;
    }
  }
}
