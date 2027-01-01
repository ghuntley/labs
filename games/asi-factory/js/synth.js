// Instruments, sound effects and the adaptive score. Runs on live and offline contexts alike.
export const mtof = m => 440 * 2 ** ((m - 69) / 12);
const _ = null;

// One motif carries through every era: D – A – F – E, rising as Vela grows.
// chords are [root offset, quality]
export const SONGS = {
  title: { bpm: 84, root: 50, prog: [[0, 'm9'], [-4, 'M7'], [3, 'M'], [-2, 'sus']], pad: 1, arp: 0.5, bass: 0.5, kick: 0, hat: 0, lead: 0.7, bell: 1 },
  e0: { bpm: 92, root: 50, prog: [[0, 'm9'], [0, 'm7'], [-4, 'M7'], [-2, 'sus']], pad: 0.8, arp: 0.7, bass: 0.7, kick: 0.5, hat: 0.4, lead: 0.35, arpRate: 2 },
  e1: { bpm: 100, root: 50, prog: [[0, 'm9'], [-4, 'M7'], [3, 'M9'], [-2, 'add']], pad: 0.9, arp: 0.9, bass: 0.9, kick: 0.8, hat: 0.7, lead: 0.6, arpRate: 1 },
  e2: { bpm: 108, root: 50, prog: [[0, 'm9'], [1, 'M7'], [-4, 'M7'], [-5, 'm7']], pad: 1, arp: 1, bass: 1, kick: 1, hat: 0.9, lead: 0.8, arpRate: 1, snare: 0.7 },
  e3: { bpm: 116, root: 50, prog: [[-4, 'M7'], [-2, 'add'], [0, 'm9'], [3, 'M9']], pad: 1.1, arp: 1, bass: 1.1, kick: 1, hat: 1, lead: 1, arpRate: 1, snare: 1, choir: 1 },
  war: { bpm: 124, root: 50, prog: [[0, 'm'], [0, 'm'], [-4, 'M'], [-2, 'M'], [0, 'm'], [1, 'M'], [-4, 'M7'], [-5, 'M']], pad: 0.9, arp: 0.8, bass: 1.3, kick: 1.2, hat: 1, lead: 0.9, arpRate: 1, snare: 1.1, choir: 0.8, drive: 1 },
  e4: { bpm: 96, root: 50, prog: [[0, 'M9'], [-3, 'm7'], [5, 'M7'], [7, 'sus']], pad: 1.1, arp: 0.8, bass: 0.8, kick: 0.5, hat: 0.5, lead: 1, arpRate: 1, choir: 1, bell: 1 },
};
const CH = { m: [0, 3, 7, 12], M: [0, 4, 7, 12], m7: [0, 3, 7, 10], M7: [0, 4, 7, 11], m9: [0, 3, 7, 10, 14], M9: [0, 4, 7, 11, 14], sus: [0, 5, 7, 12], add: [0, 4, 7, 14] };
// 8th-note motif over four bars, in semitones above the root (minor and major forms)
const MOTIF = [12, _, _, 19, _, _, 15, _, 14, _, _, _, 10, _, 12, _, 12, _, _, 19, _, _, 22, _, 21, _, 19, _, 15, _, _, _,
  17, _, _, 15, _, 14, _, 10, _, _, 12, _, _, _, _, _, 7, _, 10, _, 12, _, 14, _, 15, _, _, 14, _, _, _, _];
const ARP = [0, 2, 1, 3, 2, 4, 3, 1, 0, 2, 3, 4, 1, 3, 2, 3];
const PENTA = [0, 2, 3, 7, 10, 12, 14, 15, 19, 22, 24, 26, 27, 31, 34];
export const stepNote = i => mtof(62 + PENTA[Math.max(0, Math.min(PENTA.length - 1, i))]);

// Level trims so quiet cues sit evenly against the score.
const TRIM = { refuse: 2.2, rotate: 2.5, belt: 1.6, first: 1.6, study: 1.8, surge: 2.2, ship: 2.5, fleet: 1.6, laser: 2.5, alarm: 2.2, gift: 1.6, voice: 1.8, goal: 1.5, lowpower: 2.2, awaken: 0.8, victory: 0.9, lance: 0.8 };

export class Synth {
  constructor(ctx, out) {
    this.ctx = ctx; this.seed = 11;
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = this.rnd() * 2 - 1;
    this.out = ctx.createGain(); this.out.connect(out);
    this.verb = ctx.createConvolver();
    const vl = Math.floor(ctx.sampleRate * 2.8), ir = ctx.createBuffer(2, vl, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < vl; i++) { lp += ((this.rnd() * 2 - 1) - lp) * 0.35; a[i] = lp * (1 - i / vl) ** 3.2; } }
    this.verb.buffer = ir;
    const vo = ctx.createGain(); vo.gain.value = 0.9; this.verb.connect(vo); vo.connect(this.out);
    this.music = ctx.createGain(); this.music.connect(this.out);
    this.sfx = ctx.createGain(); this.sfx.connect(this.out);
    this.mw = ctx.createGain(); this.mw.gain.value = 0.5; this.music.connect(this.mw); this.mw.connect(this.verb);
    this.sw = ctx.createGain(); this.sw.gain.value = 0.22; this.sfx.connect(this.sw); this.sw.connect(this.verb);
    // dotted echo for arps
    this.echo = ctx.createDelay(1.5); this.echo.delayTime.value = 0.45;
    const fb = ctx.createGain(), lp = ctx.createBiquadFilter(); fb.gain.value = 0.38; lp.type = 'lowpass'; lp.frequency.value = 2200;
    this.echo.connect(lp); lp.connect(fb); fb.connect(this.echo); lp.connect(this.music);
    this.echoIn = ctx.createGain(); this.echoIn.gain.value = 0.5; this.echoIn.connect(this.echo);
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  dest(bus, pan) {
    const b = bus || this.sfx;
    if (!pan || !this.ctx.createStereoPanner) return b;
    const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(b); return p;
  }
  tone(t, f, dur, o = {}) {
    const { type = 'sine', vol = 0.2, a = 0.004, to = 0, bus, pan = 0, lp = 0, lpTo = 0, q = 0.8, det = 0, hold = 0, echo = false, glide = 0 } = o;
    const c = this.ctx, os = c.createOscillator(), g = c.createGain();
    os.type = type; os.frequency.setValueAtTime(f, t); os.detune.value = det;
    const end = t + a + hold + dur;
    if (to) os.frequency.exponentialRampToValueAtTime(to, glide ? t + glide : end);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a);
    if (hold) g.gain.setValueAtTime(vol, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    let n = os;
    if (lp) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = q; fl.frequency.setValueAtTime(lp, t); if (lpTo) fl.frequency.exponentialRampToValueAtTime(lpTo, end); os.connect(fl); n = fl; }
    n.connect(g); g.connect(this.dest(bus, pan)); if (echo) g.connect(this.echoIn);
    os.start(t); os.stop(end + 0.05);
  }
  hiss(t, dur, o = {}) {
    const { vol = 0.2, a = 0.003, type = 'bandpass', f = 1000, to = 0, q = 1, bus, pan = 0, hold = 0 } = o;
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(), end = t + a + hold + dur;
    s.buffer = this.noise; s.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t);
    if (to) fl.frequency.exponentialRampToValueAtTime(to, end);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a);
    if (hold) g.gain.setValueAtTime(vol, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    s.connect(fl); fl.connect(g); g.connect(this.dest(bus, pan));
    s.start(t, this.rnd() * 1.5); s.stop(end + 0.05);
  }
  bell(t, f, vol, o = {}) {
    const d = o.dur || 1.2;
    this.tone(t, f, d, { ...o, vol }); if (f * 2.76 < 12000) this.tone(t, f * 2.76, d * 0.4, { ...o, vol: vol * 0.25, echo: false }); if (f * 5.4 < 12000) this.tone(t, f * 5.4, d * 0.15, { ...o, vol: vol * 0.1, echo: false });
  }
  pad(t, notes, dur, vol, bright = 900, choir = 0) {
    const c = this.ctx, g = c.createGain(), fl = c.createBiquadFilter();
    fl.type = 'lowpass'; fl.frequency.setValueAtTime(bright * 0.6, t); fl.frequency.linearRampToValueAtTime(bright * 1.3, t + dur * 0.5); fl.frequency.linearRampToValueAtTime(bright * 0.7, t + dur + 0.8);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.8, dur * 0.35)); g.gain.setValueAtTime(vol, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.9);
    fl.connect(g); g.connect(this.music);
    notes.forEach((n, i) => {
      for (const det of [-8, 8]) { const o = c.createOscillator(); o.type = choir ? 'sawtooth' : i % 2 ? 'triangle' : 'sawtooth'; o.frequency.value = mtof(n); o.detune.value = det + i; const og = c.createGain(); og.gain.value = (o.type === 'triangle' ? 1.6 : 0.6) / notes.length; o.connect(og); og.connect(fl); o.start(t); o.stop(t + dur + 1); }
    });
    if (choir) { // formant "aah"
      const f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter(), cg = c.createGain();
      f1.type = f2.type = 'bandpass'; f1.frequency.value = 750; f2.frequency.value = 1150; f1.Q.value = f2.Q.value = 5;
      cg.gain.setValueAtTime(0.0001, t); cg.gain.linearRampToValueAtTime(vol * 0.32 * choir, t + dur * 0.4); cg.gain.linearRampToValueAtTime(0.0001, t + dur + 0.8);
      f1.connect(cg); f2.connect(cg); cg.connect(this.music); cg.connect(this.mw);
      for (const n of notes.slice(0, 3)) for (const det of [-12, 0, 11]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(n + 12); o.detune.value = det; o.connect(f1); o.connect(f2); o.start(t); o.stop(t + dur + 1); }
    }
  }
  kick(t, v, bus = this.music) { this.tone(t, 130, 0.32, { vol: 0.55 * v, to: 40, glide: 0.12, bus, a: 0.002 }); this.hiss(t, 0.01, { vol: 0.08 * v, f: 3500, bus }); }
  snare(t, v, bus = this.music) { this.hiss(t, 0.2, { vol: 0.22 * v, f: 1800, q: 0.6, bus }); this.tone(t, 200, 0.1, { type: 'triangle', vol: 0.18 * v, to: 140, bus }); }
  hat(t, v, open = false, bus = this.music) { this.hiss(t, open ? 0.18 : 0.035, { vol: 0.07 * v, type: 'highpass', f: 7500, bus, pan: 0.25 }); }

  // Schedule one sixteenth of a song. `heat` 0..1 adds layers.
  step(name, i, t, heat = 0.5) {
    const S = SONGS[name]; if (!S) return;
    const sx = 60 / S.bpm / 4, bar = Math.floor(i / 16), s = i % 16, bus = this.music;
    const [ro, q] = S.prog[bar % S.prog.length], ch = CH[q], root = S.root + ro;
    const phrase = Math.floor(bar / 4) % 4; // arrangement breathes over 16 bars
    if (s === 0) {
      this.echo.delayTime.setValueAtTime(sx * 3, t);
      const voiced = ch.slice(0, 4).map(n => { let m = root + 12 + n; while (m > 74) m -= 12; while (m < 57) m += 12; return m; });
      this.pad(t, voiced, sx * 16, 0.16 * S.pad, 600 + heat * 900 + (S.drive ? 500 : 0), S.choir || 0);
    }
    // bass
    const bpat = S.drive ? [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1] : S.kick >= 0.8 ? [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0] : [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0];
    if (S.bass && bpat[s]) {
      let m = root - 12; while (m < 33) m += 12; while (m > 45) m -= 12;
      const long = !S.drive && S.kick < 0.8;
      this.tone(t, mtof(m), long ? sx * 7 : sx * 2.2, { type: 'sawtooth', vol: 0.13 * S.bass, lp: 500, lpTo: 90, bus, a: 0.01 });
      this.tone(t, mtof(m), long ? sx * 7 : sx * 2.5, { vol: 0.2 * S.bass, bus, a: 0.01 });
    }
    // drums enter with activity
    const drums = S.kick && (heat > 0.25 || S.drive) && phrase !== 3 || (S.drive && S.kick);
    if (drums) {
      if (s === 0 || s === 8 || (S.kick >= 1 && (s === 4 || s === 12) && S.drive) || (S.drive && s === 10) || (!S.drive && S.snare && s === 7 && bar % 2)) this.kick(t, S.kick * 0.8);
      if (S.snare && (s === 4 || s === 12)) this.snare(t, S.snare * 0.8);
      if (S.drive && bar % 4 === 3 && s >= 13) this.snare(t, 0.5);
      if (s % 4 === 2) this.hat(t, S.hat * 1.2, s === 14); else if (S.hat > 0.6 && heat > 0.5) this.hat(t, S.hat * (s % 2 ? 0.4 : 0.7));
    }
    // arpeggio
    const rate = S.arpRate || 2;
    if (S.arp && s % rate === 0 && (rate === 2 || heat > 0.3 || s % 2 === 0 || S.drive)) {
      const idx = ARP[(s + (bar % 2) * 3) % 16], n = root + 12 + ch[idx % ch.length] + (idx >= ch.length ? 12 : 0) + 12;
      const m = n > 88 ? n - 12 : n;
      this.tone(t, mtof(m), 0.22, { type: 'triangle', vol: 0.075 * S.arp * (s % 4 === 0 ? 1.2 : 0.8), bus, pan: ((s % 4) - 1.5) * 0.3, echo: s % 4 === 0, lp: 3000, lpTo: 500 });
      if (S.bell && s % 8 === 0) this.bell(t, mtof(m), 0.035, { bus, dur: 1.6 });
    }
    // lead motif on alternating phrases
    if (S.lead && s % 2 === 0 && (phrase === 1 || phrase === 2 || (S.lead >= 1 && phrase === 0) || name === 'title' && phrase !== 3)) {
      const k = ((bar % 4) * 8 + s / 2) % MOTIF.length; let n = MOTIF[k];
      if (n !== null) {
        if (name === 'e4' && [3, 8, 10].includes(n % 12)) n += 1;
        let len = 1; while (len < 6 && MOTIF[(k + len) % 64] === null) len++;
        const f = mtof(S.root + 12 + n);
        this.tone(t, f, sx * 2 * len + 0.3, { type: S.drive || S.choir ? 'sawtooth' : 'triangle', vol: (S.drive || S.choir ? 0.04 : 0.09) * S.lead, a: 0.03, hold: sx * len, lp: 2400, lpTo: 700, bus, echo: true });
        this.tone(t, f * 2, sx * 2 * len, { vol: 0.02 * S.lead, a: 0.05, bus });
      }
    }
  }

  fx(name, t, o = {}) {
    const v = (o.vol ?? 1) * (TRIM[name] || 1), pan = o.pan || 0, p = (o.pitch || 1) * (o.exact ? 1 : 0.96 + this.rnd() * 0.08);
    const T = (dt, f, d, q = {}) => this.tone(t + dt, f * p, d, { pan, ...q, vol: (q.vol ?? 0.2) * v, to: q.to ? q.to * p : 0 });
    const H = (dt, d, q = {}) => this.hiss(t + dt, d, { pan, ...q, vol: (q.vol ?? 0.2) * v });
    switch (name) {
      case 'click': T(0, 900, 0.04, { type: 'triangle', vol: 0.12, to: 600 }); break;
      case 'select': T(0, 660, 0.07, { type: 'triangle', vol: 0.13 }); T(0.04, 990, 0.09, { vol: 0.1 }); break;
      case 'open': T(0, 330, 0.16, { vol: 0.12, to: 660 }); H(0, 0.15, { f: 1200, to: 4000, vol: 0.05 }); break;
      case 'close': T(0, 600, 0.12, { vol: 0.1, to: 300 }); break;
      case 'refuse': T(0, 150, 0.09, { type: 'square', vol: 0.07, lp: 900 }); T(0.1, 120, 0.13, { type: 'square', vol: 0.07, lp: 800 }); break;
      case 'place': {
        const big = o.big || 1;
        T(0, 150 / big, 0.22, { vol: 0.4, to: 48 }); H(0, 0.08, { f: 900, vol: 0.22, q: 1.2 }); H(0.01, 0.25, { f: 300, type: 'lowpass', vol: 0.2 });
        T(0.03, 523, 0.12, { type: 'triangle', vol: 0.07 }); T(0.07, 784, 0.2, { type: 'sine', vol: 0.07 });
        T(0, 1240, 0.05, { type: 'square', vol: 0.025, lp: 3000 }); break;
      }
      case 'belt': { const f = stepNote(o.n || 0); this.tone(t, f, 0.09, { type: 'triangle', vol: 0.09 * v, pan }); H(0, 0.025, { f: 2500, vol: 0.07, q: 2 }); break; }
      case 'beltdone': T(0, 196, 0.12, { vol: 0.25, to: 98 }); [0, 2, 4].forEach((n, i) => this.tone(t + i * 0.035, stepNote((o.n || 0) % 5 + n + 3), 0.18, { type: 'triangle', vol: 0.07 * v, pan })); break;
      case 'remove': H(0, 0.22, { f: 2400, to: 300, vol: 0.2 }); T(0, 300, 0.16, { type: 'triangle', vol: 0.14, to: 90 }); T(0.05, 140, 0.1, { vol: 0.2, to: 60 }); break;
      case 'rotate': T(0, 500, 0.05, { type: 'square', vol: 0.04, lp: 2000, to: 800 }); H(0, 0.04, { f: 3000, vol: 0.08 }); break;
      case 'mine': { const f = stepNote(5 + (o.n || 0)); H(0, 0.06, { f: 1800, vol: 0.25, q: 3 }); T(0, 220, 0.08, { vol: 0.2, to: 110 }); this.tone(t + 0.03, f, 0.25, { vol: 0.1 * v, pan }); break; }
      case 'deliver': this.tone(t, stepNote(7 + ((o.n || 0) % 5)), 0.3, { vol: 0.035 * v, pan }); break;
      case 'first': [0, 4, 7, 12].forEach((n, i) => this.bell(t + i * 0.07, mtof(74 + n), 0.07 * v, { dur: 0.8 })); break;
      case 'study': T(0, 294, 0.3, { type: 'triangle', vol: 0.12, to: 587 }); this.bell(t + 0.1, mtof(81), 0.07 * v); break;
      case 'tech':
        [62, 69, 74, 77, 81, 86].forEach((n, i) => this.bell(t + i * 0.075, mtof(n), 0.09 * v, { dur: 1.4, pan: (i - 2.5) * 0.2 }));
        T(0, 110, 0.9, { vol: 0.3, to: 55 }); H(0, 1.0, { f: 500, to: 6000, vol: 0.06, a: 0.3 });
        [50, 57, 62, 65].forEach(n => this.tone(t, mtof(n), 1.6, { type: 'sawtooth', vol: 0.035 * v, a: 0.15, lp: 1800, lpTo: 300 })); break;
      case 'era':
        [38, 50, 57, 62, 69, 74, 76].forEach((n, i) => this.tone(t + i * 0.05, mtof(n), 3.2, { type: i < 2 ? 'sine' : 'sawtooth', vol: (i < 2 ? 0.2 : 0.04) * v, a: 0.5, lp: 2500, lpTo: 200, pan: (i % 2 ? 0.4 : -0.4) }));
        H(0, 2.5, { f: 200, to: 5000, vol: 0.1, a: 1 }); [86, 93, 98].forEach((n, i) => this.bell(t + 0.8 + i * 0.18, mtof(n), 0.06 * v, { dur: 2 })); break;
      case 'awaken': {
        // three seconds of gathering, a breath of nothing, then the chord
        H(0, 0.12, { f: 150, to: 7000, vol: 0.22, a: 2.5, q: 1.5 });
        T(0, 55, 0.12, { type: 'sawtooth', vol: 0.12, a: 2.5, to: 440, lp: 300, lpTo: 4000 });
        for (let i = 0; i < 24; i++) this.bell(t + 2.6 * Math.sqrt(i / 24), mtof(62 + PENTA[i % 15]), 0.04 * v, { dur: 0.5, pan: Math.sin(i) * 0.7 });
        const h = t + 3.0;
        this.tone(h, 90, 3, { vol: 0.7 * v, to: 28, glide: 1.5 }); this.hiss(h, 3.5, { type: 'lowpass', f: 6000, to: 100, vol: 0.4 * v });
        [38, 45, 50, 57, 62, 66, 69, 76, 81].forEach((n, i) => { for (const det of [-10, 10]) this.tone(h, mtof(n), 4.5, { type: 'sawtooth', vol: 0.035 * v, a: 0.05, hold: 1, det, lp: 5000, lpTo: 300, pan: det / 14 }); });
        [74, 81, 86, 90, 93, 98].forEach((n, i) => this.bell(h + 0.3 + i * 0.22, mtof(n), 0.07 * v, { dur: 2.5 }));
        break;
      }
      case 'surge': T(0, 110, 0.5, { type: 'sawtooth', vol: 0.12, to: 880, lp: 3000 }); H(0, 0.6, { f: 800, to: 8000, vol: 0.15 }); [0, 7, 12, 19].forEach((n, i) => T(0.1 + i * 0.05, mtof(74 + n), 0.3, { type: 'square', vol: 0.03, lp: 3000 })); break;
      case 'ship': H(0, 0.9, { f: 400, to: 2500, vol: 0.07, a: 0.3 }); T(0, 80, 0.8, { type: 'sawtooth', vol: 0.04, to: 240, lp: 600, a: 0.2 }); break;
      case 'fleet': H(0, 1.2, { f: 300, to: 3000, vol: 0.18, a: 0.2 }); T(0, 73, 1.0, { type: 'sawtooth', vol: 0.12, to: 147, lp: 900, a: 0.05 }); [62, 69, 74].forEach((n, i) => this.tone(t + i * 0.09, mtof(n), 0.5, { type: 'sawtooth', vol: 0.05 * v, lp: 2500, lpTo: 600 })); break;
      case 'laser': T(0, 1400 + this.rnd() * 900, 0.12, { type: 'sawtooth', vol: 0.025, to: 200, lp: 4000 }); break;
      case 'boom': H(0, 0.5, { type: 'lowpass', f: 1800, to: 80, vol: 0.16 }); T(0, 90, 0.35, { vol: 0.18, to: 35 }); break;
      case 'lance': T(0, 1800, 0.7, { type: 'sawtooth', vol: 0.1, to: 60, lp: 5000, lpTo: 200 }); T(0, 120, 0.9, { vol: 0.5, to: 30 }); H(0, 0.9, { type: 'lowpass', f: 8000, to: 100, vol: 0.3 }); break;
      case 'capture':
        this.fx('boom', t, { vol: 1.6 * v });
        [62, 66, 69, 74, 78].forEach((n, i) => { this.tone(t + 0.15 + i * 0.08, mtof(n), 1.2, { type: 'sawtooth', vol: 0.045 * v, lp: 3000, lpTo: 500, a: 0.02 }); this.bell(t + 0.15 + i * 0.08, mtof(n + 12), 0.06 * v); }); break;
      case 'defeat': [62, 58, 55, 50].forEach((n, i) => this.tone(t + i * 0.16, mtof(n), 0.5, { type: 'sawtooth', vol: 0.06 * v, lp: 1200, lpTo: 200 })); T(0, 80, 0.8, { vol: 0.3, to: 30 }); break;
      case 'alarm': for (let i = 0; i < 3; i++) { T(i * 0.36, 440, 0.16, { type: 'square', vol: 0.05, lp: 1600, hold: 0.05 }); T(i * 0.36 + 0.18, 370, 0.14, { type: 'square', vol: 0.05, lp: 1600 }); } break;
      case 'siege': T(0, 65, 2.2, { type: 'sawtooth', vol: 0.16, a: 0.4, lp: 500, lpTo: 120, hold: 0.4 }); T(0, 65.7, 2.2, { type: 'sawtooth', vol: 0.14, a: 0.4, lp: 500, lpTo: 120, hold: 0.4 }); T(0.1, 98, 1.8, { type: 'sawtooth', vol: 0.08, a: 0.5, lp: 700 }); this.bell(t, mtof(87), 0.05 * v, { dur: 2 }); break;
      case 'strike': T(0, 900, 0.35, { type: 'sawtooth', vol: 0.08, to: 110, lp: 4000 }); T(0, 140, 0.4, { vol: 0.35, to: 40 }); H(0, 0.3, { f: 3000, to: 500, vol: 0.15 }); break;
      case 'sync': this.fx('strike', t, { vol: v }); [74, 81, 86, 93].forEach((n, i) => this.bell(t + i * 0.04, mtof(n), 0.08 * v, { dur: 1 })); break;
      case 'shatter': H(0, 0.6, { type: 'highpass', f: 3000, vol: 0.2 }); for (let i = 0; i < 8; i++) T(i * 0.03, 2000 + this.rnd() * 3000, 0.3, { vol: 0.04 }); break;
      case 'gift': [79, 83, 86, 91].forEach((n, i) => this.bell(t + i * 0.06, mtof(n), 0.06 * v, { dur: 0.7 })); H(0, 0.4, { f: 2000, to: 6000, vol: 0.04, a: 0.1 }); break;
      case 'voice': for (let i = 0; i < (o.n || 4); i++) this.tone(t + i * 0.07, mtof(74 + PENTA[(this.rnd() * 8) | 0] + (o.up || 0)), 0.08, { vol: 0.045 * v, type: 'sine', a: 0.01 }); break;
      case 'goal': this.bell(t, mtof(81), 0.08 * v, { dur: 0.6 }); this.bell(t + 0.09, mtof(86), 0.08 * v, { dur: 0.9 }); break;
      case 'warp': H(0, 0.7, { f: 300, to: 5000, vol: 0.16, a: 0.25 }); T(0, 110, 0.7, { vol: 0.2, to: 440, a: 0.1 }); break;
      case 'lowpower': T(0, 330, 0.5, { type: 'sawtooth', vol: 0.07, to: 82, lp: 1200, lpTo: 200 }); break;
      case 'victory':
        this.tone(t, 80, 3, { vol: 0.6 * v, to: 30 });
        [[0, [50, 57, 62, 66]], [0.5, [55, 62, 67, 71]], [1.0, [57, 64, 69, 73]], [1.5, [50, 62, 66, 69, 74, 78]]].forEach(([dt, ns], k) => ns.forEach(n => {
          this.tone(t + dt, mtof(n), k === 3 ? 4 : 0.6, { type: 'sawtooth', vol: 0.04 * v, a: 0.04, hold: k === 3 ? 1 : 0.2, lp: 3500, lpTo: 400 });
          this.bell(t + dt, mtof(n + 12), 0.04 * v, { dur: k === 3 ? 3 : 1 });
        })); break;
    }
  }
}
