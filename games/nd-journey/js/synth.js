// Tiny offline synthesiser. Every sound in the game is rendered here to raw
// samples, with no Web Audio dependency.
export const SR = 32000;
const TAU = Math.PI * 2;
export const mtof = m => 440 * 2 ** ((m - 69) / 12);

let seed = 1;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
const buf = s => new Float32Array(Math.ceil(s * SR));

// state-variable filter
class SVF {
  constructor() { this.l = 0; this.b = 0; }
  run(x, f, q = 1) { const F = 2 * Math.sin(Math.PI * Math.min(f, SR / 6.2) / SR); this.l += F * this.b; const h = x - this.l - this.b / q; this.b += F * h; this.h = h; return this; }
}
function osc(type, ph) {
  ph -= Math.floor(ph);
  switch (type) {
    case 'sin': return Math.sin(ph * TAU);
    case 'tri': return 4 * Math.abs(ph - 0.5) - 1;
    case 'saw': return 2 * ph - 1;
    case 'sq': return ph < 0.5 ? 0.8 : -0.8;
    case 'pulse': return ph < 0.25 ? 0.8 : -0.8;
  }
  return 0;
}
// Generic voice. f0→f1 exponential sweep.
function tone(out, { at = 0, dur = 0.2, f0 = 440, f1 = f0, type = 'sin', a = 0.005, vol = 0.5, curve = 2, vib = 0, vr = 6, lp = 0, lp1 = lp, q = 0.8, det = 0, hold = 0, sweep = dur }) {
  const n0 = Math.floor(at * SR), n = Math.floor(dur * SR), flt = lp ? new SVF() : null;
  let ph = 0, ph2 = 0.3;
  for (let i = 0; i < n && n0 + i < out.length; i++) {
    const t = i / SR, k = Math.min(1, t / sweep);
    let f = f0 * (f1 / f0) ** k; if (vib) f *= 1 + vib * Math.sin(t * vr * TAU);
    ph += f / SR; let s = osc(type, ph);
    if (det) { ph2 += f * (1 + det) / SR; s = (s + osc(type, ph2)) * 0.6; }
    if (flt) s = flt.run(s, lp * (lp1 / lp) ** (i / n), q).l;
    const e = t < a ? t / a : t < a + hold ? 1 : (1 - (t - a - hold) / Math.max(1e-4, dur - a - hold)) ** curve;
    out[n0 + i] += s * e * vol;
  }
  return out;
}
function noise(out, { at = 0, dur = 0.2, f0 = 1000, f1 = f0, q = 1, mode = 'b', a = 0.005, vol = 0.5, curve = 2, hold = 0, am = 0, amDepth = 0 }) {
  const n0 = Math.floor(at * SR), n = Math.floor(dur * SR), flt = new SVF();
  for (let i = 0; i < n && n0 + i < out.length; i++) {
    const t = i / SR, k = i / n;
    flt.run(rnd(), f0 * (f1 / f0) ** k, q);
    let s = mode === 'l' ? flt.l : mode === 'h' ? flt.h : flt.b;
    if (am) s *= 1 - amDepth + amDepth * (0.5 + 0.5 * Math.sin(t * am * TAU));
    const e = t < a ? t / a : t < a + hold ? 1 : Math.max(0, 1 - (t - a - hold) / Math.max(1e-4, dur - a - hold)) ** curve;
    out[n0 + i] += s * e * vol;
  }
  return out;
}
// A water bubble: a sine chirping upward as it dies.
const bubble = (out, at, f, vol = 0.3, dur = 0.05) => tone(out, { at, dur, f0: f, f1: f * 1.9, a: 0.002, vol, curve: 1.5 });
function bell(out, at, f, vol = 0.3, dur = 0.8) {
  tone(out, { at, dur, f0: f, vol, curve: 3 }); tone(out, { at, dur: dur * 0.5, f0: f * 2.76, vol: vol * 0.3, curve: 3 }); tone(out, { at, dur: dur * 0.25, f0: f * 5.4, vol: vol * 0.12, curve: 3 });
}
function pluck(out, at, f, vol = 0.3, dur = 0.5, bright = 0.5) { // Karplus-Strong
  const N = Math.max(2, Math.round(SR / f)), d = new Float32Array(N); for (let i = 0; i < N; i++) d[i] = rnd();
  const n0 = Math.floor(at * SR), n = Math.floor(dur * SR); let j = 0; const damp = 0.5;
  for (let i = 0; i < n && n0 + i < out.length; i++) { const nx = (j + 1) % N, v = d[j]; d[j] = (v * (1 - damp) + d[nx] * damp) * (0.990 + bright * 0.008); j = nx; out[n0 + i] += v * vol * Math.min(1, (n - i) / 400); }
  return out;
}
// Formant-ish voice for coughs and murmurs.
function vox(out, at, dur, f0, f1, fm, vol = 0.4, breath = 0.3) {
  const n0 = Math.floor(at * SR), n = Math.floor(dur * SR), A = new SVF(), B = new SVF(), C = new SVF(); let ph = 0;
  for (let i = 0; i < n && n0 + i < out.length; i++) {
    const k = i / n, t = i / SR; ph += (f0 + (f1 - f0) * k) * (1 + 0.02 * Math.sin(t * 40)) / SR;
    const src = osc('saw', ph) * (1 - breath) + rnd() * breath * 1.5;
    const s = A.run(src, fm[0], 5).b + B.run(src, fm[1], 6).b * 0.7 + C.run(src, fm[2] ?? 2500, 6).b * 0.25;
    out[n0 + i] += s * vol * Math.min(1, t / 0.015) * (1 - k) ** 1.2 * 0.5;
  }
}
function norm(b, peak = 0.8) { let m = 0; for (const v of b) m = Math.max(m, Math.abs(v)); if (m > 0) for (let i = 0; i < b.length; i++) b[i] *= peak / m; const f = Math.min(200, b.length); for (let i = 0; i < f; i++) b[b.length - 1 - i] *= i / f; return b; }
function echo(b, time = 0.18, fb = 0.35, mix = 0.4) { const d = Math.floor(time * SR), o = new Float32Array(b.length); for (let i = 0; i < b.length; i++) { o[i] = (i >= d ? b[i - d] + o[i - d] * fb : 0); } for (let i = 0; i < b.length; i++) b[i] += o[i] * mix; return b; }

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
export const penta = i => PENTA[Math.max(0, Math.min(PENTA.length - 1, i))];

const SFX = {
  // Lighter flick then a rolling boil; built to sit under a held inhale.
  inhale: [2, () => { const b = buf(1.7);
    noise(b, { dur: 0.03, f0: 4000, mode: 'h', vol: 0.5 }); tone(b, { at: 0.03, dur: 0.05, f0: 2600, f1: 2200, vol: 0.12 });
    noise(b, { at: 0.05, dur: 1.6, f0: 500, f1: 1500, q: 1.5, a: 0.15, hold: 1.2, vol: 0.35, am: 17, amDepth: 0.7 });
    let t = 0.08; while (t < 1.55) { const k = t / 1.6; bubble(b, t, 260 + k * 420 + rnd() * 120, 0.22 + 0.1 * rnd(), 0.03 + Math.abs(rnd()) * 0.05); t += 0.018 + Math.abs(rnd()) * (0.06 - k * 0.035); }
    tone(b, { at: 0.1, dur: 1.5, f0: 110, f1: 330, type: 'tri', a: 0.4, hold: 0.9, vol: 0.08, vib: 0.03, vr: 9 });
    return norm(b, 0.7); }],
  sweet: [1, () => { const b = buf(0.5); bell(b, 0, mtof(88), 0.3, 0.45); bell(b, 0.05, mtof(93), 0.2, 0.4); return norm(b, 0.4); }],
  exhale: [3, v => { const b = buf(1.5);
    noise(b, { dur: 1.3, f0: 1800 + v * 200, f1: 350, q: 0.9, a: 0.04, hold: 0.15, vol: 0.8, curve: 1.6 });
    noise(b, { dur: 0.9, f0: 500, f1: 200, mode: 'l', a: 0.03, vol: 0.5 });
    vox(b, 0.02, 0.7, 150 - v * 8, 105, [650, 1100], 0.25, 0.75);
    tone(b, { dur: 1.2, f0: 196, f1: 392, type: 'sin', a: 0.1, vol: 0.12, vib: 0.02, vr: 5 });
    return norm(echo(b, 0.21, 0.3, 0.3), 0.75); }],
  clean: [1, () => { const b = buf(2.2);
    [62, 66, 69, 73, 76, 81, 85].forEach((m, i) => { bell(b, i * 0.055, mtof(m + 12), 0.16, 1.2); tone(b, { at: i * 0.04, dur: 1.6, f0: mtof(m), type: 'saw', det: 0.008, lp: 600, lp1: 3000, a: 0.25, vol: 0.07 }); });
    tone(b, { dur: 0.5, f0: 120, f1: 45, vol: 0.5 });
    return norm(echo(b, 0.19, 0.4, 0.4), 0.7); }],
  cough: [2, v => { const b = buf(1.1);
    [0, 0.24, 0.45, 0.72].forEach((t, i) => { const s = 1 - i * 0.15; noise(b, { at: t, dur: 0.18, f0: 1300, f1: 600, q: 1.2, a: 0.008, vol: 0.9 * s }); vox(b, t, 0.2, 190 - i * 12 + v * 15, 120, [700, 1150, 2600], 0.9 * s, 0.55); });
    vox(b, 0.9, 0.18, 300, 380, [500, 1800], 0.25, 0.6);
    return norm(b, 0.8); }],
  shift: [4, v => { const b = buf(0.9), up = v < 2, base = 220 * (v % 2 ? 1.26 : 1);
    tone(b, { dur: 0.4, f0: up ? base : base * 3, f1: up ? base * 3 : base, type: 'tri', a: 0.02, vol: 0.35, vib: 0.06, vr: 22, curve: 1.5 });
    tone(b, { dur: 0.4, f0: up ? base * 1.5 : base * 4.5, f1: up ? base * 4.5 : base * 1.5, a: 0.03, vol: 0.2, vib: 0.04, vr: 13 });
    noise(b, { dur: 0.4, f0: up ? 400 : 3000, f1: up ? 3500 : 400, q: 3, a: 0.12, vol: 0.5 });
    for (let i = 0; i < 5; i++) bubble(b, 0.03 + i * 0.05, up ? 500 + i * 180 : 1300 - i * 180, 0.12, 0.06);
    return norm(echo(b, 0.11, 0.4, 0.4), 0.6); }],
  land: [2, v => { const b = buf(0.3); tone(b, { dur: 0.16, f0: 180 + v * 20, f1: 70, vol: 0.6 }); bubble(b, 0.01, 700 + v * 150, 0.2, 0.07); noise(b, { dur: 0.08, f0: 900, mode: 'l', vol: 0.3 }); return norm(b, 0.5); }],
  refuse: [1, () => { const b = buf(0.25); tone(b, { dur: 0.09, f0: 150, f1: 130, type: 'sq', lp: 900, vol: 0.4 }); tone(b, { at: 0.1, dur: 0.12, f0: 120, f1: 100, type: 'sq', lp: 800, vol: 0.4 }); return norm(b, 0.4); }],
  focus: [1, () => { const b = buf(0.15); tone(b, { dur: 0.1, f0: 900, f1: 1300, type: 'tri', vol: 0.4 }); return norm(b, 0.3); }],
  snack: [1, () => { const b = buf(0.4); // crunch + blip, pitched at playback
    for (let i = 0; i < 4; i++) noise(b, { at: i * 0.018, dur: 0.03, f0: 3000 + i * 500, q: 2, vol: 0.5 });
    tone(b, { dur: 0.25, f0: mtof(74), type: 'tri', vol: 0.5, curve: 3 }); tone(b, { at: 0.04, dur: 0.3, f0: mtof(86), vol: 0.25, curve: 3 }); return norm(b, 0.5); }],
  donut: [1, () => { const b = buf(1.6); [74, 78, 81, 86, 90, 93].forEach((m, i) => { bell(b, i * 0.06, mtof(m), 0.25, 0.9); tone(b, { at: i * 0.06, dur: 0.2, f0: mtof(m), type: 'sq', lp: 3000, vol: 0.08 }); });
    vox(b, 0.35, 0.5, 130, 180, [300, 900], 0.5, 0.1); return norm(echo(b, 0.16, 0.35, 0.35), 0.7); }],
  bonk: [2, v => { const b = buf(0.8); tone(b, { dur: 0.25, f0: 320, f1: 60, vol: 0.9 }); noise(b, { dur: 0.12, f0: 2500, f1: 500, vol: 0.7 });
    tone(b, { at: 0.05, dur: 0.6, f0: 500 + v * 60, f1: 180, type: 'sin', vib: 0.12, vr: 16, vol: 0.35 }); vox(b, 0.03, 0.25, 210, 150, [600, 1000], 0.6, 0.2); return norm(b, 0.85); }],
  warn: [1, () => { const b = buf(0.6); tone(b, { dur: 0.55, f0: 200, f1: 420, type: 'saw', lp: 500, lp1: 1800, a: 0.2, vol: 0.3, vib: 0.05, vr: 11, q: 3 }); return norm(b, 0.35); }],
  shove: [1, () => { const b = buf(0.6); vox(b, 0, 0.4, 420, 700, [400, 2200], 0.5, 0.3); noise(b, { dur: 0.3, f0: 2000, f1: 5000, vol: 0.3 }); return norm(b, 0.4); }],
  fading: [1, () => { const b = buf(0.7); tone(b, { dur: 0.6, f0: 660, f1: 330, type: 'tri', a: 0.05, vol: 0.3, vib: 0.03, vr: 7 }); return norm(b, 0.3); }],
  sober: [1, () => { const b = buf(0.5); tone(b, { dur: 0.18, f0: 392, type: 'tri', vol: 0.4 }); tone(b, { at: 0.14, dur: 0.3, f0: 294, f1: 280, type: 'tri', vol: 0.4 }); return norm(b, 0.35); }],
  step: [4, v => { const b = buf(0.09); noise(b, { dur: 0.07, f0: 500 + v * 130, f1: 250, q: 1.2, vol: 0.8, a: 0.004 }); tone(b, { dur: 0.05, f0: 110 + v * 9, f1: 70, vol: 0.4 }); return norm(b, 0.22); }],
  arrive: [1, () => { const b = buf(3.2);
    [[0, 62], [0.12, 66], [0.24, 69], [0.36, 74], [0.6, 73], [0.72, 74]].forEach(([t, m], i) => { const d = i === 5 ? 1.8 : 0.3; tone(b, { at: t, dur: d, f0: mtof(m), type: 'saw', det: 0.006, lp: 3500, lp1: 900, vol: 0.22, a: 0.01, curve: 1.2 }); tone(b, { at: t, dur: d, f0: mtof(m - 12), type: 'sq', lp: 1500, vol: 0.12 }); });
    [50, 57, 62, 66, 69, 76].forEach(m => tone(b, { at: 0.72, dur: 2.2, f0: mtof(m), type: 'saw', det: 0.01, lp: 2500, lp1: 400, a: 0.03, vol: 0.09, curve: 1.5 }));
    for (let i = 0; i < 10; i++) bell(b, 0.75 + i * 0.07, mtof(86 + penta(i % 8)), 0.07, 0.6);
    noise(b, { at: 0.7, dur: 1.5, f0: 6000, mode: 'h', vol: 0.12 }); tone(b, { at: 0.72, dur: 0.5, f0: 110, f1: 40, vol: 0.7 });
    return norm(echo(b, 0.24, 0.3, 0.3), 0.85); }],
  ui: [1, () => { const b = buf(0.12); bubble(b, 0, 520, 0.5, 0.07); return norm(b, 0.35); }],
  back: [1, () => { const b = buf(0.14); tone(b, { dur: 0.1, f0: 600, f1: 380, vol: 0.5 }); return norm(b, 0.3); }],
  tick: [1, () => { const b = buf(0.08); tone(b, { dur: 0.05, f0: 1500, type: 'tri', vol: 0.4 }); return norm(b, 0.25); }],
  star: [1, () => { const b = buf(0.9); bell(b, 0, mtof(86), 0.4, 0.8); bell(b, 0.07, mtof(93), 0.3, 0.7); return norm(b, 0.5); }],
  count: [1, () => { const b = buf(0.3); tone(b, { dur: 0.25, f0: mtof(69), type: 'sq', lp: 2000, vol: 0.4 }); return norm(b, 0.4); }],
  go: [1, () => { const b = buf(0.9); for (const m of [74, 78, 81]) tone(b, { dur: 0.8, f0: mtof(m), type: 'saw', det: 0.01, lp: 4000, lp1: 800, vol: 0.25 }); return norm(b, 0.55); }],
  contact: [1, () => { const b = buf(1); [69, 76, 81].forEach((m, i) => tone(b, { at: i * 0.08, dur: 0.7, f0: mtof(m), a: 0.08, vol: 0.3, vib: 0.015, vr: 6 })); return norm(b, 0.4); }],
  hotbox: [1, () => { const b = buf(2.4); tone(b, { dur: 1.2, f0: 80, f1: 640, type: 'saw', det: 0.012, lp: 300, lp1: 4000, a: 0.5, hold: 0.4, vol: 0.3, sweep: 1 });
    noise(b, { dur: 1.1, f0: 300, f1: 5000, a: 0.9, vol: 0.4, q: 2 }); [62, 69, 74, 78, 81, 86].forEach((m, i) => { tone(b, { at: 1.0, dur: 1.3, f0: mtof(m), type: 'saw', det: 0.01, lp: 4000, lp1: 600, vol: 0.12 }); bell(b, 1 + i * 0.04, mtof(m + 12), 0.1, 0.8); });
    tone(b, { at: 1.0, dur: 0.7, f0: 130, f1: 38, vol: 0.9 }); return norm(b, 0.8); }],
  murmur: [4, v => { const b = buf(0.7); const fs = [[700, 1200], [400, 2000], [500, 900], [650, 1700], [350, 800]];
    for (let i = 0; i < 4; i++) vox(b, i * 0.13 + (i > 1 ? 0.04 : 0), 0.14, 125 + ((i * 7 + v * 3) % 5) * 9, 115 + ((i + v) % 3) * 14, fs[(i + v * 2) % 5], 0.6, 0.15); return norm(b, 0.4); }],
  whoosh: [1, () => { const b = buf(1.2); noise(b, { dur: 1.1, f0: 200, f1: 2500, q: 1.5, a: 0.5, vol: 0.6, curve: 1.5 }); return norm(b, 0.5); }],
};
export const SOUNDS = Object.keys(SFX);
export const variants = n => SFX[n][0];
export function render(name, v = 0) { seed = 7 + v * 131 + name.length; return SFX[name][1](v); }

// ---------- instruments for the score ----------
const INST = {
  kick: () => { const b = buf(0.4); tone(b, { dur: 0.35, f0: 150, f1: 48, sweep: 0.12, vol: 1, curve: 1.5, a: 0.002 }); noise(b, { dur: 0.01, f0: 3000, vol: 0.3 }); return b; },
  snare: () => { const b = buf(0.3); noise(b, { dur: 0.22, f0: 2200, f1: 1500, q: 0.7, vol: 0.8 }); tone(b, { dur: 0.1, f0: 210, f1: 170, vol: 0.5 }); return b; },
  hat: () => { const b = buf(0.08); noise(b, { dur: 0.06, f0: 7000, mode: 'h', vol: 0.5 }); return b; },
  ohat: () => { const b = buf(0.35); noise(b, { dur: 0.3, f0: 6500, mode: 'h', vol: 0.4 }); return b; },
  shaker: () => { const b = buf(0.1); noise(b, { dur: 0.08, f0: 5000, q: 2, a: 0.03, vol: 0.4 }); return b; },
  rim: () => { const b = buf(0.1); tone(b, { dur: 0.05, f0: 820, type: 'tri', vol: 0.6 }); tone(b, { dur: 0.03, f0: 1700, vol: 0.3 }); return b; },
  bass: m => { const b = buf(0.7), f = mtof(m); tone(b, { dur: 0.65, f0: f, vol: 0.8, a: 0.008, hold: 0.15, curve: 1.5 }); tone(b, { dur: 0.4, f0: f, type: 'saw', lp: 900, lp1: 150, q: 2, vol: 0.35 }); return b; },
  keys: m => { const b = buf(1.6), f = mtof(m); // wurli-ish electric piano with tremolo
    const n = b.length; for (let i = 0; i < n; i++) { const t = i / SR, e = Math.exp(-t * 3) * Math.min(1, t / 0.004); const mod = Math.sin(t * f * TAU) * 1.2 * Math.exp(-t * 6);
      b[i] = (Math.sin(t * f * TAU + mod) * 0.6 + Math.sin(t * f * 2 * TAU) * 0.12 * Math.exp(-t * 5)) * e * (0.85 + 0.15 * Math.sin(t * 5.5 * TAU)); } return b; },
  pad: m => { const b = buf(3.2), f = mtof(m); tone(b, { dur: 3.1, f0: f, type: 'saw', det: 0.007, lp: 500, lp1: 1400, a: 0.9, hold: 1.0, curve: 1.5, vol: 0.4, q: 1.2 }); tone(b, { dur: 3.1, f0: f * 0.5, type: 'tri', a: 0.9, hold: 1, vol: 0.3 }); return b; },
  pluck: m => { const b = buf(0.9); pluck(b, 0, mtof(m), 0.6, 0.85, 0.8); return b; },
  lead: m => { const b = buf(1.0), f = mtof(m); tone(b, { dur: 0.95, f0: f * 0.97, f1: f, sweep: 0.06, type: 'tri', a: 0.04, hold: 0.25, vib: 0.012, vr: 5.5, vol: 0.5, curve: 1.5 }); tone(b, { dur: 0.7, f0: f * 2, a: 0.05, vol: 0.12, vib: 0.012, vr: 5.5 }); return b; },
  zap: m => { const b = buf(0.5), f = mtof(m); tone(b, { dur: 0.45, f0: f, type: 'pulse', lp: 3500, lp1: 300, q: 4, vol: 0.4 }); return b; },
  bloop: m => { const b = buf(0.3); bubble(b, 0, mtof(m), 0.6, 0.12); return b; },
};
const instCache = new Map();
export function inst(name, m = 0) {
  const k = name + m; let b = instCache.get(k);
  if (!b) { seed = 99 + m; b = norm(INST[name](m), 0.8); instCache.set(k, b); }
  return b;
}
