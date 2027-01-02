// Every sound and the score are synthesized here, in the manner of a 1970s thriller:
// electric piano, string machine, analog bass and sequencer. Works on a live or offline context.
const mtof = m => 440 * 2 ** ((m - 69) / 12);
const MIN = [0, 2, 3, 5, 7, 8, 10], DOR = [0, 2, 3, 5, 7, 9, 10], PHR = [0, 1, 3, 5, 7, 8, 10], LYD = [0, 2, 4, 6, 7, 9, 11], MAJ = [0, 2, 4, 5, 7, 9, 11], HAR = [0, 2, 3, 5, 7, 8, 11];
// root midi, scale, tempo, chord roots in scale degrees, then layer levels
export const MOODS = {
  title: { root: 45, sc: DOR, bpm: 84, ch: [0, 3, 5, 4], str: 1, keys: 0.8, bass: 0.8, seq: 0.7, drum: 0.4 },
  hum: { root: 45, sc: DOR, bpm: 76, ch: [0, 3, 0, 6], str: 0.7, keys: 0.8, bass: 0.5 },
  tense: { root: 40, sc: MIN, bpm: 96, ch: [0, 0, 5, 4], str: 0.8, bass: 1, pulse: 1, drum: 0.3, keys: 0.3 },
  autumn: { root: 48, sc: MAJ, bpm: 88, ch: [0, 5, 3, 4], keys: 1, str: 0.5, bass: 0.7, drum: 0.35, swing: 1 },
  wonder: { root: 47, sc: LYD, bpm: 72, ch: [0, 1, 0, 4], str: 1.1, seq: 0.6, bell: 0.8 },
  machine: { root: 42, sc: DOR, bpm: 112, ch: [0, 3, 6, 4], str: 0.7, bass: 1, seq: 1.2, drum: 0.7 },
  caper: { root: 43, sc: DOR, bpm: 108, ch: [0, 0, 3, 4], bass: 1.1, walk: 1, keys: 0.8, drum: 0.6, stab: 1, swing: 1 },
  dread: { root: 37, sc: PHR, bpm: 56, ch: [0, 1, 0, 6], str: 1.1, bass: 0.6, pulse: 0.6, bell: 0.3 },
  birth: { root: 44, sc: LYD, bpm: 60, ch: [0, 1, 5, 1], str: 1, bell: 1, seq: 0.4 },
  alarm: { root: 40, sc: HAR, bpm: 128, ch: [0, 5, 3, 4], str: 0.9, bass: 1.2, seq: 1.1, drum: 1 },
  noir: { root: 41, sc: MIN, bpm: 80, ch: [0, 3, 5, 4], bass: 1, walk: 1, keys: 0.8, drum: 0.4, swing: 1, str: 0.4 },
  sad: { root: 45, sc: MIN, bpm: 60, ch: [0, 5, 2, 6], str: 0.9, keys: 1 },
  home: { root: 50, sc: MAJ, bpm: 70, ch: [0, 3, 5, 4], keys: 1.1, str: 0.6, bass: 0.5 },
  finale: { root: 45, sc: MIN, bpm: 124, ch: [0, 5, 2, 6], str: 1.2, bass: 1.3, seq: 1.3, drum: 1.1, bell: 0.6 },
};
const TRIM = { cell: 1.6, ui: 1.5, back: 1.5, nav: 1.2, step: 1.4, swing: 1.6, dodge: 1.6, burst: 1.4, hit: 1.3, win: 0.6, chapter: 0.5, boom: 0.7, wind: 1.8, key: 1.2, job: 1.2, train: 1 };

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
    // tape echo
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
    while (this.next < until) { const s = 60 / this.mood.bpm / 4; this.play(this.step, this.next + (this.mood.swing && this.step % 4 === 2 ? s * 0.5 : 0)); this.step++; this.next += s; }
  }
  // electric piano: a sine with a quick tine on top
  ep(f, t, v, d = 1.6) { const M = this.music; this.tone(f, t, d, { v: 0.05 * v, dest: M, verb: 0.5 }); this.tone(f * 2, t, d * 0.4, { v: 0.012 * v, dest: M }); this.tone(f * 7.1, t, 0.06, { v: 0.006 * v, dest: M }); }
  play(i, t) {
    const m = this.mood, M = this.music, s16 = 60 / m.bpm / 4, bar = (i / 16) | 0, st = i % 16, span = m.walk || m.bpm > 100 ? 1 : 2, ch = m.ch[((bar / span) | 0) % m.ch.length], r = this.rnd, L = this.level;
    const f = (d, o = 1) => mtof(this.note(ch + d, o));
    if (st === 0 && bar % 2 === 0 && m.str) for (const [k, dg] of [0, 2, 4, 6].entries()) for (const det of [-9, 9]) this.tone(f(dg), t, 1.6, { type: 'sawtooth', v: 0.018 * m.str * (k === 3 ? 0.6 : 1), a: 1.0, hold: s16 * 32 - 1.4, lp: 700 + 700 * L, det, dest: M, verb: 0.8 });
    if (m.keys) {
      if (m.stab) { if ([3, 6, 11].includes(st)) for (const dg of [2, 4, 6]) this.ep(f(dg), t, m.keys * 0.6, 0.25); }
      else {
        if (st === 0) [0, 2, 4, 6].forEach((dg, k) => this.ep(f(dg), t + k * 0.03, m.keys * 0.6, 2.4));
        if ([6, 8, 12, 14].includes(st) && r() < 0.4) this.ep(f([4, 7, 8, 9, 11][(r() * 5) | 0]), t, m.keys * 0.7, 1.4);
      }
    }
    if (m.bass) {
      if (m.walk) { if (st % 4 === 0) this.tone(f([0, 2, 4, st === 12 && bar % 2 ? 5 : 6][st / 4], 0), t, s16 * 3.5, { type: 'triangle', v: 0.16 * m.bass, lp: 500, dest: M, a: 0.01 }); }
      else if (m.pulse) { if (st % 2 === 0) this.tone(f(0, 0), t, s16 * 1.5, { type: 'sawtooth', v: 0.06 * m.bass * m.pulse * (0.6 + 0.4 * L), lp: 260 + 300 * L, dest: M, a: 0.01 }); }
      else { const pat = m.bpm > 100 ? [0, 2, 3, 6, 8, 10, 11, 14] : [0, 6, 8]; if (pat.includes(st)) this.tone(f(st === 6 || st === 14 ? 7 : st === 11 ? 4 : 0, 0), t, s16 * 1.8, { type: 'sawtooth', v: 0.07 * m.bass, lp: 320 + 400 * L, dest: M, a: 0.008 }); }
    }
    if (m.seq && (m.bpm > 100 ? (L > 0.6 || st % 2 === 0) : st % 2 === 0)) {
      const seq = [0, 4, 7, 4, 2, 4, 9, 7];
      this.tone(f(seq[i % 8], 2), t, 0.16, { type: 'square', v: 0.016 * m.seq * (0.5 + L * 0.5), lp: 900 + 1400 * L + 500 * Math.sin(i * 0.05), dest: M, echo: 0.45, verb: 0.3 });
    }
    if (m.bell && (st === 0 || st === 6 || st === 10) && r() < 0.4 * m.bell + 0.1) { const q = f([0, 2, 4, 6, 7][(r() * 5) | 0], 2); this.tone(q, t, 2.4, { v: 0.045 * m.bell, dest: M, verb: 1 }); this.tone(q * 3.01, t, 0.6, { v: 0.01 * m.bell, dest: M, verb: 1 }); }
    if (m.drum) {
      const D = m.drum * (0.3 + 0.7 * L);
      if (m.swing) {
        if (st === 0 || st === 10) this.tone(110, t, 0.2, { to: 45, v: 0.22 * D, dest: M });
        if (st % 4 === 0 || st === 6 || st === 14) this.hiss(t, 0.12, { f: 7000, type: 'highpass', v: 0.05 * D, dest: M });
        if (st === 4 || st === 12) this.hiss(t, 0.1, { f: 2500, v: 0.07 * D, dest: M });
      } else {
        if (m.bpm > 110 ? st % 4 === 0 : st === 0 || st === 10) this.tone(120, t, 0.25, { to: 42, v: 0.3 * D, dest: M });
        if ((st === 4 || st === 12) && m.bpm > 90) this.hiss(t, 0.16, { f: 1800, v: 0.12 * D, dest: M, verb: 0.5 });
        if (st % 2 === 0 && L > 0.4) this.hiss(t, 0.03, { f: 8000, type: 'highpass', v: (st % 4 === 2 ? 0.06 : 0.03) * D, dest: M });
      }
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
    ({
      room: () => loop(250, 0.7, 0.03),
      machine: () => { hum(60, 0.035); hum(120, 0.015); loop(500, 0.6, 0.07); loop(3000, 1, 0.012); },
      vault: () => { hum(50, 0.05); hum(75, 0.02); loop(220, 0.8, 0.1); },
      tower: () => { hum(60, 0.02); loop(400, 1, 0.05, 'bandpass', 0.1); },
      crowd: () => { loop(450, 0.8, 0.1, 'bandpass', 0.25); loop(1100, 1, 0.03); },
      outside: () => { loop(400, 0.7, 0.05, 'bandpass', 0.1); loop(4000, 2, 0.008, 'bandpass', 0.3); },
      wind: () => loop(500, 1.5, 0.09, 'bandpass', 0.12),
      rain: () => { loop(2500, 0.4, 0.12); loop(200, 1, 0.1, 'lowpass'); },
      drive: () => { hum(70, 0.04); loop(300, 1, 0.1); },
      siege: () => { loop(150, 1, 0.16, 'lowpass', 6); loop(500, 1, 0.05); },
      core: () => { hum(55, 0.03); hum(82.4, 0.015); loop(1500, 3, 0.015, 'bandpass', 0.3); },
    })[kind]?.();
  }

  // ------------------------------------------------------------ effects
  fx(name, o = {}, t = this.c.currentTime) {
    const p = 1 + (this.rnd() - 0.5) * 0.12, v = (o.v ?? 1) * (TRIM[name] || 1), n = o.n || 0;
    const T_ = (f, d, q = {}) => this.tone(f, t + (q.at || 0), d, { ...q, v: (q.v ?? 0.2) * v }), H = (d, q = {}) => this.hiss(t + (q.at || 0), d, { ...q, v: (q.v ?? 0.2) * v });
    const key = (i, oct = 2) => mtof(this.mood ? this.note(i, oct) : 69 + [0, 3, 5, 7, 10][i % 5] + 12 * ((i / 5) | 0));
    const clack = (at, k = 1) => { H(0.025, { f: 2600 * p, q: 2, v: 0.25 * k, at }); T_(180 * p, 0.03, { v: 0.12 * k, at, type: 'triangle' }); };
    const chord = (ds, gap = 0.08, d = 0.8, vol = 0.07) => ds.forEach((q, i) => T_(key(q), d, { type: 'triangle', v: vol, at: i * gap, verb: 0.6 }));
    switch (name) {
      case 'ui': clack(0, 0.5); T_(660, 0.05, { type: 'triangle', v: 0.05 }); break;
      case 'back': T_(520, 0.07, { type: 'triangle', v: 0.07, to: 400 }); break;
      case 'nav': T_(1200, 0.03, { type: 'square', v: 0.02, lp: 3000 }); break;
      case 'key': clack(0, 0.35); break;
      case 'step': H(0.06, { f: 500 * p, v: 0.08, type: 'lowpass' }); break;
      case 'use': clack(0, 0.7); T_(key(4), 0.3, { v: 0.05, verb: 0.4 }); break;
      case 'chose': T_(key(2), 0.4, { v: 0.06, verb: 0.5 }); T_(key(4), 0.4, { v: 0.05, at: 0.07, verb: 0.5 }); break;
      case 'start': T_(110, 0.5, { to: 440, type: 'sawtooth', v: 0.05, lp: 1500, a: 0.1 }); chord([0, 4, 7], 0.07, 0.5, 0.05); break;
      case 'win': chord([0, 2, 4, 7, 9], 0.08, 1.2, 0.08); break;
      case 'lose': [4, 2, 0, -3].forEach((q, i) => T_(key(q, 1), 0.5, { type: 'sawtooth', v: 0.05, at: i * 0.14, lp: 900, verb: 0.5 })); break;
      case 'chapter': chord([0, 4, 7, 11, 14], 0.12, 2, 0.08); break;
      // core
      case 'cell': T_(key(n % 10, 2), 0.18, { type: 'triangle', v: 0.06, verb: 0.3 }); if (o.gold) chord([7, 9, 11], 0.05, 0.4, 0.05); break;
      case 'burst': H(0.25, { f: 600, to: 4000, v: 0.15, q: 2 }); T_(200, 0.2, { to: 800, type: 'sawtooth', v: 0.03, lp: 2000 }); break;
      case 'claimStart': T_(220, 0.8, { to: 440, v: 0.04, a: 0.2 }); break;
      case 'claim': chord([0, 4, 7, 11], 0.05, 0.9, 0.07); T_(90, 0.4, { to: 45, v: 0.25 }); break;
      case 'burn': H(0.5, { f: 2000, to: 150, v: 0.3 }); T_(140, 0.4, { to: 35, v: 0.3 }); break;
      case 'hurt': H(0.3, { f: 1200, to: 200, v: 0.3 }); T_(160, 0.3, { to: 50, type: 'square', v: 0.08, lp: 800 }); break;
      case 'alert': case 'wake': T_(500, 0.12, { type: 'square', v: 0.03, lp: 2000 }); T_(750, 0.15, { type: 'square', v: 0.03, lp: 2000, at: 0.12 }); break;
      case 'wind': T_(200, 0.5, { to: 600, type: 'sawtooth', v: 0.03, lp: 1500, a: 0.2 }); break;
      case 'wave': case 'ready': chord([4, 7, 11], 0.1, 0.8, 0.05); break;
      // net
      case 'reach': T_(400, 0.2, { to: 900, v: 0.05 }); break;
      case 'queue': T_(700, 0.06, { v: 0.05 }); break;
      case 'take': chord(o.target ? [0, 4, 7, 11] : [n % 5, n % 5 + 4], 0.06, 0.6, 0.06); break;
      case 'purge': case 'warn': for (let i = 0; i < 2; i++) T_(880, 0.1, { type: 'square', v: 0.03, lp: 2500, at: i * 0.16 }); break;
      case 'defend': T_(600, 0.2, { to: 1200, type: 'triangle', v: 0.08 }); break;
      case 'lost': T_(400, 0.5, { to: 80, type: 'sawtooth', v: 0.06, lp: 1200 }); break;
      case 'refuse': T_(140, 0.1, { type: 'square', v: 0.05, lp: 600 }); break;
      // boards
      case 'set': clack(0, 1.2); T_(key(n * 2), 0.5, { type: 'triangle', v: 0.08, verb: 0.5 }); if (o.perfect) T_(key(n * 2 + 4), 0.6, { v: 0.06, at: 0.06, verb: 0.6 }); break;
      case 'reject': T_(300, 0.8, { to: 60, type: 'sawtooth', v: 0.08, lp: 1500 }); H(0.5, { f: 800, v: 0.2 }); break;
      case 'miss': T_(180, 0.2, { to: 110, type: 'square', v: 0.06, lp: 900 }); break;
      case 'find': chord([4, 7], 0.06, 0.4, 0.07); break;
      case 'round': chord([0, 4, 7], 0.07, 0.6, 0.06); break;
      case 'job': T_(300, 0.05, { type: 'triangle', v: 0.04 }); break;
      case 'route': clack(0, 0.8); T_(key(n % 8), 0.25, { type: 'triangle', v: 0.07 }); break;
      case 'flip': clack(0, 1.2); T_(300, 0.15, { to: 900, v: 0.06 }); break;
      case 'grow': T_(key(n % 10, 2), 1.2, { v: 0.07, verb: 1 }); T_(key(n % 10, 3), 0.6, { v: 0.03, verb: 1 }); break;
      case 'move': T_(o.who === 1 ? 500 : 380, 0.08, { type: 'triangle', v: 0.1 }); H(0.04, { f: 3000, v: 0.1 }); break;
      case 'train': for (let i = 0; i < 3; i++) H(0.02, { f: 3000 + this.rnd() * 2000, q: 5, v: 0.12, at: i * 0.03 }); break;
      case 'result': chord(o.w === 1 ? [0, 4, 7] : o.w === 2 ? [7, 4, 2] : [2, 4], 0.08, 0.5, 0.06); break;
      // scuffles
      case 'swing': H(0.15, { f: 500, to: 1500, v: 0.15, q: 1.5 }); break;
      case 'hit': T_(130 * p, 0.15, { to: 50, v: 0.35 }); H(0.08, { f: 1200, v: 0.25 }); break;
      case 'dodge': H(0.2, { f: 1500, to: 400, v: 0.12 }); break;
      case 'evade': T_(900, 0.4, { to: 1400, v: 0.06, verb: 0.6 }); break;
      case 'smash': T_(100, 0.3, { to: 40, v: 0.4 }); H(0.4, { f: 900, to: 200, v: 0.35 }); break;
      case 'chip': T_(120, 0.12, { to: 60, v: 0.25 }); H(0.12, { f: 1500, v: 0.2 }); break;
      case 'breach': T_(80, 1, { to: 30, v: 0.4 }); H(1.2, { f: 1200, to: 100, v: 0.4, verb: 0.5 }); break;
      case 'noticed': T_(330, 0.3, { to: 440, type: 'triangle', v: 0.08 }); break;
      case 'caught': chord([6, 5], 0.12, 0.5, 0.08); T_(110, 0.5, { type: 'sawtooth', v: 0.08, lp: 600 }); break;
      case 'signal': T_(990, 0.1, { v: 0.06 }); T_(1320, 0.15, { v: 0.06, at: 0.1 }); break;
      case 'surge': chord([0, 2, 4, 7, 9, 11], 0.06, 1.2, 0.06); break;
      // stage cues
      case 'clack': for (let i = 0; i < 7; i++) clack(i * 0.075 + this.rnd() * 0.02); break;
      case 'printer': for (let i = 0; i < 16; i++) H(0.04, { f: 1800 + (i % 2) * 600, q: 3, v: 0.25, at: i * 0.055 }); break;
      case 'thud': T_(90, 0.3, { to: 40, v: 0.4 }); H(0.15, { f: 400, v: 0.3, type: 'lowpass' }); break;
      case 'clunk': T_(140, 0.2, { to: 70, v: 0.3 }); T_(420, 0.15, { type: 'square', v: 0.03, lp: 1200 }); H(0.1, { f: 900, v: 0.2 }); break;
      case 'click': clack(0, 1); clack(0.18, 1); break;
      case 'snap': H(0.05, { f: 4000, v: 0.4 }); T_(2200, 0.2, { v: 0.04 }); break;
      case 'lock': case 'unlock': clack(0, 1.5); T_(name === 'lock' ? 300 : 200, 0.15, { to: name === 'lock' ? 150 : 400, v: 0.2, at: 0.1 }); clack(0.25, 1.5); if (name === 'unlock') T_(1000, 0.3, { v: 0.04, at: 0.35 }); break;
      case 'reset': clack(0, 1.5); T_(200, 0.5, { to: 800, type: 'square', v: 0.03, lp: 2000, at: 0.1 }); break;
      case 'spinup': T_(40, 1.2, { to: 120, type: 'sawtooth', v: 0.08, lp: 500, a: 0.4 }); H(1.2, { f: 200, to: 1500, v: 0.12, a: 0.5 }); break;
      case 'powerdown': T_(120, 1.4, { to: 25, type: 'sawtooth', v: 0.1, lp: 600 }); H(1.2, { f: 1500, to: 100, v: 0.15 }); clack(0, 1.5); break;
      case 'hush': this.duckFor(3, 0.1, t); T_(55, 2.5, { v: 0.12, a: 0.8, verb: 1 }); break;
      case 'alarm': for (let i = 0; i < 3; i++) T_(600, 0.35, { to: 900, type: 'sawtooth', v: 0.05, at: i * 0.45, lp: 2000 }); break;
      case 'buzzer': for (let i = 0; i < 2; i++) T_(110, 0.3, { type: 'square', v: 0.07, lp: 1200, at: i * 0.4, hold: 0.2 }); break;
      case 'phone': for (let i = 0; i < 2; i++) for (let k = 0; k < 14; k++) { T_(440, 0.04, { v: 0.06, at: i * 0.9 + k * 0.045 }); T_(480, 0.04, { v: 0.06, at: i * 0.9 + k * 0.045 }); T_(1320, 0.03, { v: 0.015, at: i * 0.9 + k * 0.045 }); } break;
      case 'splash': H(0.8, { f: 1500, to: 300, v: 0.35, a: 0.02 }); H(0.4, { f: 4000, v: 0.1, at: 0.1 }); break;
      case 'glitch': for (let i = 0; i < 10; i++) T_(200 + this.rnd() * 2000, 0.05, { type: 'square', v: 0.04, at: i * 0.06, lp: 4000 }); break;
      case 'static': H(0.9, { f: 2500, q: 0.7, v: 0.15, a: 0.05 }); break;
      case 'bang': T_(100, 0.6, { to: 30, v: 0.5 }); H(0.6, { f: 3000, to: 200, v: 0.5, verb: 0.8 }); break;
      case 'boom': T_(70, 1.8, { to: 25, v: 0.6 }); H(2, { f: 1500, to: 80, v: 0.6, verb: 1, type: 'lowpass' }); this.duckFor(1.5, 0.3, t); break;
      case 'end': chord([0, 4, 7, 9, 14], 0.25, 3.5, 0.07); break;
    }
  }
}
