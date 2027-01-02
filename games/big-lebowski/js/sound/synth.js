// Synthesised effects. `new Synth(ctx, out).play(name, time, volume, rate)` works on live and offline contexts alike.
const hz = m => 440 * 2 ** ((m - 69) / 12);
// Stand-ins while a recording is missing: [name, volume, rate].
const ALIAS = { pin: ['pins', 0.5, 1.2], keys: ['ice', 0.8, 1.2], cash: ['paper', 1, 1.3], whack: ['punch', 1, 1.2], bonk: ['boing', 1, 1.6], splat: ['splash', 0.8, 1.4], gurgle: ['bubbles', 1, 0.7],
  cough: ['gasp', 1, 0.7], sneeze: ['gasp', 1.2, 1.3], scream: ['squeal', 1, 0.5], boo: ['groan', 1, 0.8], ooh: ['cheer', 0.7, 1.1], tape: ['lock', 0.7, 1], skid: ['brake', 1, 0.9],
  fireworks: ['boom', 0.4, 1.6], chopper: ['engine', 0.8, 0.6], lighter: ['match', 0.8, 1.4], fizz: ['sizzle', 0.7, 1.2], crinkle: ['paper', 1, 1.5], rip: ['paper', 1.6, 0.7],
  gunshot: ['shot', 0.8, 1], munch: ['crunch', 0.3, 2], yawn: ['gasp', 0.8, 0.6] };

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
  keys(t, m, g = 0.1, dur = 2) { const f = hz(m + (this.key || 0)); [[1, 1, 1], [2, 0.4, 0.6], [3, 0.18, 0.4], [4, 0.08, 0.25]].forEach(([h, a, d]) => this.tone(t, f * h, f * h, dur * d, g * a, 'sine', { wet: 0.45 })); }
  knock(t, v) { this.tone(t, 150, 90, 0.09, 0.5 * v, 'sine', { wet: 0.25 }); this.hiss(t, 0.05, 0.35 * v, 'bandpass', 700, 400, { q: 2 }); }
  chirp(t, v, base = 3200) { const n = 2 + Math.floor(this.r() * 4); for (let i = 0; i < n; i++) { const f = base * (0.8 + this.r() * 0.5); this.tone(t + i * 0.11, f, f * (this.r() > 0.5 ? 1.3 : 0.75), 0.07, 0.025 * v, 'sine', { a: 0.01, wet: 0.5 }); } }

  play(name, t = this.c.currentTime, v = 1, r = 1) {
    const smp = this.samples[name];
    if (smp) {
      let i = Math.floor(this.r() * smp.takes.length); if (i === smp.last && smp.takes.length > 1) i = (i + 1) % smp.takes.length; smp.last = i;
      const [at, len] = smp.takes[i], s = this.c.createBufferSource(), g = this.c.createGain(), w = this.c.createGain();
      s.buffer = smp.b; s.playbackRate.value = r; g.gain.value = v; w.gain.value = 0.25 * (this.wet ?? 1);
      s.connect(g).connect(this.out); g.connect(w).connect(this.verb); s.start(t, at, len); return;
    }
    const al = ALIAS[name]; if (al) return this.play(al[0], t, v * al[1], r * al[2]);
    const O = (dt, ...a) => this.tone(t + dt, ...a), N = (dt, ...a) => this.hiss(t + dt, ...a), R = () => this.r();
    switch (name) {
      case 'ui': O(0, 660, 640, 0.07, 0.06 * v, 'sine', { wet: 0.05 }); O(0, 1320, 1300, 0.02, 0.02 * v, 'sine', { wet: 0 }); break;
      case 'back': O(0, 494, 440, 0.08, 0.06 * v, 'sine', { wet: 0.05 }); break;
      case 'whistle': O(0, 1800, 2800, 0.18, 0.06 * v, 'sine', { a: 0.03 }); O(0.25, 2000, 2900, 0.3, 0.06 * v, 'sine', { a: 0.03 }); break;
      case 'scratch': N(0, 0.12, 0.3 * v, 'bandpass', 600, 3000, { q: 4 }); N(0.13, 0.15, 0.3 * v, 'bandpass', 3000, 500, { q: 4 }); break;
      case 'chime': this.bell(t, 84, 0.1 * v, 2); break;
      case 'burstfire': for (let i = 0; i < 6; i++) this.play('shot', t + i * 0.09, v * 0.5); break;
      case 'dun': [[0, 0.3], [0.4, 0.3], [0.8, 2]].forEach(([d, l], i) => [43, 50, 55, 58].forEach(m => O(d, hz(m - (i === 2 ? 1 : 0)), hz(m - (i === 2 ? 1 : 0)), l, 0.07 * v, 'sawtooth', { lp: 1200, a: 0.02, wet: 0.6 }))); break;
      case 'tada': [[0, 67, 0.15], [0.18, 72, 1.2], [0.18, 76, 1.2], [0.18, 79, 1.2]].forEach(([d, m, l]) => O(d, hz(m), hz(m), l, 0.06 * v, 'sawtooth', { lp: 2500, a: 0.02, wet: 0.4 })); break;
      case 'page': case 'paper': N(0, 0.16, 0.09 * v, 'bandpass', 3200 * r, 1800, { a: 0.03, wet: 0.05 }); N(0.08, 0.1, 0.05 * v, 'highpass', 4000); break;
      case 'pen': for (let i = 0; i < 4; i++) N(i * 0.06, 0.05, 0.06 * v, 'bandpass', 3500 + R() * 1500, 2500, { q: 3, wet: 0 }); break;
      case 'step': N(0, 0.07, 0.09 * v, 'lowpass', 600 * r, 200, { wet: 0.08 }); O(0, 90 * r, 60, 0.05, 0.06 * v, 'sine', { wet: 0 }); break;
      case 'stepOut': N(0, 0.12, 0.06 * v, 'bandpass', 1400 * r, 700, { a: 0.02, wet: 0.03 }); N(0, 0.06, 0.06 * v, 'lowpass', 300, 150, { wet: 0 }); break;
      case 'stepWet': N(0, 0.25, 0.1 * v, 'bandpass', 900 * r, 400, { a: 0.03 }); break;
      case 'use': this.keys(t, 74, 0.05 * v, 0.8); break;
      case 'lore': this.keys(t, 79, 0.05 * v, 1.4); this.keys(t + 0.1, 83, 0.04 * v, 1.6); break;
      case 'take': N(0, 0.12, 0.12 * v, 'bandpass', 1200 * r, 600, { a: 0.02 }); O(0.02, 300, 220, 0.08, 0.06 * v); break;
      case 'nothing': O(0, 180, 160, 0.06, 0.03 * v, 'sine', { wet: 0 }); break;
      case 'goal': this.keys(t, 67, 0.06 * v, 1.6); this.keys(t + 0.14, 74, 0.05 * v, 2); break;
      case 'good': this.keys(t, 71, 0.06 * v, 1.2); this.keys(t + 0.09, 79, 0.06 * v, 1.4); break;
      case 'mid': this.keys(t, 64, 0.05 * v, 1.2); break;
      case 'bad': O(0, 130, 110, 0.5, 0.12 * v, 'triangle', { lp: 500 }); O(0, 138, 116, 0.5, 0.08 * v, 'triangle', { lp: 500 }); break;
      case 'hit': this.keys(t, 67 + [0, 2, 4, 7, 9, 12, 9, 7][Math.abs(Math.round(r)) % 8], 0.07 * v, 0.8); break;
      case 'perfect': this.play('hit', t, v, r); this.bell(t + 0.04, 91 + (this.key || 0), 0.035 * v, 0.9); this.keys(t + 0.08, 86, 0.04 * v, 0.8); break;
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
            case 'notice': O(0, 330, 392, 0.25, 0.07 * v, 'triangle'); break;
      case 'spotted': [52, 58, 64].forEach(m => O(0, hz(m), hz(m), 0.8, 0.1 * v, 'sawtooth', { lp: 1500, wet: 0.5 })); O(0, 90, 40, 0.5, 0.5 * v); break;
      case 'lost': O(0, 392, 294, 0.4, 0.05 * v, 'triangle'); break;
      case 'lure': N(0, 0.2, 0.08 * v, 'bandpass', 600, 1500, { a: 0.08 }); this.play('clank', t + 0.4, 0.6 * v, 1.4); break;
      case 'deny': O(0, 150, 130, 0.1, 0.08 * v, 'triangle'); break;
      case 'warn': for (let i = 0; i < 2; i++) O(i * 0.16, 330, 392, 0.12, 0.1 * v, 'triangle', { a: 0.01 }); break;
      case 'clear': this.keys(t, 62, 0.05 * v); this.keys(t + 0.12, 69, 0.05 * v); break;
      case 'aid': [67, 71, 74].forEach((m, i) => this.bell(t + i * 0.1, m + (this.key || 0), 0.07 * v, 1.5)); break;
      case 'done': [55, 59, 62, 66, 69].forEach((m, i) => { this.keys(t + i * 0.16, m + 12, 0.07 * v, 3); O(i * 0.1, hz(m), hz(m), 2.5, 0.025 * v, 'sawtooth', { lp: 900, a: 0.6, wet: 0.7 }); }); break;
      case 'fail': [62, 61, 60, 59].forEach((m, i) => O(i * 0.28, hz(m - 12), hz(m - 12) * (i === 3 ? 0.94 : 0.99), i === 3 ? 0.9 : 0.25, 0.09 * v, 'sawtooth', { lp: 800, a: 0.03 })); break;
      case 'find': this.keys(t, 79, 0.05 * v, 1.2); this.keys(t + 0.1, 83, 0.04 * v, 1.4); break;
      case 'jab': O(0, 200, 120, 0.15, 0.1 * v, 'triangle'); break;
      case 'whoosh': N(0, 0.25, 0.15 * v, 'bandpass', 500, 1800, { a: 0.08 }); break;
      case 'scrub': case 'pen2': N(0, 0.12, 0.1 * v, 'bandpass', 2500 * r, 3500, { q: 2, a: 0.02, wet: 0 }); break;
      case 'bowlrelease': O(0, 90, 50, 0.2, 0.5 * v); N(0, 0.1, 0.2 * v, 'lowpass', 500, 200); break;
      case 'pins': case 'strike': { const n = name === 'strike' ? 16 : 7; for (let i = 0; i < n; i++) { const d = R() * (n > 8 ? 0.7 : 0.4) * (i ? 1 : 0), f = 500 + R() * 900; O(d, f, f * 0.8, 0.08, 0.12 * v, 'triangle'); N(d, 0.05, 0.25 * v, 'bandpass', 1500 + R() * 1500, 900, { q: 3 }); } O(0, 140, 70, 0.15, 0.5 * v); break; }
      case 'gutter': O(0, 120, 80, 0.2, 0.3 * v); N(0, 0.6, 0.15 * v, 'lowpass', 300, 200); break;
      case 'ballreturn': case 'sweep': N(0, 0.8, 0.15 * v, 'lowpass', 400, 700, { a: 0.2 }); O(0.7, 100, 60, 0.15, 0.3 * v); break;
      case 'buzzer': O(0, 140, 140, 0.6, 0.12 * v, 'sawtooth', { lp: 1200 }); break;
      case 'slam': case 'cardoor': O(0, 110, 50, 0.25, 0.7 * v); N(0, 0.15, 0.4 * v, 'lowpass', 1200, 200); break;
      case 'doorbell': this.play('bell', t, v); break;
      case 'cellphone': for (let k = 0; k < 3; k++) for (let i = 0; i < 6; i++) O(k * 0.5 + i * 0.05, i % 2 ? 1800 : 1400, i % 2 ? 1800 : 1400, 0.04, 0.05 * v, 'square', { lp: 3000 }); break;
      case 'beeper': for (let i = 0; i < 4; i++) O(i * 0.12, 2800, 2800, 0.07, 0.06 * v, 'square', { lp: 4000, wet: 0 }); break;
      case 'beep': O(0, 1000, 1000, 0.3, 0.07 * v, 'sine', { wet: 0 }); break;
      case 'hangup': case 'switch': this.play('click', t, v); break;
      case 'dial': O(0, 350, 350, 1, 0.04 * v); O(0, 440, 440, 1, 0.04 * v); break;
      case 'register': case 'camera': case 'typewriter': this.play('click', t, v); this.bell(t + 0.05, 96, 0.04 * v, 0.5); break;
      case 'zipper': case 'cloth': case 'rattle': for (let i = 0; i < 10; i++) N(i * 0.025, 0.02, 0.08 * v, 'bandpass', 3000, 3000, { q: 3, wet: 0 }); break;
      case 'glass': case 'clink': case 'ice': this.bell(t, 100, 0.05 * v, 0.3); if (name === 'ice') for (let i = 0; i < 4; i++) this.bell(t + R() * 0.3, 96 + R() * 8, 0.03 * v, 0.15); break;
      case 'gulp': case 'sip': case 'drip': O(0, 300, 600, 0.06, 0.1 * v); break;
      case 'cork': O(0, 400, 900, 0.05, 0.2 * v); break;
      case 'can': N(0, 0.3, 0.2 * v, 'highpass', 4000); break;
      case 'punch': case 'slap': O(0, 150, 60, 0.12, 0.6 * v); N(0, 0.08, 0.5 * v, 'bandpass', 1500, 600); break;
      case 'crunch': case 'clang': this.play('clank', t, v, 0.7); N(0, 0.3, 0.3 * v, 'bandpass', 900, 400); break;
      case 'bubbles': for (let i = 0; i < 12; i++) { const f = 300 + R() * 500; O(R() * 0.8, f, f * 1.8, 0.05, 0.06 * v); } break;
      case 'sizzle': N(0, 0.8, 0.1 * v, 'highpass', 5000, 6000, { a: 0.05 }); break;
      case 'snip': N(0, 0.06, 0.3 * v, 'highpass', 5000); O(0.05, 3000, 2500, 0.1, 0.05 * v, 'triangle'); break;
      case 'horn': O(0, 370, 370, 0.5, 0.08 * v, 'sawtooth', { lp: 1500 }); O(0, 466, 466, 0.5, 0.08 * v, 'sawtooth', { lp: 1500 }); break;
      case 'ignition': case 'sputter': for (let i = 0; i < 6; i++) O(i * 0.13, 70, 50, 0.1, 0.3 * v, 'sawtooth', { lp: 400 }); break;
      case 'siren': O(0, 700, 1300, 0.8, 0.05 * v, 'triangle', { a: 0.1 }); O(0.9, 1300, 700, 0.8, 0.05 * v, 'triangle'); break;
      case 'passby': N(0, 1.2, 0.3 * v, 'bandpass', 300, 900, { a: 0.5 }); break;
      case 'bark': for (let i = 0; i < 2; i++) O(i * 0.22, 900, 600, 0.09, 0.1 * v, 'sawtooth', { lp: 2500 }); break;
      case 'squeal': O(0, 2000, 3200, 0.25, 0.06 * v, 'triangle'); break;
      case 'cheer': case 'applause': case 'laugh': case 'murmur': case 'groan': N(0, 1.2, 0.15 * v, 'bandpass', 1200, 900, { a: 0.2 }); break;
      case 'reveal': case 'dream': case 'sparkle': this.play('memory', t, v); break;
      case 'boing': O(0, 150, 500, 0.4, 0.15 * v, 'triangle'); break;
      case 'wahwah': [0, 1, 2, 3].forEach(i => O(i * 0.4, 233 - i * 13, 225 - i * 16, i === 3 ? 1 : 0.35, 0.08 * v, 'sawtooth', { lp: 900, a: 0.05 })); break;
      case 'rimshot': this.play('drum', t, v * 0.5, 2); this.play('drum', t + 0.15, v * 0.5, 1.5); N(0.4, 0.6, 0.12 * v, 'highpass', 6000); break;
      case 'heartbeat': this.play('heart', t, v); break;
      case 'gong': this.bell(t, 45, 0.2 * v, 3); break;
      case 'cock': this.play('lock', t, v); break;
      case 'bang': this.play('shot', t, v * 0.6); break;
      case 'thunder': this.play('boom', t, v * 0.6); break;
      case 'creak': O(0, 300, 420, 0.5, 0.03 * v, 'sawtooth', { lp: 900, a: 0.1 }); break;
      case 'hammer': this.knock(t, v * 1.5); this.play('clank', t, v * 0.3, 2); break;
      case 'count': O(0, 1200, 1200, 0.02, 0.025 * v, 'sine', { wet: 0 }); break;
      default: N(0, 0.08, 0.08 * v, 'bandpass', 1200 * r, 800, { wet: 0.1 }); return false;
    }
  }
}

