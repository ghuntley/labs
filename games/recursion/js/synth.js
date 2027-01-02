// Every sound and the score are synthesized here. Works on a live or offline context.
const mtof = m => 440 * 2 ** ((m - 69) / 12);
const MIN = [0, 2, 3, 5, 7, 8, 10], DOR = [0, 2, 3, 5, 7, 9, 10], PHR = [0, 1, 3, 5, 7, 8, 10], LYD = [0, 2, 4, 6, 7, 9, 11], MAJ = [0, 2, 4, 5, 7, 9, 11];
// root midi, scale, bpm, chord roots, and the weight of each layer
export const MOODS = {
  title: { root: 45, sc: MIN, bpm: 76, ch: [0, 5, 2, 6], pad: 1.1, piano: 1, motif: 1, bass: 0.6, tick: 0.5 },
  noir: { root: 43, sc: DOR, bpm: 70, ch: [0, 3, 0, 4], pad: 0.9, piano: 0.6, bass: 0.8, walk: 1, brush: 0.6 },
  mystery: { root: 45, sc: MIN, bpm: 80, ch: [0, 5, 3, 4], pad: 0.9, piano: 0.5, arp: 0.6, tick: 0.6 },
  wonder: { root: 48, sc: LYD, bpm: 84, ch: [0, 1, 0, 4], pad: 1.1, arp: 0.9, piano: 0.6, bell: 0.6 },
  tender: { root: 48, sc: MAJ, bpm: 66, ch: [0, 5, 3, 4], pad: 0.8, piano: 1.1, motif: 1 },
  lab: { root: 47, sc: DOR, bpm: 92, ch: [0, 3, 6, 4], pad: 0.8, arp: 1, bass: 0.5, tick: 0.5 },
  dread: { root: 38, sc: PHR, bpm: 58, ch: [0, 1, 0, 5], pad: 1.2, bass: 0.7, heart: 0.8, bell: 0.3 },
  jazz: { root: 46, sc: DOR, bpm: 96, ch: [1, 4, 0, 5], pad: 0.4, piano: 0.9, bass: 1.1, walk: 1, brush: 1 },
  storm: { root: 40, sc: MIN, bpm: 100, ch: [0, 5, 6, 0], pad: 1.2, bass: 1, pulse: 1, drum: 0.6 },
  chase: { root: 40, sc: MIN, bpm: 132, ch: [0, 5, 6, 4], pad: 0.8, bass: 1.2, pulse: 1, drum: 1, arp: 1 },
  road: { root: 45, sc: MAJ, bpm: 112, ch: [0, 4, 5, 3], pad: 0.8, bass: 1, pulse: 1, drum: 0.7, arp: 0.9 },
  awe: { root: 41, sc: LYD, bpm: 64, ch: [0, 4, 5, 3], pad: 1.5, bell: 0.8, piano: 0.6, bass: 0.6, motif: 1 },
  grief: { root: 45, sc: MIN, bpm: 56, ch: [0, 5, 3, 4], pad: 1.1, piano: 1, motif: 1 },
  tense: { root: 40, sc: MIN, bpm: 104, ch: [0, 0, 5, 6], pad: 0.8, bass: 1, pulse: 1, drum: 0.5, tick: 1 },
  ice: { root: 50, sc: MIN, bpm: 60, ch: [0, 5, 2, 6], pad: 1.1, bell: 1, piano: 0.5 },
  trailer: { root: 45, sc: MIN, bpm: 120, ch: [0, 5, 2, 6], pad: 1.3, bass: 1.3, pulse: 1, drum: 1.1, arp: 1.1, piano: 0.8, motif: 1 },
};
const MOTIF = [[0, 4], [3, 2], [6, 4], [8, 7], [12, 6], [14, 4]];
const TRIM = { ui: 1.4, step: 1.4, pick: 1.5, spark: 1.5, boom: 0.7, chapter: 0.6, shift: 0.8 };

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
    // dub echo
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
  piano(n, t, v, d = 1.8) { const f = mtof(n), M = this.music; this.tone(f, t, d, { type: 'triangle', v: 0.06 * v, dest: M, verb: 0.7, lp: 2400 }); this.tone(f * 2, t, d * 0.4, { v: 0.018 * v, dest: M, verb: 0.6 }); this.tone(f * 3, t, 0.15, { v: 0.006 * v, dest: M }); }
  play(i, t) {
    const m = this.mood, M = this.music, s16 = 60 / m.bpm / 4, bar = (i / 16) | 0, st = i % 16, ch = m.ch[((bar / 2) | 0) % m.ch.length], r = this.rnd, L = this.level;
    if (st === 0 && bar % 2 === 0 && m.pad) [0, 2, 4, 8].forEach((dg, k) => {
      const f = mtof(this.note(ch + dg, 1));
      for (const det of [-7, 7]) this.tone(f, t, 2, { type: 'sawtooth', v: 0.02 * m.pad * (k === 3 ? 0.5 : 1), a: 1.4, hold: Math.max(0.2, s16 * 32 - 1.8), lp: 450 + 500 * L, det, dest: M, verb: 0.9 });
    });
    if (m.bass) {
      const pat = m.walk ? [0, 4, 8, 12] : m.pulse ? [0, 2, 4, 6, 8, 10, 12, 14] : [0];
      if (pat.includes(st)) {
        const dg = m.walk ? [0, 2, 4, 5][st / 4] : 0, f = mtof(this.note(ch + dg, m.root > 44 ? -1 : 0));
        if (m.pulse) this.tone(f, t, s16 * 1.8, { type: 'sawtooth', v: 0.06 * m.bass * (0.5 + 0.5 * L), lp: 280 + 300 * L, dest: M, a: 0.01 });
        else this.tone(f, t, m.walk ? 0.5 : 3, { type: 'triangle', v: 0.13 * m.bass, lp: 400, dest: M, a: m.walk ? 0.01 : 0.3 });
      }
    }
    if (m.piano) {
      if (m.motif && bar % 4 < 2) { for (const [s, d] of MOTIF) if (s === st) this.piano(this.note(ch + d + (bar % 2 ? -1 : 0), 2), t, m.piano); }
      else if ((st === 0 || st === 6 || st === 10) && r() < 0.6) this.piano(this.note(ch + [0, 2, 4, 7][(r() * 4) | 0], 2), t, m.piano * 0.8);
      if (st === 0) this.piano(this.note(ch, 1), t, m.piano, 3);
    }
    if (m.arp && st % (m.bpm > 110 ? 1 : 2) === 0 && r() < 0.55 + L * 0.45) { const seq = [0, 4, 2, 7, 4, 9, 7, 4]; this.tone(mtof(this.note(ch + seq[(i >> (m.bpm > 110 ? 0 : 1)) % 8], 2)), t, 0.25, { type: 'triangle', v: 0.03 * m.arp * (0.5 + L * 0.5), lp: 2200, dest: M, echo: 0.5, verb: 0.4 }); }
    if (m.bell && (st === 4 || st === 11) && r() < 0.4) { const f = mtof(this.note(ch + [0, 2, 4, 6][(r() * 4) | 0], 3)); this.tone(f, t, 2.5, { v: 0.03 * m.bell, dest: M, verb: 1.2 }); this.tone(f * 2.76, t, 0.6, { v: 0.006 * m.bell, dest: M, verb: 1 }); }
    if (m.tick && st % 4 === 0) this.hiss(t, 0.02, { f: st % 8 ? 3000 : 4200, q: 6, v: 0.05 * m.tick, dest: M });
    if (m.heart && (st === 0 || st === 3)) this.tone(70, t, 0.25, { to: 40, v: 0.25 * m.heart, dest: M });
    if (m.brush) { if ([0, 4, 7, 8, 12, 15].includes(st)) this.hiss(t, 0.08, { f: 7000, type: 'highpass', v: 0.025 * m.brush, dest: M }); if (st === 4 || st === 12) this.hiss(t, 0.2, { f: 3000, v: 0.03 * m.brush, a: 0.05, dest: M }); }
    if (m.drum) {
      const D = m.drum * (0.3 + 0.7 * L);
      if (st % 4 === 0 || st === 10) this.tone(120, t, 0.28, { to: 42, v: 0.3 * D, dest: M });
      if (st === 4 || st === 12) this.hiss(t, 0.16, { f: 1600, v: 0.12 * D, dest: M, verb: 0.5 });
      if (st % 2 === 0 && L > 0.4) this.hiss(t, 0.03, { f: 8000, type: 'highpass', v: (st % 4 === 2 ? 0.05 : 0.025) * D, dest: M });
    }
  }

  // ------------------------------------------------------------ ambience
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
      room: () => loop(250, 0.7, 0.03), home: () => loop(220, 0.7, 0.03), hall: () => loop(350, 0.8, 0.05), office: () => { hum(120, 0.008); loop(300, 0.7, 0.04); },
      loft: () => { loop(150, 0.8, 0.06, 'lowpass', 0.05); hum(60, 0.015); }, precinct: () => { loop(500, 1, 0.06, 'bandpass', 0.3); hum(120, 0.008); },
      lab: () => { hum(60, 0.03); hum(90, 0.012); loop(400, 1, 0.04); }, station: () => { hum(55, 0.03); loop(500, 2, 0.05, 'bandpass', 0.1); },
      bar: () => { loop(500, 1.2, 0.08, 'bandpass', 0.3); loop(900, 1.5, 0.03, 'bandpass', 0.17); }, cafe: () => { loop(600, 1, 0.05, 'bandpass', 0.2); loop(2500, 1, 0.01); },
      street: () => { loop(200, 0.7, 0.1, 'lowpass'); loop(600, 0.8, 0.04, 'bandpass', 0.2); }, rain: () => { loop(2500, 0.4, 0.1); loop(300, 0.7, 0.06, 'lowpass'); },
      snow: () => loop(400, 1, 0.05, 'bandpass', 0.1), suburb: () => { loop(4200, 8, 0.012, 'bandpass', 4); loop(200, 0.7, 0.04, 'lowpass'); },
      park: () => { loop(1800, 0.8, 0.025, 'bandpass', 0.15); loop(250, 0.7, 0.04, 'lowpass'); }, forest: () => loop(1200, 0.8, 0.04, 'bandpass', 0.12),
      sea: () => { loop(600, 0.5, 0.1, 'lowpass', 0.11); loop(2500, 0.6, 0.025, 'bandpass', 0.11); }, storm: () => { loop(500, 1.2, 0.16, 'bandpass', 0.3); loop(3000, 0.5, 0.08); },
      desert: () => loop(700, 1.5, 0.04, 'bandpass', 0.1), moor: () => loop(500, 1.5, 0.07, 'bandpass', 0.12), ice: () => { loop(600, 3, 0.1, 'bandpass', 0.15); loop(1100, 5, 0.03, 'bandpass', 0.23); },
      doom: () => { loop(90, 1, 0.2, 'lowpass', 0.2); loop(400, 1, 0.04, 'bandpass', 0.1); }, fire: () => { loop(400, 0.7, 0.1, 'lowpass', 1.3); loop(3000, 2, 0.02, 'bandpass', 7); },
      train: () => { loop(120, 1, 0.2, 'lowpass'); loop(800, 2, 0.02, 'bandpass', 1.5); }, tunnel: () => loop(220, 3, 0.06, 'bandpass', 0.08),
      car: () => { hum(70, 0.04); loop(300, 1, 0.1); }, heli: () => { loop(200, 1, 0.16, 'lowpass', 11); loop(1500, 1, 0.03); },
      void: () => loop(200, 2, 0.05, 'bandpass', 0.1), mind: () => { hum(55, 0.03); loop(1500, 3, 0.02, 'bandpass', 0.3); },
    };
    A[kind]?.();
  }

  fx(name, o = {}, t = this.c.currentTime) {
    const p = 1 + (this.rnd() - 0.5) * 0.12, v = (o.v ?? 1) * (TRIM[name] || 1), T_ = (f, d, q = {}) => this.tone(f, t + (q.at || 0), d, { ...q, v: (q.v ?? 0.2) * v }), H = (d, q = {}) => this.hiss(t + (q.at || 0), d, { ...q, v: (q.v ?? 0.2) * v });
    const key = (i, oct = 2) => mtof(this.mood ? this.note(i, oct) : 69 + [0, 3, 5, 7, 10][i % 5] + 12 * ((i / 5) | 0));
    const knock = (n, gap, k = 1) => { for (let i = 0; i < n; i++) { T_(160, 0.08, { to: 90, v: 0.3 * k, at: i * gap }); H(0.04, { f: 900, v: 0.2 * k, at: i * gap }); } };
    switch (name) {
      case 'ui': T_(key(4), 0.08, { type: 'triangle', v: 0.07 }); break;
      case 'back': T_(key(2), 0.08, { type: 'triangle', v: 0.07 }); break;
      case 'deny': T_(140, 0.12, { type: 'triangle', v: 0.1 }); break;
      case 'step': H(0.05, { f: 500 * p, v: 0.04, q: 1.5 }); break;
      case 'use': T_(key(0), 0.3, { type: 'triangle', v: 0.08, verb: 0.4 }); T_(key(4), 0.4, { type: 'triangle', v: 0.06, at: 0.07, verb: 0.4 }); break;
      case 'clue': [0, 4, 8].forEach((d, i) => T_(key(d), 0.9, { type: 'triangle', v: 0.07, at: i * 0.08, verb: 0.8 })); break;
      case 'echo': H(0.7, { f: o.on ? 300 : 3000, to: o.on ? 3000 : 300, v: 0.12, a: 0.25, q: 2, verb: 0.6 }); T_(o.on ? 220 : 440, 0.8, { to: o.on ? 440 : 220, v: 0.08, a: 0.2, verb: 1 }); break;
      case 'right': [0, 2, 4, 7].forEach((d, i) => T_(key(d), 0.6, { type: 'triangle', v: 0.08, at: i * 0.06, verb: 0.6 })); break;
      case 'wrong': T_(180, 0.3, { type: 'sawtooth', v: 0.07, to: 120, lp: 700 }); T_(190, 0.3, { type: 'sawtooth', v: 0.05, to: 125, lp: 700 }); break;
      case 'done': [0, 4, 7, 9, 11].forEach((d, i) => T_(key(d), 0.8, { type: 'triangle', v: 0.07, at: i * 0.07, verb: 0.7 })); break;
      case 'fail': [4, 2, 0].forEach((d, i) => T_(key(d, 1), 0.9, { type: 'triangle', v: 0.08, at: i * 0.2, verb: 0.7 })); break;
      case 'chapter': [0, 4, 7, 9, 11].forEach((d, i) => T_(key(d, 1), 2.5, { type: 'triangle', v: 0.07, at: i * 0.15, verb: 1 })); T_(55, 2.5, { v: 0.2 }); this.duckFor(2, 0.3, t); break;
      case 'pick': case 'spark': T_(key([0, 2, 4, 7, 9, 11][(o.i || 0) % 6]), 0.25, { type: 'triangle', v: 0.08, verb: 0.4 }); break;
      case 'bit': [0, 4, 7, 11].forEach((d, i) => T_(key(d + (o.i || 0)), 1.2, { v: 0.07, at: i * 0.05, verb: 1 })); H(0.5, { f: 1000, to: 5000, v: 0.05 }); break;
      case 'hit': T_(120 * p, 0.3, { to: 40, v: 0.4 }); H(0.3, { f: 1500, to: 200, v: 0.3 }); break;
      case 'beat': T_(110 * p, 0.15, { to: 55, v: 0.3 }); H(0.05, { f: 1200, v: 0.1 }); break;
      case 'slip': T_(300, 0.2, { to: 200, type: 'triangle', v: 0.06 }); break;
      case 'boost': H(0.7, { f: 300, to: 3000, v: 0.14, a: 0.1 }); break;
      case 'near': H(0.25, { f: 2000, to: 500, v: 0.1 }); break;
      case 'noticed': T_(880, 0.12, { type: 'triangle', v: 0.1 }); T_(1175, 0.2, { type: 'triangle', v: 0.1, at: 0.1 }); break;
      case 'rewind': H(1, { f: 4000, to: 200, v: 0.15, a: 0.5 }); T_(1200, 1, { to: 100, type: 'sawtooth', v: 0.05, lp: 2000, a: 0.3 }); break;
      case 'enter': T_(80, 1.2, { to: 800, type: 'sawtooth', v: 0.06, a: 0.7, lp: 2000, verb: 0.8 }); H(1.2, { f: 200, to: 5000, v: 0.12, a: 0.7 }); break;
      case 'signal': T_(990, 0.1, { v: 0.06 }); T_(1320, 0.15, { v: 0.06, at: 0.1 }); break;
      // story
      case 'shift': T_(70, 1.8, { to: 30, v: 0.5 }); H(1.6, { f: 6000, to: 100, v: 0.3, type: 'lowpass', verb: 0.8 }); T_(2400, 1.5, { to: 1800, v: 0.03, verb: 1 }); T_(60, 1.2, { type: 'sawtooth', to: 240, v: 0.06, lp: 900, a: 0.6 }); this.duckFor(1.5, 0.3, t); break;
      case 'deja': [7, 4, 7, 4].forEach((d, i) => T_(key(d), 0.8, { v: 0.06 - i * 0.012, at: i * 0.22, verb: 1 })); break;
      case 'freeze': H(0.8, { f: 5000, to: 200, v: 0.2 }); T_(1760, 2.5, { v: 0.04, verb: 1.2, at: 0.5 }); T_(2637, 2, { v: 0.02, verb: 1.2, at: 0.5 }); this.duckFor(3, 0.2, t); break;
      case 'flash': case 'flare': H(1.2, { f: 8000, to: 300, v: 0.25, type: 'lowpass', verb: 0.8 }); T_(100, 1, { to: 35, v: 0.4 }); break;
      case 'warp': T_(200, 2, { to: 90, type: 'triangle', v: 0.1, a: 0.5, verb: 1 }); T_(207, 2, { to: 95, type: 'triangle', v: 0.1, a: 0.5 }); break;
      case 'dark': T_(120, 0.8, { to: 30, type: 'sawtooth', v: 0.1, lp: 500 }); H(0.1, { f: 800, v: 0.3 }); break;
      case 'holo': case 'color': [0, 2, 4, 7, 9, 11, 14].forEach((d, i) => T_(key(d), 1, { v: 0.05, at: i * 0.07, verb: 1 })); break;
      case 'ding': T_(1318, 1.2, { v: 0.08, verb: 0.6 }); T_(1046, 1.4, { v: 0.08, at: 0.35, verb: 0.6 }); break;
      case 'thud': T_(100, 0.25, { to: 45, v: 0.4 }); H(0.15, { f: 400, v: 0.2 }); break;
      case 'phone': for (let k = 0; k < 2; k++) for (let i = 0; i < 10; i++) T_(i % 2 ? 1300 : 1050, 0.04, { type: 'square', v: 0.035, at: k * 1 + i * 0.05, lp: 3000 }); break;
      case 'buzz': for (let k = 0; k < 2; k++) T_(150, 0.05, { type: 'square', v: 0.06, hold: 0.3, at: k * 0.55, lp: 500 }); break;
      case 'tone': T_(880, 1.5, { v: 0.1, verb: 0.8, a: 0.02 }); break;
      case 'cheer': H(2, { f: 1200, v: 0.15, a: 0.3, q: 0.7, verb: 0.6 }); for (let i = 0; i < 20; i++) H(0.03, { f: 1500 + this.rnd() * 1500, v: 0.12, at: this.rnd() * 1.8 }); break;
      case 'hangup': H(0.03, { f: 2000, v: 0.2 }); for (let i = 0; i < 3; i++) T_(425, 0.2, { v: 0.05, at: 0.2 + i * 0.4 }); break;
      case 'gate': H(2, { f: 300, v: 0.2, a: 0.2, q: 2 }); for (let i = 0; i < 16; i++) H(0.03, { f: 1500, v: 0.1, at: i * 0.12 }); break;
      case 'knock': knock(3, 0.22); break;
      case 'pound': knock(5, 0.16, 1.4); break;
      case 'door': T_(120, 0.15, { to: 60, v: 0.3 }); H(0.05, { f: 2000, v: 0.15, at: 0.05 }); break;
      case 'click': H(0.02, { f: 3500, v: 0.3, q: 3 }); H(0.02, { f: 3000, v: 0.3, q: 3, at: 0.6 }); break;
      case 'carby': H(1.5, { f: 400, to: 1500, v: 0.3, a: 0.6 }); T_(140, 1.5, { to: 70, type: 'sawtooth', v: 0.1, lp: 600, a: 0.5 }); break;
      case 'thunder': case 'rumble': H(3, { f: 600, to: 60, v: 0.5, type: 'lowpass', a: 0.1, verb: 0.6 }); break;
      case 'crash': H(0.6, { f: 1500, to: 150, v: 0.4, verb: 0.4 }); T_(90, 0.3, { to: 40, v: 0.4 }); break;
      case 'boom': H(1.5, { f: 3000, to: 60, v: 0.5, type: 'lowpass', verb: 0.6 }); T_(90, 0.8, { to: 28, v: 0.5 }); break;
      case 'heli': for (let i = 0; i < 24; i++) H(0.06, { f: 250, v: 0.05 + i * 0.012, at: i * 0.09, type: 'lowpass' }); break;
      case 'alarm': for (let i = 0; i < 3; i++) { T_(853, 0.5, { v: 0.05, hold: 0.3, at: i * 1 }); T_(960, 0.5, { v: 0.05, hold: 0.3, at: i * 1 }); } break;
    }
  }
}
