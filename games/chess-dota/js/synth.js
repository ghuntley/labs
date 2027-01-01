// Every sound and note is synthesized here. Works on live and offline contexts.
export const BPM = 120, BEAT = 60 / BPM, BAR = BEAT * 4;
const mtof = m => 440 * 2 ** ((m - 69) / 12);

export class Synth {
  constructor(ctx, out, { maxVoices = 18, jitter = 0.07 } = {}) {
    this.ctx = ctx; this.maxVoices = maxVoices; this.jitter = jitter; this.voices = []; this.last = {};
    let s = 22222; this.rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    comp.connect(out); this.out = comp;
    this.sfx = ctx.createGain(); this.sfx.connect(comp);
    this.music = ctx.createGain(); this.duckG = ctx.createGain(); this.music.connect(this.duckG); this.duckG.connect(comp);
    // hall reverb
    const len = Math.floor(ctx.sampleRate * 2.4), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (this.rand() * 2 - 1) * (1 - i / len) ** 3.2; }
    this.verb = ctx.createConvolver(); this.verb.buffer = ir;
    const vg = ctx.createGain(); vg.gain.value = 0.5; this.verb.connect(vg); vg.connect(comp);
    this.mverb = ctx.createGain(); this.mverb.gain.value = 0.55; this.music.connect(this.mverb); this.mverb.connect(this.verb);
    this.sverb = ctx.createGain(); this.sverb.gain.value = 0.18; this.sfx.connect(this.sverb); this.sverb.connect(this.verb);
    const nl = ctx.sampleRate * 2; this.noise = ctx.createBuffer(1, nl, ctx.sampleRate);
    const nd = this.noise.getChannelData(0); for (let i = 0; i < nl; i++) nd[i] = this.rand() * 2 - 1;
  }
  env(g, t, a, peak, d, hold = 0) {
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a);
    if (hold) g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + d);
    return t + a + hold + d;
  }
  tone(dst, t, f, { type = 'sine', a = 0.005, d = 0.2, v = 0.2, to = 0, hold = 0, lp = 0, lpTo = 0, q = 1, det = 0, glide = 0 } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det;
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + (glide || a + hold + d));
    let n = o;
    if (lp) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(lp, t); fl.Q.value = q; if (lpTo) fl.frequency.exponentialRampToValueAtTime(lpTo, t + a + hold + d); o.connect(fl); n = fl; }
    n.connect(g); g.connect(dst);
    const end = this.env(g, t, a, v, d, hold); o.start(t); o.stop(end + 0.02);
  }
  hiss(dst, t, { type = 'bandpass', f = 1000, to = 0, q = 1, a = 0.005, d = 0.2, v = 0.2, hold = 0 } = {}) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (to) fl.frequency.exponentialRampToValueAtTime(to, t + a + hold + d);
    s.connect(fl); fl.connect(g); g.connect(dst);
    const end = this.env(g, t, a, v, d, hold); s.start(t, this.rand() * 1.5); s.stop(end + 0.02);
  }
  // the knock of a weighted piece on a wooden board
  knock(o, t, p = 1, v = 0.3) {
    this.tone(o, t, 190 * p, { to: 95 * p, d: 0.09, v: v * 1.1 });
    this.tone(o, t, 820 * p, { type: 'triangle', d: 0.035, v: v * 0.5 });
    this.tone(o, t, 1370 * p, { d: 0.025, v: v * 0.25 });
    this.hiss(o, t, { f: 2400 * p, q: 2, d: 0.03, v: v * 0.6, a: 0.001 });
  }
  bell(o, t, f, v = 0.12, d = 1.2) { this.tone(o, t, f, { d, v }); this.tone(o, t, f * 2.76, { d: d * 0.5, v: v * 0.35 }); this.tone(o, t, f * 5.4, { d: d * 0.25, v: v * 0.15 }); }
  boom(o, t, v = 0.5, d = 0.9, f = 110) { this.tone(o, t, f, { to: 32, d, v, glide: d * 0.6 }); this.hiss(o, t, { type: 'lowpass', f: 1800, to: 90, d: d * 1.1, v: v * 0.8 }); }
  metal(o, t, f = 900, v = 0.08, d = 0.3) { for (const r of [1, 1.48, 2.13, 2.87]) this.tone(o, t, f * r, { type: 'square', d: d / r, v: v / r, lp: 5000 }); }
  brass(o, t, m, dur, v = 0.07) {
    const f = mtof(m);
    for (const det of [-8, 7]) this.tone(o, t, f, { type: 'sawtooth', a: 0.06, hold: dur * 0.6, d: dur * 0.5 + 0.1, v, det, lp: 500, lpTo: 2200, q: 1.5 });
  }
  duck(t, depth = 0.5, sec = 0.5) { const g = this.duckG.gain; g.cancelScheduledValues(t); g.setTargetAtTime(depth, t, 0.02); g.setTargetAtTime(1, t + sec, 0.25); }

  play(name, t, { v = 1, pan = 0, step = 0, vip = false } = {}) {
    const fn = SFX[name] || SFX[ALIAS[name]]; if (!fn || v <= 0.01) return;
    this.voices = this.voices.filter(e => e > t);
    if (!vip) {
      if (this.voices.length >= this.maxVoices) return;
      if (t - (this.last[name] ?? -1) < (GAP[name] ?? 0.05)) return;
    }
    this.last[name] = t; this.voices.push(t + 0.25);
    const g = this.ctx.createGain(); g.gain.value = v;
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(this.sfx); } else g.connect(this.sfx);
    const fixed = FIXED.has(name), p = fixed ? 1 : 1 + (this.rand() * 2 - 1) * this.jitter;
    fn(this, g, t, p, step);
    if (BIG.has(name)) this.duck(t);
  }
}

const GAP = { clack: 0.12, hit: 0.06, hurt: 0.15, crumble: 0.1, towershot: 0.15, slash: 0.07, bolt: 0.07, refuse: 0.25, move: 0.12, coin: 0.05 };
const FIXED = new Set(['level', 'check', 'victory', 'defeat', 'horn', 'firstblood', 'multi', 'exposed', 'warn', 'clockhit', 'tock', 'lowtime', 'flag', 'unlock', 'award']);
const BIG = new Set(['check', 'victory', 'defeat', 'towerfall', 'kill', 'x_seventh', 'x_star', 'x_greekgift', 'promote', 'boom', 'multi', 'exposed', 'flag', 'unlock']);
const ALIAS = { x_dominion: 'shimmer', castle: 'shield', outpost: 'shield', decree: 'powerup', chain: 'summon', blessing: 'heal', fork: 'forked', lance: 'zap', skewer: 'zap', pin: 'chime', dominion: 'chime', openfile: 'windup', star: 'charge', seventh: 'charge', greekgift: 'charge', nightrider: 'charge', passant: 'slide', x_pin: 'crystal', x_openfile: 'quake', x_slam: 'x_seventh', x_wrath: 'x_star', sacrifice: 'burst', item: 'shimmer', rune: 'powerup' };
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19];

const SFX = {
  click: (s, o, t, p) => s.knock(o, t, 1.5 * p, 0.16),
  select: (s, o, t, p) => { s.knock(o, t, 1.1 * p, 0.25); s.bell(o, t + 0.02, 880, 0.03, 0.4); },
  move: (s, o, t, p) => s.knock(o, t, 1.9 * p, 0.07),
  order: (s, o, t, p) => { s.knock(o, t, 1.3 * p, 0.12); s.metal(o, t, 1400 * p, 0.02, 0.12); },
  refuse: (s, o, t) => { s.tone(o, t, 150, { type: 'square', d: 0.08, v: 0.06, lp: 700 }); s.tone(o, t + 0.09, 120, { type: 'square', d: 0.1, v: 0.06, lp: 600 }); },
  clack: (s, o, t, p) => s.knock(o, t, (1.2 + s.rand() * 0.5) * p, 0.12),
  slash: (s, o, t, p) => { s.hiss(o, t, { f: 1500 * p, to: 5000, q: 1.5, a: 0.03, d: 0.1, v: 0.16 }); s.metal(o, t + 0.08, 1100 * p, 0.025, 0.15); },
  smash: (s, o, t, p) => { s.hiss(o, t, { f: 500, to: 1200, a: 0.05, d: 0.1, v: 0.14 }); s.knock(o, t + 0.1, 0.7 * p, 0.3); },
  bolt: (s, o, t, p) => { s.tone(o, t, 900 * p, { to: 1500 * p, type: 'triangle', d: 0.12, v: 0.07 }); s.tone(o, t, 1800 * p, { to: 2400, d: 0.08, v: 0.03 }); },
  hit: (s, o, t, p) => s.knock(o, t, p, 0.2),
  crit: (s, o, t, p) => { s.knock(o, t, 0.8 * p, 0.35); s.metal(o, t, 700 * p, 0.05, 0.3); },
  hurt: (s, o, t, p) => { s.tone(o, t, 140 * p, { to: 70, d: 0.14, v: 0.25 }); s.hiss(o, t, { type: 'lowpass', f: 900, d: 0.1, v: 0.15 }); },
  crumble: (s, o, t, p) => { for (let i = 0; i < 3; i++) s.knock(o, t + i * 0.05 + s.rand() * 0.03, (1 + s.rand()) * p, 0.1); },
  thud: (s, o, t, p) => s.boom(o, t, 0.2, 0.35, 120 * p),
  towershot: (s, o, t, p) => { s.tone(o, t, 300 * p, { to: 120, type: 'sawtooth', d: 0.25, v: 0.06, lp: 1500, lpTo: 300 }); s.tone(o, t, 600 * p, { to: 200, d: 0.2, v: 0.06 }); },
  coin: (s, o, t, p, step) => { const f = mtof(86 + PENTA[Math.min(step, 8)]); s.tone(o, t, f, { type: 'triangle', d: 0.12, v: 0.08 }); s.tone(o, t + 0.05, f * 1.5, { d: 0.25, v: 0.07 }); },
  buy: (s, o, t) => { [0, 4, 7, 12].forEach((n, i) => s.tone(o, t + i * 0.045, mtof(81 + n), { type: 'triangle', d: 0.2, v: 0.07 })); s.knock(o, t, 1, 0.2); },
  leap: (s, o, t, p) => { s.hiss(o, t, { f: 400, to: 2200, q: 1.2, a: 0.12, d: 0.2, v: 0.2 }); s.tone(o, t, 200 * p, { to: 420 * p, d: 0.2, v: 0.08, type: 'triangle' }); },
  slide: (s, o, t, p) => { s.hiss(o, t, { f: 700 * p, to: 2600, q: 2, a: 0.04, d: 0.25, v: 0.2 }); s.hiss(o, t, { type: 'lowpass', f: 400, d: 0.25, v: 0.2 }); },
  land: (s, o, t, p) => { s.knock(o, t, 0.75 * p, 0.4); s.tone(o, t, 90, { to: 45, d: 0.18, v: 0.25 }); },
  capture: (s, o, t, p) => { s.knock(o, t, 0.65, 0.5); s.knock(o, t + 0.07, 1.1 * p, 0.35); s.metal(o, t, 520, 0.06, 0.5); s.boom(o, t, 0.25, 0.4); },
  forked: (s, o, t) => { s.metal(o, t, 800, 0.05, 0.4); s.metal(o, t + 0.08, 1200, 0.05, 0.4); s.bell(o, t + 0.1, 1175, 0.06, 0.6); },
  joust: (s, o, t, p) => { s.hiss(o, t, { f: 800, to: 6000, q: 2, a: 0.02, d: 0.18, v: 0.25 }); s.tone(o, t, 220 * p, { to: 880, type: 'sawtooth', d: 0.15, v: 0.06, lp: 3000 }); s.metal(o, t + 0.05, 1300, 0.04, 0.25); },
  zap: (s, o, t, p) => { s.tone(o, t, 1400 * p, { to: 300, type: 'sawtooth', d: 0.3, v: 0.07, lp: 4000, lpTo: 600 }); s.tone(o, t, 700 * p, { to: 1800, d: 0.2, v: 0.08 }); s.hiss(o, t, { type: 'highpass', f: 3000, d: 0.25, v: 0.08 }); },
  chime: (s, o, t, p) => { s.bell(o, t, 660 * p, 0.07, 0.6); s.bell(o, t + 0.08, 990 * p, 0.05, 0.6); },
  crystal: (s, o, t, p) => { [0, 7, 12, 16].forEach((n, i) => s.bell(o, t + i * 0.03, mtof(84 + n) * p, 0.05, 0.5)); s.knock(o, t, 1.4, 0.25); },
  shimmer: (s, o, t) => { [0, 5, 9, 12].forEach((n, i) => s.tone(o, t + i * 0.05, mtof(74 + n), { d: 0.5, v: 0.06, a: 0.02 })); },
  heal: (s, o, t) => { [0, 4, 7, 11, 14].forEach((n, i) => s.tone(o, t + i * 0.06, mtof(72 + n), { a: 0.04, d: 0.6, v: 0.06 })); s.hiss(o, t, { f: 5000, a: 0.2, d: 0.4, v: 0.03 }); },
  shield: (s, o, t, p) => { s.tone(o, t, 180 * p, { to: 360, type: 'sawtooth', a: 0.05, d: 0.35, v: 0.07, lp: 600, lpTo: 2500 }); s.metal(o, t + 0.05, 400, 0.05, 0.5); },
  powerup: (s, o, t) => { s.tone(o, t, 220, { to: 880, type: 'sawtooth', a: 0.05, d: 0.4, v: 0.06, lp: 800, lpTo: 4000 }); [0, 7, 12].forEach((n, i) => s.bell(o, t + 0.1 + i * 0.06, mtof(74 + n), 0.05, 0.6)); },
  summon: (s, o, t) => { s.knock(o, t, 1.3, 0.25); s.knock(o, t + 0.1, 1.6, 0.25); s.brass(o, t, 62, 0.15, 0.03); s.brass(o, t + 0.12, 69, 0.25, 0.03); },
  quake: (s, o, t) => { s.boom(o, t, 0.45, 0.7, 100); for (let i = 0; i < 5; i++) s.knock(o, t + 0.05 + i * 0.06, 0.6 + s.rand() * 0.6, 0.12); },
  burst: (s, o, t) => { s.boom(o, t, 0.3, 0.5, 160); s.hiss(o, t, { f: 2000, to: 300, d: 0.4, v: 0.2 }); },
  windup: (s, o, t) => { s.tone(o, t, 80, { to: 160, type: 'sawtooth', a: 0.2, d: 0.2, v: 0.1, lp: 500 }); },
  charge: (s, o, t) => { s.tone(o, t, 110, { to: 440, type: 'sawtooth', a: 0.4, d: 0.3, v: 0.08, lp: 400, lpTo: 3000 }); s.hiss(o, t, { f: 300, to: 4000, a: 0.45, d: 0.2, v: 0.15 }); s.brass(o, t, 50, 0.5, 0.05); },
  boom: (s, o, t) => { s.boom(o, t, 0.55, 1.1); s.metal(o, t, 300, 0.05, 0.6); },
  x_seventh: (s, o, t) => { s.boom(o, t, 0.7, 1.5, 90); s.knock(o, t, 0.5, 0.6); for (let i = 0; i < 8; i++) s.knock(o, t + 0.1 + s.rand() * 0.6, 0.5 + s.rand(), 0.12); },
  x_star: (s, o, t) => { s.boom(o, t, 0.45, 1.2, 140); s.hiss(o, t, { f: 6000, to: 400, q: 0.8, d: 1, v: 0.25 }); [62, 69, 74, 77, 81].forEach(n => s.tone(o, t, mtof(n), { type: 'sawtooth', d: 0.9, v: 0.035, lp: 5000, lpTo: 400 })); },
  x_greekgift: (s, o, t) => { s.boom(o, t, 0.45, 1.3); [74, 78, 81, 86].forEach((n, i) => { s.bell(o, t + i * 0.04, mtof(n), 0.07, 1.6); s.tone(o, t, mtof(n - 12), { a: 0.05, d: 1.4, v: 0.06, type: 'triangle' }); }); s.hiss(o, t, { f: 1200, to: 300, a: 0.05, d: 1.2, v: 0.2 }); },
  promote: (s, o, t) => { [62, 66, 69, 74].forEach((n, i) => s.brass(o, t + i * 0.09, n, i === 3 ? 0.8 : 0.12, 0.05)); s.boom(o, t, 0.35, 0.8); s.bell(o, t + 0.27, mtof(86), 0.08, 1.5); },
  level: (s, o, t) => { [62, 69, 74, 78, 81].forEach((n, i) => { s.tone(o, t + i * 0.07, mtof(n + 12), { type: 'triangle', d: 0.5, v: 0.08 }); }); s.bell(o, t + 0.35, mtof(93), 0.06, 1.2); },
  recall: (s, o, t) => { s.tone(o, t, 200, { to: 800, a: 1.0, d: 0.6, v: 0.06, glide: 1.6 }); s.tone(o, t, 300, { to: 1200, a: 1.0, d: 0.6, v: 0.04, type: 'triangle', glide: 1.6 }); },
  arrive: (s, o, t) => { s.hiss(o, t, { f: 3000, to: 500, d: 0.5, v: 0.12 }); s.bell(o, t, 587, 0.07, 0.8); },
  roar: (s, o, t) => { s.tone(o, t, 70, { to: 50, type: 'sawtooth', a: 0.1, hold: 0.4, d: 0.5, v: 0.18, lp: 700, q: 4 }); s.tone(o, t, 74, { to: 48, type: 'sawtooth', a: 0.1, hold: 0.4, d: 0.5, v: 0.15, lp: 600 }); for (let i = 0; i < 6; i++) s.metal(o, t + i * 0.08, 300 + i * 40, 0.03, 0.1); },
  kill: (s, o, t) => { s.boom(o, t, 0.45, 0.9); s.knock(o, t, 0.6, 0.5); for (let i = 0; i < 6; i++) s.knock(o, t + 0.08 + i * 0.05 + s.rand() * 0.04, 0.8 + s.rand(), 0.14); s.bell(o, t, 294, 0.1, 1.4); },
  slay: (s, o, t) => { SFX.kill(s, o, t); [62, 69, 74].forEach((n, i) => s.brass(o, t + 0.05 + i * 0.08, n, i === 2 ? 0.5 : 0.1, 0.05)); },
  slain: (s, o, t) => { SFX.kill(s, o, t); [57, 53, 50].forEach((n, i) => s.brass(o, t + 0.1 + i * 0.22, n, 0.4, 0.05)); },
  multi: (s, o, t, p, step) => { const b = 62 + Math.min(step, 4) * 2; [0, 7, 12, 16, 19].forEach((n, i) => s.brass(o, t + i * 0.07, b + n - 12, i === 4 ? 0.9 : 0.15, 0.045)); s.boom(o, t, 0.4, 1); },
  firstblood: (s, o, t) => { s.bell(o, t, 147, 0.2, 2.5); s.bell(o, t, 220, 0.1, 2); s.brass(o, t + 0.1, 50, 0.8, 0.06); s.brass(o, t + 0.1, 57, 0.8, 0.05); },
  towerfall: (s, o, t) => { s.boom(o, t, 0.7, 2, 80); s.hiss(o, t, { type: 'lowpass', f: 600, to: 80, a: 0.1, d: 2.2, v: 0.4 }); for (let i = 0; i < 14; i++) s.knock(o, t + s.rand() * 1.4, 0.4 + s.rand() * 0.8, 0.15); },
  check: (s, o, t) => { s.bell(o, t, 587, 0.14, 1.5); s.bell(o, t + 0.16, 880, 0.12, 1.8); s.brass(o, t, 50, 0.15, 0.07); s.brass(o, t + 0.16, 51, 0.6, 0.07); s.knock(o, t, 0.7, 0.5); },
  warn: (s, o, t) => { for (let i = 0; i < 3; i++) { s.brass(o, t + i * 0.25, 55, 0.15, 0.06); s.brass(o, t + i * 0.25, 61, 0.15, 0.04); } },
  exposed: (s, o, t) => { [0, 3, 6, 9, 12, 15].forEach((n, i) => s.bell(o, t + i * 0.05, mtof(96 - n), 0.05, 0.8)); s.hiss(o, t, { type: 'highpass', f: 4000, d: 0.8, v: 0.15 }); s.brass(o, t + 0.2, 45, 1.2, 0.07); },
  horn: (s, o, t) => { s.brass(o, t, 50, 0.5, 0.07); s.brass(o, t + 0.45, 57, 1.3, 0.07); s.brass(o, t + 0.45, 62, 1.3, 0.05); s.brass(o, t + 0.45, 45, 1.3, 0.06); s.boom(o, t + 0.45, 0.4, 1.4); },
  ping: (s, o, t) => { s.bell(o, t, 1320, 0.07, 0.5); s.bell(o, t + 0.1, 1760, 0.05, 0.5); },
  tick: (s, o, t) => s.knock(o, t, 2.4, 0.15),
  // the plunger of a chess clock, then a rising chime for banked time
  clockhit: (s, o, t, p, step) => { s.knock(o, t, 1.7, 0.3); s.hiss(o, t, { f: 4200, q: 3, d: 0.02, v: 0.25, a: 0.001 }); s.knock(o, t + 0.035, 2.3, 0.18); const f = mtof(81 + PENTA[Math.min(step, 8)]); s.tone(o, t + 0.05, f, { type: 'triangle', d: 0.18, v: 0.07 }); s.tone(o, t + 0.11, f * 1.5, { d: 0.3, v: 0.06 }); },
  clockfoe: (s, o, t) => { s.knock(o, t, 1.2, 0.22); s.tone(o, t + 0.04, 330, { to: 247, type: 'triangle', d: 0.18, v: 0.06 }); },
  tock: (s, o, t, p, step) => { const hi = step % 2; s.tone(o, t, hi ? 1250 : 940, { type: 'square', d: 0.035, v: 0.05, lp: 3500, a: 0.001 }); s.knock(o, t, hi ? 2.6 : 2.1, 0.22); if (step >= 10) s.tone(o, t, 880, { type: 'square', d: 0.09, v: 0.035, lp: 2400 }); },
  lowtime: (s, o, t) => { for (let i = 0; i < 3; i++) { s.tone(o, t + i * 0.16, 988, { type: 'square', d: 0.1, v: 0.05, lp: 3000 }); s.tone(o, t + i * 0.16, 494, { type: 'triangle', d: 0.12, v: 0.1 }); } },
  flag: (s, o, t) => { s.tone(o, t, 196, { type: 'sawtooth', hold: 0.5, d: 0.3, v: 0.12, lp: 1400 }); s.tone(o, t, 207.6, { type: 'square', hold: 0.5, d: 0.3, v: 0.06, lp: 1200 }); s.bell(o, t, 1568, 0.1, 1.2); s.knock(o, t, 0.8, 0.5); },
  unlock: (s, o, t) => { s.knock(o, t, 1.6, 0.3); s.metal(o, t + 0.06, 1200, 0.04, 0.3); [74, 78, 81, 86, 90].forEach((n, i) => s.bell(o, t + 0.12 + i * 0.07, mtof(n), 0.06, 1.1)); s.brass(o, t + 0.4, 62, 0.7, 0.04); s.brass(o, t + 0.4, 69, 0.7, 0.035); },
  award: (s, o, t, p, step) => { s.bell(o, t, mtof(86 + [0, 4, 7][step % 3]), 0.09, 0.9); s.knock(o, t, 1.8, 0.2); },
  victory: (s, o, t) => { s.boom(o, t, 0.7, 2); [[62, 0, 0.2], [62, 0.22, 0.2], [62, 0.44, 0.2], [69, 0.66, 0.6], [67, 1.3, 0.25], [69, 1.55, 0.25], [74, 1.8, 2]].forEach(([n, d, l]) => { s.brass(o, t + 0.3 + d, n, l, 0.06); s.brass(o, t + 0.3 + d, n - 12, l, 0.05); }); [50, 57, 66].forEach(n => s.brass(o, t + 2.1, n, 2, 0.05)); s.bell(o, t + 2.1, 1175, 0.1, 3); },
  defeat: (s, o, t) => { s.boom(o, t, 0.6, 2); [[69, 0], [65, 0.6], [64, 1.2], [62, 1.8]].forEach(([n, d], i) => { s.brass(o, t + 0.3 + d, n - 12, i === 3 ? 2 : 0.55, 0.06); }); s.bell(o, t + 2.1, 147, 0.15, 3); },
};

// ---------------------------------------------------------------- score
// D minor: i – VI – III – VII, then a darker second strain.
const PROG = [[50, [0, 3, 7]], [46, [0, 4, 7]], [53, [0, 4, 7]], [48, [0, 4, 7]], [50, [0, 3, 7]], [43, [0, 3, 7]], [46, [0, 4, 7]], [45, [0, 4, 7]]];
const THEME = [
  [[0, 74, 1.5], [1.5, 76, 0.5], [2, 77, 1], [3, 81, 1]], [[0, 82, 2], [2, 81, 1], [3, 77, 1]], [[0, 81, 1.5], [1.5, 79, 0.5], [2, 77, 1], [3, 72, 1]], [[0, 76, 3], [3, 73, 1]],
  [[0, 74, 1], [1, 77, 1], [2, 81, 1.5], [3.5, 86, 0.5]], [[0, 86, 1.5], [1.5, 84, 0.5], [2, 82, 2]], [[0, 82, 1], [1, 81, 1], [2, 77, 1], [3, 74, 1]], [[0, 76, 2], [2, 73, 2]],
];
function pluck(s, o, t, m, v) { const f = mtof(m); s.tone(o, t, f, { type: 'sawtooth', a: 0.002, d: 0.5, v, lp: 5000, lpTo: 700 }); s.tone(o, t, f * 2, { type: 'square', a: 0.002, d: 0.18, v: v * 0.3, lp: 6000 }); }
function strings(s, o, t, m, dur, v, a = 0.5) { const f = mtof(m); for (const det of [-9, 0, 8]) s.tone(o, t, f, { type: 'sawtooth', a, hold: Math.max(0, dur - a), d: 0.7, v: v / 2, det, lp: 1400 }); }
function stacc(s, o, t, m, v) { const f = mtof(m); s.tone(o, t, f, { type: 'sawtooth', a: 0.01, d: 0.16, v, lp: 1800, lpTo: 400, det: -6 }); s.tone(o, t, f, { type: 'sawtooth', a: 0.01, d: 0.14, v: v * 0.7, lp: 1500, det: 7 }); }
function drum(s, o, t, v, f = 90) { s.tone(o, t, f * 1.6, { to: f * 0.6, d: 0.45, v, glide: 0.15 }); s.hiss(o, t, { type: 'lowpass', f: 700, to: 120, d: 0.18, v: v * 0.5 }); }

// Schedule one bar. level 0 (calm) .. 1 (all-out battle).
export function scoreBar(s, t, bar, level, dst = s.music, beat = BEAT) {
  const i = bar % 8, [root, ch] = PROG[i], len = beat * 4, cyc = Math.floor(bar / 8);
  const r = root < 46 ? root + 12 : root;
  strings(s, dst, t, r, len, 0.05); strings(s, dst, t, r + 12 + ch[1], len, 0.03); strings(s, dst, t, r + 12 + ch[2], len, 0.03);
  s.tone(dst, t, mtof(root - 12 < 33 ? root : root - 12), { a: 0.3, hold: len - 0.6, d: 0.6, v: 0.12 });
  // harpsichord figures, like pieces being moved
  const arp = [0, 2, 1, 2, 3, 2, 1, 2], tones = [ch[0], ch[1], ch[2], 12];
  for (let k = 0; k < 8; k++) if (level > 0.15 || k % 2 === 0) pluck(s, dst, t + k * beat / 2, r + 12 + tones[arp[k]] + (k >= 4 && cyc % 2 ? 12 : 0), 0.022);
  if (level < 0.45 && cyc % 2 === 1) for (const [b, m, l] of THEME[i]) s.tone(dst, t + b * beat, mtof(m), { type: 'triangle', a: 0.03, hold: l * beat * 0.5, d: 0.6, v: 0.045 });
  if (level >= 0.3) {
    const pat = [0, 0, 12, 0, 0, 12, 0, 7];
    for (let k = 0; k < 8; k++) stacc(s, dst, t + k * beat / 2, r + pat[k] - (r > 50 ? 12 : 0) + 12, (k % 2 ? 0.03 : 0.045) * Math.min(1, level * 1.6));
    drum(s, dst, t, 0.3 * level + 0.1); drum(s, dst, t + beat * 2.5, 0.2 * level + 0.05, 110);
    if (level > 0.55) { drum(s, dst, t + beat * 1.5, 0.18, 130); drum(s, dst, t + beat * 3, 0.25, 100); drum(s, dst, t + beat * 3.5, 0.2, 140); for (let k = 0; k < 4; k++) s.hiss(dst, t + (k + 0.5) * beat, { type: 'highpass', f: 6000, d: 0.05, v: 0.04 }); s.hiss(dst, t + beat, { f: 1800, d: 0.15, v: 0.12 }); s.hiss(dst, t + beat * 3, { f: 1800, d: 0.15, v: 0.12 }); }
  }
  // a ticking clock drives the pulse
  if (level >= 0.25) for (let k = 0; k < 8; k++) s.tone(dst, t + k * beat / 2, k % 2 ? 2100 : 1600, { type: 'square', a: 0.001, d: 0.025, v: 0.006 + level * 0.01, lp: 5000 });
  if (level >= 0.45) for (const [b, m, l] of THEME[i]) { s.brass(dst, t + b * beat, m - 12, l * beat, 0.022 + level * 0.02); if (level > 0.75) strings(s, dst, t + b * beat, m, l * beat, 0.03, 0.08); }
}
export { pluck, strings, stacc, drum, mtof, PROG, THEME };
