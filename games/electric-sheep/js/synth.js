// Every sound and the score are synthesized here. Works on a live or an offline context.
export const midi = n => 440 * 2 ** ((n - 69) / 12);

// Chord sets (midi roots and voicings) per mood.
export const SCORES = {
  title: { bpm: 54, chords: [[45, 57, 60, 64, 71], [41, 57, 60, 64, 67], [38, 53, 57, 60, 64], [40, 56, 59, 62, 65]], lead: [76, 74, 72, 71, 69, 72, 71, 68], pad: 0.5, arp: 0 },
  home: { bpm: 60, chords: [[48, 55, 59, 64], [45, 55, 60, 64], [41, 57, 60, 64], [43, 55, 59, 62]], lead: [72, 76, 74, 71], pad: 0.4, arp: 0.5 },
  lonely: { bpm: 48, chords: [[40, 55, 59, 66], [36, 55, 59, 64], [45, 55, 60, 64], [47, 54, 59, 63]], lead: [71, 67, 66], pad: 0.45, arp: 0 },
  city: { bpm: 72, chords: [[38, 53, 57, 60, 64], [46, 53, 57, 62], [43, 53, 58, 62], [45, 55, 61, 64]], lead: [69, 72, 74, 77, 76], pad: 0.4, arp: 1, pulse: 1 },
  tense: { bpm: 80, chords: [[40, 52, 55, 58], [40, 52, 55, 59], [41, 53, 56, 60], [40, 52, 56, 59]], lead: [], pad: 0.4, arp: 0, pulse: 2 },
  probe: { bpm: 66, chords: [[45, 52, 59, 60], [45, 53, 59, 60], [44, 52, 59, 62], [45, 52, 57, 60]], lead: [83, 81], pad: 0.32, arp: 0.6, pulse: 0.5 },
  wonder: { bpm: 50, chords: [[43, 59, 62, 66, 69], [40, 59, 62, 67], [36, 59, 64, 67], [38, 57, 62, 66]], lead: [79, 78, 74, 76, 83], pad: 0.5, arp: 0.4 },
  mercer: { bpm: 44, chords: [[38, 50, 57, 62, 64], [36, 48, 55, 62, 64], [34, 46, 53, 60, 62], [36, 48, 55, 60, 64]], lead: [74, 76, 81, 79], pad: 0.6, arp: 0, choir: 1 },
  dread: { bpm: 40, chords: [[37, 49, 50, 56], [37, 48, 49, 55], [36, 48, 49, 54], [37, 49, 50, 56]], lead: [], pad: 0.5, arp: 0 },
  opera: { bpm: 84, chords: [[51, 58, 63, 67], [44, 60, 63, 68], [46, 58, 62, 65], [51, 58, 63, 67]], lead: [75, 79, 82, 80, 79, 77, 75, 74], pad: 0.35, arp: 1.4, choir: 1 },
  action: { bpm: 112, chords: [[40, 52, 55, 59], [36, 52, 55, 60], [38, 54, 57, 62], [35, 51, 54, 59]], lead: [76, 79, 78, 75], pad: 0.4, arp: 1.5, pulse: 3 },
  end: { bpm: 52, chords: [[41, 57, 60, 64, 67], [40, 55, 60, 64], [38, 57, 60, 65], [43, 55, 59, 62, 65], [36, 55, 60, 64, 67]], lead: [76, 79, 77, 74, 72], pad: 0.5, arp: 0.4 },
};

export class Synth {
  constructor(ctx, out) {
    this.c = ctx; this.out = out; this.seed = 11;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(out);
    this.master = ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(comp);
    this.sfx = ctx.createGain(); this.sfx.connect(this.master);
    this.vox = ctx.createGain(); this.vox.connect(this.master);
    this.mus = ctx.createGain(); this.mus.gain.value = 0.6; this.mus.connect(this.vox);
    this.duckG = ctx.createGain(); this.duckG.connect(this.mus);
    this.amb = ctx.createGain(); this.amb.gain.value = 0.5; this.amb.connect(this.vox);
    // reverb
    const len = Math.floor(ctx.sampleRate * 3.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let l = 0; for (let i = 0; i < len; i++) { l += ((this.r() * 2 - 1) - l) * 0.35; d[i] = l * (1 - i / len) ** 3; } }
    this.verb = ctx.createConvolver(); this.verb.buffer = ir; const vg = ctx.createGain(); vg.gain.value = 0.5; this.verb.connect(vg); vg.connect(this.master);
    this.send = ctx.createGain(); this.send.gain.value = 0.7; this.send.connect(this.verb); this.duckG.connect(this.send);
    this.fxSend = ctx.createGain(); this.fxSend.gain.value = 0.18; this.sfx.connect(this.fxSend); this.fxSend.connect(this.verb);
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = this.r() * 2 - 1;
    this.noise = nb; this.at = null; this.beds = [];
  }
  r() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  get now() { return this.at ?? this.c.currentTime; }

  env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  tone(f, { type = 'sine', a = 0.005, d = 0.2, v = 0.2, to, at = 0, dest, detune = 0, lp } = {}) {
    const t = this.now + at, o = this.c.createOscillator(), g = this.c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune; if (to) o.frequency.exponentialRampToValueAtTime(to, t + a + d);
    this.env(g, t, a, v, d);
    let n = o; if (lp) { const fl = this.c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; o.connect(fl); n = fl; }
    n.connect(g); g.connect(dest || this.sfx); o.start(t); o.stop(t + a + d + 0.05);
  }
  hiss({ f = 1000, q = 1, type = 'bandpass', a = 0.005, d = 0.2, v = 0.2, to, at = 0, dest } = {}) {
    const t = this.now + at, s = this.c.createBufferSource(), fl = this.c.createBiquadFilter(), g = this.c.createGain();
    s.buffer = this.noise; s.loop = true; fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q; if (to) fl.frequency.exponentialRampToValueAtTime(to, t + a + d);
    this.env(g, t, a, v, d); s.connect(fl); fl.connect(g); g.connect(dest || this.sfx); s.start(t, this.r()); s.stop(t + a + d + 0.05);
  }
  duck(db = 5, sec = 0.4) { const g = this.duckG.gain, t = this.now; g.cancelScheduledValues(t); g.setTargetAtTime(10 ** (-db / 20), t, 0.02); g.setTargetAtTime(1, t + sec, 0.3); }

  play(name, k = 1) {
    const j = 1 + (this.r() - 0.5) * 0.14, T = (f, o) => this.tone(f, o), H = o => this.hiss(o);
    switch (name) {
      case 'tick': T(1800 * j, { d: 0.03, v: 0.05, type: 'triangle' }); break;
      case 'click': T(900 * j, { d: 0.05, v: 0.08, type: 'triangle' }); H({ f: 3000, d: 0.02, v: 0.05 }); break;
      case 'next': H({ f: 1400 * j, d: 0.05, v: 0.035, q: 2 }); break;
      case 'select': T(midi(69), { d: 0.25, v: 0.08, type: 'triangle' }); T(midi(76), { d: 0.3, v: 0.06, at: 0.05, type: 'triangle' }); break;
      case 'back': T(midi(64), { d: 0.15, v: 0.07, type: 'triangle', to: midi(60) }); break;
      case 'deny': T(140, { d: 0.12, v: 0.12, type: 'square', lp: 500 }); T(130, { d: 0.12, v: 0.1, type: 'square', lp: 500, at: 0.09 }); break;
      case 'ask': H({ f: 2500, d: 0.04, v: 0.12, q: 3 }); T(220, { d: 0.5, v: 0.08, to: 330, type: 'sawtooth', lp: 900 }); for (let i = 0; i < 4; i++) H({ f: 4000, d: 0.015, v: 0.06, at: 0.08 + i * 0.05 }); break;
      case 'mark': T(midi(81), { d: 0.12, v: 0.07, type: 'square', lp: 2400 }); H({ f: 1200, d: 0.06, v: 0.1 }); break;
      case 'needle': T(2400 * j, { d: 0.015, v: 0.02 * k }); break;
      case 'beat': T(62, { d: 0.16, v: 0.35 * k, to: 40 }); T(58, { d: 0.18, v: 0.25 * k, to: 38, at: 0.2 }); break;
      case 'swell': T(110, { a: 0.3, d: 0.8, v: 0.08 * k, to: 165, type: 'sawtooth', lp: 600 }); break;
      case 'stamp': T(90, { d: 0.25, v: 0.5, to: 45 }); H({ f: 800, d: 0.12, v: 0.4, type: 'lowpass' }); this.duck(); break;
      case 'right': [69, 73, 76, 81].forEach((n, i) => T(midi(n), { d: 0.9, v: 0.07, at: i * 0.07, type: 'triangle' })); break;
      case 'wrong': [64, 63, 58].forEach((n, i) => T(midi(n), { d: 0.9, v: 0.08, at: i * 0.12, type: 'sawtooth', lp: 800 })); break;
      case 'cash': [88, 93].forEach((n, i) => T(midi(n), { d: 0.4, v: 0.06, at: i * 0.07 })); H({ f: 6000, d: 0.1, v: 0.05 }); break;
      case 'xp': T(midi(84 + Math.min(12, k)), { d: 0.2, v: 0.035 }); break;
      case 'codex': H({ f: 2000, d: 0.15, v: 0.08, to: 4000 }); T(midi(79), { d: 0.5, v: 0.05, at: 0.05 }); break;
      case 'level': [57, 64, 69, 73, 76].forEach((n, i) => T(midi(n), { a: 0.02, d: 1.6, v: 0.07, at: i * 0.09, type: 'triangle' })); this.duck(6, 1); break;
      case 'emp': T(midi(72), { a: 0.08, d: 1.2, v: 0.06 }); T(midi(79), { a: 0.1, d: 1.2, v: 0.04, at: 0.1 }); break;
      case 'cold': T(midi(60), { a: 0.05, d: 1, v: 0.06, type: 'triangle' }); T(midi(66), { a: 0.05, d: 1, v: 0.04 }); break;
      case 'laser': T(1800, { d: 0.35, v: 0.18, to: 90, type: 'sawtooth', lp: 5000 }); T(900, { d: 0.3, v: 0.15, to: 60, type: 'square', lp: 3000 }); H({ f: 3000, d: 0.3, v: 0.25, to: 300 }); T(70, { d: 0.4, v: 0.5, to: 30 }); this.duck(8, 0.6); break;
      case 'zap': T(600, { d: 0.25, v: 0.12, to: 1400, type: 'sawtooth', lp: 3000 }); H({ f: 5000, d: 0.2, v: 0.12 }); break;
      case 'draw': T(midi(93), { d: 0.25, v: 0.1, type: 'square', lp: 5000 }); H({ f: 5000, d: 0.08, v: 0.15, type: 'highpass' }); break;
      case 'aim': T(300, { a: 0.3, d: 0.15, v: 0.08, to: 900, type: 'sawtooth', lp: 1500 }); break;
      case 'hurt': T(110, { d: 0.4, v: 0.4, to: 40 }); H({ f: 600, d: 0.3, v: 0.3, type: 'lowpass' }); break;
      case 'fall': T(70, { d: 0.5, v: 0.5, to: 30 }); H({ f: 400, d: 0.4, v: 0.3, type: 'lowpass' }); break;
      case 'power': T(400, { d: 1.2, v: 0.1, to: 30, type: 'sawtooth', lp: 1200 }); break;
      case 'step': H({ f: 500 * j, d: 0.09, v: 0.16, q: 1.5 }); H({ f: 2200 * j, d: 0.05, v: 0.04 }); break;
      case 'rock': T(80 * j, { d: 0.4, v: 0.45, to: 35 }); H({ f: 900, d: 0.35, v: 0.3, to: 200 }); break;
      case 'warn': H({ f: 300, a: 0.5, d: 0.5, v: 0.08, to: 1200, q: 4 }); break;
      case 'gate': T(midi([69, 72, 74, 76, 79, 81, 84, 86, 88][Math.min(8, k)]), { d: 0.5, v: 0.08, type: 'triangle' }); H({ f: 800, a: 0.05, d: 0.3, v: 0.08, to: 3000 }); break;
      case 'miss': T(midi(57), { d: 0.3, v: 0.07, type: 'triangle', to: midi(52) }); break;
      case 'bump': T(90, { d: 0.4, v: 0.4, to: 40 }); H({ f: 1500, d: 0.4, v: 0.25 }); break;
      case 'ping': T(500 + k * 900, { d: 0.08, v: 0.05 }); break;
      case 'found': [76, 83, 88].forEach((n, i) => T(midi(n), { d: 0.8, v: 0.07, at: i * 0.08 })); break;
      case 'dial': for (let i = 0; i < 6; i++) H({ f: 3000, d: 0.02, v: 0.1, at: i * 0.06, q: 5 }); [60, 64, 67, 71, 74].forEach((n, i) => T(midi(n + 12), { a: 0.2, d: 1.4, v: 0.035, at: 0.4 + i * 0.05 })); break;
      case 'ring': for (let i = 0; i < 2; i++) for (let n = 0; n < 8; n++) T(n % 2 ? 1320 : 1660, { d: 0.05, v: 0.05, at: i * 0.7 + n * 0.05, type: 'square', lp: 3000 }); break;
      case 'hang': H({ f: 1000, d: 0.05, v: 0.15 }); T(200, { d: 0.1, v: 0.1 }); break;
      case 'knock': for (let i = 0; i < 3; i++) { T(120, { d: 0.1, v: 0.4, at: i * 0.22, to: 80 }); H({ f: 700, d: 0.05, v: 0.2, at: i * 0.22 }); } break;
      case 'door': H({ f: 400, a: 0.1, d: 0.5, v: 0.12, to: 900, q: 6 }); T(90, { d: 0.2, v: 0.3, at: 0.5 }); break;
      case 'static': H({ f: 3000, d: 0.5, v: 0.1, type: 'highpass' }); break;
      case 'alarm': for (let i = 0; i < 6; i++) T(i % 2 ? 660 : 880, { d: 0.2, v: 0.06, at: i * 0.22, type: 'square', lp: 2000 }); break;
      case 'paper': H({ f: 3500 * j, a: 0.03, d: 0.18, v: 0.08, q: 0.7 }); break;
      case 'glass': T(2600 * j, { d: 0.5, v: 0.05 }); T(3900 * j, { d: 0.3, v: 0.03 }); break;
      case 'switch': H({ f: 2000, d: 0.03, v: 0.2, q: 3 }); T(150, { d: 0.05, v: 0.2 }); break;
      case 'whoosh': H({ f: 200, a: 0.4, d: 0.8, v: 0.2, to: 1500 }); break;
      case 'fusion': [50, 57, 62, 66, 69].forEach((n, i) => T(midi(n), { a: 1, d: 2.5, v: 0.05, at: i * 0.1, type: 'triangle' })); H({ f: 300, a: 1, d: 2, v: 0.08, to: 2000 }); break;
      case 'sting': [45, 46, 52, 58].forEach(n => T(midi(n), { a: 0.02, d: 2.2, v: 0.07, type: 'sawtooth', lp: 1200 })); T(55, { d: 1.5, v: 0.4, to: 30 }); this.duck(8, 1.5); break;
      case 'reveal': [57, 64, 68, 71].forEach((n, i) => T(midi(n), { a: 0.5, d: 2, v: 0.05, at: i * 0.15, type: 'sawtooth', lp: 1000 })); break;
      case 'bleat': for (let i = 0; i < 7; i++) T(330 + (i % 2) * 25, { a: 0.02, d: 0.07, v: 0.06, at: i * 0.07, type: 'sawtooth', lp: 1400 }); break;
      case 'card': T(midi(45), { a: 0.05, d: 3, v: 0.12, type: 'triangle' }); T(midi(57), { a: 0.4, d: 3, v: 0.05 }); T(midi(64), { a: 0.6, d: 3, v: 0.04 }); break;
      case 'applause': for (let i = 0; i < 40; i++) H({ f: 1500 + this.r() * 1500, d: 0.04, v: 0.06, at: this.r() * 1.6 }); break;
      case 'elevator': T(midi(84), { d: 1, v: 0.07 }); T(midi(79), { d: 1.2, v: 0.07, at: 0.3 }); break;
      case 'rumble': H({ f: 160, a: 0.6, d: 2.2, v: 0.6, type: 'lowpass' }); T(45, { a: 0.4, d: 2.4, v: 0.4, to: 28 }); for (let i = 0; i < 10; i++) H({ f: 900 + this.r() * 2000, d: 0.05, v: 0.12, at: 0.3 + this.r() * 1.8 }); break;
      case 'engine': T(50, { a: 0.5, d: 1.5, v: 0.2, to: 110, type: 'sawtooth', lp: 300 }); break;
    }
  }

  // ---------------------------------------------------------------- ambience
  bed(kind) {
    const t = this.now;
    for (const b of this.beds) { b.g.gain.setTargetAtTime(0, t, 0.4); b.s.stop(t + 2); b.o?.stop(t + 2); }
    this.beds = [];
    const layer = (f, q, v, type = 'lowpass', lfo = 0) => {
      const s = this.c.createBufferSource(), fl = this.c.createBiquadFilter(), g = this.c.createGain(), m = this.c.createGain();
      s.buffer = this.noise; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; g.gain.setTargetAtTime(v, t, 0.6);
      s.connect(fl); fl.connect(m); m.connect(g); g.connect(this.amb); s.start(t, this.r());
      let o; if (lfo) { o = this.c.createOscillator(); const og = this.c.createGain(); o.frequency.value = lfo; og.gain.value = 0.5; m.gain.value = 0.6; o.connect(og); og.connect(m.gain); o.start(t); }
      this.beds.push({ s, g, o });
    };
    const hum = (f, v) => { const o = this.c.createOscillator(), g = this.c.createGain(); o.frequency.value = f; g.gain.value = 0; g.gain.setTargetAtTime(v, t, 0.6); o.connect(g); g.connect(this.amb); o.start(t); this.beds.push({ s: o, g }); };
    if (kind === 'room') { layer(220, 0.5, 0.25); hum(60, 0.012); }
    if (kind === 'wind') { layer(400, 1.2, 0.35, 'bandpass', 0.13); layer(1200, 2, 0.05, 'bandpass', 0.21); }
    if (kind === 'city') { layer(160, 0.7, 0.5); layer(700, 1, 0.06, 'bandpass', 0.08); hum(55, 0.02); }
    if (kind === 'hum') { layer(300, 0.7, 0.2); hum(120, 0.012); hum(180.5, 0.006); }
    if (kind === 'engine') { layer(200, 1, 0.5, 'lowpass', 0.3); hum(48, 0.05); hum(96.5, 0.02); }
    if (kind === 'hall') { layer(500, 0.8, 0.12, 'bandpass', 0.4); layer(150, 0.5, 0.2); }
    if (kind === 'void') { layer(90, 2, 0.6, 'lowpass', 0.07); hum(41, 0.04); }
  }

  // ---------------------------------------------------------------- score
  padNote(n, t, dur, v, choir) {
    const c = this.c, g = c.createGain(), fl = c.createBiquadFilter();
    fl.type = choir ? 'bandpass' : 'lowpass'; fl.frequency.setValueAtTime(choir ? 700 : 400, t); fl.frequency.linearRampToValueAtTime(choir ? 1100 : 1300, t + dur * 0.5); fl.frequency.linearRampToValueAtTime(choir ? 600 : 400, t + dur); fl.Q.value = choir ? 1.2 : 0.8;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + dur * 0.35); g.gain.setValueAtTime(v, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.25);
    for (const d of [-9, 8]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n); o.detune.value = d; o.connect(fl); o.start(t); o.stop(t + dur * 1.3); }
    fl.connect(g); g.connect(this.bus || this.duckG);
  }
  // A swelling brass-like lead, the voice of the score.
  leadNote(n, t, dur, v) {
    const c = this.c, g = c.createGain(), fl = c.createBiquadFilter(), lfo = c.createOscillator(), lg = c.createGain();
    fl.type = 'lowpass'; fl.frequency.setValueAtTime(300, t); fl.frequency.linearRampToValueAtTime(2200, t + dur * 0.3); fl.frequency.exponentialRampToValueAtTime(400, t + dur * 1.4);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.5, dur * 0.3)); g.gain.linearRampToValueAtTime(v * 0.7, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1.2);
    lfo.frequency.value = 5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(12, t + dur); lfo.connect(lg);
    for (const d of [-5, 5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n); o.detune.setValueAtTime(d - 60, t); o.detune.linearRampToValueAtTime(d, t + 0.15); lg.connect(o.detune); o.connect(fl); o.start(t); o.stop(t + dur + 1.3); }
    lfo.start(t); lfo.stop(t + dur + 1.3); fl.connect(g); g.connect(this.bus || this.duckG);
  }
  // Schedule bar `i` of a score at time t. Returns its length.
  bar(name, i, t, intensity = 1) {
    const S = SCORES[name]; if (!S) return 2;
    const beat = 60 / S.bpm, len = beat * 4, ch = S.chords[i % S.chords.length], dest = this.bus || this.duckG, keep = this.at;
    this.at = t;
    this.tone(midi(ch[0]), { a: 0.3, d: len * 1.1, v: 0.16, dest, type: 'triangle', lp: 300 });
    ch.slice(1).forEach(n => this.padNote(n, t, len, 0.05 * S.pad * (S.choir ? 2.2 : 1), S.choir));
    if (S.arp) { const steps = S.arp > 1.2 ? 16 : 8; for (let k = 0; k < steps; k++) { if (S.arp < 0.6 && k % 2) continue; const n = ch[1 + ((k * 2 + (k >> 2)) % (ch.length - 1))] + 12; this.tone(midi(n), { d: beat * 0.9, v: 0.035 * Math.min(1.2, S.arp + 0.3), at: k * len / steps, dest, type: 'triangle' }); } }
    if (S.pulse) { const steps = S.pulse >= 3 ? 8 : S.pulse >= 2 ? 4 : S.pulse >= 1 ? 4 : 2; for (let k = 0; k < steps; k++) { const at = k * len / steps; if (S.pulse >= 1 || k === 0) this.tone(k % 2 ? 70 : 90, { d: 0.25, v: (k % 2 ? 0.12 : 0.22) * intensity, to: 40, at, dest }); if (S.pulse >= 2) this.tone(midi(ch[0] + 12), { d: beat * 0.4, v: 0.05, at: at + beat / 4, dest, type: 'sawtooth', lp: 500 }); if (S.pulse >= 3) this.hiss({ f: 7000, d: 0.04, v: 0.05, at: at + len / steps / 2, dest, type: 'highpass' }); } }
    if (S.lead.length && (i % 4 === 1 || i % 4 === 2 || name === 'opera')) {
      const per = name === 'opera' ? 4 : 2;
      for (let k = 0; k < per; k++) { const n = S.lead[(i * per + k) % S.lead.length]; this.leadNote(name === 'opera' ? n : n - 12, t + k * len / per, len / per * 0.9, name === 'opera' ? 0.035 : 0.04); }
    }
    this.at = keep;
    return len;
  }
}
