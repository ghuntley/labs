// Instruments, effects and the three original tunes. Works on live and offline contexts.
const mtof = m => 440 * 2 ** ((m - 69) / 12);

export const SONGS = {
  // Lazy bush shuffle in G.
  prep: { bpm: 92, swing: 0.16, root: 55, prog: [[0, 'M'], [5, 'M'], [-3, 'm'], [7, 'M'], [0, 'M'], [5, 'M'], [2, 'm'], [7, '7']],
    lead: [12, -1, 16, 14, 12, -1, 7, -1, 9, -1, 12, -1, 14, 12, -1, -1, 16, -1, 19, 16, 14, -1, 12, -1, 14, -1, 11, -1, 7, -1, -1, -1] },
  // Driving A minor for the fireground.
  fire: { bpm: 116, swing: 0, root: 57, prog: [[0, 'm'], [0, 'm'], [-4, 'M'], [-2, 'M'], [0, 'm'], [3, 'M'], [-4, 'M'], [-5, '7']],
    lead: [12, -1, -1, 15, -1, -1, 14, -1, 12, -1, 10, -1, 7, -1, -1, -1, 8, -1, -1, 12, -1, -1, 15, -1, 14, -1, 10, -1, 14, -1, -1, -1] },
  // Neon night drive in F# minor.
  chase: { bpm: 128, swing: 0, root: 54, prog: [[0, 'm'], [-4, 'M'], [3, 'M'], [-2, 'M'], [0, 'm'], [-4, 'M'], [5, 'm'], [7, 'M']],
    lead: [19, -1, 19, 22, -1, 19, 17, -1, 15, -1, 15, 17, -1, 19, -1, -1, 24, -1, 22, -1, 19, -1, 22, -1, 21, -1, 17, -1, 14, -1, 17, 18] },
};
const FX_GAIN = { click: 1.6, select: 1.5, back: 1.5, refuse: 2.6, radio: 2.2, dispatch: 2, threat: 3.5, alert: 3, pickup: 2.6, failed: 3, aid: 1.8, dayStart: 1.8, coin: 1.6, ready: 1.8, tick: 2, launch: 1.5, drop: 0.75, ram: 0.8, passed: 0.7, stamp: 0.7, kookaburra: 1.6, magpie: 1.5, windWarn: 1.5 };
const CH = { M: [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10] };

export class Synth {
  constructor(ctx, out) {
    this.ctx = ctx;
    this.out = out;
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let s = 12345;
    for (let i = 0; i < len; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; }
    this.seed = 7;
    // small room reverb
    this.verb = ctx.createConvolver();
    const ir = ctx.createBuffer(2, ctx.sampleRate * 1.6, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const a = ir.getChannelData(c); for (let i = 0; i < a.length; i++) a[i] = (this.rnd() * 2 - 1) * (1 - i / a.length) ** 3; }
    this.verb.buffer = ir;
    this.verbIn = ctx.createGain(); this.verbIn.gain.value = 0.5;
    this.verbIn.connect(this.verb); this.verb.connect(out);
    this.music = ctx.createGain(); this.music.connect(out);
    this.sfx = ctx.createGain(); this.sfx.connect(out);
    this.mwet = ctx.createGain(); this.mwet.gain.value = 0.35; this.music.connect(this.mwet); this.mwet.connect(this.verbIn);
    this.swet = ctx.createGain(); this.swet.gain.value = 0.18; this.sfx.connect(this.swet); this.swet.connect(this.verbIn);
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }

  env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  dest(bus, pan) {
    const b = bus || this.sfx;
    if (!pan || !this.ctx.createStereoPanner) return b;
    const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(b); return p;
  }
  tone(t, f, dur, { type = 'sine', vol = 0.2, a = 0.005, to = 0, bus, pan = 0, lp = 0, lpTo = 0, q = 1, detune = 0, hold = 0 } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + a + hold + dur);
    if (hold) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.setValueAtTime(vol, t + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + dur); }
    else this.env(g, t, a, vol, dur);
    let n = o;
    if (lp) {
      const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(lp, t); fl.Q.value = q;
      if (lpTo) fl.frequency.exponentialRampToValueAtTime(lpTo, t + a + hold + dur);
      o.connect(fl); n = fl;
    }
    n.connect(g); g.connect(this.dest(bus, pan));
    o.start(t); o.stop(t + a + hold + dur + 0.05);
  }
  hiss(t, dur, { vol = 0.2, a = 0.003, type = 'bandpass', f = 1000, to = 0, q = 1, bus, pan = 0, hold = 0 } = {}) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true;
    fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (to) fl.frequency.exponentialRampToValueAtTime(to, t + a + hold + dur);
    if (hold) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.setValueAtTime(vol, t + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + dur); }
    else this.env(g, t, a, vol, dur);
    s.connect(fl); fl.connect(g); g.connect(this.dest(bus, pan));
    s.start(t, this.rnd() * 1.5); s.stop(t + a + hold + dur + 0.05);
  }

  // ---- kit ----
  kick(t, v = 0.5, bus = this.music) { this.tone(t, 150, 0.28, { vol: v, to: 42, bus, a: 0.002 }); this.hiss(t, 0.012, { vol: v * 0.25, f: 3000, bus }); }
  snare(t, v = 0.25, bus = this.music) { this.hiss(t, 0.16, { vol: v, f: 1900, q: 0.7, bus }); this.tone(t, 210, 0.09, { type: 'triangle', vol: v * 0.7, to: 150, bus }); }
  hat(t, v = 0.08, open = false, bus = this.music) { this.hiss(t, open ? 0.22 : 0.04, { vol: v, type: 'highpass', f: 7500, bus, pan: 0.25 }); }
  clap(t, v = 0.2, bus = this.music) { for (let i = 0; i < 3; i++) this.hiss(t + i * 0.011, i === 2 ? 0.14 : 0.02, { vol: v, f: 1300, q: 1.2, bus }); }
  shaker(t, v = 0.05) { this.hiss(t, 0.05, { vol: v, f: 6000, q: 2, a: 0.015, bus: this.music, pan: -0.3 }); }
  pluck(t, m, v = 0.12, dur = 0.5, pan = 0, bus = this.music) {
    const f = mtof(m);
    this.tone(t, f, dur, { type: 'triangle', vol: v, bus, pan, a: 0.003 });
    this.tone(t, f * 2, dur * 0.4, { type: 'sawtooth', vol: v * 0.25, bus, pan, lp: 3000, lpTo: 500, a: 0.002 });
  }
  bass(t, m, dur, v = 0.2, type = 'triangle') {
    this.tone(t, mtof(m), dur, { type, vol: v, bus: this.music, lp: 700, lpTo: 160, a: 0.005 });
    if (type !== 'triangle' && type !== 'sine') this.tone(t, mtof(m), dur, { vol: v * 0.8, bus: this.music });
  }
  pad(t, ms, dur, v = 0.04, lp = 1200) {
    ms.forEach((m, i) => { for (const d of [-8, 8]) this.tone(t, mtof(m), dur * 0.6, { type: 'sawtooth', vol: v, a: dur * 0.25, hold: dur * 0.4, lp, bus: this.music, detune: d, pan: (i - 1) * 0.4 }); });
  }
  whistle(t, m, dur, v = 0.06) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain();
    o.frequency.setValueAtTime(mtof(m) * 0.97, t); o.frequency.exponentialRampToValueAtTime(mtof(m), t + 0.05);
    l.frequency.value = 5.5; lg.gain.value = mtof(m) * 0.008; l.connect(lg); lg.connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.04); g.gain.setValueAtTime(v, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    o.connect(g); g.connect(this.dest(this.music, 0.15));
    o.start(t); l.start(t); o.stop(t + dur + 0.12); l.stop(t + dur + 0.12);
  }
  lead(t, m, dur, v = 0.05, lp = 2600) {
    for (const d of [-10, 10]) this.tone(t, mtof(m), dur, { type: 'sawtooth', vol: v, a: 0.01, hold: dur * 0.4, lp, lpTo: lp * 0.4, bus: this.music, detune: d, pan: d / 25 });
  }
  marimba(t, m, v = 0.12, bus = this.music, pan = 0) {
    this.tone(t, mtof(m), 0.35, { vol: v, bus, pan, a: 0.002 });
    this.tone(t, mtof(m) * 4, 0.05, { vol: v * 0.3, bus, pan, a: 0.001 });
  }

  // One sixteenth note of a tune. `heat` 0..1 layers in intensity.
  stepNote(name, i, t, heat = 0.5) {
    const S = SONGS[name], six = 60 / S.bpm / 4;
    const bar = Math.floor(i / 16), s = i % 16;
    const [deg, q] = S.prog[bar % 8];
    const root = S.root + deg, ch = CH[q].map(x => root + x);
    if (S.swing && s % 4 === 2) t += six * S.swing * 2;
    const phrase = Math.floor(bar / 4) % 4;
    const li = ((bar % 4) * 8) + (s >> 1);
    const ln = s % 2 === 0 ? S.lead[li % 32] : -1;
    const lenOf = () => { let n = 1; while (n < 4 && S.lead[(li + n) % 32] === -1) n++; return n * six * 2; };
    if (name === 'prep') {
      if (s === 0 || s === 8) this.kick(t, 0.22);
      if (s === 4 || s === 12) this.hiss(t, 0.08, { vol: 0.07, f: 2500, bus: this.music });
      if (s % 2 === 0) this.shaker(t, s % 4 ? 0.05 : 0.03);
      if (s === 0) this.bass(t, root - 12, six * 5, 0.2);
      if (s === 6) this.bass(t, root - 5, six * 2, 0.14);
      if (s === 8) this.bass(t, root - 12 + (bar % 2 ? 7 : 0), six * 4, 0.18);
      if (s === 14) this.bass(t, root - 10, six * 2, 0.1);
      const pat = [0, -1, 2, 1, -1, 2, 0, -1, 1, -1, 2, -1, 0, 2, 1, -1][s];
      if (pat >= 0) this.pluck(t, ch[pat] + (s > 8 && pat === 0 ? 12 : 0), 0.075, 0.6, (pat - 1) * 0.4);
      if (s === 0) this.pad(t, ch, six * 16, 0.012, 900);
      if (ln >= 0 && (phrase === 1 || phrase === 2)) this.whistle(t, S.root + ln, lenOf() * 0.9, 0.035);
      if (ln >= 0 && phrase === 3 && s % 4 === 0) this.marimba(t, S.root + ln + 12, 0.06);
    } else if (name === 'fire') {
      const hot = heat > 0.35, blaze = heat > 0.7;
      if (s % 4 === 0) this.kick(t, hot ? 0.42 : 0.26);
      if (blaze && s === 14) this.kick(t, 0.3);
      if (hot && (s === 4 || s === 12)) { this.snare(t, 0.2); if (blaze) this.clap(t, 0.12); }
      if (s % 2 === 0 || blaze) this.hat(t, s % 4 === 2 ? 0.07 : 0.035, blaze && s % 4 === 2);
      if (bar % 4 === 3 && s >= 12 && hot) this.tone(t, 160 - (s - 12) * 22, 0.2, { vol: 0.25, to: 70, bus: this.music });
      if (s % 2 === 0) this.bass(t, root - 24 + (s === 6 || s === 14 ? 12 : 0), six * 1.8, hot ? 0.13 : 0.1, 'sawtooth');
      if (s === 0) this.pad(t, ch, six * 16, 0.02 + heat * 0.012, 700 + heat * 1200);
      const arp = [0, 1, 2, 1, 0, 2, 1, 2][s % 8];
      if (hot || s % 2 === 0) this.pluck(t, ch[arp] + 12, 0.045, 0.22, s % 2 ? 0.4 : -0.4);
      if (ln >= 0 && hot && phrase % 2 === 1) this.lead(t, S.root + ln, lenOf() * 0.8, blaze ? 0.035 : 0.025, 1800 + heat * 1500);
      if (ln >= 0 && !hot && phrase === 2 && s % 4 === 0) this.marimba(t, S.root + ln, 0.07);
    } else {
      if (s % 4 === 0) this.kick(t, 0.5);
      if (s === 4 || s === 12) { this.snare(t, 0.24); this.clap(t, 0.16); }
      if (s % 4 === 2) this.hat(t, 0.09, true); else if (s % 2) this.hat(t, 0.04);
      this.bass(t, root - 12 + (s % 2 ? 12 : 0) - (root > 57 ? 12 : 0), six * 0.9, 0.1, 'sawtooth');
      if (s === 0) this.pad(t, ch.map(m => m + 12), six * 16, 0.022, 2200);
      const arp = [0, 1, 2, 3, 2, 1, 2, 3][s % 8];
      this.tone(t, mtof((arp === 3 ? ch[0] + 12 : ch[arp]) + 12), six * 1.5, { type: 'square', vol: 0.022, lp: 3200, lpTo: 600, bus: this.music, pan: s % 2 ? 0.5 : -0.5 });
      if (ln >= 0 && phrase !== 0) this.lead(t, S.root + ln, lenOf() * 0.8, 0.035, 3500);
      if (bar % 4 === 3 && s >= 13) this.snare(t, 0.12);
    }
  }

  // ---- effects ----
  fx(name, t, o = {}) {
    const p = o.pitch || 1, v = (o.vol ?? 1) * (FX_GAIN[name] || 1), pan = o.pan || 0;
    const r = 1 + (this.rnd() - 0.5) * 0.12;
    const T = (dt, f, d, x = {}) => this.tone(t + dt, f * p, d, { pan, ...x, vol: (x.vol ?? 0.2) * v, to: x.to ? x.to * p : 0 });
    const N = (dt, d, x = {}) => this.hiss(t + dt, d, { pan, ...x, vol: (x.vol ?? 0.2) * v * ((x.type || 'bandpass') === 'bandpass' ? 2.6 : x.type === 'lowpass' && (x.f || 1000) < 1000 ? 2.2 : 1.2) });
    const bell = (dt, m, vol = 0.12, d = 0.6) => { T(dt, mtof(m), d, { vol }); T(dt, mtof(m) * 2.01, d * 0.5, { vol: vol * 0.3 }); T(dt, mtof(m) * 3, d * 0.2, { vol: vol * 0.12 }); };
    switch (name) {
      case 'click': T(0, 900 * r, 0.04, { type: 'triangle', vol: 0.12, to: 600 }); break;
      case 'select': T(0, 520, 0.06, { type: 'triangle', vol: 0.12 }); T(0.04, 780, 0.08, { type: 'triangle', vol: 0.1 }); break;
      case 'back': T(0, 600, 0.06, { type: 'triangle', vol: 0.1 }); T(0.04, 400, 0.08, { type: 'triangle', vol: 0.1 }); break;
      case 'refuse': T(0, 150, 0.09, { type: 'square', vol: 0.07, lp: 700 }); T(0.1, 120, 0.12, { type: 'square', vol: 0.07, lp: 600 }); break;
      case 'dig': N(0, 0.09, { vol: 0.22, f: 700 * r, q: 1.5 }); T(0, mtof(67 + [0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, o.n || 0)]), 0.08, { type: 'triangle', vol: 0.07 }); break;
      case 'cut':
        N(0, 0.5, { vol: 0.3, f: 400, to: 150, type: 'lowpass' }); T(0, 70, 0.45, { type: 'sawtooth', vol: 0.12, lp: 300, to: 55 });
        for (let i = 0; i < 5; i++) N(i * 0.07, 0.06, { vol: 0.15, f: 1200 + i * 200 });
        this.fx('coin', t + 0.12, { vol: (o.vol ?? 1) * 0.7 }); break;
      case 'coin': bell(0, 88, 0.06, 0.15); bell(0.06, 93, 0.07, 0.35); break;
      case 'cash': [76, 79, 84, 88].forEach((m, i) => bell(i * 0.06, m, 0.08, 0.4)); N(0, 0.2, { vol: 0.08, f: 6000, type: 'highpass' }); break;
      case 'grade':
        T(0, 60, 0.7, { type: 'sawtooth', vol: 0.13, lp: 400, to: 90, hold: 0.2 }); N(0, 0.8, { vol: 0.25, f: 500, to: 1400, q: 0.8 });
        this.fx('coin', t + 0.3, { vol: (o.vol ?? 1) * 0.7 }); break;
      case 'burnoff':
        N(0, 1.1, { vol: 0.28, f: 300, to: 1800, a: 0.15, q: 0.7 });
        for (let i = 0; i < 12; i++) N(0.1 + this.rnd() * 1, 0.015, { vol: 0.2, f: 2500 + this.rnd() * 3000, q: 3 }); break;
      case 'radio':
        N(0, 0.08, { vol: 0.12, f: 2200, q: 2 }); T(0.02, 1250, 0.05, { type: 'square', vol: 0.035, lp: 2500 }); T(0.08, 1650, 0.06, { type: 'square', vol: 0.035, lp: 2500 }); break;
      case 'dispatch':
        this.fx('radio', t, { vol: o.vol ?? 1 });
        T(0.12, 620, 0.22, { type: 'sawtooth', vol: 0.05, to: 900, lp: 1800, a: 0.03 }); T(0.36, 900, 0.25, { type: 'sawtooth', vol: 0.05, to: 620, lp: 1800, a: 0.02 });
        T(0.05, 55, 0.5, { type: 'sawtooth', vol: 0.1, to: 95, lp: 350 }); break;
      case 'ignite':
        N(0, 0.7, { vol: 0.35, f: 200, to: 1500, a: 0.08, type: 'lowpass' }); T(0, 110, 0.4, { vol: 0.25, to: 50 });
        for (let i = 0; i < 3; i++) { T(0.15 + i * 0.16, 988, 0.12, { type: 'square', vol: 0.045, lp: 3000 }); } break;
      case 'thunder': N(0, 2.2, { vol: 0.5, f: 900, to: 80, type: 'lowpass', a: 0.02 }); N(0, 0.15, { vol: 0.3, f: 3000 }); break;
      case 'launch':
        if (o.kind === 'heli') { for (let i = 0; i < 16; i++) N(i * 0.085, 0.06, { vol: 0.25 * Math.sin((i / 16) * 3.14), f: 300, type: 'lowpass' }); T(0, 400, 1.2, { vol: 0.03, to: 600, a: 0.3 }); }
        else { const big = o.kind === 'herc'; T(0, big ? 70 : 110, 1.4, { type: 'sawtooth', vol: 0.09, a: 0.5, lp: 600, to: big ? 90 : 150 }); T(0, big ? 105.5 : 166, 1.4, { type: 'sawtooth', vol: 0.06, a: 0.5, lp: 500, to: big ? 130 : 220 }); N(0, 1.4, { vol: 0.12, f: 500, a: 0.5 }); }
        break;
      case 'drop': {
        const big = o.kind === 'herc';
        N(0, big ? 1.8 : 1.1, { vol: big ? 0.6 : 0.45, f: 3500, to: 300, type: 'lowpass', a: 0.03 });
        N(0.05, big ? 1.6 : 1.0, { vol: 0.16, f: 5000, type: 'highpass', a: 0.1 });
        T(0, 120, big ? 0.7 : 0.4, { vol: big ? 0.5 : 0.3, to: 38 }); break;
      }
      case 'contained': [72, 76, 79, 84].forEach((m, i) => this.marimba(t + i * 0.07, m + (o.n ? 2 : 0), 0.16 * v, this.sfx)); bell(0.28, 91, 0.05, 0.7); break;
      case 'ready': bell(0, 81, 0.06, 0.3); bell(0.08, 86, 0.06, 0.4); break;
      case 'windWarn': for (let i = 0; i < 2; i++) { T(i * 0.5, 440, 0.4, { type: 'triangle', vol: 0.12, to: 660, a: 0.05 }); } N(0, 1.5, { vol: 0.15, f: 400, to: 1200, a: 0.6, q: 2 }); break;
      case 'wind': N(0, 2.5, { vol: 0.4, f: 300, to: 1600, a: 0.5, q: 1.5 }); N(0.4, 2, { vol: 0.2, f: 1800, to: 400, a: 0.4, q: 3 }); break;
      case 'threat': T(0, 880, 0.1, { type: 'square', vol: 0.05, lp: 2500 }); T(0.14, 880, 0.1, { type: 'square', vol: 0.05, lp: 2500 }); break;
      case 'lost': [64, 60, 57].forEach((m, i) => T(i * 0.18, mtof(m), 0.5, { type: 'triangle', vol: 0.16 })); N(0, 0.8, { vol: 0.2, f: 300, type: 'lowpass' }); break;
      case 'paper': N(0, 0.12, { vol: 0.15, f: 3000, to: 5000, a: 0.03 }); T(0.05, 300, 0.08, { vol: 0.15, to: 200 }); break;
      case 'stamp': T(0, 140, 0.15, { vol: 0.4, to: 60 }); N(0, 0.08, { vol: 0.3, f: 900 }); break;
      case 'good': [67, 71, 74, 79].forEach((m, i) => this.marimba(t + i * 0.06, m, 0.14 * v, this.sfx)); break;
      case 'meh': this.marimba(t, 67, 0.14 * v, this.sfx); this.marimba(t + 0.12, 66, 0.14 * v, this.sfx); this.marimba(t + 0.24, 63, 0.14 * v, this.sfx); break;
      case 'sizzle': N(0, 1.2, { vol: 0.12, f: 5000, type: 'highpass', a: 0.1 }); for (let i = 0; i < 10; i++) N(this.rnd(), 0.01, { vol: 0.2, f: 4000 }); break;
      case 'aid': [67, 74, 79].forEach((m, i) => T(i * 0.1, mtof(m), 0.4, { type: 'sawtooth', vol: 0.05, lp: 2500, hold: 0.05 })); bell(0.3, 91, 0.07); break;
      case 'dayStart':
        for (let i = 0; i < 6; i++) { T(i * 0.09, 1320, 0.5, { vol: 0.07 }); T(i * 0.09, 1320 * 2.76, 0.25, { vol: 0.03 }); }
        break;
      case 'dayEnd': [60, 64, 67, 72, 76].forEach((m, i) => { bell(i * 0.1, m + 7, 0.09, 0.9); }); [48, 55, 64].forEach(m => T(0.4, mtof(m + 7), 1.4, { type: 'triangle', vol: 0.1, a: 0.05 })); break;
      case 'fanfare':
        [[67, 0], [67, 0.12], [67, 0.24], [72, 0.36], [76, 0.7], [79, 0.9]].forEach(([m, d], i) => { for (const dt of [-6, 6]) T(d, mtof(m), i === 5 ? 1.4 : 0.3, { type: 'sawtooth', vol: 0.06, lp: 3000, detune: dt, hold: i === 5 ? 0.5 : 0.05 }); });
        [48, 55, 60, 64].forEach(m => T(0.9, mtof(m), 1.8, { type: 'triangle', vol: 0.1, hold: 0.4 })); break;
      case 'tick': T(0, 1800, 0.02, { type: 'square', vol: 0.025, lp: 4000 }); break;
      case 'alert': for (let i = 0; i < 4; i++) T(i * 0.18, i % 2 ? 660 : 880, 0.16, { type: 'sawtooth', vol: 0.06, lp: 2400, hold: 0.08 }); break;
      // chase
      case 'ram': T(0, 130, 0.3, { vol: 0.55, to: 40 }); N(0, 0.3, { vol: 0.45, f: 1800, to: 400 }); N(0.02, 0.25, { vol: 0.15, f: 4500, q: 4 }); T(0, 320 * r, 0.2, { type: 'square', vol: 0.06, lp: 1500, to: 200 }); if (o.n) { bell(0.08, 84, 0.08, 0.3); bell(0.15, 91, 0.08, 0.4); } break;
      case 'crash': T(0, 100, 0.25, { vol: 0.4, to: 40 }); N(0, 0.35, { vol: 0.35, f: 1200 * r, to: 200 }); break;
      case 'smash': N(0, 0.15, { vol: 0.25, f: (o.kind === 'hay' ? 600 : 2000) * r }); T(0, (o.kind === 'bin' ? 300 : 500) * r, 0.1, { type: 'triangle', vol: 0.12, to: 150 }); break;
      case 'boost': N(0, 0.8, { vol: 0.3, f: 400, to: 4000, a: 0.05 }); T(0, 100, 0.6, { type: 'sawtooth', vol: 0.1, to: 400, lp: 1500 }); break;
      case 'near': N(0, 0.3, { vol: 0.25, f: 2500, to: 500, a: 0.08 }); bell(0.05, 93, 0.04, 0.2); break;
      case 'pickup': [78, 85, 90].forEach((m, i) => T(i * 0.05, mtof(m), 0.15, { type: 'square', vol: 0.05, lp: 4000 })); break;
      case 'star': [85, 90].forEach((m, i) => { T(i * 0.1, mtof(m), 0.4, { type: 'square', vol: 0.05, lp: 5000 }); bell(i * 0.1, m, 0.08); }); break;
      case 'passed': {
        const seq = [[54, 0, 0.15], [57, 0.15, 0.15], [61, 0.3, 0.15], [66, 0.45, 1.6]];
        for (const [m, d, l] of seq) for (const dt of [-9, 9]) T(d, mtof(m + 12), l + 0.2, { type: 'sawtooth', vol: 0.06, lp: 4000, lpTo: 800, detune: dt, hold: l * 0.5 });
        for (const m of [42, 54, 61, 64, 69]) T(0.45, mtof(m), 2, { type: m < 50 ? 'sine' : 'sawtooth', vol: m < 50 ? 0.4 : 0.04, lp: 2000, hold: 0.6 });
        T(0.45, 150, 0.6, { vol: 0.6, to: 35 }); N(0.45, 1.5, { vol: 0.15, f: 6000, type: 'highpass' });
        break;
      }
      case 'failed': [66, 65, 64, 61].forEach((m, i) => T(i * 0.25, mtof(m), i === 3 ? 1.2 : 0.25, { type: 'sawtooth', vol: 0.07, lp: 1200, hold: i === 3 ? 0.4 : 0.1, to: i === 3 ? mtof(m - 2) : 0 })); break;
      case 'kookaburra':
        for (let i = 0; i < 9; i++) { const up = i < 5; T(i * 0.11 + (i > 4 ? 0.1 : 0), (up ? 700 + i * 90 : 1300 - (i - 5) * 120) * r, 0.08, { type: 'triangle', vol: 0.035, to: up ? 1200 + i * 80 : 700, a: 0.02 }); }
        break;
      case 'magpie': [0, 4, 2, 7, 9, 4].forEach((n, i) => T(i * 0.13, mtof(84 + n), 0.12, { vol: 0.035, to: mtof(86 + n + (i % 2 ? -5 : 3)), a: 0.03 })); break;
    }
  }
}
