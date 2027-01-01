// Synthesized instruments, effects and score. Runs on live and offline contexts.
import { F } from './tuning.js';
export const mtof = m => 440 * 2 ** ((m - 69) / 12);

export class Synth {
  constructor(ctx, out) {
    this.ctx = ctx; this.seed = 1234; this.last = {}; this.voices = []; this.trims = {};
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25;
    this.out = ctx.createGain(); this.out.gain.value = 0.9; this.out.connect(comp); comp.connect(out);
    this.sfx = this.gain(0.8, this.out); this.music = this.gain(0.5, this.out); this.duckG = this.gain(1, this.music); this.amb = this.gain(0.5, this.sfx);
    const len = ctx.sampleRate * 2; this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = this.rnd() * 2 - 1;
    this.verb = ctx.createConvolver();
    const ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 2.6), ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const ch = ir.getChannelData(c); let lp = 0; for (let i = 0; i < ch.length; i++) { lp += ((this.rnd() * 2 - 1) - lp) * 0.35; ch[i] = lp * (1 - i / ch.length) ** 3.2; } }
    this.verb.buffer = ir;
    this.verb.connect(this.gain(0.7, this.out));
    this.sv = this.gain(0.22, this.verb); this.mv = this.gain(0.5, this.verb);
    this.duckG.connect(this.mv);
  }
  gain(v, to) { const g = this.ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  vary(x, a = F.pitchJitter) { return x * (1 + (this.rnd() * 2 - 1) * a); }
  dest(node, o) {
    let n = node;
    if (o.pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); n.connect(p); n = p; }
    n.connect(o.bus || this.sfx);
    if (o.verb) n.connect(this.sv);
  }
  env(g, t, a, v, dur, hold = 0) {
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(Math.max(0.0002, v), t + a);
    if (hold) g.gain.setValueAtTime(Math.max(0.0002, v), t + Math.max(a, dur * hold));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  filt(type, f, q = 0.8) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  tone(t, f, dur, o = {}) {
    const c = this.ctx, osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(15, o.to), t + (o.glide || dur));
    if (o.detune) osc.detune.value = o.detune;
    this.env(g, t, o.a || 0.004, o.vol ?? 0.1, dur, o.hold);
    let n = osc;
    if (o.lp) { const fl = this.filt('lowpass', o.lp, o.q || 1); fl.frequency.setValueAtTime(o.lp, t); if (o.lpTo) fl.frequency.exponentialRampToValueAtTime(o.lpTo, t + dur); n.connect(fl); n = fl; }
    n.connect(g); this.dest(g, o); osc.start(t); osc.stop(t + dur + 0.03);
  }
  hiss(t, dur, o = {}) {
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), fl = this.filt(o.type || 'lowpass', o.f || 1000, o.q || 0.8);
    s.buffer = this.noise; s.loop = true;
    fl.frequency.setValueAtTime(o.f || 1000, t); if (o.to) fl.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    this.env(g, t, o.a || 0.003, o.vol ?? 0.2, dur, o.hold);
    s.connect(fl); fl.connect(g); this.dest(g, o); s.start(t, this.rnd() * 1.8); s.stop(t + dur + 0.03);
  }
  duck(t, depth = F.duckDepth, len = F.duckSec) { if (!F.on.ducking) return; const g = this.duckG.gain; g.cancelScheduledValues(t); g.setTargetAtTime(depth, t, 0.03); g.setTargetAtTime(1, t + len, 0.35); }

  // ---- orchestra-ish voices
  strings(t, m, dur, v, bus, cut = 1400) {
    const c = this.ctx, g = c.createGain(), fl = this.filt('lowpass', cut, 0.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.5, dur * 0.4)); g.gain.setValueAtTime(v, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.4);
    for (const d of [-9, 0, 8]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = d; o.connect(fl); o.start(t); o.stop(t + dur + 0.45); }
    fl.connect(g); g.connect(bus);
  }
  spic(t, m, v, bus, dur = 0.16) { this.tone(t, mtof(m), dur, { type: 'sawtooth', vol: v, lp: 2200, lpTo: 500, bus, a: 0.008 }); this.tone(t, mtof(m), dur, { type: 'sawtooth', detune: 10, vol: v * 0.7, lp: 1800, lpTo: 400, bus, a: 0.008 }); }
  brass(t, m, dur, v, bus) {
    const c = this.ctx, g = c.createGain(), fl = this.filt('lowpass', 300, 1.2);
    fl.frequency.setValueAtTime(250, t); fl.frequency.linearRampToValueAtTime(900 + v * 9000, t + 0.09); fl.frequency.exponentialRampToValueAtTime(700, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.06); g.gain.linearRampToValueAtTime(v * 0.75, t + Math.min(0.3, dur * 0.6)); g.gain.setValueAtTime(v * 0.75, t + dur * 0.85); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.15);
    for (const d of [-6, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = d; o.connect(fl); o.start(t); o.stop(t + dur + 0.2); }
    fl.connect(g); g.connect(bus);
  }
  choir(t, m, dur, v, bus) {
    const c = this.ctx, g = c.createGain(), f1 = this.filt('bandpass', 700, 3), f2 = this.filt('bandpass', 1150, 4);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + dur * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.5);
    for (const d of [-12, 0, 11]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = d; o.connect(f1); o.connect(f2); o.start(t); o.stop(t + dur + 0.55); }
    f1.connect(g); f2.connect(g); g.connect(bus);
  }
  pluck(t, m, v, bus, dur = 0.9, pan = 0) { this.tone(t, mtof(m), dur, { type: 'triangle', vol: v, bus, pan }); this.tone(t, mtof(m + 12), dur * 0.4, { vol: v * 0.35, bus, pan }); }
  bell(t, m, v, bus, dur = 1.6, o = {}) { const f = mtof(m); this.tone(t, f, dur, { vol: v, bus, ...o }); this.tone(t, f * 2.76, dur * 0.5, { vol: v * 0.3, bus, ...o }); this.tone(t, f * 5.4, dur * 0.2, { vol: v * 0.12, bus, ...o }); }
  flute(t, m, dur, v, bus) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain();
    o.type = 'sine'; o.frequency.value = mtof(m); l.frequency.value = 5; lg.gain.value = mtof(m) * 0.006; l.connect(lg); lg.connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.08); g.gain.setValueAtTime(v, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.1);
    o.connect(g); g.connect(bus); o.start(t); l.start(t); o.stop(t + dur + 0.15); l.stop(t + dur + 0.15);
    this.hiss(t, 0.12, { type: 'bandpass', f: mtof(m) * 2, vol: v * 0.15, bus, a: 0.03 });
  }
  taiko(t, v, bus, f = 70) { this.tone(t, f * 2.2, 0.7, { to: f, glide: 0.08, vol: v, bus }); this.tone(t, f * 1.5, 0.25, { type: 'triangle', to: f, vol: v * 0.4, bus }); this.hiss(t, 0.12, { f: 900, to: 200, vol: v * 0.5, bus }); }
  snare(t, v, bus) { this.hiss(t, 0.16, { type: 'bandpass', f: 2400, vol: v, bus }); this.tone(t, 220, 0.08, { type: 'triangle', to: 160, vol: v * 0.6, bus }); }
  cymbal(t, v, bus, dur = 1.8) { this.hiss(t, dur, { type: 'highpass', f: 5000, vol: v, bus }); }
  swell(t, dur, v, bus) { const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), fl = this.filt('bandpass', 400, 1); s.buffer = this.noise; s.loop = true; fl.frequency.setValueAtTime(300, t); fl.frequency.exponentialRampToValueAtTime(5000, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.05); s.connect(fl); fl.connect(g); g.connect(bus); s.start(t); s.stop(t + dur + 0.1); }

  play(name, t = this.ctx.currentTime, o = {}) {
    const fn = SFX[name]; if (!fn) return false;
    const gap = GAP[name] ?? 0.05, l = this.last[name];
    if (l !== undefined && t >= l && t - l < gap) return false;
    this.voices = this.voices.filter(e => e > t);
    if (!o.vip && this.voices.length > F.maxVoices) return false;
    this.last[name] = t; this.voices.push(t + 0.25);
    const keep = this.sfx, trim = TRIM[name];
    if (trim) this.sfx = (this.trims[trim] ||= this.gain(trim, keep));
    try { fn(this, t, { pan: o.pan || 0, k: o.vol ?? 1, n: o.n || 0, f: o.f || 0 }); } finally { this.sfx = keep; }
    return true;
  }
  // Endless surf bed.
  startAmbience() {
    if (this.ambOn) return; this.ambOn = true;
    const c = this.ctx;
    for (const [f, rate, pan] of [[420, 0.11, -0.5], [700, 0.07, 0.5]]) {
      const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
      const fl = this.filt('lowpass', f, 0.4), g = this.gain(0.12), l = c.createOscillator(), lg = this.gain(0.09);
      l.frequency.value = rate; l.connect(lg); lg.connect(g.gain);
      s.connect(fl); fl.connect(g); this.dest(g, { pan, bus: this.amb }); s.start(0, this.rnd()); l.start();
    }
  }
}

const GAP = { hit: 0.07, shot: 0.07, zap: 0.08, thorn: 0.07, boom: 0.09, die: 0.08, cannon: 0.12, coin: 0.08, refuse: 0.25, select: 0.05, ack: 0.08, alarm: 4, hover: 0.05, big: 0.2 };

const TRIM = { click: 2.5, select: 1.6, ack: 1.6, refuse: 1.5, queue: 1.8, ready: 1.6, coin: 2, chest: 1.5, shot: 2, thorn: 2.4, zap: 1.8, beam: 1.6, hit: 1.3, splash: 1.8, warn: 1.4, capped: 1.8, tide: 1.5, card: 1.5 };

function boom(s, t, k, size, pan) {
  s.hiss(t, 0.5 + size * 0.7, { f: s.vary(2400), to: 70, vol: 0.32 * k, pan, verb: 1 });
  s.tone(t, s.vary(120), 0.4 + size * 0.4, { to: 30, vol: 0.45 * k, pan });
  s.hiss(t, 0.06, { type: 'highpass', f: 2000, vol: 0.12 * k, pan });
}
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];
const SFX = {
  click: (s, t, o) => { s.tone(t, 880, 0.05, { type: 'triangle', vol: 0.08 * o.k, to: 660 }); },
  hover: (s, t, o) => s.tone(t, 1300, 0.025, { vol: 0.015 * o.k }),
  select: (s, t, o) => { const b = [74, 76, 69][o.f] + (o.n % 3) * 2; s.pluck(t, b, 0.07 * o.k, s.sfx, 0.18); s.pluck(t + 0.045, b + 7, 0.06 * o.k, s.sfx, 0.22); },
  ack: (s, t, o) => {
    if (o.f === 0) { s.bell(t, 81, 0.035 * o.k, s.sfx, 0.3); s.tone(t, 196, 0.12, { type: 'triangle', vol: 0.08 * o.k }); }
    else if (o.f === 1) { s.tone(t, s.vary(300), 0.12, { to: 520, vol: 0.1 * o.k }); s.tone(t + 0.07, s.vary(420), 0.1, { to: 600, vol: 0.07 * o.k }); }
    else { s.tone(t, s.vary(147), 0.14, { type: 'sawtooth', lp: 900, vol: 0.07 * o.k, to: 165 }); s.hiss(t, 0.08, { type: 'bandpass', f: 1200, vol: 0.06 * o.k }); }
    if (o.n) { s.hiss(t, 0.12, { type: 'highpass', f: 3000, vol: 0.06 * o.k }); s.tone(t, 1560, 0.15, { type: 'square', lp: 3000, vol: 0.02 * o.k, to: 1480 }); }
  },
  refuse: (s, t, o) => { s.tone(t, 180, 0.09, { type: 'square', lp: 700, vol: 0.06 }); s.tone(t + 0.09, 140, 0.12, { type: 'square', lp: 600, vol: 0.06 }); },
  queue: (s, t, o) => { s.tone(t, 520, 0.06, { type: 'triangle', vol: 0.08 }); s.tone(t + 0.05, 780, 0.09, { type: 'triangle', vol: 0.08 }); },
  place: (s, t, o) => { s.tone(t, 140, 0.25, { to: 60, vol: 0.3, pan: o.pan }); s.hiss(t, 0.3, { f: 800, to: 200, vol: 0.2, pan: o.pan }); for (let i = 0; i < 3; i++) s.tone(t + 0.12 + i * 0.09, 900 + i * 80, 0.05, { type: 'square', lp: 2500, vol: 0.025, pan: o.pan }); },
  built: (s, t, o) => { [62, 66, 69, 74].forEach((m, i) => s.bell(t + i * 0.07, m + 12, 0.05, s.sfx, 0.8, { verb: 1 })); s.tone(t, 110, 0.3, { to: 70, vol: 0.2 }); },
  ready: (s, t, o) => { s.brass(t, 62 + [0, 3, 5][o.f], 0.12, 0.035, s.sfx); s.brass(t + 0.1, 69 + [0, 3, 5][o.f], 0.22, 0.035, s.sfx); },
  horn: (s, t, o) => { s.duck(t, 0.6, 0.8); s.brass(t, 50, 0.5, 0.09, s.sfx); s.brass(t, 57, 0.5, 0.06, s.sfx); s.brass(t + 0.35, 62, 0.9, 0.08, s.sfx); s.taiko(t, 0.4, s.sfx); },
  coin: (s, t, o) => { const m = 84 + PENTA[Math.min(7, o.n)]; s.bell(t, m, 0.04 * o.k, s.sfx, 0.35, { pan: o.pan }); s.bell(t + 0.05, m + 5, 0.03 * o.k, s.sfx, 0.4, { pan: o.pan }); },
  chest: (s, t) => { [72, 76, 79, 84, 88].forEach((m, i) => s.bell(t + i * 0.06, m, 0.05, s.sfx, 0.7, { verb: 1 })); },
  hit: (s, t, o) => {
    if (o.f === 1) { s.tone(t, s.vary(260, 0.2), 0.07, { to: 120, vol: 0.12 * o.k, pan: o.pan }); s.hiss(t, 0.05, { type: 'bandpass', f: s.vary(1800, 0.2), q: 3, vol: 0.12 * o.k, pan: o.pan }); }
    else { const f = s.vary(o.f ? 1100 : 1700, 0.2); s.tone(t, f, 0.12, { type: 'square', lp: 4000, vol: 0.018 * o.k, pan: o.pan }); s.tone(t, f * 1.48, 0.16, { vol: 0.035 * o.k, pan: o.pan }); s.hiss(t, 0.05, { type: 'highpass', f: 2500, vol: 0.08 * o.k, pan: o.pan }); s.tone(t, 150, 0.08, { to: 80, vol: 0.1 * o.k, pan: o.pan }); }
  },
  shot: (s, t, o) => { const f = s.vary(1400, 0.1); s.tone(t, f, 0.16, { to: f * 0.4, vol: 0.06 * o.k, pan: o.pan }); s.tone(t, f * 1.5, 0.1, { type: 'triangle', to: f * 0.7, vol: 0.03 * o.k, pan: o.pan }); },
  thorn: (s, t, o) => { s.hiss(t, 0.09, { type: 'bandpass', f: s.vary(2500, 0.2), to: 900, q: 2, vol: 0.12 * o.k, pan: o.pan }); s.tone(t, s.vary(500, 0.15), 0.06, { to: 250, vol: 0.06 * o.k, pan: o.pan }); },
  zap: (s, t, o) => { s.tone(t, s.vary(180, 0.3), 0.14, { type: 'sawtooth', to: 60, lp: 3000, vol: 0.05 * o.k, pan: o.pan }); s.hiss(t, 0.12, { type: 'highpass', f: 3500, vol: 0.07 * o.k, pan: o.pan }); },
  beam: (s, t, o) => { s.tone(t, 220, 0.45, { type: 'sawtooth', to: 110, lp: 2500, lpTo: 300, vol: 0.09 * o.k, pan: o.pan, verb: 1 }); s.tone(t, 880, 0.35, { to: 440, vol: 0.05 * o.k, pan: o.pan }); },
  cannon: (s, t, o) => { s.tone(t, s.vary(160), 0.3, { to: 45, vol: 0.25 * o.k, pan: o.pan }); s.hiss(t, 0.25, { f: 1500, to: 200, vol: 0.15 * o.k, pan: o.pan }); },
  boom: (s, t, o) => boom(s, t, 0.6 * o.k, 0.5, o.pan),
  big: (s, t, o) => { boom(s, t, 1.1 * o.k, 1.6, o.pan); boom(s, t + 0.18, 0.6 * o.k, 1, o.pan); s.duck(t, 0.6, 0.5); },
  die: (s, t, o) => { if (o.f === 1) { s.tone(t, s.vary(400, 0.2), 0.25, { to: 90, vol: 0.1 * o.k, pan: o.pan, type: 'triangle' }); s.hiss(t, 0.2, { f: 1200, to: 300, vol: 0.1 * o.k, pan: o.pan }); } else { boom(s, t, 0.35 * o.k, 0.2, o.pan); s.tone(t, s.vary(700, 0.3), 0.2, { type: 'square', lp: 2000, to: 200, vol: 0.015 * o.k, pan: o.pan }); } },
  splash: (s, t, o) => s.hiss(t, 0.5, { type: 'bandpass', f: 1800, to: 500, vol: 0.12 * o.k, pan: o.pan, a: 0.02 }),
  charge: (s, t, o) => { s.tone(t, 200, 0.9, { to: 900, vol: 0.06 * o.k, a: 0.5, pan: o.pan, type: 'triangle' }); s.hiss(t, 0.9, { type: 'bandpass', f: 400, to: 3000, vol: 0.08 * o.k, a: 0.6, pan: o.pan }); },
  warn: (s, t) => { for (let i = 0; i < 2; i++) s.tone(t + i * 0.16, 660, 0.12, { type: 'square', lp: 1800, vol: 0.04, hold: 0.6 }); },
  raise: (s, t, o) => { s.hiss(t, 1.8, { f: 300, to: 60, vol: 0.6 * o.k, a: 0.15, pan: o.pan, verb: 1 }); s.tone(t, 55, 1.5, { to: 32, vol: 0.4 * o.k, a: 0.1 }); for (let i = 0; i < 6; i++) s.hiss(t + i * 0.13 + s.rnd() * 0.05, 0.15, { type: 'bandpass', f: 500 + s.rnd() * 700, vol: 0.18 * o.k, pan: o.pan }); s.hiss(t + 0.2, 1.2, { type: 'bandpass', f: 1500, to: 400, vol: 0.12 * o.k, a: 0.2, pan: o.pan }); s.duck(t); },
  wave: (s, t, o) => { s.hiss(t, 1.8, { f: 500, to: 2500, vol: 0.4 * o.k, a: 0.4, pan: o.pan, verb: 1 }); s.hiss(t + 0.5, 1.6, { type: 'highpass', f: 1500, vol: 0.12 * o.k, a: 0.2, pan: o.pan }); s.tone(t, 70, 1.2, { to: 40, vol: 0.3 * o.k, a: 0.2 }); s.duck(t); },
  vortex: (s, t, o) => { for (let i = 0; i < 5; i++) s.hiss(t + i * 0.35, 0.6, { type: 'bandpass', f: 300, to: 1100, q: 3, vol: 0.25 * o.k, a: 0.25, pan: o.pan + (i % 2 ? 0.3 : -0.3) }); s.tone(t, 90, 2, { to: 40, vol: 0.25 * o.k, a: 0.3, type: 'triangle' }); },
  lance: (s, t, o) => { boom(s, t, 1.3 * o.k, 2, o.pan); s.tone(t, 1800, 1.0, { type: 'sawtooth', to: 100, lp: 5000, lpTo: 200, vol: 0.1 * o.k, verb: 1 }); s.bell(t, 86, 0.08 * o.k, s.sfx, 1.5, { verb: 1 }); s.duck(t, 0.4, 0.8); },
  bloom: (s, t, o) => { [62, 69, 74, 76, 81, 86].forEach((m, i) => s.pluck(t + i * 0.07, m, 0.08 * o.k, s.sfx, 1.2, o.pan)); s.hiss(t, 1.2, { type: 'bandpass', f: 3000, vol: 0.06 * o.k, a: 0.4 }); },
  thunder: (s, t, o) => { s.hiss(t, 0.15, { type: 'highpass', f: 1500, vol: 0.3 * o.k, pan: o.pan }); s.hiss(t + 0.05, 2.2, { f: 900, to: 60, vol: 0.55 * o.k, pan: o.pan, verb: 1, a: 0.02 }); s.duck(t); },
  capped: (s, t) => { [62, 69, 74, 78].forEach((m, i) => s.brass(t + i * 0.09, m, i === 3 ? 0.7 : 0.15, 0.05, s.sfx)); s.bell(t + 0.27, 86, 0.05, s.sfx, 1.5, { verb: 1 }); s.duck(t, 0.6, 0.8); },
  lost: (s, t) => { [69, 65, 62].forEach((m, i) => s.brass(t + i * 0.16, m - 12, 0.3, 0.06, s.sfx)); },
  alarm: (s, t) => { for (let i = 0; i < 3; i++) { s.brass(t + i * 0.22, 57, 0.14, 0.07, s.sfx); s.brass(t + i * 0.22, 58, 0.14, 0.04, s.sfx); } s.taiko(t, 0.35, s.sfx); },
  tide: (s, t, o) => { s.hiss(t, 3, { f: o.n ? 300 : 1600, to: o.n ? 1600 : 300, vol: 0.25, a: 1.2, verb: 1 }); s.bell(t, o.n ? 74 : 81, 0.06, s.sfx, 2.5, { verb: 1 }); s.bell(t + 0.4, o.n ? 81 : 74, 0.05, s.sfx, 2.5, { verb: 1 }); },
  wind: (s, t) => { s.duck(t, 0.4, 1.5); [50, 57, 62, 66, 69].forEach((m, i) => s.brass(t + i * 0.05, m, 1.6, 0.05, s.sfx)); s.taiko(t, 0.6, s.sfx, 55); s.cymbal(t, 0.08, s.sfx); s.bell(t, 86, 0.06, s.sfx, 2, { verb: 1 }); },
  rank: (s, t, o) => { s.bell(t, 88, 0.025 * o.k, s.sfx, 0.5, { pan: o.pan }); s.bell(t + 0.07, 93, 0.025 * o.k, s.sfx, 0.6, { pan: o.pan }); },
  card: (s, t) => { s.hiss(t, 0.2, { type: 'bandpass', f: 1000, to: 3000, vol: 0.08, a: 0.05 }); [74, 81].forEach((m, i) => s.bell(t + 0.1 + i * 0.1, m, 0.05, s.sfx, 1, { verb: 1 })); },
  win: (s, t) => { s.duck(t, 0.15, 4); [[62, 0, 0.18], [62, 0.2, 0.18], [62, 0.4, 0.18], [69, 0.6, 0.5], [67, 1.15, 0.2], [69, 1.4, 0.2], [74, 1.65, 2.2]].forEach(([m, d, l]) => { s.brass(t + d, m, l, 0.08, s.sfx); s.brass(t + d, m - 12, l, 0.05, s.sfx); }); [50, 57, 66].forEach(m => s.brass(t + 1.65, m, 2.2, 0.05, s.sfx)); [0, 0.6, 1.65].forEach(d => s.taiko(t + d, 0.5, s.sfx)); s.cymbal(t + 1.65, 0.1, s.sfx, 2.5); },
  lose: (s, t) => { s.duck(t, 0.15, 4); [[62, 0], [60, 0.6], [58, 1.2], [57, 1.8]].forEach(([m, d], i) => { s.brass(t + d, m - 12, i === 3 ? 2.4 : 0.55, 0.08, s.sfx); s.strings(t + d, m, i === 3 ? 2.4 : 0.6, 0.03, s.sfx); }); s.taiko(t, 0.5, s.sfx, 50); s.taiko(t + 1.8, 0.5, s.sfx, 45); },
};

// ---------- score: D dorian, layered by intensity ----------
const CHORDS = [[50, 57, 62, 65], [46, 53, 58, 62], [48, 55, 60, 64], [45, 52, 57, 61], [50, 57, 62, 65], [43, 50, 58, 62], [46, 53, 58, 65], [45, 52, 57, 64]];
const THEME = [[74, 0, 1.5], [69, 1.5, 0.5], [72, 2, 1], [74, 3, 1], [77, 4, 2], [76, 6, 1], [74, 7, 1], [72, 8, 1.5], [67, 9.5, 0.5], [72, 10, 1], [76, 11, 1], [73, 12, 3],
  [74, 16, 1.5], [76, 17.5, 0.5], [77, 18, 1], [81, 19, 1], [79, 20, 2], [77, 22, 1], [74, 23, 1], [77, 24, 1.5], [74, 25.5, 0.5], [70, 26, 2], [69, 28, 2], [73, 30, 2]];
export const BPM = 92;
export const BAR = 240 / BPM;

// Schedule one bar. level 0 calm .. 1 battle.
export function scoreBar(s, t, bar, level, bus = s.duckG) {
  const ch = CHORDS[bar % 8], beat = BAR / 4, phrase = Math.floor(bar / 8), inP = (bar % 8) * 4;
  const mel = THEME.filter(n => n[1] >= inP && n[1] < inP + 4);
  s.strings(t, ch[0], BAR, 0.05, bus, 700);
  for (let i = 1; i < 4; i++) s.strings(t, ch[i], BAR, 0.022 + level * 0.01, bus, 900 + level * 1200);
  // harp
  const arp = [0, 2, 3, 1, 2, 3, 1, 3];
  if (level < 0.7) for (let i = 0; i < 8; i++) if (i % 2 === 0 || phrase % 2) s.pluck(t + i * beat / 2, ch[arp[i]] + 12, 0.05 * (1 - level * 0.6), bus, 1.1, (i % 2 ? 0.3 : -0.3));
  if (level < 0.5) {
    if (phrase % 3 === 1) for (const [m, b, l] of mel) s.flute(t + (b - inP) * beat, m, l * beat * 0.95, 0.06, bus);
    if (phrase % 3 === 2 && bar % 2 === 0) s.bell(t, ch[3] + 12, 0.035, bus, 2.5);
    if (level > 0.2) { s.taiko(t, 0.18, bus); s.taiko(t + beat * 2.5, 0.1, bus); }
  }
  if (level >= 0.35) {
    const k = Math.min(1, (level - 0.35) / 0.4);
    const pat = [0, 0, 1, 0, 2, 0, 1, 0, 0, 0, 1, 0, 3, 2, 1, 2];
    for (let i = 0; i < 16; i++) if (k > 0.6 || i % 2 === 0) s.spic(t + i * beat / 4, ch[pat[i]] + (pat[i] ? 0 : 12), (i % 4 === 0 ? 0.05 : 0.03) * (0.5 + k * 0.5), bus);
    const drums = k > 0.6 ? [0, 1.5, 2, 3, 3.5] : [0, 1.5, 2.5];
    for (const d of drums) s.taiko(t + d * beat, (d === 0 ? 0.42 : 0.26) * (0.5 + k * 0.5), bus, d === 3.5 ? 95 : 62);
    if (k > 0.6) { s.snare(t + beat, 0.1, bus); s.snare(t + beat * 3, 0.12, bus); if (bar % 4 === 3) for (let i = 0; i < 4; i++) s.snare(t + (3 + i / 4) * beat, 0.06 + i * 0.02, bus); }
    if (bar % 8 === 0 && k > 0.6) s.cymbal(t, 0.07, bus);
  }
  if (level >= 0.6) {
    for (const [m, b, l] of mel) { s.brass(t + (b - inP) * beat, m - 12, l * beat * 0.92, 0.075, bus); if (level > 0.85) s.brass(t + (b - inP) * beat, m - 24, l * beat * 0.92, 0.04, bus); }
    if (level > 0.8) { s.choir(t, ch[2] + 12, BAR, 0.05, bus); s.choir(t, ch[3] + 12, BAR, 0.04, bus); }
  }
}
