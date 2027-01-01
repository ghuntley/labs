// Offline synthesiser for every sound in the game. Renders into Float32Arrays
// so the browser and trailer capture hear exactly the same thing.

const TAU = Math.PI * 2;
export const hz = n => 440 * 2 ** ((n - 69) / 12);
export function noiseGen(seed = 1) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 2147483648 - 1; }; }

export class Bus {
  constructor(sec, sr = 44100, ch = 1, wrap = false) { this.sr = sr; this.n = Math.max(1, Math.ceil(sec * sr)); this.ch = Array.from({ length: ch }, () => new Float32Array(this.n)); this.wrap = wrap; }
  add(at, dur, fn, g = 1, pan = 0) {
    const sr = this.sr, s0 = Math.round(at * sr), len = Math.round(dur * sr), A = this.ch[0], B = this.ch[1];
    const gl = B ? g * Math.SQRT2 * Math.cos((pan + 1) * Math.PI / 4) : g, gr = g * Math.SQRT2 * Math.sin((pan + 1) * Math.PI / 4);
    for (let i = 0; i < len; i++) {
      let j = s0 + i;
      if (j < 0) continue;
      if (j >= this.n) { if (!this.wrap) break; j %= this.n; }
      const v = fn(i / sr, i);
      A[j] += v * gl; if (B) B[j] += v * gr;
    }
    return this;
  }
  mix(src, at = 0, g = 1, pan = 0) {
    const a = src.ch ? src.ch[0] : src, b = src.ch?.[1], s0 = Math.round(at * this.sr), A = this.ch[0], B = this.ch[1];
    const gl = B && !b ? g * Math.min(1, 1 - pan) : g, gr = B && !b ? g * Math.min(1, 1 + pan) : g;
    for (let i = 0; i < a.length; i++) {
      let j = s0 + i; if (j < 0) continue;
      if (j >= this.n) { if (!this.wrap) break; j %= this.n; }
      A[j] += a[i] * gl; if (B) B[j] += (b ? b[i] : a[i]) * gr;
    }
    return this;
  }
}

const W = {
  sine: p => Math.sin(p * TAU),
  tri: p => { p -= Math.floor(p); return 4 * Math.abs(p - 0.5) - 1; },
  saw: p => 2 * (p - Math.floor(p)) - 1,
  sq: p => (p - Math.floor(p) < 0.5 ? 0.8 : -0.8),
  pulse: p => (p - Math.floor(p) < 0.25 ? 0.9 : -0.4),
};

// o: f, f1, w, a (attack), hold, g, curve, lp, lp1, vib, vr, fm, fi, det, pan, sweep
export function tone(b, at, dur, o) {
  const { f = 440, f1 = f, w = 'sine', a = 0.003, hold = 0, g = 0.4, curve = 2, lp = 0, lp1 = lp, vib = 0, vr = 6, fm = 0, fi = 0, fi1 = 0, det = 0, pan = 0, sweep = dur, trem = 0 } = o;
  const fn = W[w], sr = b.sr, ratio = f1 / f, rel = Math.max(1e-3, dur - a - hold);
  let ph = 0, ph2 = 0.37, pm = 0, y = 0, y2 = 0;
  b.add(at, dur, t => {
    let fr = ratio === 1 ? f : f * ratio ** Math.min(1, t / sweep);
    if (vib) fr *= 1 + vib * Math.sin(TAU * vr * t);
    ph += fr / sr;
    let v;
    if (fm) { pm += fr * fm / sr; const I = fi + (fi1 - fi) * Math.min(1, t / (dur * 0.6)); v = Math.sin(TAU * ph + I * Math.sin(TAU * pm)); }
    else v = fn(ph);
    if (det) { ph2 += fr * (1 + det) / sr; v = (v + fn(ph2)) * 0.6; }
    if (lp) { const c = lp === lp1 ? lp : lp * (lp1 / lp) ** (t / dur); const k = 1 - Math.exp(-TAU * c / sr); y += k * (v - y); y2 += k * (y - y2); v = y2; }
    let e = t < a ? t / a : t < a + hold ? 1 : Math.max(0, 1 - (t - a - hold) / rel) ** curve;
    if (trem) e *= 0.75 + 0.25 * Math.sin(TAU * trem * t);
    if (dur - t < 0.004) e *= (dur - t) / 0.004;
    return v * e;
  }, g, pan);
}
// State-variable filtered noise.
export function noise(b, at, dur, o = {}) {
  const { f = 2000, f1 = f, q = 0.8, mode = 'bp', a = 0.002, hold = 0, g = 0.4, curve = 2, pan = 0, seed = 3, am = 0 } = o;
  const r = noiseGen(seed), sr = b.sr, rel = Math.max(1e-3, dur - a - hold);
  let lo = 0, bp = 0;
  const damp = 1 / Math.max(0.7, q), top = Math.min(sr / 6, sr * 0.36 / (1 + damp));
  b.add(at, dur, t => {
    const fc = Math.min(top, f === f1 ? f : f * (f1 / f) ** (t / dur));
    const F = 2 * Math.sin(Math.PI * fc / sr);
    lo += F * bp; const hi = r() - lo - damp * bp; bp += F * hi;
    let e = t < a ? t / a : t < a + hold ? 1 : Math.max(0, 1 - (t - a - hold) / rel) ** curve;
    if (am) e *= 0.6 + 0.4 * Math.sin(TAU * am * t);
    if (dur - t < 0.004) e *= (dur - t) / 0.004;
    return (mode === 'lp' ? lo : mode === 'hp' ? hi : bp) * e;
  }, g, pan);
}

// ---------------------------------------------------------------- instruments
export const I = {
  kick(b, t, g = 1) { tone(b, t, 0.32, { f: 150, f1: 46, sweep: 0.09, g: 0.9 * g, curve: 2.2 }); noise(b, t, 0.012, { f: 3000, g: 0.25 * g }); },
  snare(b, t, g = 1, pan = 0) { noise(b, t, 0.18, { f: 1900, q: 0.7, g: 0.55 * g, pan, seed: 5 }); noise(b, t, 0.12, { f: 5000, mode: 'hp', g: 0.18 * g, pan }); tone(b, t, 0.1, { f: 230, f1: 170, g: 0.35 * g, pan }); },
  clap(b, t, g = 1, pan = 0) { for (let i = 0; i < 3; i++) noise(b, t + i * 0.011, i === 2 ? 0.16 : 0.02, { f: 1300, q: 1.2, g: 0.6 * g, pan, seed: 11 + i }); },
  hat(b, t, g = 1, open = false, pan = 0.2) { noise(b, t, open ? 0.22 : 0.045, { f: 7000, mode: 'hp', g: 0.22 * g, pan, seed: 9 }); },
  rim(b, t, g = 1, pan = -0.2) { tone(b, t, 0.04, { f: 820, w: 'tri', g: 0.35 * g, pan }); noise(b, t, 0.02, { f: 2500, g: 0.3 * g, pan }); },
  shaker(b, t, g = 1) { noise(b, t, 0.06, { f: 6000, a: 0.02, g: 0.16 * g, pan: -0.3, seed: 21 }); },
  crash(b, t, g = 1, dur = 1.6) { noise(b, t, dur, { f: 5500, f1: 3500, mode: 'hp', g: 0.22 * g, curve: 3, pan: -0.3, seed: 4 }); noise(b, t, dur, { f: 4200, q: 0.6, g: 0.2 * g, curve: 3, pan: 0.3, seed: 8 }); },
  tom(b, t, f = 120, g = 1, pan = 0) { tone(b, t, 0.3, { f: f * 1.5, f1: f, sweep: 0.08, g: 0.6 * g, pan }); },
  bass(b, t, n, dur, g = 1) { const f = hz(n); tone(b, t, dur, { f, w: 'saw', lp: 1400, lp1: 180, g: 0.5 * g, hold: dur * 0.4, curve: 1.5 }); tone(b, t, dur, { f, g: 0.42 * g, hold: dur * 0.5, curve: 1.2 }); },
  upright(b, t, n, dur, g = 1) { const f = hz(n); tone(b, t, dur, { f: f * 1.01, f1: f, sweep: 0.03, fm: 1, fi: 1.6, fi1: 0.1, g: 0.6 * g, curve: 1.6 }); tone(b, t, 0.03, { f: f * 3, g: 0.08 * g }); },
  keys(b, t, n, dur, g = 1, pan = 0) { const f = hz(n); tone(b, t, dur, { f, fm: 1, fi: 1.8, fi1: 0.2, g: 0.16 * g, curve: 1.8, pan, trem: 5 }); tone(b, t, Math.min(dur, 0.25), { f, fm: 7, fi: 0.6, g: 0.03 * g, pan }); },
  vibes(b, t, n, dur, g = 1, pan = 0) { const f = hz(n); tone(b, t, dur, { f, fm: 4, fi: 1.2, fi1: 0, g: 0.2 * g, curve: 2.5, pan, trem: 6 }); },
  marimba(b, t, n, dur = 0.3, g = 1, pan = 0) { const f = hz(n); tone(b, t, dur, { f, fm: 4, fi: 2, fi1: 0, g: 0.3 * g, curve: 3, pan }); },
  pluck(b, t, n, dur, g = 1, pan = 0) { tone(b, t, dur, { f: hz(n), w: 'saw', lp: 3500, lp1: 300, g: 0.2 * g, curve: 2.5, pan, det: 0.006 }); },
  clav(b, t, n, dur, g = 1, pan = 0) { tone(b, t, dur, { f: hz(n), w: 'pulse', lp: 4000, lp1: 700, g: 0.13 * g, curve: 2, pan }); },
  brass(b, t, n, dur, g = 1, pan = 0) { const f = hz(n); tone(b, t, dur, { f: f * 0.985, f1: f, sweep: 0.05, w: 'saw', det: 0.008, lp: 900, lp1: 2600, a: 0.025, hold: dur * 0.55, curve: 1.5, g: 0.13 * g, pan, vib: 0.004 }); },
  lead(b, t, n, dur, g = 1, pan = 0) { tone(b, t, dur, { f: hz(n), w: 'sq', lp: 3200, lp1: 1400, a: 0.01, hold: dur * 0.6, g: 0.1 * g, pan, vib: 0.006, vr: 5.5, curve: 1.2 }); },
  whistle(b, t, n, dur, g = 1, pan = 0) { const f = hz(n); tone(b, t, dur, { f: f * 0.97, f1: f, sweep: 0.05, a: 0.03, hold: dur * 0.6, g: 0.16 * g, pan, vib: 0.008, vr: 6, curve: 1 }); },
  pad(b, t, n, dur, g = 1, pan = 0) { tone(b, t, dur, { f: hz(n), w: 'saw', det: 0.01, lp: 1100, a: dur * 0.3, hold: dur * 0.3, g: 0.07 * g, pan, curve: 1 }); },
  bell(b, t, n, dur = 0.8, g = 1, pan = 0) { tone(b, t, dur, { f: hz(n), fm: 3.5, fi: 2.2, fi1: 0, g: 0.18 * g, curve: 3, pan }); },
};

// A small stereo room.
export function reverb(b, wet = 0.18, size = 1) {
  const sr = b.sr;
  b.ch.forEach((x, ci) => {
    const out = new Float32Array(x.length);
    for (const d of [0.0297, 0.0371, 0.0411, 0.0437]) {
      const n = Math.round((d * size + ci * 0.0013) * sr), buf = new Float32Array(n); let lp = 0;
      const passes = b.wrap ? 2 : 1;
      for (let p = 0; p < passes; p++) for (let i = 0, j = (p * x.length) % n; i < x.length; i++, j = (j + 1) % n) {
        const v = buf[j]; lp += 0.35 * (v - lp); buf[j] = x[i] + lp * 0.8; if (p === passes - 1) out[i] += v;
      }
    }
    for (const d of [0.005, 0.0017]) {
      const n = Math.round(d * sr), buf = new Float32Array(n);
      for (let i = 0, j = 0; i < x.length; i++, j = (j + 1) % n) { const v = buf[j], inp = out[i]; buf[j] = inp + v * 0.5; out[i] = v - inp * 0.5; }
    }
    for (let i = 0; i < x.length; i++) x[i] += out[i] * wet * 0.5;
  });
  return b;
}
export function limit(b, drive = 1) { for (const x of b.ch) for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * drive); return b; }

// ---------------------------------------------------------------- effects
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
function crowdNoise(b, at, dur, g, seed = 1, cheer = true) {
  const r = noiseGen(seed);
  for (let i = 0; i < 6; i++) noise(b, at + i * 0.02, dur, { f: 500 + i * 260 + r() * 80, f1: cheer ? 700 + i * 300 : 400 + i * 200, q: 1.4, a: dur * 0.18, hold: dur * 0.25, g: g * 0.5, seed: seed * 10 + i, curve: 1.5, am: 5 + i * 1.7 });
  if (cheer) for (let i = 0; i < Math.floor(dur * 40); i++) { const t = at + Math.abs(r()) * dur * 0.85; noise(b, t, 0.025, { f: 1200 + Math.abs(r()) * 1800, q: 1.5, g: g * 0.5 * (1 - (t - at) / dur), seed: i + seed }); }
}
function boing(b, t, f, g = 0.4, dur = 0.35) {
  let ph = 0; const sr = b.sr;
  b.add(t, dur, x => { const k = x / dur; ph += f * (1 + k * 0.8) * (1 + 0.18 * Math.sin(TAU * 22 * x) * (1 - k)) / sr; return W.tri(ph) * (1 - k) ** 1.5 * Math.min(1, x / 0.004); }, g);
}
function babble(b, seed, base, n = 5, robot = true) {
  const r = noiseGen(seed); let t = 0;
  for (let i = 0; i < n; i++) {
    const f = base * 2 ** (Math.round(r() * 5) / 12), d = 0.05 + Math.abs(r()) * 0.04;
    if (robot) { tone(b, t, d, { f, f1: f * (1 + r() * 0.25), w: 'sq', lp: 1800 + Math.abs(r()) * 1500, g: 0.16, a: 0.006, hold: d * 0.4 }); tone(b, t, d, { f: f * 2, fm: 1.5, fi: 1.5, g: 0.06 }); }
    else tone(b, t, d, { f, f1: f * (1 + r() * 0.15), fm: 1, fi: 3, fi1: 1.5, g: 0.2, a: 0.01, hold: d * 0.3 });
    t += d + 0.012;
  }
}

export const SFX = {
  click: [0.08, b => { tone(b, 0, 0.06, { f: 900, f1: 1300, w: 'tri', g: 0.35 }); }],
  back: [0.1, b => tone(b, 0, 0.08, { f: 800, f1: 500, w: 'tri', g: 0.3 })],
  hover: [0.05, b => tone(b, 0, 0.04, { f: 1500, g: 0.12 })],
  nope: [0.14, b => { tone(b, 0, 0.1, { f: 180, f1: 140, w: 'tri', g: 0.3 }); }],
  talk: [0.6, (b, v) => babble(b, v + 1, 300 + (v % 3) * 30, 6)],
  host: [0.4, (b, v) => babble(b, v + 20, 190, 4, false)],
  // one swing per counter
  swing: [0.3, (b, v) => {
    noise(b, 0, 0.16, { f: 600, f1: 3500, q: 1.5, a: 0.03, g: 0.5, seed: v + 2 });
    if (v === 0) { tone(b, 0, 0.12, { f: 160, f1: 90, w: 'sq', lp: 900, g: 0.25 }); }
    if (v === 1) tone(b, 0, 0.16, { f: 500, f1: 1400, w: 'tri', g: 0.25 });
    if (v === 2) { noise(b, 0, 0.03, { f: 3000, g: 0.7 }); noise(b, 0.06, 0.05, { f: 2000, g: 0.6, seed: 4 }); tone(b, 0.02, 0.2, { f: 2500, f1: 5000, g: 0.06 }); }
    if (v === 3) [76, 79, 84].forEach((n, i) => I.bell(b, i * 0.04, n, 0.2, 0.8));
  }],
  hit: [0.5, (b, v) => {
    tone(b, 0, 0.22, { f: 190 + v * 12, f1: 50, sweep: 0.12, g: 0.9 });
    noise(b, 0, 0.12, { f: 1500 + v * 300, q: 0.8, g: 0.8, seed: v + 1 });
    tone(b, 0, 0.18, { f: 420 + v * 40, fm: 1.41, fi: 4, g: 0.22, curve: 3 });
    boing(b, 0.03, 260 + v * 30, 0.16, 0.25);
  }],
  gotcha: [1.0, (b, v) => {
    tone(b, 0, 0.4, { f: 220, f1: 40, sweep: 0.18, g: 1 });
    noise(b, 0, 0.3, { f: 2500, f1: 500, q: 0.7, g: 0.8, seed: 7 + v });
    [72, 76, 79, 84].forEach((n, i) => { I.brass(b, 0.02 + i * 0.035, n, i === 3 ? 0.5 : 0.12, 1.5); });
    I.bell(b, 0.12, 96, 0.7, 0.9); I.bell(b, 0.18, 91, 0.6, 0.6);
  }],
  note: [0.5, (b, v) => { const n = 72 + PENTA[Math.min(v, PENTA.length - 1)]; I.marimba(b, 0, n, 0.35, 1); I.bell(b, 0, n + 12, 0.4, 0.5); }],
  ouch: [0.4, (b, v) => { tone(b, 0, 0.28, { f: 700 + v * 90, f1: 180, w: 'sq', lp: 2200, g: 0.16, vib: 0.08, vr: 30 }); tone(b, 0, 0.2, { f: 1200, f1: 500, fm: 2.01, fi: 3, g: 0.1 }); }],
  miss: [0.6, b => { tone(b, 0, 0.42, { f: 110, w: 'saw', lp: 1200, g: 0.4, hold: 0.28, curve: 1 }); tone(b, 0, 0.42, { f: 116.5, w: 'sq', lp: 1000, g: 0.3, hold: 0.28, curve: 1 }); tone(b, 0, 0.15, { f: 140, f1: 60, g: 0.6 }); }],
  smug: [0.5, (b, v) => { [0, 4, 7].forEach((s, i) => tone(b, i * 0.08, 0.09, { f: hz(67 + s + v), w: 'sq', lp: 2000, g: 0.13 })); tone(b, 0.24, 0.2, { f: hz(79 + v), f1: hz(84 + v), w: 'sq', lp: 2000, g: 0.12 }); }],
  dodge: [0.5, b => { tone(b, 0, 0.35, { f: 1200, f1: 300, g: 0.25, a: 0.02, vib: 0.02, vr: 12 }); noise(b, 0, 0.3, { f: 3000, f1: 500, g: 0.3, a: 0.08 }); }],
  glint: [0.35, b => { I.bell(b, 0, 93, 0.3, 0.55); I.bell(b, 0.04, 100, 0.3, 0.4); }],
  wobble: [0.6, b => tone(b, 0, 0.55, { f: 300, f1: 420, w: 'tri', vib: 0.12, vr: 14, g: 0.22, a: 0.05, hold: 0.3 })],
  swerve: [0.4, b => { noise(b, 0, 0.25, { f: 400, f1: 4000, q: 2, g: 0.7, a: 0.05 }); tone(b, 0, 0.12, { f: 300, f1: 900, w: 'sq', lp: 2500, g: 0.15 }); tone(b, 0.12, 0.15, { f: 900, f1: 600, w: 'sq', lp: 2500, g: 0.15 }); }],
  whisper: [0.9, b => { for (let i = 0; i < 5; i++) noise(b, i * 0.15, 0.13, { f: 3500 + (i % 2) * 1500, q: 2, a: 0.04, g: 0.35, seed: i + 30 }); I.upright(b, 0, 40, 0.4, 0.6); I.upright(b, 0.4, 41, 0.4, 0.6); }],
  blurt: [0.9, b => { tone(b, 0, 0.25, { f: 200, f1: 900, w: 'sq', lp: 2500, g: 0.2 }); boing(b, 0.2, 200, 0.4, 0.5); [84, 88, 91].forEach((n, i) => I.bell(b, 0.25 + i * 0.06, n, 0.5, 0.8)); }],
  chain: [0.6, b => { for (let i = 0; i < 6; i++) tone(b, i * 0.06, 0.07, { f: hz(60 + i * 3), w: 'sq', lp: 2400, g: 0.14 }); noise(b, 0, 0.5, { f: 500, f1: 2000, a: 0.3, g: 0.3 }); }],
  link: [0.3, (b, v) => { tone(b, 0, 0.12, { f: 200, f1: 70, g: 0.7 }); noise(b, 0, 0.06, { f: 2500, g: 0.5 }); I.marimba(b, 0, 72 + [0, 4, 7, 12][v % 4], 0.25, 1.2); }],
  decoy: [0.6, b => { for (let i = 0; i < 3; i++) { tone(b, i * 0.09, 0.12, { f: 300 + i * 150, f1: 700 + i * 200, g: 0.35 }); } I.bell(b, 0.3, 88, 0.3, 0.6); }],
  spawn: [0.4, b => { tone(b, 0, 0.12, { f: 600, f1: 1200, g: 0.25 }); I.bell(b, 0.08, 88, 0.3, 0.6); }],
  popup: [0.4, b => { tone(b, 0, 0.12, { f: hz(81), w: 'tri', g: 0.3, hold: 0.06 }); tone(b, 0.11, 0.22, { f: hz(76), w: 'tri', g: 0.3, hold: 0.08 }); }],
  grab: [0.6, b => { [79, 83, 86, 91].forEach((n, i) => I.marimba(b, i * 0.045, n, 0.3, 1)); I.bell(b, 0.18, 98, 0.4, 0.6); }],
  swat: [0.3, b => { noise(b, 0, 0.08, { f: 1800, q: 0.6, g: 1.2 }); tone(b, 0, 0.1, { f: 300, f1: 100, g: 0.6 }); noise(b, 0.05, 0.2, { f: 4000, f1: 1500, g: 0.3, am: 40 }); }],
  streak: [1.2, b => { crowdNoise(b, 0, 1.1, 0.35, 3); [72, 76, 79].forEach((n, i) => I.brass(b, i * 0.07, n + 5, 0.3, 1.2)); }],
  ready: [0.7, b => { for (let i = 0; i < 5; i++) I.bell(b, i * 0.06, 72 + PENTA[i * 2], 0.4, 0.8); }],
  grill: [1.6, b => { noise(b, 0, 1.4, { f: 200, f1: 2500, mode: 'lp', a: 0.15, hold: 0.3, g: 0.9 }); tone(b, 0, 0.8, { f: 80, f1: 40, g: 0.9 }); [48, 55, 60, 64, 67].forEach(n => I.brass(b, 0.1, n + 12, 0.7, 1.3)); I.crash(b, 0.1, 1.2, 1.3); }],
  warn: [0.5, b => { for (let i = 0; i < 3; i++) tone(b, i * 0.14, 0.1, { f: 880, w: 'sq', lp: 2500, g: 0.12 }); }],
  tick: [0.08, b => I.rim(b, 0, 1.2, 0)],
  bleep: [0.4, b => tone(b, 0, 0.36, { f: 1000, g: 0.22, hold: 0.33, a: 0.005, curve: 1 })],
  onair: [1.2, b => { I.bell(b, 0, 84, 0.8, 1); I.bell(b, 0.12, 91, 1, 1); [60, 64, 67, 72].forEach(n => I.brass(b, 0.12, n, 0.5, 1)); }],
  crack: [1.2, b => { tone(b, 0, 0.8, { f: 160, f1: 30, g: 1 }); noise(b, 0, 0.6, { f: 5000, f1: 800, g: 0.7 }); for (let i = 0; i < 8; i++) tone(b, 0.05 + i * 0.05, 0.2, { f: 2000 + ((i * 733) % 2500), g: 0.1 }); }],
  pin: [0.5, b => { tone(b, 0, 0.3, { f: 180, f1: 45, g: 1 }); noise(b, 0, 0.05, { f: 3000, g: 0.9 }); tone(b, 0, 0.4, { f: 1250, fm: 2.76, fi: 3, g: 0.2 }); }],
  win: [2.6, b => {
    [[0, 67, 0.12], [0.13, 72, 0.12], [0.26, 76, 0.12], [0.39, 79, 0.3], [0.72, 76, 0.12], [0.86, 79, 1.1]].forEach(([t, n, d]) => { I.brass(b, t, n, d + 0.05, 1.8); I.brass(b, t, n - 12, d + 0.05, 1.2); });
    [48, 64, 67, 72].forEach(n => I.brass(b, 0.86, n, 1.2, 1)); I.kick(b, 0.86); I.crash(b, 0.86, 1.2); crowdNoise(b, 0.2, 2.3, 0.4, 8);
  }],
  lose: [2.2, b => { [[0, 58], [0.4, 57], [0.8, 56]].forEach(([t, n]) => I.brass(b, t, n, 0.38, 2.4)); tone(b, 1.2, 0.95, { f: hz(55), f1: hz(54), w: 'saw', lp: 1200, lp1: 400, vib: 0.02, vr: 6, a: 0.03, hold: 0.5, g: 0.3 }); crowdNoise(b, 0, 1.4, 0.2, 5, false); }],
  perk: [0.8, b => { [72, 76, 79, 84, 88].forEach((n, i) => I.vibes(b, i * 0.05, n, 0.5, 1.3)); noise(b, 0, 0.4, { f: 2000, f1: 8000, g: 0.15, a: 0.2 }); }],
  tally: [0.05, b => tone(b, 0, 0.04, { f: 1800, w: 'tri', g: 0.15 })],
  phase: [1.4, b => { tone(b, 0, 1.2, { f: 100, f1: 800, w: 'saw', lp: 600, lp1: 4000, g: 0.25, a: 0.3, hold: 0.6 }); for (let i = 0; i < 4; i++) tone(b, i * 0.3, 0.25, { f: 660, f1: 880, w: 'sq', lp: 2000, g: 0.1, hold: 0.15 }); }],
  follow: [0.7, b => { I.marimba(b, 0, 79, 0.3, 1.2); I.marimba(b, 0.09, 86, 0.4, 1.2); I.bell(b, 0.09, 98, 0.5, 0.6); noise(b, 0, 0.05, { f: 2000, g: 0.6 }); }],
  tape: [0.6, b => { [0, 0.18].forEach(t => { tone(b, t, 0.16, { f: 233, w: 'sq', lp: 1500, g: 0.2, hold: 0.1 }); tone(b, t, 0.16, { f: 247, w: 'sq', lp: 1500, g: 0.2, hold: 0.1 }); }); }],
  snip: [0.4, b => { [0, 0.08].forEach(t => noise(b, t, 0.04, { f: 6000, q: 2, g: 0.9 })); I.bell(b, 0.12, 91, 0.28, 0.8); }],
  mate: [0.15, (b, v) => tone(b, 0, 0.1, { f: 500 + v * 80, f1: 900 + v * 80, w: 'tri', g: 0.18 })],
  paper: [0.8, b => { noise(b, 0, 0.6, { f: 400, f1: 3000, q: 1, a: 0.4, g: 0.5, am: 18 }); tone(b, 0.55, 0.2, { f: 150, f1: 60, g: 0.7 }); }],
  shield: [0.4, b => { tone(b, 0, 0.35, { f: 600, fm: 2.4, fi: 2, g: 0.3 }); }],
};
const LEVEL = { hover: 0.03, click: 0.07, back: 0.06, nope: 0.05, talk: 0.06, host: 0.05, tally: 0.04, tick: 0.06, mate: 0.035, glint: 0.05, bleep: 0.07,
  hit: 0.15, gotcha: 0.17, miss: 0.12, link: 0.11, swat: 0.12, whisper: 0.07, wobble: 0.06, grill: 0.16, crack: 0.16, pin: 0.17, win: 0.15, lose: 0.12, ouch: 0.06, smug: 0.06, swing: 0.08, note: 0.07, streak: 0.09 };
export const VARIANTS = { talk: 4, host: 3, swing: 4, hit: 3, ouch: 3, note: 11, link: 4, smug: 2, mate: 4 };

export function renderSfx(name, v = 0, sr = 32000) {
  const [dur, fn] = SFX[name];
  const b = new Bus(dur, sr);
  fn(b, v);
  const x = b.ch[0];
  // Level every effect by loudness, then by its place in the mix.
  let peak = 0, sum = 0; for (let i = 0; i < x.length; i++) { peak = Math.max(peak, Math.abs(x[i])); sum += x[i] * x[i]; }
  const rms = Math.sqrt(sum / x.length) || 1;
  const g = Math.min(0.97 / (peak || 1), (LEVEL[name] ?? 0.1) / rms);
  const fade = Math.min(x.length, Math.round(sr * 0.01));
  for (let i = 0; i < x.length; i++) x[i] *= g;
  for (let i = 0; i < fade; i++) x[x.length - 1 - i] *= i / fade;
  return x;
}

// ---------------------------------------------------------------- music
export const BPM = 116;
// Each tune: 8 bars. chords as [root midi, quality].
const Q = { M: [0, 4, 7, 11], m: [0, 3, 7, 10], D: [0, 4, 7, 10], s: [0, 5, 7, 10], 6: [0, 4, 7, 9] };
export const SONGS = [
  { // breakfast bounce, F major
    key: 65, style: 'bounce', comp: 'keys', lead: 'whistle',
    prog: [[41, '6'], [38, 'm'], [43, 'm'], [36, 'D'], [41, '6'], [45, 'm'], [46, 'M'], [36, 'D']],
    mel: ['0:4 2:7 3:9 6:7 8:4 10:2 12:0', '0:2 3:4 4:9 8:7 12:4', '0:2 2:5 3:9 6:12 8:10 10:9 12:5', '0:7 6:4 8:2 10:4 12:7 14:10', '0:9 2:12 3:16 6:12 8:9 10:7 12:9', '0:7 3:11 4:12 8:11 12:7', '0:5 2:9 4:12 6:14 8:12 12:9', '0:7 4:10 6:7 8:4 12:2'],
  },
  { // midnight swing, D minor
    key: 62, style: 'swing', comp: 'keys', lead: 'vibes',
    prog: [[38, 'm'], [43, 'D'], [38, 'm'], [45, 'D'], [46, 'M'], [45, 'D'], [38, 'm'], [45, 'D']],
    mel: ['0:12 3:10 4:7 8:3 10:5 12:7', '2:9 4:5 8:2 12:5', '0:3 3:7 4:10 6:12 8:15 12:14', '0:13 6:11 8:7 12:4', '0:8 3:12 4:15 8:12 12:8', '0:7 4:11 6:13 8:11 12:7', '0:5 2:3 4:0 8:3 10:7', '0:4 8:7 10:6 12:7'],
  },
  { // bureaucratic march, C minor
    key: 60, style: 'march', comp: 'clav', lead: 'marimba',
    prog: [[36, 'm'], [36, 'm'], [44, 'M'], [43, 'D'], [36, 'm'], [41, 'm'], [44, '6'], [43, 'D']],
    mel: ['0:0 2:0 4:7 6:7 8:3 12:0', '0:2 2:3 4:5 8:7 10:5 12:3', '0:8 4:7 6:8 8:12 12:8', '0:7 4:11 8:14 10:11 12:7', '0:12 2:12 4:10 6:7 8:10 12:12', '0:8 2:8 4:5 8:8 12:5', '0:3 2:5 4:8 6:7 8:5 12:3', '0:2 4:-1 8:2 10:5 12:7'],
  },
  { // podcast electro, A minor
    key: 69, style: 'electro', comp: 'pluck', lead: 'lead',
    prog: [[45, 'm'], [41, 'M'], [36, '6'], [43, '6'], [45, 'm'], [41, 'M'], [38, 'm'], [40, 'D']],
    mel: ['0:0 3:3 6:7 8:10 11:7 14:3', '0:3 3:0 6:8 8:7 12:3', '0:7 3:10 6:7 8:3 11:5 14:7', '0:5 3:2 6:5 8:10 12:14', '0:12 3:10 6:7 8:12 11:15 14:12', '0:8 3:7 6:3 8:7 12:8', '0:5 3:8 6:12 8:10 10:8 12:5', '0:7 4:11 6:7 8:4 12:-1'],
  },
  { // keynote epic, E minor into G
    key: 64, style: 'epic', comp: 'brass', lead: 'brass',
    prog: [[40, 'm'], [36, 'M'], [43, '6'], [38, 'D'], [40, 'm'], [36, '6'], [45, 'm'], [47, 'D']],
    mel: ['0:7 6:12 8:10 12:7', '0:8 6:7 8:3 12:5', '0:7 4:10 6:15 8:14 12:10', '0:10 6:9 8:5 12:2', '0:12 3:12 6:14 8:15 12:19', '0:15 6:12 8:8 12:12', '0:17 4:15 6:12 8:8 12:12', '0:11 4:14 8:11 10:7 12:11'],
  },
  { // menu lounge
    key: 63, style: 'swing', comp: 'keys', lead: 'vibes',
    prog: [[39, 'M'], [36, 'm'], [41, 'm'], [46, 'D'], [43, 'm'], [36, 'D'], [41, 'm'], [46, 'D']],
    mel: ['2:7 4:11 6:12 8:11 12:7', '0:9 6:7 8:4', '2:5 4:9 6:12 8:14 12:12', '0:11 4:9 8:7', '2:11 4:14 8:11 10:7', '0:9 3:13 6:16 8:13', '0:12 4:9 6:5 8:9', '0:7 6:5 8:2 12:4'],
  },
];

const parse = s => s.split(' ').map(p => p.split(':').map(Number));
function voicing(root, q, around = 60) {
  return Q[q].map(i => { let n = root + i; while (n < around - 5) n += 12; while (n > around + 6) n -= 12; return n; }).sort((a, b) => a - b);
}

// Render one bar of a layer. Shared with the trailer score.
export function bar(b, song, i, t0, layer, o = {}) {
  const S = typeof song === 'number' ? SONGS[song] : song;
  const st = 60 / (o.bpm ?? BPM) / 4, g = o.g ?? 1;
  const sw = S.style === 'swing' ? 0.55 : S.style === 'bounce' ? 0.18 : 0;
  const at = s => t0 + (s + (S.style === 'swing' ? (s % 4 === 2 ? sw * 1.2 : s % 2 ? 0.3 : 0) : s % 2 ? sw : 0)) * st;
  const [root, q] = S.prog[i % 8], next = S.prog[(i + 1) % 8][0];
  const ch = voicing(root, q, 62), R = root < 36 ? root + 12 : root;
  const sty = S.style;
  if (layer === 'base' || layer === 'all') {
    // drums, light
    if (sty === 'swing') {
      for (const s of [0, 4, 6, 8, 12, 14]) I.hat(b, at(s), (s % 4 ? 0.6 : 1) * g);
      I.rim(b, at(4), 0.5 * g); I.rim(b, at(12), 0.6 * g); I.kick(b, at(0), 0.45 * g); I.kick(b, at(10), 0.3 * g);
      const walk = [R, R + Q[q][1], R + 7, next + (next > R ? -1 : 1) + (next < 36 ? 12 : 0)];
      walk.forEach((n, k) => I.upright(b, at(k * 4), n, st * 4, 0.9 * g));
      for (const s of i % 2 ? [0, 6] : [6, 12]) ch.forEach((n, k) => I.keys(b, at(s) + k * 0.008, n, st * 5, 0.8 * g, -0.25 + k * 0.15));
    } else {
      const kicks = sty === 'electro' ? [0, 4, 8, 12] : sty === 'march' ? [0, 8] : sty === 'epic' ? [0, 6, 8] : [0, 7, 8];
      for (const s of kicks) I.kick(b, at(s), 0.8 * g);
      for (let s = 0; s < 16; s += 2) (sty === 'bounce' ? I.shaker(b, at(s), 1.4 * g) : I.hat(b, at(s), (s % 4 ? 1 : 0.6) * g, sty === 'electro' && s % 4 === 2));
      if (sty === 'march') { I.rim(b, at(4), g); I.rim(b, at(12), g); I.snare(b, at(14), 0.3 * g); I.snare(b, at(15), 0.4 * g); }
      else { I.clap(b, at(4), 0.7 * g); I.clap(b, at(12), 0.7 * g); }
      const pat = sty === 'electro' ? [[0, 0, 2], [2, 12, 2], [4, 0, 2], [6, 12, 2], [8, 0, 2], [10, 12, 2], [12, 0, 2], [14, 12, 2]]
        : sty === 'march' ? [[0, 0, 2], [4, 7, 2], [8, 0, 2], [12, 7, 2]]
        : sty === 'epic' ? [[0, 0, 3], [3, 0, 3], [6, 0, 2], [8, 0, 3], [11, 7, 3], [14, 12, 2]]
        : [[0, 0, 3], [3, 0, 1], [6, 12, 2], [8, 7, 2], [10, 0, 2], [14, Q[q][1] + 12, 2]];
      for (const [s, d, l] of pat) (sty === 'march' ? I.upright : I.bass)(b, at(s), R + d, st * l * 0.95, (sty === 'march' ? 1.1 : 0.75) * g);
      const hits = sty === 'electro' ? [0, 3, 6, 10, 12] : sty === 'march' ? [2, 6, 10, 14] : sty === 'epic' ? [0, 6] : [2, 6, 10, 13];
      for (const s of hits) ch.forEach((n, k) => {
        const pan = -0.35 + k * 0.22;
        if (S.comp === 'brass') { I.brass(b, at(s), n, st * (s ? 8 : 5), 0.6 * g, pan); }
        else I[S.comp](b, at(s), n, st * (sty === 'march' ? 1.5 : 3), 0.85 * g, pan);
      });
      if (sty === 'epic' || sty === 'electro') ch.forEach((n, k) => I.pad(b, t0, n, st * 17, 0.9 * g, k % 2 ? 0.5 : -0.5));
    }
  }
  if (layer === 'drive' || layer === 'all') {
    const mel = parse(S.mel[i % 8]);
    mel.forEach(([s, d], k) => {
      const len = Math.min(6, (mel[k + 1]?.[0] ?? 16) - s) * st;
      const n = S.key + d + (S.lead === 'whistle' ? 12 : 0);
      if (S.lead === 'vibes') I.vibes(b, at(s), n + 12, Math.max(len, 0.5), 0.9 * g, 0.15);
      else if (S.lead === 'marimba') { I.marimba(b, at(s), n + 12, 0.35, 1.1 * g, 0.15); I.pluck(b, at(s), n, 0.2, 0.5 * g, -0.1); }
      else if (S.lead === 'brass') I.brass(b, at(s), n + 12, len, 1.3 * g, 0.1);
      else I[S.lead](b, at(s), n, len * 0.95, (S.lead === 'whistle' ? 0.75 : 1) * g, 0.15);
    });
    if (sty !== 'march') { I.snare(b, at(4), 0.55 * g); I.snare(b, at(12), 0.6 * g); }
    else for (const s of [3, 4, 7, 11, 12]) I.snare(b, at(s), (s % 4 ? 0.25 : 0.6) * g);
    if (sty === 'bounce' || sty === 'electro') for (let s = 1; s < 16; s += 2) I.hat(b, at(s), 0.5 * g);
  }
  if (layer === 'hype' || layer === 'all+') {
    for (let s = 0; s < 16; s++) { const n = ch[[0, 2, 1, 3, 2, 0, 3, 1][s % 8]] + 12; I.pluck(b, at(s), n, st * 1.5, 0.55 * g, s % 2 ? 0.5 : -0.5); }
    for (const s of [0, 3, 6]) ch.forEach(n => I.brass(b, at(s), n + 12, st * 2, 0.4 * g));
    for (let s = 2; s < 16; s += 4) I.hat(b, at(s), 1.1 * g, true, -0.2);
    if (i % 2) [12, 13, 14, 15].forEach((s, k) => I.tom(b, at(s), 180 - k * 30, 0.6 * g, -0.4 + k * 0.25));
    if (i % 4 === 0) I.crash(b, t0, 0.8 * g);
  }
}

export function renderSong(i, sr = 32000, only = ['base', 'drive', 'hype']) {
  const len = 8 * 16 * 60 / BPM / 4, out = {};
  for (const layer of only) {
    const b = new Bus(len, sr, 2, true);
    for (let k = 0; k < 8; k++) bar(b, i, k, k * len / 8, layer);
    reverb(b, 0.22);
    let sum = 0; for (const v of b.ch[0]) sum += v * v;
    limit(b, ({ base: 0.13, drive: 0.085, hype: 0.075 })[layer] / (Math.sqrt(sum / b.n) || 1));
    out[layer] = b.ch;
  }
  return out;
}
