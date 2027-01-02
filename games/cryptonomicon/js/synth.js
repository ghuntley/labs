// Every sound is synthesized here. Works on live and offline contexts alike.
export const mtof = m => 440 * 2 ** ((m - 69) / 12);

export class Synth {
  constructor(ctx, out) {
    this.c = ctx; this.out = out;
    const len = ctx.sampleRate * 2; this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0); let s = 12345; for (let i = 0; i < len; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823 - 1; }
    // a modest hall
    const ir = ctx.createBuffer(2, ctx.sampleRate * 2.6, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const b = ir.getChannelData(ch); for (let i = 0; i < b.length; i++) { s = (s * 16807) % 2147483647; b[i] = (s / 1073741823 - 1) * (1 - i / b.length) ** 3.2; } }
    this.verb = ctx.createConvolver(); this.verb.buffer = ir; const vg = ctx.createGain(); vg.gain.value = 0.5; this.verb.connect(vg).connect(out);
    this.seed = 7;
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  bus(dest, vol, pan = 0, wet = 0) {
    const g = this.c.createGain(); g.gain.value = vol; let n = g;
    if (pan && this.c.createStereoPanner) { const p = this.c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); n = p; }
    n.connect(dest || this.out);
    if (wet) { const w = this.c.createGain(); w.gain.value = wet; n.connect(w).connect(this.verb); }
    return g;
  }
  env(g, t, a, peak, dur, hold = 0) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); if (hold) g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + dur); return t + a + hold + dur; }
  tone(t, f, dur, o = {}) {
    const { type = 'sine', vol = 0.2, a = 0.005, to, dest, pan, wet, hold = 0, lp, detune = 0 } = o;
    const osc = this.c.createOscillator(), g = this.c.createGain(); osc.type = type; osc.frequency.setValueAtTime(f, t); osc.detune.value = detune;
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + (o.glide || dur));
    const end = this.env(g, t, a, vol, dur, hold);
    let n = osc; if (lp) { const fl = this.c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; fl.Q.value = o.q || 0.7; osc.connect(fl); n = fl; }
    n.connect(g).connect(this.bus(dest, 1, pan, wet)); osc.start(t); osc.stop(end + 0.05); return osc;
  }
  hiss(t, dur, o = {}) {
    const { vol = 0.2, a = 0.003, f = 1000, to, type = 'bandpass', q = 1, dest, pan, wet, hold = 0 } = o;
    const src = this.c.createBufferSource(), fl = this.c.createBiquadFilter(), g = this.c.createGain(); src.buffer = this.noise; src.loop = true;
    fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q; if (to) fl.frequency.exponentialRampToValueAtTime(to, t + a + hold + dur);
    const end = this.env(g, t, a, vol, dur, hold); src.connect(fl).connect(g).connect(this.bus(dest, 1, pan, wet)); src.start(t, this.rnd() * 1.5); src.stop(end + 0.05);
  }

  // ------------------------------------------------------------ instruments
  inst(name, t, m, dur, vol, dest, pan = 0) {
    const f = mtof(m), o = { dest, pan };
    switch (name) {
      case 'piano': this.tone(t, f, dur + 0.8, { ...o, type: 'triangle', vol, wet: 0.35, lp: 2400 }); this.tone(t, f * 2, dur * 0.5 + 0.2, { ...o, vol: vol * 0.3, wet: 0.3 }); this.tone(t, f * 3, 0.15, { ...o, vol: vol * 0.12 }); break;
      case 'pluck': this.tone(t, f, 0.5 + dur * 0.3, { ...o, type: 'sawtooth', vol: vol * 0.6, lp: 1400, wet: 0.3 }); this.tone(t, f, 0.4, { ...o, type: 'triangle', vol: vol * 0.6 }); break;
      case 'pad': for (const dt of [-8, 7]) this.tone(t, f, 1.2, { ...o, type: 'sawtooth', vol: vol * 0.35, a: Math.min(0.8, dur * 0.4), hold: dur * 0.6, lp: 700 + m * 8, detune: dt, wet: 0.6 }); break;
      case 'strings': for (const dt of [-6, 6]) this.tone(t, f, 0.5, { ...o, type: 'sawtooth', vol: vol * 0.4, a: 0.12, hold: dur * 0.8, lp: 1800, detune: dt, wet: 0.5 }); break;
      case 'stacc': this.tone(t, f, 0.16, { ...o, type: 'sawtooth', vol: vol * 0.6, a: 0.01, lp: 1500, wet: 0.25 }); this.tone(t, f, 0.14, { ...o, type: 'sawtooth', vol: vol * 0.4, a: 0.01, lp: 1200, detune: 9 }); break;
      case 'bass': this.tone(t, f, dur, { ...o, type: 'triangle', vol, a: 0.01 }); this.tone(t, f, dur * 0.6, { ...o, type: 'sawtooth', vol: vol * 0.25, lp: 300 }); break;
      case 'organ': for (const [k, v] of [[0.5, 0.5], [1, 1], [2, 0.5], [3, 0.25], [4, 0.2]]) this.tone(t, f * k, 0.25, { ...o, vol: vol * v * 0.5, a: 0.03, hold: dur, wet: 0.7 }); break;
      case 'brass': this.tone(t, f, 0.2, { ...o, type: 'sawtooth', vol: vol * 0.6, a: 0.05, hold: dur * 0.8, lp: 1600, wet: 0.4 }); this.tone(t, f, 0.2, { ...o, type: 'square', vol: vol * 0.2, a: 0.06, hold: dur * 0.8, lp: 900 }); break;
      case 'bell': this.tone(t, f, 1.6, { ...o, vol, wet: 0.6 }); this.tone(t, f * 2.76, 0.6, { ...o, vol: vol * 0.25, wet: 0.5 }); break;
      case 'morse': this.tone(t, f, 0.02, { ...o, vol, a: 0.005, hold: dur }); break;
      case 'flute': this.tone(t, f, 0.3, { ...o, vol, a: 0.08, hold: dur * 0.7, wet: 0.5 }); this.hiss(t, dur, { ...o, f: f * 2, vol: vol * 0.08, a: 0.05, q: 3 }); break;
      case 'syn': this.tone(t, f, dur, { ...o, type: 'square', vol: vol * 0.35, lp: 1800, wet: 0.4 }); this.tone(t, f, dur, { ...o, type: 'sawtooth', vol: vol * 0.3, lp: 1200, detune: 10, wet: 0.3 }); break;
    }
  }
  drum(name, t, vol, dest) {
    if (name === 'kick') this.tone(t, 130, 0.3, { to: 42, glide: 0.12, vol, dest });
    else if (name === 'taiko') { this.tone(t, 110, 0.7, { to: 55, glide: 0.2, vol, dest, wet: 0.4 }); this.hiss(t, 0.15, { f: 400, type: 'lowpass', vol: vol * 0.6, dest }); }
    else if (name === 'snare') { this.hiss(t, 0.16, { f: 1900, vol: vol * 0.7, dest, wet: 0.2 }); this.tone(t, 190, 0.08, { type: 'triangle', vol: vol * 0.5, dest }); }
    else if (name === 'hat') this.hiss(t, 0.04, { f: 8000, type: 'highpass', vol: vol * 0.4, dest });
    else if (name === 'tick') this.hiss(t, 0.02, { f: 3500, q: 4, vol: vol * 0.6, dest });
  }

  // ------------------------------------------------------------ effects
  sfx(name, t, dest, { vol = 1, pan = 0, pitch = 1, n = 0 } = {}) {
    const j = pitch * (0.94 + this.rnd() * 0.12), o = { dest, pan }, v = vol;
    const N = (dur, f, g, x = {}) => this.hiss(t + (x.at || 0), dur, { ...o, f: f * j, vol: g * v, ...x, ...(x.to ? { to: x.to * j } : {}) });
    const S = (f, dur, g, x = {}) => this.tone(t + (x.at || 0), f * j, dur, { ...o, vol: g * v, ...x });
    const arp = (notes, gap, inst = 'bell', g = 0.12) => notes.forEach((m, i) => this.inst(inst, t + i * gap, m, 0.3, g * v, dest, pan));
    switch (name) {
      case 'click': S(900, 0.03, 0.06, { type: 'triangle' }); break;
      case 'tick': N(0.02, 3000, 0.12, { q: 3 }); S(1800, 0.015, 0.03); break;
      case 'type': N(0.03, 2200, 0.16, { q: 2 }); S(160, 0.04, 0.08); break;
      case 'page': N(0.18, 2500, 0.07, { to: 5000, a: 0.05, q: 0.8 }); break;
      case 'card': N(0.07, 3500, 0.12, { to: 1800, a: 0.01 }); break;
      case 'open': N(0.25, 600, 0.06, { to: 1800, a: 0.08 }); S(330, 0.3, 0.05, { wet: 0.4 }); break;
      case 'good': arp([76 + [0, 2, 4, 7, 9, 12][n % 6]], 0, 'bell', 0.09); arp([83 + [0, 2, 4, 7, 9, 12][n % 6]], 0, 'piano', 0.05); break;
      case 'bad': S(140, 0.18, 0.14, { type: 'square', lp: 500, to: 110 }); S(147, 0.18, 0.1, { type: 'square', lp: 500 }); break;
      case 'deny': S(220, 0.05, 0.06, { type: 'square', lp: 800 }); break;
      case 'hint': arp([72, 79, 84], 0.07, 'bell', 0.06); break;
      case 'note': arp([79 + [0, 2, 4, 7, 9][n % 5], 86 + [0, 2, 4, 7, 9][n % 5]], 0.06, 'bell', 0.07); N(0.12, 4000, 0.05); break;
      case 'win': arp([60, 64, 67, 72, 76], 0.09, 'brass', 0.12); arp([84], 0, 'bell', 0.08); this.drum('taiko', t, 0.3 * v, dest); break;
      case 'lose': arp([57, 53, 50, 45], 0.18, 'strings', 0.16); this.drum('taiko', t, 0.3 * v, dest); break;
      case 'chapter': arp([50, 57, 62, 65, 69], 0.12, 'piano', 0.12); this.inst('pad', t, 50, 2, 0.12 * v, dest); break;
      case 'step': N(0.06, 500 + this.rnd() * 300, 0.05, { type: 'lowpass' }); break;
      case 'shot': N(0.16, 2400, 0.4, { to: 300, type: 'lowpass', wet: 0.25 }); S(150, 0.1, 0.3, { to: 50 }); N(0.03, 5000, 0.15, { type: 'highpass' }); break;
      case 'eshot': N(0.14, 1500, 0.2, { to: 250, type: 'lowpass', wet: 0.3 }); S(120, 0.08, 0.12, { to: 50 }); break;
      case 'hit': N(0.06, 900, 0.18); S(200, 0.06, 0.12, { to: 90 }); break;
      case 'kill': S(110, 0.25, 0.25, { to: 40 }); N(0.2, 600, 0.2, { type: 'lowpass' }); S(1320, 0.12, 0.04, { at: 0.02 }); break;
      case 'hurt': S(120, 0.2, 0.3, { to: 60 }); N(0.15, 700, 0.25, { type: 'lowpass' }); break;
      case 'swing': N(0.14, 500, 0.12, { to: 1600, a: 0.04 }); break;
      case 'punch': S(140, 0.12, 0.35, { to: 50 }); N(0.08, 1200, 0.3, { type: 'lowpass' }); break;
      case 'roll': N(0.25, 400, 0.12, { to: 900, a: 0.06 }); break;
      case 'reload': N(0.03, 2500, 0.15, { q: 5 }); N(0.04, 1800, 0.18, { q: 5, at: 0.5 }); S(600, 0.03, 0.05, { at: 0.52, type: 'square' }); break;
      case 'blast': N(1.6, 1800, 0.7, { to: 60, type: 'lowpass', wet: 0.4 }); S(80, 0.9, 0.6, { to: 28 }); N(0.3, 3000, 0.2); break;
      case 'steam': N(0.9, 3000, 0.25, { type: 'highpass', a: 0.03 }); break;
      case 'warn': S(1400, 0.9, 0.04, { to: 500, a: 0.3 }); break;
      case 'wind': S(500, 0.12, 0.05, { to: 800, type: 'triangle' }); break;
      case 'roar': S(90, 0.7, 0.3, { type: 'sawtooth', to: 60, lp: 500, a: 0.08 }); N(0.7, 500, 0.3, { a: 0.08 }); break;
      case 'suspect': arp([74, 75], 0.1, 'pluck', 0.12); break;
      case 'alarm': for (let i = 0; i < 3; i++) S(880, 0.12, 0.08, { type: 'square', lp: 2000, at: i * 0.18, to: 660 }); break;
      case 'collect': arp([72, 76, 79, 84], 0.05, 'piano', 0.1); break;
      case 'gold': arp([88, 91, 96, 100], 0.05, 'bell', 0.07); break;
      case 'dig': N(0.12, 700, 0.25, { type: 'lowpass' }); S(1800 + this.rnd() * 600, 0.08, 0.04, { type: 'square', lp: 3000 }); S(100, 0.1, 0.15, { to: 60 }); break;
      case 'flood': N(1.2, 400, 0.35, { to: 1500, a: 0.2 }); break;
      case 'swim': N(0.35, 500, 0.15, { to: 1200, a: 0.1 }); break;
      case 'ping': S(1250, 1.2, 0.1, { wet: 0.8 }); break;
      case 'blip': S(600 + n * 900, 0.06, 0.05); break;
      case 'lay': S(400 + n * 20, 0.08, 0.08, { type: 'triangle' }); break;
      case 'dit': this.tone(t, 700, 0.01, { ...o, vol: 0.1 * v, hold: 0.07 }); break;
      case 'dah': this.tone(t, 700, 0.01, { ...o, vol: 0.1 * v, hold: 0.22 }); break;
      case 'crash': N(0.5, 1200, 0.5, { to: 100, type: 'lowpass' }); S(90, 0.4, 0.4, { to: 35 }); S(420, 0.2, 0.06, { type: 'square', lp: 1500 }); break;
      case 'smash': N(0.2, 1500, 0.25); N(0.5, 5000, 0.08, { at: 0.05 }); break;
      case 'whoosh': N(0.4, 300, 0.15, { to: 2000, a: 0.15 }); break;
      case 'dial': N(0.015, 2000 + n * 2000, 0.06 + n * 0.15, { q: 6 }); if (n > 0.9) S(2400, 0.04, 0.06); break;
      case 'wave': this.inst('brass', t, 45, 0.5, 0.14 * v, dest); this.inst('brass', t, 52, 0.5, 0.1 * v, dest); this.drum('taiko', t, 0.35 * v, dest); break;
      case 'static': N(0.3, 2000, 0.06, { q: 0.5 }); break;
    }
  }
}

// ------------------------------------------------------------ the score
// Each mood is a progression and a few layers, generated bar by bar.
const MOODS = {
  title: { bpm: 66, root: 50, prog: [[0, 3, 7], [-4, 0, 3], [-7, -3, 0], [-5, -1, 2]], lead: 'piano', pad: 'strings', arp: [0, 2, 1, 2, 0, 2, 1, 2], mel: 0.5 },
  war: { bpm: 72, root: 45, prog: [[0, 3, 7], [5, 8, 12], [-4, 0, 3], [-5, -1, 2]], lead: 'piano', pad: 'pad', arp: [0, -1, 1, -1, 2, -1, 1, -1], mel: 0.35 },
  noir: { bpm: 80, root: 48, prog: [[0, 3, 7, 10], [5, 9, 12, 15], [-2, 2, 5, 9], [-5, -1, 2, 5]], lead: 'piano', pad: 'pad', arp: [0, -1, -1, 2, -1, -1, 1, -1], walk: true, hat: true, mel: 0.3 },
  modern: { bpm: 92, root: 52, prog: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]], lead: 'syn', pad: 'pad', arp: [0, 1, 2, 1, 0, 2, 1, 2], beat: 'soft', mel: 0.2 },
  east: { bpm: 64, root: 50, prog: [[0, 7, 12], [-2, 5, 10], [-4, 3, 8], [-5, 2, 7]], lead: 'pluck', pad: 'pad', arp: [0, -1, 2, -1, 1, -1, -1, 2], scale: [0, 2, 3, 7, 8, 12], mel: 0.5, flute: true },
  think: { bpm: 84, root: 47, prog: [[0, 3, 7], [0, 3, 8], [-2, 2, 5], [-5, -1, 2]], lead: 'pluck', pad: 'pad', arp: [0, 2, 1, 2, 0, 2, 1, 2], tick: true, mel: 0.1 },
  tense: { bpm: 96, root: 45, prog: [[0, 3, 7], [1, 5, 8], [0, 3, 7], [-1, 2, 6]], lead: 'stacc', pad: 'pad', arp: [0, 0, 1, 0, 0, 0, 2, 0], tick: true, low: true, mel: 0 },
  action: { bpm: 132, root: 45, prog: [[0, 3, 7], [0, 3, 7], [-4, 0, 3], [-2, 2, 5]], lead: 'stacc', pad: 'strings', arp: [0, 0, 2, 0, 1, 0, 2, 1], beat: 'war', brass: true, mel: 0.3 },
  drive: { bpm: 120, root: 50, prog: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]], lead: 'pluck', pad: 'strings', arp: [0, 1, 2, 1, 0, 1, 2, 1], beat: 'drive', mel: 0.4 },
  gold: { bpm: 70, root: 50, prog: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], lead: 'bell', pad: 'strings', arp: [0, 1, 2, -1, 1, 2, -1, -1], brass: true, mel: 0.5 },
  sorrow: { bpm: 56, root: 45, prog: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-5, -2, 2]], lead: 'piano', pad: 'strings', arp: [0, -1, -1, 1, -1, -1, 2, -1], mel: 0.3 },
};
export const MOOD_NAMES = Object.keys(MOODS);

export class Score {
  constructor(syn, dest) { this.s = syn; this.dest = dest; this.bar = 0; this.seed = 99; }
  r() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  barLen(mood) { return 240 / MOODS[mood].bpm; }
  // schedule one bar starting at t; returns its length
  play(mood, t, dest = this.dest, bar = this.bar++) {
    const M = MOODS[mood], s = this.s, b = 60 / M.bpm, ch = M.prog[bar % M.prog.length], R = M.root, phrase = (bar >> 2) % 4;
    this.seed = 1000 + (bar % 8) * 77 + mood.length;
    for (const n of ch.slice(0, 3)) s.inst(M.pad, t, R + n + 12, b * 4, 0.05, dest);
    if (M.walk) [0, ch[1], ch[2], ch[2] + 2].forEach((n, i) => s.inst('bass', t + i * b, R + ch[0] + n - 12, b * 0.9, 0.16, dest));
    else if (M.beat === 'war' || M.beat === 'drive') for (let i = 0; i < 8; i++) s.inst('bass', t + i * b / 2, R + ch[0] - 12, b * 0.4, 0.13, dest);
    else s.inst('bass', t, R + ch[0] - 12, b * 3.5, 0.14, dest);
    M.arp.forEach((k, i) => { if (k >= 0 && (phrase || i % 2 === 0 || M.beat)) s.inst(M.lead, t + i * b / 2, R + ch[k % ch.length] + (M.low ? 0 : 12) + (M.lead === 'bell' ? 12 : 0), b / 2, M.lead === 'syn' ? 0.05 : 0.06, dest, (i % 2 ? 0.3 : -0.3)); });
    if (M.mel && phrase > 0) {
      const sc = M.scale || [ch[0], ch[1], ch[2], ch[0] + 12, ch[1] + 12];
      for (let i = 0; i < 4; i++) if (this.r() < M.mel) { const n = sc[Math.floor(this.r() * sc.length)]; s.inst(M.flute ? 'flute' : M.brass ? 'brass' : 'piano', t + i * b + (this.r() < 0.3 ? b / 2 : 0), R + n + (M.brass ? 12 : 24), b * 1.2, M.flute ? 0.05 : 0.07, dest, 0.1); }
    }
    if (M.tick) for (let i = 0; i < 8; i++) s.drum('tick', t + i * b / 2, i % 2 ? 0.05 : 0.09, dest);
    if (M.hat) for (let i = 0; i < 4; i++) { s.drum('hat', t + i * b, 0.08, dest); if (i % 2) s.drum('hat', t + i * b + b * 0.66, 0.06, dest); }
    if (M.beat === 'soft' && phrase) for (let i = 0; i < 8; i++) { if (i % 4 === 0) s.drum('kick', t + i * b / 2, 0.16, dest); if (i % 2) s.drum('hat', t + i * b / 2, 0.07, dest); }
    if (M.beat === 'drive') for (let i = 0; i < 8; i++) { if (i % 4 === 0 || i === 3) s.drum('kick', t + i * b / 2, 0.25, dest); if (i % 4 === 2) s.drum('snare', t + i * b / 2, 0.14, dest); s.drum('hat', t + i * b / 2, 0.07, dest); }
    if (M.beat === 'war') { [0, 1.5, 2, 3, 3.5].forEach((k, i) => s.drum('taiko', t + k * b, i ? 0.22 : 0.35, dest)); for (let i = 0; i < 8; i++) if (i % 2 || (bar % 4 === 3 && i > 4)) s.drum('snare', t + i * b / 2, 0.1, dest); }
    return b * 4;
  }
}
