// Every sound and the score are synthesized here. Works on a live or an offline context.
// The score leans on slow analogue brass, soft electric piano and a lot of empty air.
import { T as TUNE } from '../core/tuning.js';
const mtof = m => 440 * 2 ** ((m - 69) / 12);
const MIN = [0, 2, 3, 5, 7, 8, 10], DOR = [0, 2, 3, 5, 7, 9, 10], PHR = [0, 1, 3, 5, 7, 8, 10], LYD = [0, 2, 4, 6, 7, 9, 11], MAJ = [0, 2, 4, 5, 7, 9, 11], HAR = [0, 2, 3, 5, 7, 8, 11];
// root midi, scale, tempo, chord roots in scale degrees, and the weight of each layer
export const MOODS = {
  title: { root: 41, sc: MIN, bpm: 62, ch: [0, 5, 2, 6], brass: 1.2, lead: 1, bell: 0.5, sub: 1 },
  tense: { root: 40, sc: PHR, bpm: 88, ch: [0, 0, 1, 5], brass: 0.7, pulse: 1, drum: 0.35, sub: 0.8 },
  calm: { root: 48, sc: MAJ, bpm: 66, ch: [0, 5, 3, 4], keys: 1, brass: 0.5, sub: 0.5 },
  lonely: { root: 45, sc: MIN, bpm: 56, ch: [0, 5, 3, 4], brass: 0.8, keys: 0.6, lead: 0.7 },
  mercer: { root: 43, sc: DOR, bpm: 60, ch: [0, 3, 0, 6], choir: 1, bell: 0.8, sub: 0.8 },
  city: { root: 46, sc: DOR, bpm: 92, ch: [1, 4, 0, 5], keys: 0.9, walk: 1, drum: 0.45, brass: 0.4 },
  office: { root: 47, sc: DOR, bpm: 80, ch: [0, 3, 1, 4], keys: 0.8, walk: 0.7, drum: 0.2 },
  cold: { root: 44, sc: LYD, bpm: 64, ch: [0, 1, 0, 4], glass: 1, bell: 0.7, sub: 0.6 },
  action: { root: 40, sc: MIN, bpm: 124, ch: [0, 5, 6, 4], brass: 0.9, pulse: 1.3, drum: 1, arp: 0.8 },
  opera: { root: 51, sc: MAJ, bpm: 96, ch: [0, 3, 4, 0], strings: 1, flute: 1, sub: 0.4 },
  hope: { root: 50, sc: MAJ, bpm: 72, ch: [0, 4, 5, 3], keys: 0.9, brass: 0.8, lead: 0.6, bell: 0.4 },
  noir: { root: 43, sc: HAR, bpm: 68, ch: [0, 5, 1, 4], brass: 0.8, walk: 0.8, lead: 0.9, drum: 0.25 },
  tomb: { root: 36, sc: PHR, bpm: 50, ch: [0, 1, 0, 6], choir: 0.9, sub: 1.2, bell: 0.3, drum: 0.3 },
  finale: { root: 41, sc: MIN, bpm: 120, ch: [0, 5, 2, 6], brass: 1.4, pulse: 1.3, drum: 1.1, arp: 1, lead: 1 },
};
const TRIM = { hit: 1.2, step: 1.4, ui: 1.5, back: 1.5, wind: 1.8, dash: 1.5, swing: 1.5, ring: 1.5, chapter: 0.5, boom: 0.75, carbine: 0.8, sweeper: 0.7, bolt: 1.3, good: 1.3 };
export class Synth {
  constructor(ctx, out) {
    this.c = ctx; this.out = out;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2; comp.connect(out);
    this.bus = comp;
    this.music = ctx.createGain(); this.sfx = ctx.createGain(); this.amb = ctx.createGain(); this.duck = ctx.createGain();
    // fixed trims balance the three buses
    const trim = (n, k, to = comp) => { const g = ctx.createGain(); g.gain.value = k; n.connect(g); g.connect(to); return g; };
    // `under` lowers the whole bed while someone is speaking
    this.under = { music: ctx.createGain(), sfx: ctx.createGain(), amb: ctx.createGain() };
    for (const k in this.under) this.under[k].connect(comp);
    trim(this.music, 3.2, this.duck); this.duck.connect(this.under.music); trim(this.sfx, 4.5, this.under.sfx); trim(this.amb, 2.2, this.under.amb);
    this.music.gain.value = 0.5; this.sfx.gain.value = 0.8; this.amb.gain.value = 0.5;
    // noise and reverb
    const len = ctx.sampleRate * 2; this.noise = ctx.createBuffer(1, len, ctx.sampleRate); const d = this.noise.getChannelData(0);
    let s = 12345; this.rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < len; i++) d[i] = this.rnd() * 2 - 1;
    const ir = ctx.createBuffer(2, ctx.sampleRate * 2.6, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const q = ir.getChannelData(ch); for (let i = 0; i < q.length; i++) q[i] = (this.rnd() * 2 - 1) * (1 - i / q.length) ** 3; }
    this.verb = ctx.createConvolver(); this.verb.buffer = ir; const vg = ctx.createGain(); vg.gain.value = 1.6; this.verb.connect(vg); vg.connect(this.under.music);
    this.send = ctx.createGain(); this.send.connect(this.verb);
    this.msend = ctx.createGain(); this.msend.gain.value = 0.6; this.msend.connect(this.verb);
    // echo
    this.echo = ctx.createDelay(1.5); this.echo.delayTime.value = 0.42; const fb = ctx.createGain(); fb.gain.value = 0.45; const lp = ctx.createBiquadFilter(); lp.frequency.value = 1800;
    this.echo.connect(lp); lp.connect(fb); fb.connect(this.echo); lp.connect(this.music);
    this.mood = null; this.step = 0; this.next = 0; this.level = 1; this.loops = [];
  }

  // ------------------------------------------------------------ voices
  env(g, t, a, peak, d) { g.gain.value = 0; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  tone(f, t, d, { type = 'sine', v = 0.2, a = 0.005, to = 0, dest = this.sfx, verb = 0, lp = 0, det = 0, echo = 0, hold = 0 } = {}) {
    const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det;
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + a + d);
    if (hold) { g.gain.value = 0; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + a + hold); g.gain.linearRampToValueAtTime(0.0001, t + a + hold + d); }
    else this.env(g, t, a, v, d);
    let n = o; if (lp) { const fl = c.createBiquadFilter(); fl.frequency.value = lp; fl.Q.value = 1; o.connect(fl); n = fl; }
    n.connect(g); g.connect(dest);
    if (verb) { const s = c.createGain(); s.gain.value = verb; g.connect(s); s.connect(dest === this.music ? this.msend : this.send); }
    if (echo) { const s = c.createGain(); s.gain.value = echo; g.connect(s); s.connect(this.echo); }
    o.start(t); o.stop(t + a + hold + d + 0.05);
  }
  hiss(t, d, { f = 1000, to = 0, q = 1, type = 'bandpass', v = 0.2, a = 0.003, dest = this.sfx, verb = 0 } = {}) {
    const c = this.c, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q; if (to) fl.frequency.exponentialRampToValueAtTime(to, t + a + d);
    this.env(g, t, a, v, d); s.connect(fl); fl.connect(g); g.connect(dest);
    if (verb) { const k = c.createGain(); k.gain.value = verb; g.connect(k); k.connect(this.send); }
    s.start(t, this.rnd()); s.stop(t + a + d + 0.05);
  }
  // Lower the bed under speech. levels: { music, sfx, amb }
  speakOver(on, levels, tc, t = this.c.currentTime) { for (const k in this.under) { const g = this.under[k].gain; g.cancelScheduledValues(t); g.setTargetAtTime(on ? levels[k] : 1, t, tc); } }
  duckFor(sec = 0.4, k = 0.5, t = this.c.currentTime) { const g = this.duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(k, t, 0.03); g.setTargetAtTime(1, t + sec, 0.4); }

  // ------------------------------------------------------------ score
  setMood(name, t = this.c.currentTime) { if (name === this.moodName) return; this.moodName = name; this.mood = MOODS[name] || null; this.step = 0; this.next = Math.max(this.next, t + 0.05); }
  note(deg, oct = 0) { const m = this.mood, n = m.sc.length, i = ((deg % n) + n) % n; return m.root + m.sc[i] + 12 * (Math.floor(deg / n) + oct); }
  schedule(until) {
    if (!this.mood) return;
    if (this.next < this.c.currentTime - 0.2) this.next = this.c.currentTime + 0.05;
    while (this.next < until) { this.play(this.step++, this.next); this.next += 60 / this.mood.bpm / 4; }
  }
  // A swelling analogue voice: detuned saws through a filter that opens and closes.
  swell(f, t, len, { v = 0.03, a = 0.8, lp = 900, open = 2, det = 9, bend = 0, vib = 0, type = 'sawtooth', verb = 0.8 } = {}) {
    const c = this.c, g = c.createGain(), fl = c.createBiquadFilter(), end = t + len;
    fl.frequency.setValueAtTime(lp * 0.4, t); fl.frequency.linearRampToValueAtTime(lp * open * 0.6, t + a * 1.3); fl.frequency.linearRampToValueAtTime(lp * 0.5, end + 1);
    g.gain.value = 0; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, Math.max(t + a, end - 0.3)); g.gain.linearRampToValueAtTime(0.0001, end + 1.2);
    fl.connect(g); g.connect(this.music); const s = c.createGain(); s.gain.value = verb; g.connect(s); s.connect(this.msend);
    let lfo; if (vib) { lfo = c.createOscillator(); const lg = c.createGain(); lfo.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(vib, t + 0.8); lfo.connect(lg); lfo.out = lg; lfo.start(t); lfo.stop(end + 1.3); }
    for (const d of det ? [-det, det] : [0]) {
      const o = c.createOscillator(); o.type = type; o.detune.value = d;
      if (bend) { o.frequency.setValueAtTime(f * 2 ** (-bend / 12), t); o.frequency.exponentialRampToValueAtTime(f, t + 0.35); } else o.frequency.value = f;
      if (lfo) lfo.out.connect(o.detune);
      o.connect(fl); o.start(t); o.stop(end + 1.3);
    }
  }
  play(i, t) {
    const m = this.mood, M = this.music, s16 = 60 / m.bpm / 4, bar = (i / 16) | 0, st = i % 16, ci = (bar / 2) | 0, ch = m.ch[ci % m.ch.length], r = this.rnd, L = this.level, two = s16 * 32;
    const top = st === 0 && bar % 2 === 0;
    if (top) {
      if (m.brass) for (const [k, dg] of [0, 4, 9, 8].entries()) this.swell(mtof(this.note(ch + dg, 1)), t, two - 0.6, { v: 0.02 * m.brass * (k > 1 ? 0.7 : 1), a: 1.4, lp: 500 + 500 * L });
      if (m.choir) for (const dg of [0, 2, 4, 7]) { this.swell(mtof(this.note(ch + dg, 1)), t, two - 0.6, { v: 0.03 * m.choir, a: 2, lp: 700, open: 1.6, det: 12, vib: 8, verb: 1.2 }); }
      if (m.glass) for (const dg of [0, 4, 8, 10]) this.swell(mtof(this.note(ch + dg, 2)), t, two - 0.6, { v: 0.018 * m.glass, a: 1.8, lp: 2400, type: 'triangle', det: 6, verb: 1 });
      if (m.sub) this.swell(mtof(this.note(ch, -1) < 30 ? this.note(ch, 0) : this.note(ch, -1)), t, two - 0.6, { v: 0.09 * m.sub, a: 0.8, lp: 200, type: 'sine', det: 0, verb: 0.1 });
    }
    // a lone lead that bends up into long notes
    if (m.lead && bar % 4 === 1 && st === 0 && r() < 0.8) {
      const ph = [[4, 7, 6], [7, 9, 8], [2, 4, 3], [9, 7, 4]][(ci >> 1) % 4]; let at = t;
      ph.forEach((d, k) => { const len = s16 * [6, 6, 16][k]; this.swell(mtof(this.note(ch + d, 2)), at, len, { v: 0.022 * m.lead, a: 0.25, lp: 1300, open: 2.4, det: 6, bend: k ? 1 : 2, vib: 14, verb: 1 }); at += len; });
    }
    if (m.keys && [0, 3, 6, 10, 12].includes(st) && r() < 0.75) {
      const d = [0, 4, 2, 6, 8, 4][(i * 7 + bar) % 6], f = mtof(this.note(ch + d, 1 + (st === 10 ? 1 : 0)));
      this.tone(f, t, 1.6, { v: 0.05 * m.keys, dest: M, verb: 0.6 }); this.tone(f * 2, t, 0.5, { v: 0.012 * m.keys, dest: M, verb: 0.4, type: 'triangle' });
      if (st === 0) this.tone(mtof(this.note(ch + 2, 1)), t + 0.02, 1.8, { v: 0.035 * m.keys, dest: M, verb: 0.6 });
    }
    if (m.bell && (st === 0 || st === 6 || st === 11) && r() < 0.4 * m.bell + 0.08) { const f = mtof(this.note(ch + [0, 2, 4, 6, 7][(r() * 5) | 0], 3)); this.tone(f, t, 2.6, { v: 0.035 * m.bell, dest: M, verb: 1 }); this.tone(f * 2.76, t, 0.7, { v: 0.008 * m.bell, dest: M, verb: 1 }); }
    if (m.walk && st % 4 === 0) this.tone(mtof(this.note(ch + [0, 2, 4, st === 12 && bar % 2 ? 5 : 4][st / 4], 0)), t, s16 * 3.5, { type: 'triangle', v: 0.13 * m.walk, lp: 500, dest: M, a: 0.01 });
    if (m.pulse) {
      const pat = m.bpm > 110 ? [0, 2, 3, 4, 6, 8, 10, 11, 12, 14] : [0, 3, 6, 8, 11, 14];
      if (pat.includes(st)) this.tone(mtof(this.note(ch + (st === 14 ? 4 : 0), 0)), t, s16 * 1.6, { type: 'sawtooth', v: 0.07 * m.pulse * (0.6 + 0.4 * L), lp: 260 + 400 * L, dest: M, a: 0.008 });
    }
    if (m.arp && st % 2 === 0 && r() < 0.4 + L * 0.6) this.tone(mtof(this.note(ch + [0, 4, 7, 9, 7, 4, 2, 4][(i >> 1) % 8], 2)), t, 0.16, { type: 'square', v: 0.016 * m.arp, lp: 1600, dest: M, echo: 0.5, verb: 0.3 });
    if (m.strings) {
      if (st % 4 === 0) for (const d of [0, 2, 4]) this.tone(mtof(this.note(ch + d, 1)), t, s16 * 3, { type: 'sawtooth', v: 0.012 * m.strings, a: 0.05, lp: 1400, dest: M, verb: 0.7 });
      if (st % 8 === 0) this.tone(mtof(this.note(ch, 0)), t, s16 * 6, { type: 'sawtooth', v: 0.03, a: 0.04, lp: 500, dest: M, verb: 0.5 });
    }
    if (m.flute && st % 2 === 0) {
      const mel = [4, -1, 7, 6, 7, -1, 9, -1, 8, 7, 6, -1, 4, -1, -1, -1, 2, -1, 4, 5, 4, -1, 2, -1, 1, 2, 3, -1, 4, -1, -1, -1], d = mel[(i >> 1) % 32];
      if (d >= 0) { const f = mtof(this.note(d, 2)); this.tone(f, t, 0.25, { v: 0.05 * m.flute, a: 0.05, hold: s16 * 1.5, dest: M, verb: 0.9 }); this.tone(f * 2, t, 0.2, { v: 0.01, a: 0.05, hold: s16, dest: M, verb: 0.9 }); }
    }
    if (m.drum) {
      const D = m.drum * (0.4 + 0.6 * L), fast = m.bpm > 110;
      if (fast ? [0, 4, 8, 10, 12].includes(st) : st === 0 || (st === 10 && m.bpm > 60)) this.tone(120, t, fast ? 0.25 : 0.6, { to: 40, v: 0.3 * D, dest: M });
      if ((st === 4 || st === 12) && m.bpm > 64) this.hiss(t, fast ? 0.16 : 0.2, { f: fast ? 1700 : 3000, v: (fast ? 0.12 : 0.06) * D, dest: M, verb: 0.5 });
      if (m.bpm > 64 && st % 2 === 0 && L > 0.35) this.hiss(t + (m.walk && st % 4 ? s16 * 0.4 : 0), 0.03, { f: 8000, type: 'highpass', v: (st % 4 === 2 ? 0.055 : 0.028) * D, dest: M });
    }
  }

  setAmb(kind) {
    if (kind === this.ambKind) return; this.ambKind = kind; const c = this.c, t = c.currentTime;
    for (const l of this.loops) { l.g.gain.setTargetAtTime(0, t, 0.4); l.s.stop(t + 2); } this.loops = [];
    const loop = (f, q, v, type = 'bandpass', lfo = 0) => {
      const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      g.gain.value = 0; g.gain.setTargetAtTime(v, t, 0.6); s.connect(fl); fl.connect(g); g.connect(this.amb); s.start(t, this.rnd());
      if (lfo) { const o = c.createOscillator(), og = c.createGain(); o.frequency.value = lfo; og.gain.value = v * 0.7; o.connect(og); og.connect(g.gain); o.start(t); this.loops.push({ s: o, g: og }); }
      this.loops.push({ s, g });
    };
    const hum = (f, v) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.value = 0; g.gain.setTargetAtTime(v, t, 0.6); o.connect(g); g.connect(this.amb); o.start(t); this.loops.push({ s: o, g }); };
    const A = {
      room: () => { loop(220, 0.7, 0.035); hum(60, 0.008); },
      empty: () => { loop(180, 1.5, 0.06, 'bandpass', 0.07); loop(700, 4, 0.012, 'bandpass', 0.11); },
      office: () => { hum(120, 0.008); loop(400, 0.8, 0.04, 'bandpass', 0.2); },
      lab: () => { hum(55, 0.04); hum(110, 0.012); loop(300, 1, 0.05); },
      hall: () => { loop(260, 1, 0.06, 'bandpass', 0.1); loop(600, 1.2, 0.02, 'bandpass', 0.23); },
      lift: () => { hum(50, 0.05); loop(160, 1, 0.1, 'lowpass', 0.8); },
      street: () => { loop(250, 0.7, 0.09, 'lowpass', 0.1); loop(900, 1, 0.025, 'bandpass', 0.17); },
      roof: () => { loop(450, 1.2, 0.07, 'bandpass', 0.13); loop(150, 0.8, 0.08, 'lowpass'); },
      yard: () => { loop(350, 1, 0.07, 'bandpass', 0.1); hum(48, 0.03); },
      wind: () => { loop(500, 1.6, 0.09, 'bandpass', 0.12); loop(1100, 3, 0.025, 'bandpass', 0.07); },
      tomb: () => { loop(140, 2, 0.1, 'bandpass', 0.06); hum(41, 0.04); },
      fly: () => { hum(72, 0.04); hum(108, 0.015); loop(500, 0.6, 0.1, 'bandpass', 0.3); },
    };
    A[kind]?.();
  }

  // ------------------------------------------------------------ effects
  // o: { v: loudness, pan: -1..1, i: step in a streak, d: seconds }
  fx(name, o = {}, t = this.c.currentTime) {
    const p = 1 + (this.rnd() - 0.5) * 2 * TUNE.pitchJitter, v = (o.v ?? 1) * (TRIM[name] || 1);
    let dest = this.sfx;
    if (o.pan && this.c.createStereoPanner) { dest = this.c.createStereoPanner(); dest.pan.value = Math.max(-1, Math.min(1, o.pan)); dest.connect(this.sfx); }
    const T_ = (f, d, q = {}) => this.tone(f, t + (q.at || 0), d, { dest, ...q, v: (q.v ?? 0.2) * v }), H = (d, q = {}) => this.hiss(t + (q.at || 0), d, { dest, ...q, v: (q.v ?? 0.2) * v });
    const key = (i, oct = 2) => mtof(this.mood ? this.note(i, oct) : 69 + [0, 3, 5, 7, 10][i % 5] + 12 * ((i / 5) | 0));
    switch (name) {
      // interface
      case 'ui': T_(660, 0.06, { type: 'triangle', v: 0.08 }); break;
      case 'back': T_(480, 0.08, { type: 'triangle', v: 0.08, to: 360 }); break;
      case 'deny': T_(140, 0.1, { type: 'square', v: 0.05, lp: 600 }); break;
      case 'use': T_(key(0), 0.18, { v: 0.08, verb: 0.3 }); T_(key(4), 0.25, { v: 0.06, at: 0.06, verb: 0.3 }); break;
      case 'done': [0, 2, 4, 7].forEach((d, i) => T_(key(d), 0.5, { type: 'triangle', v: 0.06, at: i * 0.07, verb: 0.6 })); break;
      case 'chapter': [0, 4, 7, 9, 11].forEach((d, i) => T_(key(d, 1), 2.8, { type: 'triangle', v: 0.07, at: i * 0.16, verb: 1 })); T_(55, 2.5, { v: 0.2 }); this.duckFor(2, 0.3, t); break;
      case 'good': T_(key(4 + (o.i || 0)), 0.25, { type: 'triangle', v: 0.1, verb: 0.3 }); break;
      case 'bad': T_(160, 0.2, { type: 'sawtooth', v: 0.08, to: 110, lp: 800 }); break;
      case 'cash': [7, 9, 11].forEach((d, i) => T_(key(d), 0.5, { v: 0.07, at: i * 0.08, verb: 0.5 })); break;
      case 'fail': [4, 2, 0].forEach((d, i) => T_(key(d, 1), 0.9, { type: 'sawtooth', v: 0.06, at: i * 0.2, lp: 700, verb: 0.6 })); this.duckFor(1, 0.3, t); break;
      case 'fuse': [0, 2, 4, 7, 9, 11].forEach((d, i) => T_(key(d), 1.2, { type: 'triangle', v: 0.06, at: i * 0.08, verb: 0.9 })); break;
      case 'signal': T_(880, 0.1, { v: 0.06 }); T_(1175, 0.15, { v: 0.06, at: 0.1 }); break;
      case 'tick': T_(1800, 0.02, { type: 'square', v: 0.02, lp: 4000 }); break;
      case 'flash': T_(1320, 0.2, { v: 0.1 }); T_(1980, 0.15, { v: 0.05 }); break;
      case 'charge': T_(120, 0.1, { to: 900, type: 'sawtooth', v: 0.05, a: o.d || 1.2, lp: 2000 }); break;
      // movement
      case 'step': H(0.06, { f: (o.soft ? 300 : 520) * p, v: 0.05, q: 1.4 }); T_(90 * p, 0.05, { v: 0.06 }); break;
      case 'jump': H(0.1, { f: 500, to: 900, v: 0.06 }); break;
      case 'land': T_(100, 0.12, { to: 50, v: 0.25 }); H(0.1, { f: 400, v: 0.12 }); break;
      case 'dash': H(0.22, { f: 400, to: 1600, v: 0.13 }); break;
      // weapons
      case 'laser': T_(2600 * p, 0.22, { to: 180, type: 'sawtooth', v: 0.09, lp: 5000, verb: 0.25 }); T_(180, 0.12, { to: 50, v: 0.35 }); H(0.08, { f: 5000, to: 1500, v: 0.12 }); break;
      case 'carbine': H(0.1, { f: 2600 * p, to: 500, v: 0.3, type: 'lowpass' }); T_(700 * p, 0.08, { to: 160, type: 'square', v: 0.06, lp: 2500 }); T_(140, 0.08, { to: 55, v: 0.3 }); break;
      case 'scatter': H(0.45, { f: 4000, to: 200, v: 0.45, type: 'lowpass', verb: 0.4 }); T_(1200, 0.3, { to: 80, type: 'sawtooth', v: 0.1, lp: 3000 }); T_(110, 0.3, { to: 35, v: 0.5 }); break;
      case 'stunner': T_(900 * p, 0.12, { to: 1800, type: 'square', v: 0.05, lp: 3000 }); T_(300, 0.1, { to: 120, v: 0.2 }); H(0.06, { f: 6000, v: 0.06 }); break;
      case 'revolver': H(0.5, { f: 3000, to: 150, v: 0.55, type: 'lowpass', verb: 0.6 }); T_(150, 0.25, { to: 38, v: 0.55 }); break;
      case 'sweeper': T_(500 + 80 * Math.sin(t * 20), 0.08, { to: 700, type: 'triangle', v: 0.08 }); H(0.07, { f: 3000, v: 0.04, q: 3 }); break;
      case 'ward': T_(key(7), 0.5, { v: 0.1, verb: 0.8 }); T_(key(11), 0.4, { v: 0.05, verb: 0.8, at: 0.03 }); H(0.3, { f: 800, to: 3000, v: 0.06 }); break;
      case 'empty': H(0.02, { f: 3000, v: 0.15, q: 4 }); break;
      case 'reload': H(0.03, { f: 2000, v: 0.15, q: 3 }); T_(200, 0.1, { to: 800, v: 0.05, a: (o.d || 1) * 0.7, at: 0.1 }); H(0.04, { f: 2600, v: 0.18, q: 3, at: (o.d || 1) * 0.85 }); break;
      case 'swap': H(0.08, { f: 1200, v: 0.1 }); H(0.03, { f: 2500, v: 0.12, at: 0.15, q: 3 }); break;
      case 'swing': H(0.14, { f: 500 * p, to: 1800, v: 0.14, q: 2 }); break;
      case 'stasis': T_(1600, 1.2, { to: 60, type: 'sawtooth', v: 0.08, lp: 2500, verb: 0.8 }); T_(80, 1, { to: 30, v: 0.4 }); this.duckFor(1, 0.4, t); break;
      // combat
      case 'hit': T_(1500 * p, 0.04, { type: 'triangle', v: 0.08 }); T_(160 * p, 0.08, { to: 70, v: 0.2 }); break;
      case 'head': T_(2200, 0.12, { v: 0.08 }); T_(3300, 0.08, { v: 0.04 }); break;
      case 'kill': T_(130, 0.3, { to: 40, v: 0.4 }); H(0.2, { f: 1400, to: 200, v: 0.2, verb: 0.3 }); T_(key(Math.min(o.i || 0, 9)), 0.3, { type: 'triangle', v: 0.07, at: 0.04, verb: 0.4 }); break;
      case 'puff': H(0.4, { f: 900, to: 200, v: 0.25 }); T_(key(Math.min(o.i || 0, 9)), 0.3, { v: 0.07, verb: 0.4 }); break;
      case 'boom': H(0.9, { f: 3000, to: 70, v: 0.5, type: 'lowpass', verb: 0.5 }); T_(90, 0.6, { to: 28, v: 0.5 }); this.duckFor(0.4, 0.5, t); break;
      case 'hurt': T_(100, 0.25, { to: 45, v: 0.4, type: 'triangle' }); H(0.15, { f: 700, v: 0.25 }); break;
      case 'wind': T_(280, 0.08, { to: 760, type: 'sawtooth', v: 0.035, a: (o.d || 0.5) * 0.85, lp: 1500 }); break;
      case 'bolt': T_(1100 * p, 0.18, { to: 220, type: 'sawtooth', v: 0.05, lp: 2200 }); break;
      case 'impact': H(0.08, { f: 2500 * p, v: 0.08 }); break;
      case 'thud': T_(110, 0.15, { to: 50, v: 0.3 }); H(0.15, { f: 600, v: 0.15 }); break;
      case 'heal': [0, 4, 7].forEach((d, i) => T_(key(d), 0.3, { v: 0.08, at: i * 0.05, verb: 0.4 })); break;
      case 'blink': H(0.2, { f: 3000, to: 400, v: 0.15 }); break;
      case 'roar': T_(70, 1.2, { to: 45, type: 'sawtooth', v: 0.15, lp: 500, a: 0.1, verb: 0.6 }); H(1, { f: 400, v: 0.2, a: 0.1 }); break;
      case 'gate': [0, 4, 7].forEach((d, i) => T_(key(d + (o.i || 0) % 5), 0.4, { v: 0.07, at: i * 0.04, verb: 0.5 })); H(0.3, { f: 1000, to: 5000, v: 0.05 }); break;
      // story cues
      case 'radio': H(0.35, { f: 2200, v: 0.12, q: 2 }); T_(1200, 0.06, { v: 0.05, at: 0.3 }); break;
      case 'chime': [0, 4, 7].forEach((d, i) => T_(mtof(76 + [0, 4, 7][i]), 1.2, { v: 0.08, at: i * 0.18, verb: 0.8 })); break;
      case 'panel': H(0.02, { f: 3500, v: 0.2, q: 5 }); H(0.03, { f: 2000, v: 0.15, q: 5, at: 0.12 }); T_(2400, 0.05, { type: 'square', v: 0.02, at: 0.3, lp: 4000 }); break;
      case 'tvon': H(0.4, { f: 4000, v: 0.12, type: 'highpass' }); T_(60, 0.3, { to: 120, v: 0.15 }); T_(7800, 0.5, { v: 0.01 }); break;
      case 'tvoff': T_(3000, 0.3, { to: 100, v: 0.05 }); H(0.05, { f: 2000, v: 0.15 }); this.duckFor(2.5, 0.05, t); break;
      case 'faintv': for (let i = 0; i < 14; i++) H(0.12, { f: 500 + this.rnd() * 700, v: 0.05, q: 4, at: i * 0.16 + this.rnd() * 0.05, a: 0.03 }); break;
      case 'rock': T_(120, 0.2, { to: 45, v: 0.5 }); H(0.25, { f: 1200, to: 300, v: 0.35, verb: 0.4 }); break;
      case 'alarm': for (let i = 0; i < 4; i++) T_(620, 0.4, { to: 880, type: 'sawtooth', v: 0.05, at: i * 0.5, lp: 2000 }); break;
      case 'hangup': H(0.03, { f: 2000, v: 0.2 }); for (let i = 0; i < 3; i++) T_(425, 0.2, { v: 0.05, at: 0.2 + i * 0.4 }); break;
      case 'knock': for (let i = 0; i < 3; i++) { T_(160, 0.1, { to: 90, v: 0.4, at: i * 0.22 }); H(0.05, { f: 700, v: 0.25, at: i * 0.22 }); } break;
      case 'zap': for (let i = 0; i < 8; i++) H(0.04, { f: 3000 + this.rnd() * 3000, v: 0.2, at: i * 0.05 + this.rnd() * 0.03 }); T_(100, 0.4, { type: 'sawtooth', v: 0.1, lp: 1500 }); break;
      case 'powerdown': T_(600, 1.4, { to: 30, type: 'sawtooth', v: 0.08, lp: 1500 }); break;
      case 'ring': for (let k = 0; k < 2; k++) for (let i = 0; i < 10; i++) T_(i % 2 ? 1250 : 1000, 0.04, { type: 'square', v: 0.03, at: k * 1.0 + i * 0.05, lp: 3000 }); break;
      case 'murmur': for (let i = 0; i < 16; i++) H(0.3, { f: 300 + this.rnd() * 600, v: 0.06, q: 3, at: this.rnd() * 1.5, a: 0.1, verb: 0.6 }); break;
      case 'clatter': for (let i = 0; i < 6; i++) { H(0.06, { f: 1500 + this.rnd() * 2500, v: 0.25, q: 3, at: i * 0.07 + this.rnd() * 0.04 }); T_(400 + this.rnd() * 600, 0.1, { v: 0.05, at: i * 0.08 }); } break;
      case 'shot': T_(2600, 0.3, { to: 150, type: 'sawtooth', v: 0.12, lp: 5000, verb: 0.6 }); T_(150, 0.3, { to: 40, v: 0.5 }); this.duckFor(0.8, 0.3, t); break;
      case 'door': H(0.04, { f: 1800, v: 0.2, q: 3 }); T_(220, 0.5, { to: 320, type: 'sawtooth', v: 0.02, lp: 900, at: 0.1, a: 0.1 }); T_(90, 0.15, { to: 60, v: 0.25, at: 0.7 }); break;
      case 'caw': for (let i = 0; i < 3; i++) { T_(700, 0.25, { to: 480, type: 'sawtooth', v: 0.06, lp: 1800, at: i * 0.4, a: 0.03, verb: 0.7 }); H(0.25, { f: 1300, v: 0.12, q: 4, at: i * 0.4, a: 0.03 }); } break;
      case 'dark': T_(80, 0.4, { to: 30, v: 0.5 }); H(0.2, { f: 500, v: 0.3, verb: 0.6 }); break;
      case 'xray': for (let i = 0; i < 8; i++) T_(300 + this.rnd() * 2000, 0.05, { type: 'square', v: 0.03, at: i * 0.06, lp: 4000 }); break;
      case 'glint': [11, 14].forEach((d, i) => T_(key(d), 1.2, { v: 0.05, at: i * 0.12, verb: 1 })); break;
      case 'decay': T_(110, 3, { to: 40, type: 'sawtooth', v: 0.08, lp: 400, a: 0.8, verb: 0.8 }); H(3, { f: 300, to: 80, v: 0.15, a: 1 }); break;
      case 'bloom': [0, 4, 7, 9, 11, 14].forEach((d, i) => T_(key(d, 1), 3, { v: 0.06, at: i * 0.2, a: 0.4, verb: 1 })); break;
    }
  }
}
