// Sample-level synthesis. No Web Audio here, so the same code runs in a
// worker, in tests and for offline rendering.
import { rng, TAU } from './util.js';

export const RATE = 32000;
export const mtof = m => 440 * 2 ** ((m - 69) / 12);
const buf = sec => new Float32Array(Math.ceil(sec * RATE));

class SVF {
  constructor() { this.l = 0; this.b = 0; }
  run(x, f, q = 0.7) {
    const F = 2 * Math.sin(Math.PI * Math.min(f, RATE / 6) / RATE);
    this.l += F * this.b; const h = x - this.l - this.b / q; this.b += F * h; this.h = h;
    return this;
  }
}

// Adds a voice into `out` at time t0.
export function tone(out, t0, { f = 440, f1 = f, dur = 0.2, vol = 0.5, type = 'sine', a = 0.004, curve = 4, hold = 0, vib = 0, vibF = 6, detune = 0, glide = 1, lp = 0, fm = 0, fmR = 2, fmD = 6 }) {
  const i0 = Math.floor(t0 * RATE), n = Math.floor(dur * RATE);
  let ph = 0, ph2 = 0.3, l = 0;
  const k = lp ? 1 - Math.exp((-TAU * lp) / RATE) : 1;
  for (let i = 0; i < n; i++) {
    const j = i0 + i; if (j >= out.length) break;
    const t = i / RATE, u = i / n;
    let fr = f === f1 ? f : f * (f1 / f) ** Math.min(1, u / glide);
    if (vib) fr *= 1 + vib * Math.sin(TAU * vibF * t);
    ph += fr / RATE; ph -= Math.floor(ph);
    let s;
    switch (type) {
      case 'tri': s = 4 * Math.abs(ph - 0.5) - 1; break;
      case 'saw': s = 2 * ph - 1; if (detune) { ph2 += (fr * (1 + detune)) / RATE; ph2 -= Math.floor(ph2); s = (s + 2 * ph2 - 1) * 0.6; } break;
      case 'sq': s = ph < 0.5 ? 0.7 : -0.7; break;
      case 'pulse': s = ph < 0.25 ? 0.8 : -0.4; break;
      default: s = fm ? Math.sin(TAU * ph + fm * Math.exp(-t * fmD) * Math.sin(TAU * ph * fmR)) : Math.sin(TAU * ph);
    }
    if (lp) { l += (s - l) * k; s = l; }
    const env = (t < a ? t / a : 1) * (u < hold ? 1 : Math.exp(-curve * ((u - hold) / (1 - hold)))) * Math.min(1, (n - i) / 64);
    if (j >= 0) out[j] += s * env * vol;
  }
  return out;
}
export function noise(out, t0, { dur = 0.2, vol = 0.5, f = 2000, f1 = f, q = 0.8, mode = 'b', a = 0.002, curve = 5, hold = 0, seed = 1, shape }) {
  const r = rng(seed), F = new SVF(), i0 = Math.floor(t0 * RATE), n = Math.floor(dur * RATE);
  for (let i = 0; i < n; i++) {
    const j = i0 + i; if (j >= out.length) break;
    const t = i / RATE, u = i / n;
    F.run(r() * 2 - 1, f === f1 ? f : f * (f1 / f) ** u, q);
    const env = shape ? shape(u) : (t < a ? t / a : 1) * (u < hold ? 1 : Math.exp(-curve * ((u - hold) / (1 - hold))));
    if (j >= 0) out[j] += F[mode] * env * vol * Math.min(1, (n - i) / 64);
  }
  return out;
}

// Instruments -----------------------------------------------------------
export const I = {
  marimba(o, t, m, v = 0.4, d = 0.5) { const f = mtof(m); tone(o, t, { f, dur: d, vol: v, curve: 6, a: 0.002 }); tone(o, t, { f: f * 4, dur: d * 0.25, vol: v * 0.25, curve: 8, a: 0.001 }); tone(o, t, { f: f * 10, dur: 0.03, vol: v * 0.06 }); },
  vibe(o, t, m, v = 0.3, d = 1.2) { const f = mtof(m); tone(o, t, { f, dur: d, vol: v, curve: 4.5, a: 0.003, fm: 0.6, fmR: 4, fmD: 14 }); tone(o, t, { f: f * 2, dur: d * 0.5, vol: v * 0.12 }); },
  bell(o, t, m, v = 0.25, d = 1) { tone(o, t, { f: mtof(m), dur: d, vol: v, curve: 5, a: 0.002, fm: 2.2, fmR: 3.5, fmD: 7 }); },
  pluck(o, t, m, v = 0.3, d = 0.35) { tone(o, t, { f: mtof(m), dur: d, vol: v, type: 'tri', curve: 7, a: 0.002 }); tone(o, t, { f: mtof(m) * 2, dur: d * 0.4, vol: v * 0.3, type: 'saw', lp: 2400, curve: 8 }); },
  keys(o, t, m, v = 0.2, d = 0.8) { tone(o, t, { f: mtof(m), dur: d, vol: v, curve: 4, a: 0.005, fm: 1.1, fmR: 1, fmD: 5 }); tone(o, t, { f: mtof(m), dur: 0.12, vol: v * 0.25, fm: 1.5, fmR: 7.01, fmD: 30 }); },
  bass(o, t, m, v = 0.5, d = 0.4) { const f = mtof(m); tone(o, t, { f: f * 1.01, f1: f, glide: 0.1, dur: d, vol: v, curve: 3.5, hold: 0.25, a: 0.006 }); tone(o, t, { f, dur: d * 0.7, vol: v * 0.45, type: 'tri', curve: 5 }); tone(o, t, { f: f * 2, dur: 0.08, vol: v * 0.2, curve: 6 }); },
  reed(o, t, m, v = 0.16, d = 0.3) { const f = mtof(m); tone(o, t, { f, dur: d, vol: v, type: 'pulse', lp: 1500, a: 0.025, hold: 0.6, curve: 5, vib: 0.006, vibF: 5.5 }); tone(o, t, { f, dur: d, vol: v * 0.8, a: 0.02, hold: 0.6, curve: 5, vib: 0.006, vibF: 5.5 }); },
  brass(o, t, m, v = 0.14, d = 0.3) { const f = mtof(m); tone(o, t, { f: f * 0.985, f1: f, glide: 0.15, dur: d, vol: v, type: 'saw', detune: 0.006, lp: 1900, a: 0.02, hold: 0.55, curve: 5 }); tone(o, t, { f, dur: d, vol: v * 0.5, type: 'sq', lp: 900, a: 0.03, hold: 0.5 }); },
  whistle(o, t, m, v = 0.16, d = 0.3) { tone(o, t, { f: mtof(m) * 0.97, f1: mtof(m), glide: 0.12, dur: d, vol: v, a: 0.03, hold: 0.65, curve: 5, vib: 0.008, vibF: 6 }); },
  pad(o, t, m, v = 0.08, d = 2) { tone(o, t, { f: mtof(m), dur: d, vol: v, type: 'saw', detune: 0.008, lp: 800, a: d * 0.3, hold: 0.5, curve: 3 }); },
  kick(o, t, v = 0.7) { tone(o, t, { f: 130, f1: 44, glide: 0.35, dur: 0.28, vol: v, curve: 5, a: 0.002 }); noise(o, t, { dur: 0.012, vol: v * 0.25, f: 3000 }); },
  snare(o, t, v = 0.3, s = 3) { noise(o, t, { dur: 0.18, vol: v, f: 2400, q: 0.6, curve: 6, seed: s }); tone(o, t, { f: 210, f1: 170, dur: 0.08, vol: v * 0.6 }); },
  brush(o, t, v = 0.15, d = 0.16, s = 5) { noise(o, t, { dur: d, vol: v, f: 4200, q: 0.7, a: d * 0.3, curve: 4, seed: s }); },
  hat(o, t, v = 0.12, d = 0.05, s = 7) { noise(o, t, { dur: d, vol: v * 1.6, f: 5200, mode: 'h', curve: 6, seed: s }); },
  rim(o, t, v = 0.25) { tone(o, t, { f: 820, dur: 0.04, vol: v, curve: 7, a: 0.001 }); tone(o, t, { f: 1650, dur: 0.025, vol: v * 0.5, a: 0.001 }); },
  shaker(o, t, v = 0.08, s = 9) { noise(o, t, { dur: 0.07, vol: v * 1.5, f: 5000, mode: 'h', a: 0.02, curve: 5, seed: s }); },
  clap(o, t, v = 0.3) { for (let i = 0; i < 3; i++) noise(o, t + i * 0.011, { dur: i < 2 ? 0.02 : 0.16, vol: v, f: 1500, q: 1.2, seed: 20 + i }); },
};

function fin(o, peak = 0.8) {
  let m = 1e-6;
  for (const x of o) m = Math.max(m, Math.abs(x));
  const g = peak / m, n = o.length, fade = Math.min(400, n >> 2);
  for (let i = 0; i < n; i++) o[i] *= g * (i > n - fade ? (n - i) / fade : 1);
  return o;
}
const S = (sec, peak, fn) => () => { const o = buf(sec); fn(o); return fin(o, peak); };
const many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const arp = (o, inst, notes, gap, v, d, t = 0) => notes.forEach((m, i) => I[inst](o, t + i * gap, m, v, d));

export const BANK = {
  step: many(4, i => S(0.07, 0.16, o => { noise(o, 0, { dur: 0.05, f: 700 + i * 130, q: 1.4, seed: i + 1, curve: 7 }); tone(o, 0, { f: 150 + i * 12, f1: 90, dur: 0.04, vol: 0.4 }); })),
  dash: many(3, i => S(0.3, 0.5, o => { noise(o, 0, { dur: 0.28, f: 600 + i * 100, f1: 3200, q: 1.3, vol: 1, shape: u => Math.sin(Math.PI * Math.min(1, u * 1.1)) ** 1.5 * (1 - u * 0.5) + (u < 0.05 ? 0.5 : 0), seed: 30 + i }); tone(o, 0, { f: 220, f1: 520, dur: 0.12, vol: 0.18, type: 'tri' }); })),
  click: S(0.08, 0.4, o => { tone(o, 0, { f: 900, f1: 600, dur: 0.05, type: 'tri' }); I.rim(o, 0, 0.3); }),
  hover: S(0.05, 0.12, o => tone(o, 0, { f: 1300, dur: 0.04 })),
  back: S(0.14, 0.35, o => { I.marimba(o, 0, 76, 0.5, 0.08); I.marimba(o, 0.05, 69, 0.5, 0.09); }),
  on: S(0.25, 0.5, o => { I.marimba(o, 0, 79, 0.5, 0.15); I.marimba(o, 0.045, 86, 0.5, 0.2); I.rim(o, 0, 0.2); }),
  off: S(0.18, 0.4, o => { I.marimba(o, 0, 81, 0.5, 0.1); I.marimba(o, 0.04, 74, 0.5, 0.13); }),
  refuse: S(0.2, 0.35, o => { tone(o, 0, { f: 150, dur: 0.07, type: 'sq', lp: 900, hold: 0.6 }); tone(o, 0.09, { f: 140, dur: 0.09, type: 'sq', lp: 900, hold: 0.6 }); }),
  take: S(0.5, 0.55, o => { arp(o, 'marimba', [72, 76, 79], 0.055, 0.5, 0.3); tone(o, 0, { f: 300, f1: 700, dur: 0.08, vol: 0.3 }); }),
  launch: S(0.6, 0.6, o => { noise(o, 0, { dur: 0.4, f: 500, f1: 3500, q: 1.5, vol: 0.5, a: 0.08, curve: 4 }); arp(o, 'pluck', [67, 74, 79], 0.06, 0.5, 0.35); I.bell(o, 0.14, 91, 0.15, 0.4); }),
  seal: S(0.5, 0.5, o => { I.rim(o, 0, 0.6); tone(o, 0.07, { f: 2400, dur: 0.05, vol: 0.3 }); I.rim(o, 0.08, 0.6); I.bell(o, 0.1, 88, 0.3, 0.4); I.bell(o, 0.16, 95, 0.2, 0.3); }),
  gate: S(0.9, 0.5, o => { I.bell(o, 0, 84, 0.4, 0.7); I.bell(o, 0.16, 79, 0.4, 0.7); noise(o, 0, { dur: 0.3, f: 400, f1: 900, vol: 0.3, a: 0.1 }); }),
  tick: S(0.1, 0.3, o => I.marimba(o, 0, 88, 0.5, 0.09)),
  allow: S(0.9, 0.7, o => { I.kick(o, 0, 0.5); noise(o, 0, { dur: 0.06, f: 1200, vol: 0.6 }); arp(o, 'brass', [67, 72, 76], 0.07, 0.3, 0.18); [72, 76, 79, 84].forEach(m => I.brass(o, 0.21, m, 0.16, 0.5)); I.bell(o, 0.21, 96, 0.15, 0.6); }),
  deny: S(0.8, 0.65, o => { I.kick(o, 0, 0.6); noise(o, 0, { dur: 0.08, f: 900, vol: 0.7 }); I.brass(o, 0.02, 58, 0.4, 0.22); tone(o, 0.24, { f: mtof(55), f1: mtof(50), dur: 0.5, type: 'saw', lp: 1100, vol: 0.4, hold: 0.5, vib: 0.02, vibF: 9 }); }),
  perfect: S(0.7, 0.55, o => { arp(o, 'bell', [84, 88, 91, 96, 100], 0.04, 0.3, 0.45); noise(o, 0, { dur: 0.4, f: 2000, f1: 5000, vol: 0.3, a: 0.05 }); }),
  tube: S(1.15, 0.55, o => {
    tone(o, 0, { f: 180, f1: 900, dur: 0.08, vol: 0.5 });
    noise(o, 0, { dur: 0.55, f: 400, f1: 2600, q: 3, vol: 0.5, shape: u => Math.sin(Math.PI * u) });
    tone(o, 0.02, { f: 260, f1: 780, dur: 0.5, vol: 0.12, type: 'tri', a: 0.1, hold: 0.6 });
    noise(o, 0.58, { dur: 0.55, f: 2600, f1: 500, q: 3, vol: 0.5, shape: u => Math.sin(Math.PI * u), seed: 4 });
    tone(o, 0.6, { f: 780, f1: 520, dur: 0.5, vol: 0.12, type: 'tri', a: 0.1, hold: 0.6 });
  }),
  issued: S(0.7, 0.6, o => { I.rim(o, 0, 0.7); noise(o, 0.03, { dur: 0.08, f: 3500, vol: 0.5 }); I.bell(o, 0.06, 93, 0.4, 0.6); I.bell(o, 0.06, 100, 0.25, 0.5); I.bell(o, 0.13, 98, 0.3, 0.5); }),
  granted: S(0.8, 0.6, o => { tone(o, 0, { f: 500, f1: 160, dur: 0.1, vol: 0.5 }); arp(o, 'vibe', [72, 76, 79, 83, 86], 0.035, 0.3, 0.6); }),
  // One note per pickup; pitch climbs with playbackRate steps baked in.
  unit: many(10, i => S(0.45, 0.5, o => { const m = 72 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][i]; I.marimba(o, 0, m, 0.6, 0.35); I.bell(o, 0, m + 12, 0.12, 0.3); tone(o, 0, { f: 400, f1: 900, dur: 0.04, vol: 0.2 }); })),
  post: many(10, i => S(0.4, 0.5, o => { const m = 67 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][i]; tone(o, 0, { f: 200, f1: 90, dur: 0.09, vol: 0.6 }); noise(o, 0, { dur: 0.04, f: 1800, vol: 0.4 }); I.pluck(o, 0.01, m, 0.6, 0.3); I.marimba(o, 0.01, m + 12, 0.3, 0.25); })),
  complete: S(1.6, 0.8, o => {
    arp(o, 'brass', [72, 76, 79], 0.075, 0.3, 0.16);
    [72, 76, 79, 84].forEach(m => I.brass(o, 0.24, m, 0.2, 0.8));
    arp(o, 'bell', [84, 88, 91, 96, 100, 103], 0.05, 0.14, 0.7, 0.24);
    I.kick(o, 0.24, 0.6); noise(o, 0.24, { dur: 1.1, f: 5000, mode: 'h', vol: 0.25, curve: 4 });
    noise(o, 0, { dur: 0.05, f: 1500, vol: 0.8 });
  }),
  chain: S(0.6, 0.5, o => arp(o, 'vibe', [79, 84, 88], 0.08, 0.4, 0.4)),
  bonk: many(3, i => S(0.4, 0.8, o => { tone(o, 0, { f: 320 + i * 40, f1: 70, dur: 0.16, vol: 0.9, glide: 0.6 }); noise(o, 0, { dur: 0.09, f: 1600 + i * 300, vol: 0.9, q: 0.7, seed: 50 + i }); tone(o, 0.03, { f: 500 + i * 60, f1: 1300, dur: 0.16, vol: 0.25, type: 'tri' }); I.rim(o, 0, 0.5); })),
  poof: S(0.3, 0.3, o => noise(o, 0, { dur: 0.28, f: 900, f1: 250, vol: 1, a: 0.01, mode: 'l' })),
  windup: S(0.5, 0.4, o => { tone(o, 0, { f: 300, f1: 900, dur: 0.45, type: 'sq', lp: 1600, vol: 0.3, a: 0.05, hold: 0.7, vib: 0.04, vibF: 22 }); }),
  windup2: S(0.45, 0.3, o => { tone(o, 0, { f: 900, f1: 1500, dur: 0.12, vol: 0.4 }); tone(o, 0.16, { f: 1000, f1: 1700, dur: 0.14, vol: 0.4 }); }),
  lunge: S(0.25, 0.4, o => noise(o, 0, { dur: 0.22, f: 2500, f1: 500, q: 1.2, vol: 1, curve: 4 })),
  snatch: S(0.35, 0.5, o => { noise(o, 0, { dur: 0.03, f: 3000, vol: 1 }); noise(o, 0.07, { dur: 0.05, f: 2000, vol: 1, seed: 2 }); arp(o, 'pluck', [84, 80, 83], 0.06, 0.4, 0.12, 0.1); }),
  stamp: S(0.9, 0.85, o => { I.kick(o, 0, 1); tone(o, 0, { f: 160, f1: 40, dur: 0.3, vol: 0.8 }); noise(o, 0, { dur: 0.15, f: 1000, q: 0.5, vol: 1 }); arp(o, 'brass', [60, 67], 0.0, 0.3, 0.14, 0.12); [72, 76, 79].forEach(m => I.brass(o, 0.26, m, 0.22, 0.5)); }),
  fail: S(0.9, 0.65, o => { [64, 63, 62].forEach((m, i) => I.reed(o, i * 0.14, m, 0.5, 0.14)); tone(o, 0.42, { f: mtof(61), f1: mtof(58), dur: 0.45, type: 'pulse', lp: 1200, vol: 0.4, hold: 0.5, vib: 0.03, vibF: 7 }); I.kick(o, 0, 0.5); }),
  stolen: S(0.7, 0.75, o => { tone(o, 0, { f: 400, f1: 80, dur: 0.2, vol: 0.8 }); noise(o, 0, { dur: 0.1, f: 1200, vol: 0.7 }); for (let i = 0; i < 3; i++) tone(o, 0.15 + i * 0.16, { f: i % 2 ? 660 : 880, dur: 0.14, type: 'sq', lp: 2200, vol: 0.25, hold: 0.7 }); }),
  err: S(0.3, 0.4, o => { tone(o, 0, { f: 233, dur: 0.11, type: 'sq', lp: 1400, hold: 0.7 }); tone(o, 0.13, { f: 185, dur: 0.15, type: 'sq', lp: 1400, hold: 0.7 }); }),
  warn: S(0.5, 0.4, o => { for (let i = 0; i < 3; i++) { I.rim(o, i * 0.14, 0.6); tone(o, i * 0.14, { f: 1320, dur: 0.08, vol: 0.4 }); } }),
  refresh: S(0.75, 0.45, o => { for (let i = 0; i < 8; i++) I.marimba(o, i * 0.075, 67 + [0, 4, 7, 11, 12, 16, 19, 23][i], 0.35, 0.15); noise(o, 0, { dur: 0.7, f: 500, f1: 3000, q: 2, vol: 0.2, a: 0.3 }); }),
  refreshed: S(0.7, 0.6, o => { [76, 83, 88].forEach((m, i) => I.vibe(o, i * 0.03, m, 0.4, 0.6)); I.bell(o, 0.05, 100, 0.15, 0.5); }),
  revoke: S(0.6, 0.75, o => { noise(o, 0, { dur: 0.05, f: 4000, vol: 0.8 }); noise(o, 0.06, { dur: 0.05, f: 3000, vol: 0.8, seed: 3 }); tone(o, 0.08, { f: 1200, f1: 60, dur: 0.4, type: 'saw', lp: 2500, vol: 0.4 }); I.kick(o, 0.08, 0.7); }),
  leak: S(0.25, 0.35, o => { tone(o, 0, { f: 500, f1: 250, dur: 0.15, type: 'tri' }); I.marimba(o, 0.05, 61, 0.4, 0.15); }),
  coin: S(0.3, 0.3, o => { tone(o, 0, { f: 1568, dur: 0.06, type: 'sq', lp: 4000, vol: 0.3 }); tone(o, 0.05, { f: 2093, dur: 0.22, type: 'sq', lp: 4000, vol: 0.3 }); }),
  count: S(0.06, 0.18, o => tone(o, 0, { f: 1800, dur: 0.04, type: 'tri' })),
  dodge: S(0.4, 0.45, o => { noise(o, 0, { dur: 0.3, f: 4000, f1: 1200, q: 2, vol: 0.6 }); I.bell(o, 0.02, 96, 0.3, 0.35); }),
  forge: S(0.4, 0.4, o => { for (let i = 0; i < 4; i++) noise(o, i * 0.06, { dur: 0.06, f: 3000 + (i % 2) * 900, q: 2, vol: 0.6, seed: i, a: 0.02 }); }),
  alarm: S(1.3, 0.6, o => { for (let i = 0; i < 3; i++) { I.brass(o, i * 0.36, 62, 0.4, 0.16); I.brass(o, i * 0.36 + 0.18, 68, 0.4, 0.16); I.kick(o, i * 0.36, 0.6); } }),
  fest: S(1.8, 0.75, o => { arp(o, 'brass', [67, 67, 67, 72], 0.1, 0.3, 0.12); [[76, 0.4], [74, 0.55], [76, 0.7], [79, 0.85]].forEach(([m, t], i) => { I.brass(o, t, m, 0.3, i === 3 ? 0.8 : 0.14); I.brass(o, t, m - 5, 0.2, i === 3 ? 0.8 : 0.14); I.brass(o, t, m - 9, 0.2, i === 3 ? 0.8 : 0.14); }); arp(o, 'bell', [91, 96, 100, 103], 0.07, 0.15, 0.7, 0.85); for (let i = 0; i < 6; i++) I.snare(o, i * 0.07, 0.15 + i * 0.03, i); noise(o, 0.85, { dur: 0.9, f: 5000, mode: 'h', vol: 0.3 }); }),
  vip: S(1, 0.5, o => { arp(o, 'bell', [88, 91, 95, 100], 0.07, 0.3, 0.7); }),
  star: many(3, i => S(0.8, 0.6, o => { const m = [79, 84, 88][i]; I.bell(o, 0, m + 12, 0.4, 0.7); I.marimba(o, 0, m, 0.6, 0.4); I.kick(o, 0, 0.3); })),
  unlock: S(1.4, 0.7, o => { I.rim(o, 0, 0.8); I.kick(o, 0.1, 0.6); arp(o, 'vibe', [60, 64, 67, 72, 76, 79, 84], 0.05, 0.3, 0.9, 0.1); [72, 79, 88].forEach(m => I.pad(o, 0.2, m, 0.2, 1.1)); }),
  over: S(1.6, 0.7, o => { I.bell(o, 0, 84, 0.4, 1); I.bell(o, 0.2, 84, 0.4, 1); I.bell(o, 0.4, 84, 0.4, 1.1); [48, 55, 64, 71, 74].forEach(m => I.keys(o, 0.4, m, 0.25, 1.2)); }),
  join: S(0.4, 0.35, o => arp(o, 'vibe', [76, 83], 0.08, 0.4, 0.3)),
  chat: S(0.12, 0.2, o => { tone(o, 0, { f: 500, f1: 800, dur: 0.08, type: 'tri' }); }),
};

export function makeBank() {
  const out = {};
  for (const [k, v] of Object.entries(BANK)) out[k] = Array.isArray(v) ? v.map(f => f()) : v();
  return out;
}
