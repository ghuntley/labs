// Offline synthesizer for every sound and song in the game. Pure JS, so the
// same code feeds Web Audio in the browser and the trailer mix in Node.

export const midi = n => 440 * 2 ** ((n - 69) / 12);
const TAU = Math.PI * 2;
const SIN = new Float32Array(4096); for (let i = 0; i < 4096; i++) SIN[i] = Math.sin(i / 4096 * TAU);
const sin = p => SIN[((p * 4096) | 0) & 4095];
export function noiseGen(seed = 1) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 2147483648 - 1; }; }

export class Bus {
  constructor(sec, sr = 44100, ch = 1, wrap = false) {
    this.sr = sr; this.n = Math.max(1, Math.ceil(sec * sr)); this.wrap = wrap;
    this.ch = Array.from({ length: ch }, () => new Float32Array(this.n));
  }
  add(at, dur, fn, g = 1, pan = 0) {
    const sr = this.sr, s0 = Math.round(at * sr), len = Math.round(dur * sr), L = this.ch[0], R = this.ch[1], n = this.n;
    const gl = R ? g * Math.min(1, 1 - pan) : g, gr = g * Math.min(1, 1 + pan);
    for (let i = 0; i < len; i++) {
      let j = s0 + i;
      if (j >= n) { if (!this.wrap) break; j %= n; }
      if (j < 0) continue;
      const v = fn(i / sr, i);
      L[j] += v * gl; if (R) R[j] += v * gr;
    }
    return this;
  }
  mix(src, at = 0, g = 1, pan = 0, rate = 1) {
    const a = src.ch ? src.ch[0] : src, b = src.ch?.[1] ?? a, L = this.ch[0], R = this.ch[1];
    const s0 = Math.round(at * this.sr), len = Math.floor(a.length / rate);
    const gl = R ? g * Math.min(1, 1 - pan) : g, gr = g * Math.min(1, 1 + pan);
    for (let i = 0; i < len; i++) {
      let j = s0 + i; if (j < 0) continue;
      if (j >= this.n) { if (!this.wrap) break; j %= this.n; }
      const k = rate === 1 ? i : Math.floor(i * rate);
      L[j] += a[k] * gl; if (R) R[j] += b[k] * gr;
    }
    return this;
  }
}

const W = {
  sine: sin,
  tri: p => { p -= Math.floor(p); return 1 - 4 * Math.abs(p - 0.5); },
  saw: p => 2 * (p - Math.floor(p)) - 1,
  sq: p => (p - Math.floor(p) < 0.5 ? 0.7 : -0.7),
  pulse: p => (p - Math.floor(p) < 0.25 ? 0.8 : -0.4),
};

export function tone(b, at, dur, o = {}) {
  const { f = 440, f1 = f, w = 'sine', a = 0.003, g = 0.4, curve = 2, lp = 0, lp1 = lp, vib = 0, vr = 6, pan = 0, hold = 0, sweep = dur } = o;
  const fn = W[w], sr = b.sr, ratio = f1 / f, rel = Math.max(1e-3, dur - a - hold);
  let ph = 0, y = 0, y2 = 0;
  const al0 = lp ? 1 - Math.exp(-TAU * lp / sr) : 1, al1 = lp ? 1 - Math.exp(-TAU * lp1 / sr) : 1;
  b.add(at, dur, t => {
    let fr = ratio === 1 ? f : f * ratio ** Math.min(1, t / sweep);
    if (vib) fr *= 1 + vib * sin(t * vr);
    ph += fr / sr;
    let v = fn(ph);
    if (lp) { const al = al0 + (al1 - al0) * (t / dur); y += al * (v - y); y2 += al * (y - y2); v = y2; }
    let e = t < a ? t / a : t < a + hold ? 1 : Math.max(0, 1 - (t - a - hold) / rel) ** curve;
    return v * e;
  }, g, pan);
}
export function noise(b, at, dur, o = {}) {
  const { f = 2000, f1 = f, q = 1, mode = 'bp', a = 0.002, g = 0.4, curve = 2, pan = 0, seed = 7, hold = 0, am = 0, amd = 0.5 } = o;
  const rnd = noiseGen(seed), sr = b.sr, rel = Math.max(1e-3, dur - a - hold);
  let lo = 0, bp = 0;
  // Keep the state-variable filter inside its stable region.
  const fMax = Math.sqrt(4 + 1 / (q * q)) - 1 / q - 0.1;
  const coef = hz => Math.min(fMax, 2 * Math.sin(Math.PI * Math.min(sr / 6.5, hz) / sr));
  const F0 = coef(f), F1 = coef(f1);
  b.add(at, dur, t => {
    const F = F0 + (F1 - F0) * (t / dur), x = rnd();
    lo += F * bp; const hi = x - lo - bp / q; bp += F * hi;
    let v = mode === 'lp' ? lo : mode === 'hp' ? hi : bp;
    if (am) v *= 1 - amd + amd * sin(t * am);
    const e = t < a ? t / a : t < a + hold ? 1 : Math.max(0, 1 - (t - a - hold) / rel) ** curve;
    return v * e;
  }, g, pan);
}

// ------------------------------------------------------------ instruments
export const I = {
  marimba(b, at, n, g = 0.3, pan = 0, dur = 0.5) { const f = midi(n); b.add(at, dur, t => (sin(f * t) * Math.exp(-t * 9) + 0.4 * sin(f * 4 * t) * Math.exp(-t * 40) + 0.1 * sin(f * 10 * t) * Math.exp(-t * 90)) * Math.min(1, t * 800), g, pan); },
  xylo(b, at, n, g = 0.25, pan = 0) { const f = midi(n); b.add(at, 0.3, t => (sin(f * t) * Math.exp(-t * 16) + 0.5 * sin(f * 3 * t) * Math.exp(-t * 35)) * Math.min(1, t * 1500), g, pan); },
  bell(b, at, n, g = 0.25, pan = 0, dur = 1) { const f = midi(n); b.add(at, dur, t => (sin(f * t) + 0.5 * sin(f * 2.76 * t) * Math.exp(-t * 6) + 0.3 * sin(f * 5.4 * t) * Math.exp(-t * 12)) * Math.exp(-t * 5 / dur) * Math.min(1, t * 1000) * 0.7, g, pan); },
  glock(b, at, n, g = 0.18, pan = 0) { const f = midi(n); b.add(at, 0.7, t => (sin(f * t) + 0.3 * sin(f * 2.76 * t) * Math.exp(-t * 10)) * Math.exp(-t * 7) * Math.min(1, t * 1000), g, pan); },
  pluck(b, at, n, g = 0.3, pan = 0, dur = 0.5, bright = 0.5) {
    const f = midi(n), N = Math.max(2, Math.round(b.sr / f)), buf = new Float32Array(N), r = noiseGen(n * 13 + 1);
    let p = 0; for (let i = 0; i < N; i++) { p += (0.15 + bright * 0.85) * (r() - p); buf[i] = p * 1.6; }
    let i = 0; const dec = f > 200 ? 0.4985 : 0.4965;
    b.add(at, dur, t => { const v = buf[i], nx = buf[i + 1 === N ? 0 : i + 1]; buf[i] = (v + nx) * dec; i = i + 1 === N ? 0 : i + 1; return v * Math.min(1, (dur - t) * 40); }, g, pan);
  },
  pizz(b, at, n, g = 0.3, pan = 0) { const f = midi(n); b.add(at, 0.28, t => (W.tri(f * t) * 0.8 + 0.3 * sin(f * 2 * t)) * Math.exp(-t * 16) * Math.min(1, t * 400), g, pan); },
  bass(b, at, n, dur = 0.3, g = 0.4) { const f = midi(n); b.add(at, dur + 0.05, t => { const e = Math.min(1, t * 300) * Math.exp(-t * 5) * Math.min(1, (dur + 0.05 - t) * 20); return (sin(f * t) + 0.45 * sin(2 * f * t) * Math.exp(-t * 8) + 0.2 * W.tri(3 * f * t) * Math.exp(-t * 14)) * e; }, g); },
  tuba(b, at, n, dur = 0.2, g = 0.35) { tone(b, at, dur, { f: midi(n), w: 'saw', a: 0.015, hold: dur * 0.4, lp: 900, lp1: 250, g, curve: 1.5 }); tone(b, at, dur, { f: midi(n), a: 0.01, hold: dur * 0.4, g: g * 0.7 }); },
  brass(b, at, n, dur = 0.25, g = 0.16, pan = 0) {
    const f = midi(n), sr = b.sr; let p1 = 0, p2 = 0.3, y = 0, y2 = 0;
    b.add(at, dur + 0.06, t => {
      const bend = 1 - 0.03 * Math.exp(-t * 40), vib = 1 + 0.004 * sin(t * 5.5) * Math.min(1, t * 3);
      p1 += f * bend * vib / sr; p2 += f * 1.006 * bend / sr;
      const env = Math.min(1, t / 0.02) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.06) : 1) * (0.75 + 0.25 * Math.exp(-t * 8));
      const cut = Math.min(0.9, (f * (2 + 6 * Math.exp(-t * 7) * env + 1.5)) * TAU / sr);
      y += cut * ((W.saw(p1) + W.saw(p2)) * 0.5 - y); y2 += cut * (y - y2);
      return y2 * env;
    }, g, pan);
  },
  reed(b, at, n, dur = 0.25, g = 0.14, pan = 0) { // clarinet-ish
    const f = midi(n), sr = b.sr; let p = 0;
    b.add(at, dur + 0.05, t => {
      p += f * (1 + 0.005 * sin(t * 5.2)) / sr;
      const env = Math.min(1, t / 0.025) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.05) : 1);
      return (sin(p) + 0.35 * sin(3 * p) + 0.15 * sin(5 * p) + 0.06 * sin(7 * p)) * env * 0.8;
    }, g, pan);
  },
  accordion(b, at, n, dur = 0.25, g = 0.1, pan = 0) {
    const f = midi(n), sr = b.sr; let p1 = 0, p2 = 0.5, y = 0; const cut = Math.min(0.9, 2600 * TAU / sr);
    b.add(at, dur + 0.04, t => { p1 += f / sr; p2 += f * 1.008 / sr; y += cut * ((W.pulse(p1) + W.saw(p2)) * 0.5 - y); return y * Math.min(1, t / 0.02) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.04) : 1); }, g, pan);
  },
  whistle(b, at, n, dur = 0.25, g = 0.14, pan = 0) { const f = midi(n), sr = b.sr; let p = 0; b.add(at, dur + 0.05, t => { p += f * (1 - 0.04 * Math.exp(-t * 30)) * (1 + 0.008 * sin(t * 6)) / sr; return (sin(p) + 0.1 * sin(2 * p)) * Math.min(1, t / 0.03) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.05) : 1); }, g, pan); },
  keys(b, at, n, dur = 0.3, g = 0.12, pan = 0) { const f = midi(n); b.add(at, dur + 0.15, t => sin(f * t + 0.25 * sin(f * t) * Math.exp(-t * 8) + 0.02 * sin(f * 7 * t) * Math.exp(-t * 30)) * Math.exp(-t * 4) * Math.min(1, t * 500) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.15) : 1), g, pan); },
  syn(b, at, n, dur = 0.15, g = 0.1, pan = 0) { tone(b, at, dur + 0.05, { f: midi(n), w: 'sq', a: 0.005, hold: dur * 0.5, lp: 3500, lp1: 600, g, pan }); },
  pad(b, at, n, dur, g = 0.06, pan = 0) { tone(b, at, dur, { f: midi(n), w: 'saw', a: dur * 0.3, hold: dur * 0.3, lp: 1200, g, pan, curve: 1 }); tone(b, at, dur, { f: midi(n) * 1.007, w: 'saw', a: dur * 0.3, hold: dur * 0.3, lp: 1200, g, pan: -pan, curve: 1 }); },
  // drums
  kick(b, at, g = 0.7) { let p = 0; const sr = b.sr; b.add(at, 0.25, t => { p += (50 + 110 * Math.exp(-t * 35)) / sr; return sin(p) * Math.exp(-t * 14) * Math.min(1, t * 1000); }, g); },
  snare(b, at, g = 0.35, pan = 0) { noise(b, at, 0.16, { f: 2200, q: 0.6, g, curve: 3, seed: 3 + ((at * 100) | 0), pan }); tone(b, at, 0.08, { f: 220, f1: 160, w: 'tri', g: g * 0.7, pan }); },
  brush(b, at, g = 0.15, pan = 0) { noise(b, at, 0.12, { f: 4000, q: 0.7, a: 0.02, g, seed: 11 + ((at * 77) | 0), pan }); },
  hat(b, at, g = 0.12, open = false, pan = 0.2) { noise(b, at, open ? 0.2 : 0.04, { f: 7000, mode: 'hp', q: 0.8, g, seed: 5 + ((at * 50) | 0), pan }); },
  clap(b, at, g = 0.3) { for (let i = 0; i < 3; i++) noise(b, at + i * 0.011, i === 2 ? 0.12 : 0.02, { f: 1400, q: 1.2, g, seed: 20 + i }); },
  block(b, at, g = 0.25, f = 900, pan = -0.2) { b.add(at, 0.08, t => (sin(f * t) + 0.4 * sin(f * 2.7 * t)) * Math.exp(-t * 60), g, pan); },
  shaker(b, at, g = 0.08) { noise(b, at, 0.06, { f: 6000, mode: 'hp', a: 0.015, g, seed: 9 + ((at * 31) | 0), pan: -0.3 }); },
  crash(b, at, g = 0.2) { noise(b, at, 1.4, { f: 5000, f1: 3500, mode: 'hp', q: 0.7, g, curve: 3, seed: 99 }); },
  tom(b, at, f = 140, g = 0.4) { tone(b, at, 0.25, { f: f * 1.5, f1: f, sweep: 0.05, g }); },
};

// ------------------------------------------------------------ sound effects
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];
export const SFX = {
  take: [0.12, (b, v) => { tone(b, 0, 0.1, { f: 300 + v * 30, f1: 620 + v * 40, g: 0.5, sweep: 0.06 }); noise(b, 0, 0.03, { f: 2500, g: 0.15 }); }],
  put: [0.14, (b, v) => { tone(b, 0, 0.12, { f: 240 + v * 20, f1: 120, g: 0.6 }); noise(b, 0, 0.05, { f: 900, g: 0.3, seed: v + 1 }); }],
  clink: [0.3, (b, v) => { const f = 2100 + v * 180; for (const [m, g] of [[1, 0.3], [1.51, 0.2], [2.32, 0.12]]) b.add(0, 0.28, t => sin(f * m * t) * Math.exp(-t * 22), g); noise(b, 0, 0.02, { f: 5000, g: 0.2 }); }],
  clank: [0.35, (b, v) => { const f = 420 + v * 50; for (const [m, g] of [[1, 0.3], [2.41, 0.2], [3.9, 0.12], [5.3, 0.08]]) b.add(0, 0.33, t => sin(f * m * t) * Math.exp(-t * 16), g); noise(b, 0, 0.04, { f: 1800, g: 0.3 }); }],
  chop: [0.1, (b, v) => { noise(b, 0, 0.05, { f: 3200 + v * 400, q: 1.5, g: 0.6, seed: v + 3 }); tone(b, 0.005, 0.08, { f: 190 + v * 25, f1: 110, g: 0.6 }); noise(b, 0, 0.015, { f: 6000, mode: 'hp', g: 0.25, seed: v }); }],
  chopped: [0.3, b => { I.xylo(b, 0, 84, 0.35); I.xylo(b, 0.06, 91, 0.35); }],
  scrub: [0.2, (b, v) => { noise(b, 0, 0.18, { f: 1200 + v * 300, f1: 2600, q: 2, a: 0.03, g: 0.35, seed: v + 8 }); tone(b, 0.03, 0.06, { f: 500 + v * 120, f1: 1100 + v * 100, g: 0.2 }); }],
  washed: [0.5, b => { I.glock(b, 0, 88, 0.3); I.glock(b, 0.07, 95, 0.3); }],
  splash: [0.4, b => { noise(b, 0, 0.35, { f: 1800, f1: 500, q: 0.8, g: 0.6 }); tone(b, 0, 0.1, { f: 300, f1: 700, g: 0.3 }); }],
  plop: [0.25, b => { tone(b, 0, 0.12, { f: 180, f1: 520, g: 0.6, sweep: 0.08 }); noise(b, 0.02, 0.2, { f: 1500, f1: 700, g: 0.3 }); }],
  sizzle: [0.6, b => { noise(b, 0, 0.6, { f: 5000, mode: 'hp', a: 0.01, g: 0.35, am: 23, amd: 0.4 }); noise(b, 0, 0.3, { f: 2500, g: 0.2 }); }],
  plate: [0.25, b => { tone(b, 0, 0.1, { f: 400, f1: 800, g: 0.4, sweep: 0.05 }); I.marimba(b, 0.03, 79, 0.35, 0, 0.2); }],
  pour: [0.4, b => { noise(b, 0, 0.3, { f: 600, f1: 1400, q: 3, g: 0.6, am: 18 }); I.marimba(b, 0.1, 84, 0.3, 0, 0.28); }],
  bin: [0.3, b => { tone(b, 0, 0.15, { f: 160, f1: 70, g: 0.6 }); noise(b, 0, 0.2, { f: 700, g: 0.4 }); tone(b, 0.05, 0.2, { f: 500, f1: 200, w: 'tri', g: 0.15 }); }],
  ding: [0.9, b => { I.bell(b, 0, 93, 0.4, 0, 0.9); I.bell(b, 0.0, 100, 0.12, 0, 0.5); }],
  warn: [0.22, b => { tone(b, 0, 0.09, { f: 1320, w: 'sq', lp: 4000, g: 0.22, hold: 0.06 }); tone(b, 0.11, 0.09, { f: 1320, w: 'sq', lp: 4000, g: 0.22, hold: 0.06 }); }],
  fire: [1.2, b => { noise(b, 0, 1.1, { f: 300, f1: 1800, mode: 'lp', a: 0.02, g: 0.9, q: 1.5 }); tone(b, 0, 0.5, { f: 120, f1: 40, g: 0.7 }); for (let i = 0; i < 3; i++) tone(b, 0.15 + i * 0.3, 0.25, { f: 700, f1: 1000, w: 'sq', lp: 2500, g: 0.12, hold: 0.15 }); }],
  spray: [0.5, b => noise(b, 0, 0.5, { f: 3500, q: 0.5, a: 0.03, hold: 0.3, g: 0.3 })],
  doused: [0.6, b => { noise(b, 0, 0.55, { f: 4000, f1: 1200, g: 0.4 }); I.marimba(b, 0.05, 72, 0.3); }],
  serve: [1.1, (b, v) => {
    I.bell(b, 0, 96, 0.3, 0, 0.8); I.bell(b, 0.09, 96, 0.25, 0, 0.8);
    const root = 72 + [0, 2, 4, 7][v] ;
    [0, 4, 7, 12].forEach((s, i) => I.marimba(b, 0.08 + i * 0.055, root + s, 0.35));
    [0, 4, 7].forEach(s => I.brass(b, 0.3, root + s - 12, 0.25, 0.12));
    if (v >= 2) I.glock(b, 0.3, root + 12, 0.2);
  }],
  coin: [0.25, (b, v) => { const n = 88 + PENTA[v % 8]; tone(b, 0, 0.05, { f: midi(n), w: 'sq', lp: 5000, g: 0.12, hold: 0.03 }); tone(b, 0.05, 0.2, { f: midi(n + 5), w: 'sq', lp: 5000, g: 0.12 }); }],
  fail: [0.8, b => { [67, 63, 60].forEach((n, i) => I.brass(b, i * 0.14, n - 12, i === 2 ? 0.4 : 0.12, 0.3)); tone(b, 0.28, 0.45, { f: 130, f1: 98, w: 'saw', lp: 800, g: 0.2, vib: 0.03, vr: 8 }); }],
  order: [0.3, b => { noise(b, 0, 0.12, { f: 3000, f1: 1500, g: 0.3 }); I.xylo(b, 0.05, 79, 0.3); I.xylo(b, 0.12, 84, 0.3); }],
  dash: [0.25, (b, v) => { noise(b, 0, 0.22, { f: 500, f1: 2500, q: 1.2, a: 0.02, g: 0.6, seed: v + 2 }); if (v) tone(b, 0, 0.2, { f: 150, f1: 400, w: 'saw', lp: 1200, g: 0.15 }); else tone(b, 0, 0.12, { f: 600, f1: 1200, g: 0.15 }); }],
  throw: [0.22, b => { noise(b, 0, 0.2, { f: 800, f1: 3000, q: 2, a: 0.03, g: 0.5 }); tone(b, 0, 0.15, { f: 300, f1: 900, g: 0.2 }); }],
  catch: [0.4, b => { tone(b, 0, 0.08, { f: 250, f1: 500, g: 0.5 }); I.xylo(b, 0.04, 86, 0.3); I.xylo(b, 0.1, 93, 0.3); }],
  nope: [0.16, b => { tone(b, 0, 0.07, { f: 180, w: 'sq', lp: 900, g: 0.3, hold: 0.04 }); tone(b, 0.08, 0.08, { f: 150, w: 'sq', lp: 900, g: 0.3, hold: 0.04 }); }],
  bump: [0.3, b => tone(b, 0, 0.28, { f: 200, f1: 500, g: 0.5, vib: 0.15, vr: 25 })],
  bonk: [0.7, b => { tone(b, 0, 0.2, { f: 300, f1: 60, g: 0.8 }); noise(b, 0, 0.15, { f: 1200, g: 0.5 }); tone(b, 0.1, 0.55, { f: 900, f1: 300, g: 0.25, vib: 0.08, vr: 14 }); }],
  honk: [0.5, b => { for (const at of [0, 0.22]) for (const f of [392, 494]) tone(b, at, 0.17, { f, w: 'saw', lp: 1800, g: 0.18, hold: 0.12, a: 0.01 }); }],
  vroom: [0.9, b => { noise(b, 0, 0.9, { f: 400, f1: 1200, a: 0.3, g: 0.5, q: 1 }); tone(b, 0, 0.8, { f: 500, f1: 300, a: 0.25, g: 0.12 }); }],
  fall: [0.8, b => tone(b, 0, 0.75, { f: 1400, f1: 250, g: 0.3, hold: 0.5, vib: 0.02, vr: 9 })],
  bigsplash: [1, b => { noise(b, 0, 0.95, { f: 2500, f1: 300, mode: 'lp', g: 0.9 }); tone(b, 0, 0.3, { f: 150, f1: 50, g: 0.6 }); }],
  respawn: [0.5, b => [72, 76, 79, 84].forEach((n, i) => I.glock(b, i * 0.05, n + 12, 0.2))],
  portal: [0.45, b => { tone(b, 0, 0.4, { f: 200, f1: 1600, g: 0.35, vib: 0.1, vr: 30 }); tone(b, 0.05, 0.35, { f: 1200, f1: 400, w: 'tri', g: 0.15 }); }],
  gate: [0.6, b => { for (let i = 0; i < 3; i++) tone(b, i * 0.18, 0.12, { f: 660, w: 'sq', lp: 2000, g: 0.15, hold: 0.08 }); }],
  clunk: [0.4, b => { tone(b, 0, 0.25, { f: 110, f1: 55, g: 0.7 }); noise(b, 0, 0.2, { f: 600, g: 0.5 }); }],
  wind: [2.5, b => noise(b, 0, 2.5, { f: 300, f1: 900, q: 2, a: 0.8, hold: 0.6, g: 0.8, am: 1.3, amd: 0.3 })],
  count: [0.3, b => { I.block(b, 0, 0.5, 800, 0); I.marimba(b, 0, 72, 0.4, 0, 0.3); }],
  go: [0.9, b => { [60, 64, 67, 72].forEach(n => I.brass(b, 0, n, 0.4, 0.16)); I.crash(b, 0, 0.15); I.bell(b, 0, 96, 0.2, 0, 0.8); }],
  tick: [0.08, (b, v) => I.block(b, 0, 0.4, v ? 1300 : 1000, 0)],
  end: [1.6, b => { for (let i = 0; i < 14; i++) I.bell(b, i * 0.045, 98, 0.12, 0, 0.4); [72, 67, 64, 60].forEach((n, i) => I.brass(b, 0.5 + i * 0.12, n, i === 3 ? 0.5 : 0.1, 0.2)); }],
  rush: [1, b => { [67, 67, 67, 72].forEach((n, i) => I.brass(b, i * 0.11, n, i === 3 ? 0.45 : 0.08, 0.25)); I.snare(b, 0, 0.3); I.snare(b, 0.11, 0.3); I.snare(b, 0.22, 0.3); I.crash(b, 0.33, 0.12); }],
  star: [1.2, (b, v) => { const r = 72 + v * 4; [0, 4, 7, 12, 16].forEach((s, i) => I.glock(b, i * 0.05, r + s + 12, 0.2)); [0, 4, 7].forEach(s => I.brass(b, 0.2, r + s - 12, 0.35, 0.13)); noise(b, 0.2, 0.6, { f: 6000, mode: 'hp', g: 0.08 }); }],
  win: [2.4, b => { [[67, 0, 0.12], [72, 0.15, 0.12], [76, 0.3, 0.12], [79, 0.45, 0.3], [76, 0.8, 0.12], [79, 0.95, 0.9]].forEach(([n, t, d]) => { I.brass(b, t, n, d, 0.2); I.brass(b, t, n - 12, d, 0.12); }); [48, 55, 64].forEach(n => I.brass(b, 0.95, n, 0.9, 0.1)); I.crash(b, 0.95, 0.15); I.kick(b, 0.95, 0.5); }],
  lose: [1.8, b => { [[67, 0], [66, 0.3], [65, 0.6]].forEach(([n, t]) => I.brass(b, t, n - 12, 0.25, 0.25)); tone(b, 0.9, 0.85, { f: midi(52), w: 'saw', lp: 900, g: 0.3, vib: 0.03, vr: 6, hold: 0.4, a: 0.03 }); }],
  click: [0.08, b => tone(b, 0, 0.07, { f: 500, f1: 900, g: 0.4, sweep: 0.03 })],
  back: [0.1, b => tone(b, 0, 0.09, { f: 700, f1: 350, g: 0.35, sweep: 0.05 })],
  swap: [0.2, b => { I.xylo(b, 0, 79, 0.3); I.xylo(b, 0.05, 86, 0.3); }],
  tally: [0.05, b => tone(b, 0, 0.04, { f: 1500, w: 'tri', g: 0.2 })],
  join: [0.6, b => [72, 79, 84].forEach((n, i) => I.marimba(b, i * 0.08, n, 0.4))],
  step: [0.06, (b, v) => noise(b, 0, 0.05, { f: 500 + v * 120, g: 0.25, seed: v + 40 })],
  // gibberish voices
  talk: [0.5, (b, v) => {
    const who = v >> 2, r = noiseGen(v * 7 + 3), base = who ? 150 : 290;
    for (let i = 0; i < 5; i++) {
      const f = base * (1 + r() * 0.25), at = i * 0.085, fm = 700 + (r() + 1) * 500;
      let p = 0; const sr = b.sr;
      b.add(at, 0.08, t => { p += f * (1 + t * 2) / sr; const e = Math.sin(Math.PI * t / 0.08); let s = 0; for (let h = 1; h <= 8; h++) { const d = (h * f - fm) / 400; s += sin(p * h) * (Math.exp(-d * d) + (h === 1 ? 0.6 : 0)); } return s * e * 0.5; }, 0.5);
    }
  }],
};
export const VARIANTS = { take: 3, put: 3, clink: 3, clank: 2, chop: 4, scrub: 3, serve: 4, coin: 6, dash: 2, tick: 2, star: 3, step: 3, talk: 8 };

// Peak level of each effect in the final mix.
const LEVEL = { step: 0.12, tally: 0.2, coin: 0.22, tick: 0.35, chop: 0.5, scrub: 0.35, spray: 0.3, sizzle: 0.35, take: 0.45, put: 0.45, nope: 0.3, warn: 0.32, click: 0.4, back: 0.35,
  talk: 0.4, dash: 0.45, throw: 0.45, clink: 0.45, order: 0.4, vroom: 0.4, wind: 0.5, gate: 0.3, honk: 0.45, serve: 0.85, go: 0.85, end: 0.85, win: 0.9, lose: 0.7, fire: 0.85, star: 0.8, rush: 0.75, fail: 0.65, bonk: 0.8 };

export function renderSfx(name, v = 0, sr = 32000) {
  const [dur, fn] = SFX[name];
  const b = new Bus(dur, sr);
  fn(b, v);
  const d = b.ch[0];
  let pk = 0; for (let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i]));
  const k = pk > 0 ? (LEVEL[name] ?? 0.6) / pk : 1, fade = Math.min(d.length, sr * 0.01 | 0);
  for (let i = 0; i < d.length; i++) d[i] *= k;
  for (let i = 0; i < fade; i++) d[d.length - 1 - i] *= i / fade;
  return d;
}

// ------------------------------------------------------------ music
// Each song: 16 bars. Chords as [root offset, quality]. Melodies are written
// as scale-degree strings, one token per eighth note: digits/letters are
// degrees, '-' holds, '.' rests.
const SCALES = { maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10], mix: [0, 2, 4, 5, 7, 9, 10], hmin: [0, 2, 3, 5, 7, 8, 11] };
const Q = { M: [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], M7: [0, 4, 7, 11], 6: [0, 4, 7, 9], d: [0, 3, 6, 9] };
const deg = (ch, sc) => { const i = '123456789abcdefg'.indexOf(ch); const lo = 'ABCDEFG'.indexOf(ch); if (lo >= 0) return sc[lo] - 12; return i < 0 ? null : sc[i % 7] + 12 * Math.floor(i / 7); };

export const SONGS = [
  { // garage: sunny ska-pop
    bpm: 132, key: 60, sc: 'maj', swing: 0.08, lead: 'reed', lead2: 'xylo', comp: 'keys', bass: 'bass', groove: 'ska',
    ch: ['0M', '9m', '5M', '7 7', '0M', '9m', '2m7', '7 7', '5M', '7M', '4m', '9m', '2m7', '7 7', '0M', '7 7'],
    mel: ['5.8.5.3.', '6-5.3...', '4.6.8.6.', '7-5...57', '8.8.7.8.', 'a-8.6...', '6.5.4.6.', '5---..G.',
      '4-6-8---', '7-5-7---', '7.5.3.5.', '6---8...', '9.8.6.4.', '5.7.9.7.', '8---5.3.', '2---....'],
  },
  { // office: bouncy bossa-funk
    bpm: 124, key: 62, sc: 'dor', swing: 0.1, lead: 'whistle', lead2: 'marimba', comp: 'keys', bass: 'bass', groove: 'bossa',
    ch: ['0m7', '5 7', '0m7', '5 7', '3M7', '2m7', '7m7', '7 7', '0m7', '5 7', '0m7', '5 7', '8M7', '7 7', '0m7', '7 7'],
    mel: ['..5.8.7.', '6-..4.6.', '5--3..5.', '4---....', '..5.7.9.', '8-6-4...', '5.7.5.2.', '4---..5.',
      '8..8.7.5', '6--.6.8.', 'a--9.8.7', '6---....', '8.6.8.a.', '9-7-5-4.', '3-5-8---', '........'],
  },
  { // factory: driving electro swing
    bpm: 140, key: 57, sc: 'hmin', swing: 0.14, lead: 'brass', lead2: 'syn', comp: 'syn', bass: 'tuba', groove: 'drive',
    ch: ['0m', '0m', '5m', '7 7', '0m', '0m', '5m', '7 7', '8M', '7 7', '0m', '0m', '5m', '5m', '7 7', '7 7'],
    mel: ['1.3.5.8.', '.7.5.3..', '4.6.8.6.', '7---5...', '1.3.5.8.', '.9.8.5..', '6.8.6.4.', '5---....',
      '8-8-6-8-', '7-7-5-7-', '8.7.8.5.', '3---1.3.', '4-4-6-8-', 'b-a-8-6-', '7.7.9.7.', '5.4.3.2.'],
  },
  { // street: accordion tarantella-ish romp
    bpm: 144, key: 64, sc: 'min', swing: 0, lead: 'accordion', lead2: 'pluck', comp: 'accordion', bass: 'tuba', groove: 'polka',
    ch: ['0m', '0m', '7 7', '7 7', '7 7', '7 7', '0m', '0m', '5m', '5m', '0m', '0m', '8M', '7 7', '0m', '7 7'],
    mel: ['5.8.8a98', '5.8.5.3.', '4.7.7987', '5---2...', '5.7.79a9', '7.5.4.2.', '3.5.8.5.', '8---....',
      '6-8-6-4-', '6.8.b...', '5-8-5-3-', '5.8.a...', '8.a.8.6.', '7.9.7.5.', '8.5.3.5.', '7---5...'],
  },
  { // barge: sea-shanty stomp
    bpm: 128, key: 62, sc: 'mix', swing: 0.16, lead: 'accordion', lead2: 'whistle', comp: 'pluck', bass: 'tuba', groove: 'stomp',
    ch: ['0M', '10M', '5M', '0M', '0M', '10M', '7m', '0M', '5M', '0M', '10M', '0M', '5M', '0M', '10M', '7 7'],
    mel: ['1-1.3-5-', '7-7.6-4-', '6-6.4-6-', '5---3...', '1-1.3-5-', '9-9.7-9-', '7.6.5.4.', '3-2-1...',
      '8--8a-8-', '8--55-3-', '7--79-7-', '8---5...', '6-8-6-4-', '5-8-5-3-', '4-7-9-7-', '9---7-5-'],
  },
  { // mars: heroic space gallop
    bpm: 138, key: 58, sc: 'maj', swing: 0, lead: 'brass', lead2: 'glock', comp: 'syn', bass: 'bass', groove: 'gallop',
    ch: ['0M', '7M', '9m', '5M', '0M', '7M', '5M', '7 7', '9m', '5M', '0M', '7M', '9m', '5M', '2m7', '7 7'],
    mel: ['1..58---', '7..59---', '8.7.6.8.', 'a---8...', 'c..a8-5-', '9..75---', '6.8.6.4.', '5-----..',
      '6-8-a---', '8-6-8---', 'c-a-8-5-', '7---9...', 'a.a.8.6.', '8.8.6.8.', '9-8-6-9-', '7---9-b-'],
  },
  { // menu: relaxed swing
    bpm: 108, key: 65, sc: 'maj', swing: 0.18, lead: 'whistle', lead2: 'marimba', comp: 'keys', bass: 'bass', groove: 'swing',
    ch: ['0 6', '9m7', '2m7', '7 7', '0 6', '9m7', '2m7', '7 7', '5M7', '4m7', '2m7', '0 6', '5M7', '4m7', '2m7', '7 7'],
    mel: ['3.5.6-5.', '..3.5...', '4.6.8-6.', '..5.2...', '3.5.6-8.', 'a-8.6...', '6.5.4.2.', '1---....',
      '6--8a-8.', '7--5....', '6--86-4.', '5---....', '4.6.8.a.', '9.7.5...', '6.8.6.4.', '2---5...'],
  },
];
const parseCh = s => { const m = /^(\d+)\s*(.+)$/.exec(s); return [+m[1], Q[m[2]]]; };

function play(inst, b, at, n, dur, g, pan) {
  switch (inst) {
    case 'xylo': return I.xylo(b, at, n, g * 1.6, pan);
    case 'marimba': return I.marimba(b, at, n, g * 1.8, pan);
    case 'glock': return I.glock(b, at, n, g * 1.1, pan);
    case 'pluck': return I.pluck(b, at, n, g * 2, pan, Math.max(0.3, dur + 0.1));
    case 'keys': return I.keys(b, at, n, dur, g * 1.1, pan);
    case 'syn': return I.syn(b, at, n, dur, g * 0.8, pan);
    case 'accordion': return I.accordion(b, at, n, dur, g * 0.75, pan);
    case 'whistle': return I.whistle(b, at, n, dur, g * 0.9, pan);
    case 'reed': return I.reed(b, at, n, dur, g, pan);
    default: return I.brass(b, at, n, dur, g * 1.2, pan);
  }
}

// Renders bars [from, to) of a song into stems. `layers` picks stems.
export function renderBars(S, buses, t0, from, to, o = {}) {
  const beat = 60 / (o.bpm ?? S.bpm), sc = SCALES[S.sc], key = S.key + (o.shift ?? 0);
  const T8 = (bar, i) => t0 + (bar * 8 + i) * beat / 2 + (i % 2 ? S.swing * beat : 0);
  const { base, drive, lead } = buses;
  for (let bar = from; bar < to; bar++) {
    const bi = bar % 16, lb = bar - from;
    const [cr, cq] = parseCh(S.ch[bi]);
    const [nr] = parseCh(S.ch[(bi + 1) % 16]);
    let root = key - 24 + cr; if (root > key - 17) root -= 12;
    const voic = cq.map(x => { let n = key - 12 + cr + x; while (n > key + 4) n -= 12; while (n < key - 7) n += 12; return n; });
    const at = i => T8(lb, i);
    const B = (i, n, d, g = 0.32) => base && (S.bass === 'tuba' ? I.tuba(base, at(i), n, d * beat, g) : I.bass(base, at(i), n, d * beat, g * 1.2));
    const C = (i, d, g = 0.07) => base && voic.forEach((n, j) => play(S.comp, base, at(i) + j * 0.006, n, d * beat, g, (j - 1) * 0.3));
    let next = key - 24 + nr; if (next > key - 17) next -= 12;
    switch (S.groove) {
      case 'ska': B(0, root, 0.9); B(3, root + 7, 0.4); B(4, root + 12, 0.8); B(6, root + 7, 0.8); for (const i of [1, 3, 5, 7]) C(i, 0.3); if (base) { I.kick(base, at(0), 0.5); I.kick(base, at(4), 0.5); I.snare(base, at(2), 0.22); I.snare(base, at(6), 0.22); } break;
      case 'bossa': B(0, root, 1.3); B(3, root + 7, 0.4); B(4, root + 7, 1.3); B(7, root, 0.4); for (const i of (bi % 2 ? [1, 3, 6] : [0, 3, 6])) C(i, 0.6, 0.08); if (base) { I.kick(base, at(0), 0.4); I.kick(base, at(3), 0.3); I.kick(base, at(4), 0.4); for (const i of (bi % 2 ? [2, 4] : [0, 3, 6])) I.block(base, at(i), 0.12, 1200); for (let i = 0; i < 8; i++) I.shaker(base, at(i), 0.07); } break;
      case 'drive': for (let i = 0; i < 8; i++) B(i, root + (i % 2 ? 12 : 0), 0.4, 0.24); C(0, 0.4, 0.07); C(3, 0.4, 0.07); C(6, 0.4, 0.06); if (base) for (let i = 0; i < 8; i += 2) { I.kick(base, at(i), 0.5); if (i % 4 === 2) I.clap(base, at(i), 0.3); } break;
      case 'polka': B(0, root, 0.45); B(2, root + 7, 0.45); B(4, root, 0.45); B(6, root + 7, 0.45); for (const i of [1, 3, 5, 7]) C(i, 0.3, 0.07); if (base) { I.kick(base, at(0), 0.45); I.kick(base, at(4), 0.45); I.snare(base, at(2), 0.18); I.snare(base, at(6), 0.18); } break;
      case 'stomp': B(0, root, 0.9); B(4, root + 7, 0.9); B(7, root, 0.4, 0.2); C(2, 0.5, 0.1); C(6, 0.5, 0.1); C(7, 0.3, 0.06); if (base) { I.kick(base, at(0), 0.6); I.kick(base, at(4), 0.6); I.clap(base, at(2), 0.35); I.clap(base, at(6), 0.35); } break;
      case 'gallop': for (const i of [0, 2, 3, 4, 6, 7]) B(i, root + (i === 7 ? 7 : 0), 0.4, 0.26); if (base) { voic.forEach(n => I.pad(base, at(0), n, beat * 4, 0.035, 0.3)); I.kick(base, at(0), 0.55); I.kick(base, at(3), 0.4); I.kick(base, at(4), 0.5); I.snare(base, at(2), 0.25); I.snare(base, at(6), 0.28); } break;
      default: B(0, root, 0.9); B(2, root + cq[1], 0.9); B(4, root + 7, 0.9); B(6, next + (next > root ? -1 : 1), 0.9); C(0, 0.8, 0.08); C(3, 0.6, 0.07); if (base) { for (const i of [0, 2, 3, 4, 6, 7]) I.hat(base, at(i), 0.06); I.brush(base, at(2), 0.2); I.brush(base, at(6), 0.2); I.kick(base, at(0), 0.3); }
    }
    // melody
    const mel = S.mel[bi], L = lead ?? base;
    if (L) for (let i = 0; i < 8; i++) {
      const d = deg(mel[i], sc); if (d === null) continue;
      let len = 1; while (mel[i + len] === '-') len++;
      const second = bi >= 8;
      play(S.lead, L, at(i), key + d, len * beat / 2 * 0.9, 0.15, -0.1);
      if (second && S.lead2 !== S.lead) play(S.lead2, L, at(i), key + d + 12, len * beat / 2 * 0.8, 0.06, 0.3);
    }
    // intensity layer
    if (drive) {
      for (let i = 0; i < 8; i++) { I.hat(drive, at(i), i % 2 ? 0.1 : 0.06); I.shaker(drive, at(i) + beat / 4, 0.06); }
      for (let i = 0; i < 16; i++) { const n = voic[[0, 1, 2, 1][i % 4] % voic.length] + 12 + (i >= 8 && i % 4 === 2 ? 12 : 0); I.pizz(drive, t0 + (lb * 16 + i) * beat / 4, n, 0.09, i % 2 ? 0.4 : -0.4); }
      if (bi % 4 === 3) for (let i = 4; i < 8; i++) { I.snare(drive, at(i), 0.15 + i * 0.02); I.tom(drive, at(i) + beat / 4, 180 - i * 12, 0.25); }
      if (bi % 8 === 0) I.crash(drive, at(0), 0.12);
      for (const i of [0, 3, 6]) voic.slice(0, 3).forEach(n => I.brass(drive, at(i), n + 12, beat * 0.3, 0.035, 0.2));
    }
  }
  return (to - from) * 4 * beat;
}

export function master(b, drive = 1.2, g = 1) {
  for (const c of b.ch) for (let i = 0; i < c.length; i++) c[i] = Math.tanh(c[i] * drive) * g;
  return b;
}
// A touch of room so the dry synths sit together.
export function room(b, mixAmt = 0.16) {
  const taps = [[0.029, 0.5], [0.037, 0.45], [0.053, 0.4], [0.079, 0.3]];
  b.ch.forEach((c, ci) => {
    const out = new Float32Array(c.length);
    for (const [d, g] of taps) {
      const n = Math.round((d + ci * 0.004) * b.sr), buf = new Float32Array(n); let k = 0, lp = 0;
      const passes = b.wrap ? 2 : 1;
      for (let p = 0; p < passes; p++) for (let i = 0; i < c.length; i++) { const v = buf[k]; lp += 0.35 * (v - lp); buf[k] = c[i] + lp * 0.72; if (p === passes - 1) out[i] += v * g; if (++k === n) k = 0; }
    }
    for (let i = 0; i < c.length; i++) c[i] += out[i] * mixAmt;
  });
  return b;
}

export function renderSong(i, sr = 32000, stems = ['base', 'drive']) {
  const S = SONGS[i], sec = 16 * 4 * 60 / S.bpm, buses = {};
  for (const s of stems) buses[s] = new Bus(sec, sr, 2, true);
  renderBars(S, buses, 0, 0, 16);
  for (const s of stems) {
    const b = room(buses[s]);
    let e = 0; for (const v of b.ch[0]) e += v * v;
    const rms = Math.sqrt(e / b.n) || 1;
    master(b, (s === 'drive' ? 0.075 : 0.14) / rms, 0.9);
  }
  return buses;
}
