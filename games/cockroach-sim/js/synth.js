// Instruments and sound effects built from Web Audio nodes.
// Runs on a live AudioContext or an OfflineAudioContext.
export const mtof = m => 440 * 2 ** ((m - 69) / 12);
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export class Synth {
  constructor(ctx, out) {
    this.ctx = ctx; this.seed = 4242;
    this.out = ctx.createGain(); this.out.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25;
    this.out.connect(comp); comp.connect(out);
    this.sfx = this.gain(1, this.out);
    this.music = this.gain(0.6, this.out);
    this.mus = this.gain(1, this.music);

    const sr = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, sr * 2, sr);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = this.rnd() * 2 - 1;
    this.verb = ctx.createConvolver();
    const ir = ctx.createBuffer(2, Math.floor(sr * 2.6), sr);
    for (let c = 0; c < 2; c++) { const ch = ir.getChannelData(c); let lp = 0; for (let i = 0; i < ch.length; i++) { lp += ((this.rnd() * 2 - 1) - lp) * 0.35; ch[i] = lp * (1 - i / ch.length) ** 3.2; } }
    this.verb.buffer = ir;
    this.verb.connect(this.gain(0.7, this.out));
    this.sfxSend = this.gain(0.3, this.verb); this.musSend = this.gain(0.5, this.verb);
    this.echo = ctx.createDelay(1.5); this.echo.delayTime.value = 0.36;
    const fb = this.gain(0.33), lp = ctx.createBiquadFilter(); lp.frequency.value = 2200;
    this.echo.connect(lp); lp.connect(fb); fb.connect(this.echo); lp.connect(this.mus);
    this.last = {};
  }
  gain(v, to) { const g = this.ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  vary(x, a = 0.06) { return x * (1 + (this.rnd() * 2 - 1) * a); }

  route(node, o) {
    let n = node;
    if (o.pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); n.connect(p); n = p; }
    n.connect(o.m ? this.mus : this.sfx);
    if (o.verb !== 0 && (o.verb || o.m)) n.connect(o.m ? this.musSend : this.sfxSend);
    if (o.echo) n.connect(this.echo);
  }
  env(t, dur, o) {
    const g = this.ctx.createGain(), v = Math.max(0.0002, (o.vol ?? 0.1) * (o.k ?? 1)), a = Math.min(o.a ?? 0.005, dur * 0.9);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a);
    if (o.hold) g.gain.setValueAtTime(v, t + Math.max(a, dur * o.hold));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return g;
  }
  filt(type, f, t, o) {
    const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.setValueAtTime(f, t); b.Q.value = o.q ?? 0.8;
    if (o.fto) b.frequency.exponentialRampToValueAtTime(o.fto, t + (o.fdur ?? o.dur));
    return b;
  }
  tone(t, f, dur, o = {}) {
    const osc = this.ctx.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(15, o.to), t + (o.glide || dur));
    if (o.det) osc.detune.value = o.det;
    if (o.vib) { const l = this.ctx.createOscillator(), lg = this.gain(o.vib); l.frequency.value = o.vibF || 5.5; l.connect(lg); lg.connect(osc.detune); l.start(t); l.stop(t + dur + 0.05); }
    const g = this.env(t, dur, o);
    if (o.lp) { const b = this.filt('lowpass', o.lp, t, { ...o, dur }); osc.connect(b); b.connect(g); } else osc.connect(g);
    this.route(g, o); osc.start(t); osc.stop(t + dur + 0.05);
  }
  hiss(t, dur, o = {}) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const b = this.filt(o.type || 'bandpass', o.f || 1000, t, { ...o, dur }), g = this.env(t, dur, o);
    s.connect(b); b.connect(g); this.route(g, o); s.start(t, this.rnd() * 1.5); s.stop(t + dur + 0.05);
  }

  // ---------------------------------------------------------------- instruments
  pluck(t, m, vol = 0.12, o = {}) { // pizzicato / marimba
    const f = mtof(m);
    this.tone(t, f, o.dur || 0.5, { m: 1, type: 'triangle', vol, ...o });
    this.tone(t, f * 4, 0.08, { m: 1, vol: vol * 0.25, pan: o.pan });
    this.tone(t, f * 2, 0.2, { m: 1, vol: vol * 0.3, pan: o.pan });
  }
  bell(t, m, vol = 0.06, o = {}) {
    const f = mtof(m);
    this.tone(t, f, o.dur || 1.6, { m: 1, vol, ...o });
    this.tone(t, f * 2.76, 0.6, { m: 1, vol: vol * 0.3, pan: o.pan });
    this.tone(t, f * 5.4, 0.2, { m: 1, vol: vol * 0.12 });
  }
  pad(t, notes, dur, vol = 0.03, o = {}) {
    notes.forEach((m, i) => { for (const det of [-9, 8]) this.tone(t, mtof(m), dur, { m: 1, type: o.type || 'sawtooth', det, vol, a: o.a ?? dur * 0.35, hold: 0.6, lp: o.lp || 900, fto: o.fto, pan: (i % 2 ? 0.4 : -0.4) * (det > 0 ? 1 : 0.6) }); });
  }
  bass(t, m, dur = 0.3, vol = 0.16, o = {}) {
    this.tone(t, mtof(m), dur, { m: 1, type: o.type || 'triangle', vol, hold: o.hold ?? 0.3, lp: o.lp || 600, verb: 0 });
    this.tone(t, mtof(m), dur, { m: 1, vol: vol * 0.6, hold: 0.3, verb: 0 });
  }
  reed(t, m, dur, vol = 0.05, o = {}) { // clarinet-ish lead
    this.tone(t, mtof(m), dur, { m: 1, type: o.type || 'square', vol, a: o.a ?? 0.04, hold: 0.6, lp: o.lp || 1400, vib: 9, vibF: 5.2, ...o });
  }
  strings(t, m, dur, vol = 0.04, o = {}) {
    for (const det of [-7, 7]) this.tone(t, mtof(m), dur, { m: 1, type: 'sawtooth', det, vol, a: o.a ?? 0.02, hold: o.hold ?? 0.4, lp: o.lp || 2200, fto: o.fto, pan: det / 20, vib: dur > 0.5 ? 8 : 0 });
  }
  kick(t, vol = 0.4) { this.tone(t, 130, 0.32, { m: 1, to: 42, glide: 0.12, vol, verb: 0 }); this.hiss(t, 0.02, { m: 1, f: 3000, vol: vol * 0.2, verb: 0 }); }
  snare(t, vol = 0.15) { this.hiss(t, 0.18, { m: 1, f: 1900, q: 0.7, vol }); this.tone(t, 200, 0.1, { m: 1, to: 150, type: 'triangle', vol: vol * 0.7, verb: 0 }); }
  hat(t, vol = 0.05, dur = 0.04) { this.hiss(t, dur, { m: 1, type: 'highpass', f: 7500, vol, verb: 0, pan: 0.25 }); }
  tom(t, f = 110, vol = 0.3) { this.tone(t, f * 1.5, 0.5, { m: 1, to: f, glide: 0.08, vol }); this.hiss(t, 0.12, { m: 1, type: 'lowpass', f: 700, vol: vol * 0.5 }); }
  shaker(t, vol = 0.03) { this.hiss(t, 0.06, { m: 1, f: 5500, q: 1.5, vol, a: 0.02, verb: 0, pan: -0.3 }); }
  boom(t, vol = 0.5) { this.tone(t, 90, 2.2, { m: 1, to: 30, glide: 1.2, vol }); this.hiss(t, 1.8, { m: 1, type: 'lowpass', f: 1800, fto: 80, vol: vol * 0.7 }); }
  riser(t, dur, vol = 0.12) { this.hiss(t, dur, { m: 1, f: 300, fto: 6000, q: 1.2, vol, a: dur * 0.95 }); this.tone(t, 110, dur, { m: 1, type: 'sawtooth', to: 440, vol: vol * 0.3, a: dur * 0.95, lp: 400, fto: 3000 }); }

  // ---------------------------------------------------------------- effects
  play(name, t, o = {}) {
    const fn = SFX[name]; if (!fn) return;
    const gap = GAP[name] ?? 0.03;
    if (this.last[name] !== undefined && Math.abs(t - this.last[name]) < gap) return;
    this.last[name] = t;
    fn(this, t, { pan: 0, ...o, k: (o.k ?? 1) * (TRIM[name] ?? 1) });
  }
}

const TRIM = { crumb: 2.6, leap: 2, dash: 3, glide: 3.5, step: 2.5, chitter: 3, snip: 2, hiss: 0.6, land: 1.5, grab: 1.5, warn: 1.8, frenzy: 1.6, drink: 1.5, refuse: 1.6, spray: 2, hurt: 1.3 };
const GAP = { step: 0.035, crumb: 0.04, tick: 0.05, refuse: 0.25, ally: 0.2, warn: 0.3 };
const arp = (s, t, notes, gap, o) => notes.forEach((m, i) => { s.tone(t + i * gap, mtof(m), o.dur || 0.5, { type: 'triangle', vol: 0.1, verb: 1, ...o }); s.tone(t + i * gap, mtof(m) * 2, (o.dur || 0.5) * 0.5, { vol: (o.vol || 0.1) * 0.3, k: o.k, pan: o.pan }); });

const SFX = {
  click: (s, t, o) => { s.tone(t, 900, 0.06, { ...o, to: 1300, vol: 0.08 }); s.hiss(t, 0.02, { ...o, f: 4000, vol: 0.05 }); },
  back: (s, t, o) => s.tone(t, 900, 0.08, { ...o, to: 600, vol: 0.07 }),
  tick: (s, t, o) => s.tone(t, 1800, 0.03, { ...o, vol: 0.03 }),
  start: (s, t, o) => { arp(s, t, [62, 69, 74, 78], 0.07, { ...o, vol: 0.08, dur: 0.8 }); s.hiss(t, 0.5, { ...o, f: 800, fto: 4000, vol: 0.05, a: 0.2 }); },
  step: (s, t, o) => s.hiss(t, 0.018, { ...o, f: s.vary(o.wet ? 1800 : 3800, 0.3), q: 3, vol: 0.035 }),
  crumb: (s, t, o) => {
    const m = 74 + PENTA[Math.min(PENTA.length - 1, (o.combo || 1) - 1)];
    s.tone(t, mtof(m), 0.35, { ...o, type: 'triangle', vol: 0.11, verb: 1 });
    s.tone(t, mtof(m) * 3, 0.08, { ...o, vol: 0.03 });
    s.hiss(t, 0.05, { ...o, f: s.vary(2500, 0.2), q: 2, vol: 0.12 }); s.hiss(t + 0.05, 0.04, { ...o, f: 3200, q: 2, vol: 0.08 });
    if (o.v > 1) s.tone(t + 0.06, mtof(m + 7), 0.4, { ...o, vol: 0.07, verb: 1 });
  },
  bank: (s, t, o) => { const n = Math.min(6, 2 + ((o.v || 3) >> 1)); for (let i = 0; i < n; i++) s.tone(t + i * 0.055, mtof(67 + PENTA[i]), 0.4, { ...o, type: 'triangle', vol: 0.09, verb: 1 }); s.tone(t, 180, 0.2, { ...o, to: 90, vol: 0.15 }); },
  ally: (s, t, o) => arp(s, t, [79, 86], 0.06, { ...o, vol: 0.035, dur: 0.25 }),
  deliver: (s, t, o) => { arp(s, t, [62, 66, 69, 74, 78, 81, 86], 0.06, { ...o, vol: 0.1, dur: 0.9 }); s.tone(t, 140, 0.4, { ...o, to: 55, vol: 0.3 }); s.hiss(t + 0.3, 0.8, { ...o, type: 'highpass', f: 6000, vol: 0.05, a: 0.05 }); },
  leap: (s, t, o) => { s.tone(t, s.vary(260), 0.14, { ...o, to: 620, vol: 0.07 }); s.hiss(t, 0.1, { ...o, f: 1500, fto: 3500, vol: 0.06 }); },
  land: (s, t, o) => { s.tone(t, 150, 0.1, { ...o, to: 70, vol: 0.12 }); s.hiss(t, 0.08, { ...o, f: 1200, vol: 0.08 }); },
  dash: (s, t, o) => { s.hiss(t, 0.25, { ...o, f: 700, fto: 3500, q: 1.2, vol: 0.16, a: 0.03 }); for (let i = 0; i < 5; i++) s.hiss(t + i * 0.03, 0.02, { ...o, f: 4000, q: 3, vol: 0.08 }); },
  glide: (s, t, o) => { for (let i = 0; i < 8; i++) s.hiss(t + i * 0.035, 0.03, { ...o, f: 900 + i * 80, q: 2, vol: 0.1 }); },
  climb: (s, t, o) => { s.hiss(t, 0.03, { ...o, f: 2600, q: 3, vol: 0.08 }); s.hiss(t + 0.05, 0.03, { ...o, f: 3200, q: 3, vol: 0.07 }); },
  refuse: (s, t, o) => { s.tone(t, 180, 0.09, { ...o, type: 'square', lp: 700, vol: 0.05 }); s.tone(t + 0.09, 150, 0.12, { ...o, type: 'square', lp: 700, vol: 0.05 }); },
  full: (s, t, o) => arp(s, t, [76, 72], 0.1, { ...o, vol: 0.07, dur: 0.25 }),
  drink: (s, t, o) => { for (let i = 0; i < 4; i++) s.tone(t + i * 0.07, 400 + i * 120, 0.09, { ...o, to: 900 + i * 200, vol: 0.1, verb: 1 }); },
  grab: (s, t, o) => { s.hiss(t, 0.08, { ...o, f: 1500, q: 1.5, vol: 0.18 }); s.tone(t, 200, 0.12, { ...o, to: 320, type: 'triangle', vol: 0.12 }); },
  drop: (s, t, o) => s.tone(t, 240, 0.12, { ...o, to: 120, type: 'triangle', vol: 0.1 }),
  hiss: (s, t, o) => { s.hiss(t, 0.7, { ...o, type: 'highpass', f: 2500, fto: 4500, vol: 0.2, a: 0.04, hold: 0.4 }); s.hiss(t, 0.6, { ...o, f: 5000, q: 4, vol: 0.12, a: 0.03, hold: 0.4 }); },
  hurt: (s, t, o) => { s.tone(t, 220, 0.25, { ...o, to: 60, type: 'sawtooth', lp: 1200, vol: 0.18 }); s.hiss(t, 0.15, { ...o, f: 1800, q: 1, vol: 0.25 }); s.hiss(t + 0.03, 0.05, { ...o, f: 4500, q: 3, vol: 0.15 }); },
  down: (s, t, o) => { [67, 63, 60, 55].forEach((m, i) => s.tone(t + i * 0.13, mtof(m), 0.4, { ...o, type: 'triangle', to: mtof(m - 1), vol: 0.12, verb: 1 })); },
  rise: (s, t, o) => arp(s, t, [60, 64, 67, 72], 0.06, { ...o, vol: 0.09 }),
  heal: (s, t, o) => s.tone(t, mtof(84), 0.4, { ...o, vol: 0.05, verb: 1 }),
  nearmiss: (s, t, o) => { s.hiss(t, 0.3, { ...o, f: 2500, fto: 600, q: 2, vol: 0.14, a: 0.08 }); s.tone(t + 0.05, mtof(88), 0.3, { ...o, vol: 0.05, verb: 1 }); },
  perfect: (s, t, o) => { s.hiss(t, 0.5, { ...o, f: 4000, fto: 300, q: 2, vol: 0.16, a: 0.02 }); arp(s, t + 0.05, [81, 88, 93], 0.05, { ...o, vol: 0.08, dur: 0.8 }); s.tone(t, 300, 0.5, { ...o, to: 80, vol: 0.15 }); },
  warn: (s, t, o) => { s.tone(t, 500, 1.0, { ...o, to: 1400, vol: 0.035, a: 0.7 }); s.hiss(t, 1.1, { ...o, f: 400, fto: 1600, vol: 0.08, a: 0.9 }); },
  thud: (s, t, o) => { s.tone(t, 110, 0.6, { ...o, to: 32, glide: 0.3, vol: 0.55 }); s.hiss(t, 0.5, { ...o, type: 'lowpass', f: 1500, fto: 100, vol: 0.45, verb: 1 }); s.hiss(t, 0.06, { ...o, f: 2500, vol: 0.2 }); },
  clank: (s, t, o) => { SFX.thud(s, t, { ...o, k: o.k * 0.8 }); for (const f of [523, 811, 1187, 1630]) s.tone(t, f, 0.7, { ...o, vol: 0.04, verb: 1 }); },
  zap: (s, t, o) => { s.hiss(t, 0.6, { ...o, type: 'highpass', f: 1500, vol: 0.35, verb: 1 }); s.tone(t, 1800, 0.4, { ...o, to: 60, type: 'sawtooth', vol: 0.12 }); s.tone(t, 80, 0.5, { ...o, to: 30, vol: 0.4 }); },
  slap: (s, t, o) => { s.tone(t, 160, 0.4, { ...o, to: 40, vol: 0.45 }); s.hiss(t, 0.3, { ...o, f: 700, fto: 200, q: 1.5, vol: 0.4, verb: 1 }); },
  notice: (s, t, o) => { s.tone(t, 500, 0.1, { ...o, to: 800, type: 'square', lp: 2000, vol: 0.05 }); s.tone(t + 0.1, 800, 0.18, { ...o, to: 1000, type: 'square', lp: 2000, vol: 0.05 }); },
  wind: (s, t, o) => s.tone(t, 140, 0.7, { ...o, to: 420, type: 'sawtooth', lp: 500, fto: 2000, vol: 0.08, a: 0.4 }),
  lunge: (s, t, o) => { s.hiss(t, 0.25, { ...o, f: 1200, fto: 400, vol: 0.2 }); s.tone(t + 0.15, 300, 0.08, { ...o, to: 100, type: 'square', lp: 1500, vol: 0.1 }); },
  croak: (s, t, o) => { for (let i = 0; i < 2; i++) s.tone(t + i * 0.16, 110, 0.14, { ...o, to: 150, type: 'sawtooth', lp: 700, q: 5, vol: 0.14, vib: 300, vibF: 35 }); },
  coo: (s, t, o) => { [0, 0.25, 0.4].forEach((d, i) => s.tone(t + d, 330, i ? 0.14 : 0.22, { ...o, to: 280, vol: 0.12, a: 0.04, vib: 60, vibF: 22 })); },
  chitter: (s, t, o) => { for (let i = 0; i < 10; i++) s.hiss(t + i * 0.03, 0.015, { ...o, f: 3000 + (i % 3) * 800, q: 5, vol: 0.15 }); },
  snip: (s, t, o) => { for (let i = 0; i < 3; i++) { s.hiss(t + i * 0.09, 0.03, { ...o, f: 2200, q: 6, vol: 0.3 }); s.tone(t + i * 0.09, 900, 0.03, { ...o, vol: 0.06 }); } },
  car: (s, t, o) => { s.tone(t, 70, 2.6, { ...o, to: 150, glide: 1.6, type: 'sawtooth', lp: 500, fto: 1400, vol: 0.12, a: 1.4 }); s.hiss(t, 2.8, { ...o, f: 300, fto: 1500, vol: 0.2, a: 1.6 }); s.tone(t + 0.2, 392, 0.35, { ...o, type: 'square', lp: 1500, vol: 0.035, hold: 0.7 }); s.tone(t + 0.2, 494, 0.35, { ...o, type: 'square', lp: 1500, vol: 0.03, hold: 0.7 }); },
  surge: (s, t, o) => { s.tone(t, 60, 1.6, { ...o, to: 240, type: 'sawtooth', lp: 1200, vol: 0.08, a: 1.2 }); s.hiss(t + 1.2, 1, { ...o, type: 'highpass', f: 3000, vol: 0.08, a: 0.2 }); },
  spray: (s, t, o) => s.hiss(t, 3, { ...o, f: 3500, q: 0.5, vol: 0.06, a: 1 }),
  current: (s, t, o) => s.hiss(t, 3, { ...o, type: 'lowpass', f: 200, fto: 700, vol: 0.25, a: 1.2 }),
  secret: (s, t, o) => arp(s, t, [72, 76, 79, 83, 84, 88, 91, 96], 0.08, { ...o, vol: 0.08, dur: 1.2 }),
  frenzy: (s, t, o) => { arp(s, t, [62, 69, 74, 78, 81, 86], 0.045, { ...o, type: 'sawtooth', lp: 3000, vol: 0.05, dur: 0.6 }); s.hiss(t, 0.8, { ...o, f: 500, fto: 6000, vol: 0.1, a: 0.3 }); },
  clear: (s, t, o) => { [[62, 0], [66, 0.12], [69, 0.24], [74, 0.4]].forEach(([m, d]) => { s.tone(t + d, mtof(m), d > 0.3 ? 1.8 : 0.3, { ...o, type: 'sawtooth', lp: 2400, vol: 0.06, verb: 1, hold: 0.3 }); s.tone(t + d, mtof(m + 12), 0.8, { ...o, vol: 0.05, verb: 1 }); }); [50, 57, 66].forEach(m => s.tone(t + 0.4, mtof(m), 2, { ...o, type: 'triangle', vol: 0.1, verb: 1 })); },
  late: (s, t, o) => { for (let i = 0; i < 3; i++) { s.tone(t + i * 0.4, 440, 0.3, { ...o, type: 'square', lp: 1200, vol: 0.05 }); s.tone(t + i * 0.4 + 0.18, 370, 0.2, { ...o, type: 'square', lp: 1200, vol: 0.05 }); } },
  exit: (s, t, o) => { s.hiss(t, 1.2, { ...o, f: 300, fto: 5000, vol: 0.12, a: 0.6 }); arp(s, t, [74, 81, 86, 93], 0.1, { ...o, vol: 0.06, dur: 1.2 }); },
  molt: (s, t, o) => { for (let i = 0; i < 6; i++) s.hiss(t + i * 0.04 + s.rnd() * 0.02, 0.03, { ...o, f: 2000 + i * 400, q: 3, vol: 0.15 }); arp(s, t + 0.25, [57, 64, 69, 73, 76], 0.07, { ...o, vol: 0.08, dur: 1.4 }); },
  join: (s, t, o) => arp(s, t, [69, 76, 81], 0.09, { ...o, vol: 0.07, dur: 0.7 }),
  won: (s, t, o) => { SFX.clear(s, t, o); [[67, 71, 74], [69, 73, 76], [74, 78, 81]].forEach((ch, i) => ch.forEach(m => s.tone(t + 1.2 + i * 0.35, mtof(m), i === 2 ? 3 : 0.5, { ...o, type: 'sawtooth', lp: 2000, vol: 0.04, verb: 1, hold: 0.4 }))); },
  over: (s, t, o) => [62, 60, 57, 53, 50].forEach((m, i) => s.tone(t + i * 0.28, mtof(m), i === 4 ? 2.5 : 0.6, { ...o, type: 'triangle', vol: 0.12, verb: 1 })),
  low: (s, t, o) => { s.tone(t, 70, 0.15, { ...o, to: 45, vol: 0.3 }); s.tone(t + 0.2, 65, 0.15, { ...o, to: 45, vol: 0.22 }); },
};
