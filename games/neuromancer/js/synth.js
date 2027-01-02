// Every sound and the score are synthesized here. Works on a live or offline context.
const mtof = m => 440 * 2 ** ((m - 69) / 12);

// mood: root midi, scale, bpm, chord roots (scale degrees), layers
const MIN = [0, 2, 3, 5, 7, 8, 10], DOR = [0, 2, 3, 5, 7, 9, 10], PHR = [0, 1, 3, 5, 7, 8, 10], HIJ = [0, 1, 4, 5, 7, 8, 10], LYD = [0, 2, 4, 6, 7, 9, 11], MAJ = [0, 2, 4, 5, 7, 9, 11];
export const MOODS = {
  chiba: { root: 45, sc: MIN, bpm: 84, ch: [0, 5, 2, 6], pad: 1, bass: 1, arp: 0.6, drum: 0.5, bell: 0.5 },
  title: { root: 45, sc: MIN, bpm: 72, ch: [0, 5, 3, 4], pad: 1.2, bass: 0.6, arp: 0.5, bell: 0.8 },
  calm: { root: 48, sc: DOR, bpm: 70, ch: [0, 3, 0, 4], pad: 1, bell: 0.7, bass: 0.4 },
  sad: { root: 45, sc: MIN, bpm: 60, ch: [0, 5, 3, 4], pad: 1, bell: 1 },
  tense: { root: 40, sc: PHR, bpm: 92, ch: [0, 0, 1, 0], pad: 0.8, bass: 1, drum: 0.4, arp: 0.3 },
  action: { root: 40, sc: MIN, bpm: 128, ch: [0, 5, 6, 4], pad: 0.7, bass: 1.3, drum: 1, arp: 1 },
  matrix: { root: 42, sc: DOR, bpm: 118, ch: [0, 3, 6, 4], pad: 0.9, bass: 1.1, drum: 0.8, arp: 1.3 },
  dream: { root: 47, sc: LYD, bpm: 76, ch: [0, 1, 0, 4], pad: 1.2, arp: 0.8, bell: 0.8 },
  sprawl: { root: 43, sc: DOR, bpm: 96, ch: [0, 3, 5, 4], pad: 0.8, bass: 1, drum: 0.6, arp: 0.4 },
  istanbul: { root: 45, sc: HIJ, bpm: 88, ch: [0, 1, 0, 6], pad: 0.8, bass: 0.7, drum: 0.5, pluck: 1 },
  dub: { root: 43, sc: MIN, bpm: 72, ch: [0, 3, 0, 4], pad: 0.5, bass: 1.4, drum: 0.8, dub: 1 },
  space: { root: 41, sc: LYD, bpm: 64, ch: [0, 1, 5, 4], pad: 1.3, bell: 0.6, arp: 0.3 },
  free: { root: 50, sc: MAJ, bpm: 90, ch: [0, 5, 3, 4], pad: 0.9, bass: 0.6, arp: 0.6, drum: 0.3, bell: 0.5 },
  eerie: { root: 44, sc: PHR, bpm: 56, ch: [0, 1, 0, 5], pad: 1.1, bell: 0.5 },
  stray: { root: 38, sc: MIN, bpm: 66, ch: [0, 5, 3, 4], pad: 1.1, bass: 0.5, bell: 0.7, organ: 1 },
  dread: { root: 36, sc: PHR, bpm: 54, ch: [0, 1, 0, 6], pad: 1.2, bass: 0.6, drum: 0.25 },
  beach: { root: 46, sc: MIN, bpm: 58, ch: [0, 5, 2, 6], pad: 1.1, bell: 0.9 },
  jazz: { root: 46, sc: DOR, bpm: 100, ch: [1, 4, 0, 5], pad: 0.6, bass: 1, drum: 0.5, bell: 0.8 },
  finale: { root: 45, sc: MIN, bpm: 132, ch: [0, 5, 2, 6], pad: 1.2, bass: 1.3, drum: 1.1, arp: 1.3, bell: 0.6 },
};

// Per-effect trims so frequent cues sit under the big moments.
const TRIM = { hit: 1.4, kill: 1.3, bit: 2.2, fire: 3, foefire: 1.8, next: 1.6, ui: 1.5, back: 1.5, swing: 1.6, dash: 1.6, near: 1.6, step: 1.5, chapter: 0.45, bell: 0.4, truname: 0.5, boom: 0.7, jack: 0.6, ring: 1.6, ring1: 1.6, wind: 2, optic: 1.8, blades: 1.6, glitch: 1.6, shoot: 1.5, fletcher: 1.5, good: 1.4, deny: 1.4 };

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
  play(i, t) {
    const m = this.mood, M = this.music, s16 = 60 / m.bpm / 4, bar = (i / 16) | 0, st = i % 16, ch = m.ch[((bar / 2) | 0) % m.ch.length], r = this.rnd, L = this.level;
    if (st === 0 && bar % 2 === 0 && m.pad) for (const [k, dg] of [0, 2, 4, m.organ ? 7 : 8].entries()) {
      const f = mtof(this.note(ch + dg, 1));
      for (const det of [-8, 8]) this.tone(f, t, 1.8, { type: m.organ ? 'triangle' : 'sawtooth', v: 0.022 * m.pad * (k === 3 ? 0.6 : 1), a: 1.2, hold: s16 * 32 - 1.6, lp: 500 + 500 * L, det, dest: M, verb: 0.8 });
    }
    if (m.bass) {
      const pat = m.dub ? [0, 6, 10] : m.bpm > 110 ? [0, 2, 4, 6, 8, 10, 12, 14] : [0, 6, 8, 14];
      if (pat.includes(st)) { const f = mtof(this.note(ch + (m.dub && st === 10 ? 4 : st === 14 ? 2 : 0), 0)); this.tone(f, t, m.dub ? 0.6 : s16 * 1.8, { type: m.dub ? 'sine' : 'sawtooth', v: (m.dub ? 0.16 : 0.07) * m.bass, lp: 300 + 300 * L, dest: M, a: 0.01 }); }
    }
    if (m.arp && (m.bpm > 100 || st % 2 === 0)) { const seq = [0, 2, 4, 7, 4, 2, 9, 4]; if (r() < 0.5 + L * 0.5) this.tone(mtof(this.note(ch + seq[(i + bar) % 8], 2)), t, 0.18, { type: 'square', v: 0.018 * m.arp * (0.5 + L * 0.5), lp: 1800, dest: M, echo: 0.5, verb: 0.3 }); }
    if (m.bell && (st === 0 || st === 6 || st === 10) && r() < 0.45 * m.bell + 0.1) { const f = mtof(this.note(ch + [0, 2, 4, 6, 7][(r() * 5) | 0], 2)); this.tone(f, t, 2.2, { v: 0.05 * m.bell, dest: M, verb: 1 }); this.tone(f * 2.01, t, 0.8, { v: 0.012 * m.bell, dest: M, verb: 1 }); }
    if (m.pluck && [0, 3, 6, 8, 11, 14].includes(st) && r() < 0.8) this.tone(mtof(this.note(ch + [0, 1, 2, 4, 3, 2][(i >> 1) % 6], 1)), t, 0.35, { type: 'sawtooth', v: 0.035, lp: 1400, dest: M, verb: 0.5 });
    if (m.dub && (st === 4 || st === 12)) for (const dg of [0, 2, 4]) this.tone(mtof(this.note(ch + dg, 1)), t, 0.12, { type: 'square', v: 0.02, lp: 1200, dest: M, echo: 0.9 });
    if (m.drum) {
      const D = m.drum * (0.4 + 0.6 * L);
      const kick = m.dub ? st === 8 : m.bpm > 110 ? st % 4 === 0 : st === 0 || st === 10;
      if (kick) this.tone(120, t, 0.25, { to: 42, v: 0.3 * D, dest: M });
      if (m.dub ? st === 8 : (st === 4 || st === 12) && m.bpm > 80) this.hiss(t, 0.14, { f: 1800, v: 0.12 * D, dest: M, verb: 0.4 });
      if (m.bpm > 80 && st % 2 === 0 && L > 0.4) this.hiss(t, 0.03, { f: 8000, type: 'highpass', v: (st % 4 === 2 ? 0.06 : 0.03) * D, dest: M });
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
      street: () => { loop(3000, 0.5, 0.05); loop(400, 0.8, 0.08, 'bandpass', 0.2); }, rain: () => loop(2500, 0.4, 0.12), alley: () => { loop(2000, 0.5, 0.04); hum(60, 0.03); },
      bar: () => { loop(500, 1.2, 0.1, 'bandpass', 0.3); loop(900, 1.5, 0.04, 'bandpass', 0.17); }, cafe: () => loop(600, 1, 0.05, 'bandpass', 0.2), crowd: () => { loop(450, 0.8, 0.12, 'bandpass', 0.25); loop(1100, 1, 0.04); },
      riot: () => { loop(500, 0.7, 0.12, 'bandpass', 0.7); loop(1200, 1, 0.08, 'bandpass', 1.1); }, bazaar: () => { loop(500, 1, 0.1, 'bandpass', 0.3); loop(1000, 1.2, 0.05); },
      arcade: () => { loop(700, 1, 0.06); hum(120, 0.015); }, hum: () => { hum(60, 0.04); loop(200, 1, 0.06); }, ship: () => { hum(55, 0.05); hum(82.5, 0.02); loop(300, 0.7, 0.06); },
      zion: () => { hum(50, 0.04); loop(250, 0.8, 0.06); }, hangar: () => { hum(48, 0.05); loop(180, 0.8, 0.1); }, room: () => loop(250, 0.7, 0.03), lobby: () => loop(400, 0.8, 0.05),
      loft: () => loop(150, 0.8, 0.06, 'lowpass', 0.05), city: () => loop(200, 0.7, 0.08, 'lowpass'), dawn: () => loop(300, 0.7, 0.05, 'bandpass', 0.1), void: () => loop(200, 2, 0.04, 'bandpass', 0.1),
      wind: () => loop(500, 1.5, 0.08, 'bandpass', 0.12), port: () => { loop(400, 0.8, 0.1, 'lowpass', 0.1); }, surf: () => { loop(600, 0.5, 0.1, 'lowpass', 0.11); loop(2500, 0.6, 0.03, 'bandpass', 0.11); },
      garden: () => loop(3000, 2, 0.015, 'bandpass', 0.2), summer: () => loop(5000, 6, 0.02, 'bandpass', 3), resort: () => { loop(800, 0.6, 0.04, 'bandpass', 0.1); }, nightlife: () => loop(500, 1, 0.08, 'bandpass', 0.3),
      train: () => { loop(120, 1, 0.2, 'lowpass'); loop(800, 2, 0.02, 'bandpass', 2); }, plane: () => loop(300, 0.5, 0.12, 'lowpass'), club: () => { hum(55, 0.05); loop(100, 2, 0.15, 'lowpass', 2); },
      villa: () => loop(160, 1, 0.05, 'lowpass'), cave: () => loop(220, 3, 0.06, 'bandpass', 0.08), pool: () => loop(700, 2, 0.04, 'bandpass', 0.4), core: () => { hum(65, 0.04); hum(97.7, 0.02); },
      fire: () => loop(400, 0.7, 0.08, 'lowpass', 1.3), matrix: () => { hum(55, 0.03); loop(1500, 3, 0.02, 'bandpass', 0.3); }, flight: () => loop(500, 0.6, 0.14, 'bandpass', 0.3), engine: () => { hum(70, 0.05); loop(300, 1, 0.1); },
    };
    A[kind]?.();
  }

  // ------------------------------------------------------------ effects
  fx(name, o = {}, t = this.c.currentTime) {
    const p = 1 + (this.rnd() - 0.5) * 0.12, v = (o.v ?? 1) * (TRIM[name] || 1), T_ = (f, d, q = {}) => this.tone(f, t + (q.at || 0), d, { ...q, v: (q.v ?? 0.2) * v }), H = (d, q = {}) => this.hiss(t + (q.at || 0), d, { ...q, v: (q.v ?? 0.2) * v });
    const key = (i, oct = 2) => mtof(this.mood ? this.note(i, oct) : 69 + [0, 3, 5, 7, 10][i % 5] + 12 * ((i / 5) | 0));
    switch (name) {
      case 'ui': T_(880, 0.05, { type: 'triangle', v: 0.08 }); break;
      case 'back': T_(520, 0.07, { type: 'triangle', v: 0.08, to: 400 }); break;
      case 'talk': T_(300 * p, 0.03, { type: 'triangle', v: 0.025 }); break;
      case 'next': T_(660, 0.06, { v: 0.05 }); break;
      case 'deny': T_(140, 0.1, { type: 'square', v: 0.05, lp: 600 }); break;
      case 'step': H(0.05, { f: 500 * p, v: 0.05, q: 1.5 }); break;
      case 'use': T_(key(0), 0.15, { v: 0.08, verb: 0.3 }); T_(key(4), 0.2, { v: 0.06, at: 0.06, verb: 0.3 }); break;
      case 'note': T_(key(7, 2), 0.6, { v: 0.05, verb: 0.8 }); T_(key(9, 2), 0.6, { v: 0.04, at: 0.1, verb: 0.8 }); break;
      case 'done': [0, 2, 4, 7].forEach((d, i) => T_(key(d), 0.4, { type: 'triangle', v: 0.07, at: i * 0.07, verb: 0.5 })); break;
      case 'chapter': [0, 4, 7, 9, 11].forEach((d, i) => T_(key(d, 1), 2.5, { type: 'triangle', v: 0.07, at: i * 0.15, verb: 1 })); T_(55, 2.5, { v: 0.2 }); this.duckFor(2, 0.3, t); break;
      case 'good': T_(key(4 + (o.i || 0)), 0.2, { type: 'triangle', v: 0.1, verb: 0.3 }); break;
      case 'perfect': [4, 7, 11].forEach((d, i) => T_(key(d), 0.4, { v: 0.08, at: i * 0.05, verb: 0.6 })); break;
      case 'bad': T_(160, 0.18, { type: 'sawtooth', v: 0.08, to: 110, lp: 800 }); break;
      case 'swing': H(0.12, { f: 600 * p, to: 2000, v: 0.12, q: 2 }); break;
      case 'hit': T_(140 * p, 0.12, { to: 60, v: 0.35 }); H(0.06, { f: 1500 * p, v: 0.2 }); break;
      case 'kill': T_(120, 0.35, { to: 35, v: 0.45 }); H(0.25, { f: 1200, to: 200, v: 0.25, verb: 0.4 }); this.duckFor(0.3, 0.6, t); break;
      case 'hurt': T_(100, 0.25, { to: 45, v: 0.4, type: 'triangle' }); H(0.15, { f: 700, v: 0.25 }); break;
      case 'wind': T_(300, 0.08, { to: 700, type: 'sawtooth', v: 0.035, a: (o.d || 0.5) * 0.85, lp: 1500 }); break;
      case 'dash': H(0.2, { f: 400, to: 1500, v: 0.12 }); break;
      case 'shoot': case 'fletcher': H(0.08, { f: 3000, to: 800, v: 0.2 }); T_(900 * p, 0.06, { to: 200, v: 0.1 }); break;
      case 'gunshot': H(0.4, { f: 2500, to: 200, v: 0.5, type: 'lowpass', verb: 0.6 }); T_(150, 0.2, { to: 40, v: 0.5 }); this.duckFor(0.5, 0.4, t); break;
      case 'shotgun': H(0.7, { f: 2000, to: 100, v: 0.6, type: 'lowpass', verb: 0.8 }); T_(110, 0.35, { to: 30, v: 0.6 }); this.duckFor(0.6, 0.4, t); break;
      case 'laser': T_(2400, 0.3, { to: 300, type: 'sawtooth', v: 0.08, lp: 4000 }); break;
      case 'cloak': T_(400, 0.4, { to: o.on ? 1200 : 200, v: 0.08, verb: 0.6 }); break;
      case 'noticed': T_(1200, 0.15, { type: 'square', v: 0.05, lp: 2500 }); T_(1600, 0.2, { type: 'square', v: 0.05, at: 0.1, lp: 2500 }); break;
      case 'fail': [4, 2, 0].forEach((d, i) => T_(key(d, 1), 0.8, { type: 'sawtooth', v: 0.06, at: i * 0.18, lp: 700, verb: 0.6 })); this.duckFor(1, 0.3, t); break;
      // course
      case 'jack': T_(80, 1.4, { to: 1600, type: 'sawtooth', v: 0.08, a: 0.8, lp: 3000, verb: 0.8 }); H(1.4, { f: 200, to: 6000, v: 0.15, a: 0.8 }); break;
      case 'jackout': T_(1200, 0.8, { to: 60, type: 'sawtooth', v: 0.07, lp: 2000, verb: 0.6 }); break;
      case 'fire': T_(1400 * p, 0.08, { to: 400, type: 'square', v: 0.035, lp: 3000 }); break;
      case 'foefire': T_(500, 0.2, { to: 250, type: 'sawtooth', v: 0.05, lp: 1500 }); break;
      case 'bit': T_(key(Math.min(o.i || 0, 10)), 0.18, { type: 'triangle', v: 0.09, verb: 0.3 }); break;
      case 'gate': [0, 4, 7].forEach((d, i) => T_(key(d + (o.i || 0) % 5), 0.35, { v: 0.08, at: i * 0.04, verb: 0.5 })); H(0.3, { f: 1000, to: 5000, v: 0.06 }); break;
      case 'miss': T_(220, 0.2, { to: 180, type: 'triangle', v: 0.08 }); break;
      case 'boom': H(0.8, { f: 3000, to: 80, v: 0.45, type: 'lowpass', verb: 0.5 }); T_(90, 0.5, { to: 30, v: 0.45 }); break;
      case 'boost': H(0.6, { f: 300, to: 3000, v: 0.15, a: 0.1 }); break;
      case 'near': H(0.25, { f: 2000, to: 500, v: 0.12 }); break;
      case 'surge': [0, 2, 4, 7, 9, 11].forEach((d, i) => T_(key(d), 0.8, { type: 'sawtooth', v: 0.04, at: i * 0.06, lp: 2500, verb: 0.7 })); break;
      // story cues
      case 'ring': for (let k = 0; k < 2; k++) for (let i = 0; i < 12; i++) T_(i % 2 ? 1300 : 1050, 0.04, { type: 'square', v: 0.03, at: k * 1.1 + i * 0.05, lp: 3000 }); break;
      case 'ring1': for (let i = 0; i < 8; i++) T_(i % 2 ? 1300 : 1050, 0.04, { type: 'square', v: 0.025, at: i * 0.05, lp: 3000 }); break;
      case 'hangup': H(0.03, { f: 2000, v: 0.2 }); for (let i = 0; i < 3; i++) T_(425, 0.2, { v: 0.05, at: 0.2 + i * 0.4 }); break;
      case 'blades': for (let i = 0; i < 5; i++) { T_(3200 + i * 300, 0.25, { v: 0.03, at: i * 0.025, verb: 0.4 }); } H(0.15, { f: 6000, v: 0.1, type: 'highpass' }); break;
      case 'bolts': for (let i = 0; i < 3; i++) { T_(180, 0.1, { to: 90, v: 0.25, at: i * 0.18, type: 'square', lp: 900 }); H(0.05, { f: 2500, v: 0.15, at: i * 0.18 }); } break;
      case 'buzzer': T_(180, 0.6, { type: 'sawtooth', v: 0.08, lp: 1200, hold: 0.3 }); break;
      case 'bell': for (const [m, a] of [[1, 0.15], [2, 0.08], [2.4, 0.06], [3, 0.04], [4.2, 0.03]]) T_(196 * m, 4 / m + 0.5, { v: a, verb: 1 }); break;
      case 'truname': [76, 83, 88].forEach((m, i) => T_(mtof(m), 2.5, { v: 0.1, at: i * 0.45, verb: 1.2, a: 0.03 })); this.duckFor(3, 0.2, t); break;
      case 'crash': H(0.6, { f: 1500, to: 150, v: 0.4, verb: 0.4 }); T_(90, 0.3, { to: 40, v: 0.4 }); break;
      case 'crack': case 'crunch': for (let i = 0; i < 6; i++) H(0.03, { f: 2000 + this.rnd() * 3000, v: 0.2, at: i * 0.03 + this.rnd() * 0.02 }); break;
      case 'shatter': for (let i = 0; i < 14; i++) T_(2500 + this.rnd() * 4000, 0.2, { v: 0.03, at: this.rnd() * 0.4, verb: 0.5 }); H(0.4, { f: 5000, v: 0.2, type: 'highpass' }); break;
      case 'flip': H(0.25, { f: 4000, to: 300, v: 0.2 }); T_(2000, 0.2, { to: 100, type: 'square', v: 0.05, lp: 3000 }); break;
      case 'slap': H(0.08, { f: 1800, v: 0.35 }); break;
      case 'splash': H(0.6, { f: 1200, to: 400, v: 0.2, a: 0.02 }); break;
      case 'arrow': H(0.2, { f: 3000, to: 1000, v: 0.15, q: 4 }); T_(200, 0.1, { v: 0.2, at: 0.2 }); break;
      case 'optic': for (let i = 0; i < 4; i++) T_(1800, 0.03, { type: 'square', v: 0.02, at: i * 0.05, lp: 4000 }); break;
      case 'alarm': for (let i = 0; i < 4; i++) T_(600, 0.4, { to: 900, type: 'sawtooth', v: 0.05, at: i * 0.5, lp: 2000 }); break;
      case 'glitch': for (let i = 0; i < 6; i++) T_(200 + this.rnd() * 2000, 0.04, { type: 'square', v: 0.03, at: i * 0.04, lp: 4000 }); break;
      case 'signal': T_(990, 0.1, { v: 0.06 }); T_(1320, 0.15, { v: 0.06, at: 0.1 }); break;
    }
  }
}
