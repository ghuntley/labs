// Every sound in the game, synthesized. Works on live and offline contexts.

export const midi = n => 440 * Math.pow(2, (n - 69) / 12);

export class Synth {
  constructor(ctx, out, rand = Math.random) {
    this.ctx = ctx;
    this.rand = rand;
    this.out = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    this.out.connect(comp); comp.connect(out);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.8; this.sfx.connect(this.out);
    this.music = ctx.createGain(); this.music.gain.value = 0.5;
    this.duckG = ctx.createGain();
    this.music.connect(this.duckG); this.duckG.connect(this.out);
    // Small shared room.
    this.verb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 1.4), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = rnd() * Math.pow(1 - i / len, 3.2); }
    this.verb.buffer = ir;
    this.verbIn = ctx.createGain(); this.verbIn.gain.value = 0.22;
    this.verbIn.connect(this.verb); this.verb.connect(this.out);
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = rnd();
    this.when = null; // fixed start time for offline rendering
    this.dest = null;
  }
  get now() { return this.when ?? this.ctx.currentTime; }
  vary(a = 0.06) { return 1 + (this.rand() * 2 - 1) * a; }

  bus(pan = 0, wet = 0, dest) {
    const g = this.ctx.createGain();
    let node = g;
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); node = p; }
    node.connect(dest ?? this.dest ?? this.sfx);
    if (wet) { const w = this.ctx.createGain(); w.gain.value = wet; node.connect(w); w.connect(this.verbIn); }
    return g;
  }
  env(g, t, a, peak, dur, hold = 0) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    if (hold) g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + dur);
    return t + a + hold + dur;
  }
  // tone({f, f2, type, dur, vol, at, a, lp, pan, wet, vib})
  tone(o) {
    const c = this.ctx, t = this.now + (o.at ?? 0);
    const osc = c.createOscillator();
    osc.type = o.type ?? 'sine';
    const dur = o.dur ?? 0.15;
    osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.slide ?? dur));
    if (o.detune) osc.detune.value = o.detune;
    const g = c.createGain();
    const end = this.env(g, t, o.a ?? 0.004, o.vol ?? 0.2, dur, o.hold ?? 0);
    let node = osc;
    if (o.lp) {
      const f = c.createBiquadFilter(); f.type = o.ft ?? 'lowpass'; f.frequency.setValueAtTime(o.lp, t); f.Q.value = o.q ?? 1;
      if (o.lp2) f.frequency.exponentialRampToValueAtTime(o.lp2, t + dur);
      node.connect(f); node = f;
    }
    if (o.vib) {
      const l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = o.vib; lg.gain.value = o.vibAmt ?? o.f * 0.03;
      l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(end + 0.02);
    }
    if (o.am) { // amplitude chop, for croaks and buzzes
      const am = c.createGain(); am.gain.value = 0.5;
      const l = c.createOscillator(), lg = c.createGain();
      l.type = 'square'; l.frequency.value = o.am; lg.gain.value = 0.5;
      l.connect(lg); lg.connect(am.gain); l.start(t); l.stop(end + 0.02);
      node.connect(am); node = am;
    }
    node.connect(g);
    g.connect(o.bus ?? this.bus(o.pan, o.wet));
    osc.start(t); osc.stop(end + 0.02);
  }
  noise(o) {
    const c = this.ctx, t = this.now + (o.at ?? 0);
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = o.ft ?? 'bandpass'; f.Q.value = o.q ?? 1;
    const dur = o.dur ?? 0.2;
    f.frequency.setValueAtTime(o.f ?? 1000, t);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + dur + (o.a ?? 0));
    const g = c.createGain();
    const end = this.env(g, t, o.a ?? 0.003, o.vol ?? 0.2, dur, o.hold ?? 0);
    src.connect(f); f.connect(g); g.connect(o.bus ?? this.bus(o.pan, o.wet));
    src.start(t, this.rand() * 1.5); src.stop(end + 0.02);
  }
  duck(amount = 0.5, dur = 0.4) {
    const g = this.duckG.gain, t = this.now;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(amount, t, 0.02);
    g.setTargetAtTime(1, t + dur, 0.25);
  }

  // ------------------------------------------------------------ instruments
  marimba(n, at, vol = 0.2, bus, pan) {
    const f = midi(n);
    this.tone({ f, at, vol, dur: 0.32, bus, pan, wet: bus ? 0 : 0.3 });
    this.tone({ f: f * 4, at, vol: vol * 0.25, dur: 0.05, bus, pan });
  }
  pluck(n, at, vol = 0.15, bus, dur = 0.25) {
    this.tone({ f: midi(n), at, vol, dur, type: 'triangle', bus, lp: 3000, lp2: 500 });
    this.tone({ f: midi(n) * 2, at, vol: vol * 0.3, dur: dur * 0.5, type: 'square', bus, lp: 2200, lp2: 400 });
  }
  bell(n, at, vol = 0.12, bus, dur = 0.7) {
    const f = midi(n);
    this.tone({ f, at, vol, dur, bus, wet: bus ? 0 : 0.5 });
    this.tone({ f: f * 2.76, at, vol: vol * 0.3, dur: dur * 0.4, bus });
    this.tone({ f: f * 5.4, at, vol: vol * 0.12, dur: dur * 0.15, bus });
  }
  croak(at = 0, pitch = 1, vol = 0.22, pan = 0) {
    // "rib-bit": two buzzy formant pulses.
    for (const [d, f, len] of [[0, 150, 0.07], [0.1, 190, 0.13]]) {
      this.tone({ f: f * pitch, f2: f * 1.35 * pitch, at: at + d, type: 'sawtooth', vol, dur: len, hold: 0.03, a: 0.01, lp: 900 * pitch, lp2: 1500 * pitch, ft: 'bandpass', q: 2.5, am: 38, pan });
      this.tone({ f: f * pitch, f2: f * 1.3 * pitch, at: at + d, type: 'square', vol: vol * 0.35, dur: len, lp: 500, am: 38, pan });
    }
  }

  // ------------------------------------------------------------ effects
  play(name, o = {}) {
    const fn = SFX[name];
    if (!fn) return;
    const trim = TRIM[name];
    if (trim) {
      this.trims ??= {};
      if (!this.trims[name]) { const g = (this.trims[name] = this.ctx.createGain()); g.gain.value = trim; g.connect(this.sfx); }
      this.dest = this.trims[name];
    }
    try { fn(this, o); } finally { this.dest = null; }
  }
}

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
export const step = (i, root = 72) => root + PENTA[Math.max(0, Math.min(PENTA.length - 1, i))];

// Mix balance, measured against the music bed.
const TRIM = { hop: 2.6, land: 1.5, charge: 1.8, tongue: 1.8, whiff: 1.6, near: 2.2, grab: 1.6, mult: 2, squawk: 2.6, croak: 2.4, power: 2,
  bellXing: 1.8, pass: 1.8, count: 2.2, click: 1.5, back: 1.5, refuse: 1.2, heart: 0.6, pop: 0.6, splat: 0.8, trainHit: 0.75, bowl: 0.75, best: 0.7, charged: 0.8, horn: 0.8, tick: 1.5 };

const SFX = {
  hop(s, { v = 1, pan = 0 }) {
    const k = s.vary(0.08);
    s.tone({ f: 260 * k, f2: 620 * k, dur: 0.1, hold: 0.02, slide: 0.08, vol: 0.2 * v, pan });
    s.tone({ f: 520 * k, f2: 900 * k, dur: 0.04, vol: 0.05 * v, type: 'triangle', pan });
  },
  land(s, { surface, big, v = 1 }) {
    const k = s.vary(0.1);
    if (surface === 'river' || surface === 'pond') {
      s.tone({ f: (surface === 'pond' ? 300 : 170) * k, f2: 110 * k, dur: 0.12, vol: 0.26 * v });
      s.tone({ f: 420 * k, f2: 700 * k, dur: 0.07, at: 0.03, vol: 0.08 * v });
      s.noise({ f: 1800, dur: 0.12, vol: 0.06 * v, q: 0.8 });
    } else {
      s.tone({ f: 150 * k, f2: 70, dur: big ? 0.16 : 0.07, vol: (big ? 0.34 : 0.16) * v });
      s.noise({ f: surface === 'grass' ? 2400 : 1200, ft: 'lowpass', dur: big ? 0.14 : 0.05, vol: (big ? 0.16 : 0.07) * v });
    }
  },
  charge(s) { s.tone({ f: 180, f2: 520, dur: 0.42, a: 0.03, vol: 0.07, type: 'triangle', vib: 22, vibAmt: 14 }); },
  charged(s, { tiles }) { s.marimba(tiles === 4 ? 84 : 79, 0, 0.16); if (tiles === 4) s.bell(91, 0.03, 0.06, null, 0.3); },
  leap(s, { tiles = 2 }) {
    const k = s.vary(0.05);
    s.tone({ f: 200 * k, f2: (700 + tiles * 120) * k, dur: 0.26, slide: 0.18, vol: 0.2, vib: 30, vibAmt: 40 });
    s.tone({ f: 400 * k, f2: 1300, dur: 0.15, vol: 0.06, type: 'triangle' });
    s.noise({ f: 600, f2: 3000, dur: 0.25, a: 0.05, vol: 0.1, q: 1.2 });
  },
  refuse(s) { s.tone({ f: 140, f2: 110, dur: 0.07, vol: 0.14, type: 'triangle' }); s.noise({ f: 500, dur: 0.04, vol: 0.08 }); },
  nospring(s) { s.tone({ f: 300, f2: 200, dur: 0.08, vol: 0.08, type: 'square', lp: 900 }); s.tone({ f: 240, f2: 160, at: 0.08, dur: 0.1, vol: 0.08, type: 'square', lp: 900 }); },
  spring(s) { s.tone({ f: 900, f2: 1400, dur: 0.06, vol: 0.035 }); },
  tongue(s, { v = 1 }) {
    const k = s.vary(0.08);
    s.tone({ f: 500 * k, f2: 1800 * k, dur: 0.07, vol: 0.13 * v });
    s.noise({ f: 2500, f2: 5000, dur: 0.05, vol: 0.07 * v, q: 2 });
  },
  whiff(s) { s.tone({ f: 700, f2: 300, dur: 0.1, vol: 0.08 }); s.noise({ f: 1500, f2: 700, dur: 0.08, vol: 0.06 }); },
  gulp(s, { n = 0, root = 72 }) {
    s.tone({ f: 700, f2: 180, dur: 0.08, vol: 0.2 });
    s.tone({ f: 200, f2: 420, at: 0.07, dur: 0.07, vol: 0.14 });
    s.marimba(step(n, root), 0.05, 0.17);
  },
  gold(s, { root = 72 }) {
    s.duck(0.5, 0.6);
    [0, 2, 4, 5, 7, 9].forEach((d, i) => s.bell(step(d, root), i * 0.055, 0.11));
    s.noise({ f: 6000, ft: 'highpass', dur: 0.6, vol: 0.05, at: 0.1 });
  },
  grab(s) {
    s.tone({ f: 400, f2: 1500, dur: 0.06, vol: 0.14 });
    s.tone({ f: 160, f2: 900, at: 0.05, dur: 0.28, vol: 0.16, type: 'triangle', vib: 18, vibAmt: 30 });
    s.noise({ f: 400, f2: 2500, at: 0.05, dur: 0.28, a: 0.08, vol: 0.12 });
  },
  stunt(s, { n = 0, root = 72 }) {
    s.marimba(step(n, root), 0, 0.16);
    s.marimba(step(n + 2, root), 0.06, 0.16);
    s.bell(step(n + 4, root), 0.12, 0.06, null, 0.4);
  },
  honk(s, { pan = 0, big = false, v = 1 }) {
    const f = (big ? 180 : 330) * s.vary(0.12);
    const beeps = big ? [[0, 0.3]] : [[0, 0.08], [0.13, 0.14]];
    for (const [at, d] of beeps) for (const m of [1, 1.26]) s.tone({ f: f * m, at, type: 'square', vol: 0.05 * v, dur: 0.05, hold: d, a: 0.01, lp: 1400, pan });
  },
  near(s, { close, pan = 0 }) {
    s.noise({ f: 500, f2: 2600, dur: 0.22, a: 0.06, vol: close ? 0.3 : 0.2, q: 1.5, pan });
    // A startled little "wheep!"
    s.tone({ f: 700, f2: 1500, at: 0.04, dur: 0.1, vol: 0.12, type: 'triangle' });
    s.tone({ f: 1500, f2: 1000, at: 0.14, dur: 0.1, vol: 0.1, type: 'triangle' });
    if (close) s.tone({ f: 1200, f2: 2400, at: 0.1, dur: 0.25, vol: 0.06, vib: 12, vibAmt: 80 });
  },
  leapfrog(s, { root = 72 }) {
    s.tone({ f: 220, f2: 880, dur: 0.25, vol: 0.2, vib: 25, vibAmt: 50 });
    [2, 4, 5].forEach((d, i) => s.marimba(step(d, root), 0.1 + i * 0.06, 0.16));
    s.croak(0.28, 1.3, 0.16);
  },
  mult(s, { m = 2, root = 72 }) { [0, 2, 4].forEach((d, i) => s.tone({ f: midi(step(d + m, root)), at: i * 0.05, dur: 0.14, vol: 0.06, type: 'square', lp: 3500 })); },
  bonk(s) {
    s.tone({ f: 320, f2: 90, dur: 0.18, vol: 0.3, type: 'triangle' });
    s.tone({ f: 1200, f2: 500, dur: 0.3, at: 0.05, vol: 0.06, vib: 14, vibAmt: 120 });
    s.noise({ f: 900, dur: 0.08, vol: 0.2 });
  },
  splash(s, { big = true, v = 1 }) {
    s.noise({ f: 3000, f2: 400, ft: 'lowpass', dur: big ? 0.6 : 0.3, vol: (big ? 0.4 : 0.22) * v });
    s.tone({ f: 300, f2: 90, dur: 0.15, vol: 0.25 * v });
    for (let i = 0; i < (big ? 6 : 3); i++) s.tone({ f: 400 + s.rand() * 500, f2: 1200 + s.rand() * 600, at: 0.1 + i * 0.07 + s.rand() * 0.04, dur: 0.05, vol: 0.07 * v });
  },
  splat(s) {
    s.duck(0.35, 0.6);
    s.tone({ f: 160, f2: 40, dur: 0.3, vol: 0.5 });
    s.noise({ f: 2000, f2: 200, ft: 'lowpass', dur: 0.3, vol: 0.45 });
    s.tone({ f: 900, f2: 200, dur: 0.18, vol: 0.14, type: 'square', lp: 2000 }); // squeak
    // Tweety dizzy birds.
    for (let i = 0; i < 4; i++) s.tone({ f: 2200, f2: 3000, at: 0.35 + i * 0.11, dur: 0.06, vol: 0.04 });
  },
  trainHit(s) {
    s.duck(0.3, 0.8);
    s.tone({ f: 140, f2: 35, dur: 0.5, vol: 0.55 });
    s.noise({ f: 3000, f2: 200, ft: 'lowpass', dur: 0.6, vol: 0.5 });
    s.tone({ f: 1800, f2: 300, at: 0.1, dur: 0.7, vol: 0.1, slide: 0.7 }); // falling whistle
  },
  squawk(s, { v = 1 }) {
    for (const at of [0, 0.22]) {
      s.tone({ f: 520, f2: 380, at, type: 'sawtooth', dur: 0.16, hold: 0.05, vol: 0.13 * v, lp: 1600, ft: 'bandpass', q: 1.5, vib: 45, vibAmt: 60 });
      s.noise({ f: 1800, at, dur: 0.18, vol: 0.1 * v, q: 3 });
    }
  },
  respawn(s) { s.tone({ f: 300, f2: 900, dur: 0.14, vol: 0.13 }); s.marimba(84, 0.12, 0.1); },
  power(s, { kind }) {
    s.duck(0.5, 0.5);
    if (kind === 'frenzy') {
      s.tone({ f: 150, f2: 1200, dur: 0.5, slide: 0.45, type: 'sawtooth', vol: 0.1, lp: 800, lp2: 5000 });
      [0, 4, 7, 12, 16, 19, 24].forEach((d, i) => s.tone({ f: midi(60 + d), at: i * 0.045, dur: 0.12, type: 'square', vol: 0.06, lp: 3000 }));
    } else {
      [0, 1, 2].forEach(i => s.tone({ f: 300 + i * 200, f2: 900 + i * 300, at: i * 0.07, dur: 0.1, vol: 0.15 }));
    }
  },
  pop(s) { s.tone({ f: 400, f2: 1600, dur: 0.05, vol: 0.3 }); s.noise({ f: 3000, dur: 0.08, vol: 0.2 }); },
  bowl(s) {
    s.tone({ f: 200, f2: 50, dur: 0.25, vol: 0.4 });
    s.noise({ f: 2500, f2: 500, dur: 0.25, vol: 0.3 });
    s.tone({ f: 500, f2: 1400, at: 0.05, dur: 0.3, vol: 0.1, type: 'triangle' });
    for (const f of [523, 1187, 1730]) s.tone({ f: f * s.vary(0.1), dur: 0.25, vol: 0.05, type: 'square', lp: 3000 });
  },
  warnTick(s) { s.tone({ f: 1000, dur: 0.05, vol: 0.06, type: 'square', lp: 2500 }); },
  bellXing(s, { v = 1, pan = 0 }) {
    for (const [m, a] of [[1, 1], [2.76, 0.4], [5.4, 0.2]]) s.tone({ f: 880 * m, dur: 0.35, vol: 0.07 * a * v, pan });
  },
  horn(s, { v = 1, pan = 0 }) {
    for (const f of [233, 277, 349]) {
      s.tone({ f, type: 'sawtooth', a: 0.05, hold: 0.5, dur: 0.3, vol: 0.06 * v, lp: 1200, pan, wet: 0.4 });
      s.tone({ f: f * 1.005, type: 'square', a: 0.05, hold: 0.5, dur: 0.3, vol: 0.03 * v, lp: 900, pan });
    }
  },
  rumble(s, { v = 1, pan = 0 }) {
    s.duck(0.6, 1);
    s.noise({ f: 300, f2: 900, ft: 'lowpass', a: 0.3, hold: 0.5, dur: 0.8, vol: 0.5 * v, pan });
    s.noise({ f: 2500, a: 0.3, hold: 0.4, dur: 0.6, vol: 0.06 * v, pan });
    for (let i = 0; i < 10; i++) s.noise({ f: 1200, at: 0.2 + i * 0.09 + (i % 2) * 0.03, dur: 0.04, vol: 0.15 * v, q: 2 });
  },
  pass(s, { v = 1, pan = 0 }) { s.noise({ f: 300, f2: 900, a: 0.15, dur: 0.3, vol: 0.12 * v, q: 1, pan }); },
  gate(s, { root = 72 }) {
    s.duck(0.4, 1.2);
    const mel = [0, 4, 7, 12, 7, 12, 16];
    const at = [0, 0.09, 0.18, 0.27, 0.45, 0.54, 0.63];
    mel.forEach((d, i) => {
      s.tone({ f: midi(root + d), at: at[i], type: 'square', dur: i === 6 ? 0.6 : 0.12, vol: 0.06, lp: 3200, wet: 0.4 });
      s.tone({ f: midi(root + d - 12), at: at[i], type: 'triangle', dur: i === 6 ? 0.7 : 0.14, vol: 0.16 });
    });
    s.noise({ f: 5000, ft: 'highpass', at: 0.63, dur: 0.8, vol: 0.08 });
    s.tone({ f: 120, f2: 50, at: 0.63, dur: 0.3, vol: 0.4 });
  },
  mission(s) { [76, 79, 84, 88].forEach((n, i) => s.bell(n, i * 0.08, 0.1, null, 0.6)); },
  over(s) {
    s.duck(0.2, 1.6);
    [[67, 0], [66, 0.25], [65, 0.5], [64, 0.75]].forEach(([n, at], i) =>
      s.tone({ f: midi(n - 12), f2: i === 3 ? midi(n - 14) : 0, slide: 0.8, at, type: 'sawtooth', a: 0.03, hold: i === 3 ? 0.5 : 0.12, dur: 0.2 + (i === 3 ? 0.3 : 0), vol: 0.1, lp: 700, lp2: 1400, vib: i === 3 ? 6 : 0, vibAmt: 6 }));
  },
  best(s) { s.duck(0.3, 1.4); [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => { s.bell(n + 12, i * 0.07, 0.08); s.marimba(n, i * 0.07, 0.15); }); },
  count(s, { go }) {
    if (go) { [72, 76, 79, 84].forEach(n => s.tone({ f: midi(n), type: 'square', dur: 0.5, vol: 0.05, lp: 3000, wet: 0.3 })); s.croak(0.05, 1.2, 0.2); }
    else s.tone({ f: midi(72), type: 'square', dur: 0.15, vol: 0.07, lp: 2500 });
  },
  croak(s, { pitch = 1, v = 1, pan = 0 }) { s.croak(0, pitch * s.vary(0.05), 0.3 * v, pan); },
  click(s) { s.tone({ f: 500, f2: 800, dur: 0.05, vol: 0.12 }); },
  back(s) { s.tone({ f: 600, f2: 380, dur: 0.06, vol: 0.1 }); },
  tick(s) { s.tone({ f: 1300, dur: 0.025, vol: 0.04, type: 'triangle' }); },
  heart(s) { s.tone({ f: 90, f2: 50, dur: 0.12, vol: 0.35 }); s.tone({ f: 90, f2: 50, at: 0.16, dur: 0.12, vol: 0.25 }); },
};
