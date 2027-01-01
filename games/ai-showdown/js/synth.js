// A tiny offline synthesizer. Renders sound effects and music stems into
// Float32Arrays, for the game and for trailer capture alike. No Web Audio here.

export const midi = n => 440 * 2 ** ((n - 69) / 12);
const TAU = Math.PI * 2;

function noiseGen(seed = 1) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) / 2147483648) - 1; }; }

export class Bus {
  constructor(sec, sr = 44100, ch = 1) {
    this.sr = sr; this.n = Math.ceil(sec * sr);
    this.ch = Array.from({ length: ch }, () => new Float32Array(this.n));
    this.wrap = false;
  }
  // Mix a mono generator. fn(t, i) -> sample.
  add(at, dur, fn, gain = 1, pan = 0) {
    const sr = this.sr, s0 = Math.round(at * sr), len = Math.round(dur * sr);
    const L = this.ch[0], R = this.ch[1];
    const gl = R ? gain * Math.cos((pan + 1) * Math.PI / 4) * 1.414 : gain, gr = gain * Math.sin((pan + 1) * Math.PI / 4) * 1.414;
    for (let i = 0; i < len; i++) {
      let j = s0 + i;
      if (j >= this.n) { if (!this.wrap) break; j %= this.n; }
      const v = fn(i / sr, i);
      if (j < 0) continue;
      L[j] += v * gl;
      if (R) R[j] += v * gr;
    }
    return this;
  }
  mix(src, at = 0, gain = 1, pan = 0) {
    const s0 = Math.round(at * this.sr), a = src.ch ? src.ch[0] : src, b = src.ch?.[1];
    const L = this.ch[0], R = this.ch[1];
    const gl = R && !b ? gain * Math.min(1, 1 - pan) : gain, gr = b ? gain : gain * Math.min(1, 1 + pan);
    for (let i = 0; i < a.length; i++) {
      let j = s0 + i;
      if (j < 0) continue;
      if (j >= this.n) { if (!this.wrap) break; j %= this.n; }
      L[j] += a[i] * gl;
      if (R) R[j] += (b ? b[i] : a[i]) * gr;
    }
    return this;
  }
}

// ---------------------------------------------------------------- voices
const osc = {
  sine: p => Math.sin(p * TAU),
  tri: p => { p -= Math.floor(p); return 1 - 4 * Math.abs(p - 0.5); },
  saw: p => { p -= Math.floor(p); return 2 * p - 1; },
  sq: p => ((p - Math.floor(p)) < 0.5 ? 0.7 : -0.7),
  pulse: p => ((p - Math.floor(p)) < 0.25 ? 0.8 : -0.5),
};

// Generic tone with pitch sweep, envelope and optional one-pole lowpass.
export function tone(b, at, dur, o = {}) {
  const { f = 440, f1 = f, w = 'sine', a = 0.004, d = dur, g = 0.5, curve = 2, lp = 0, lp1 = lp, vib = 0, vr = 6, pan = 0, hold = 0, sweep = dur, det = 0 } = o;
  const fn = osc[w], sr = b.sr, ratio = f1 / f;
  let ph = o.ph ?? 0, ph2 = 0.3, y = 0, y2 = 0;
  b.add(at, dur, t => {
    const k = Math.min(1, t / sweep);
    let fr = f * ratio ** k;
    if (vib) fr *= 1 + vib * Math.sin(t * vr * TAU);
    ph += fr / sr;
    let v = fn(ph);
    if (det) { ph2 += fr * (1 + det) / sr; v = (v + fn(ph2)) * 0.6; }
    if (lp) {
      const c = lp === lp1 ? lp : lp * (lp1 / lp) ** Math.min(1, t / dur);
      const al = 1 - Math.exp(-TAU * c / sr);
      y += al * (v - y); y2 += al * (y - y2); v = y2;
    }
    let e = t < a ? t / a : t < a + hold ? 1 : Math.max(0, 1 - (t - a - hold) / Math.max(1e-4, d - a - hold));
    e = e ** curve;
    if (dur - t < 0.005) e *= (dur - t) / 0.005;
    return v * e;
  }, g, pan);
}
// Filtered noise. mode: lp, hp, bp (state variable filter).
export function noise(b, at, dur, o = {}) {
  const { f = 2000, f1 = f, q = 1, mode = 'bp', a = 0.003, g = 0.5, curve = 2, pan = 0, seed = 7, hold = 0, shape } = o;
  const rnd = noiseGen(seed), sr = b.sr;
  let lo = 0, bp = 0;
  b.add(at, dur, t => {
    const k = t / dur, fr = Math.min(sr / 6.5, f * (f1 / f) ** k), F = 2 * Math.sin(Math.PI * fr / sr);
    const x = rnd();
    lo += F * bp; const hi = x - lo - bp / q; bp += F * hi;
    const v = mode === 'lp' ? lo : mode === 'hp' ? hi : bp;
    let e = shape ? shape(k) : (t < a ? t / a : t < a + hold ? 1 : Math.max(0, 1 - (t - a - hold) / (dur - a - hold)) ** curve);
    if (dur - t < 0.004) e *= (dur - t) / 0.004;
    return v * e;
  }, g, pan);
}
export function bell(b, at, f, dur = 0.6, g = 0.3, pan = 0) {
  b.add(at, dur, t => {
    const e = Math.exp(-t * 6 / dur) * Math.min(1, t / 0.002);
    return (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 2.01 * t) * Math.exp(-t * 8) + 0.25 * Math.sin(TAU * f * 3.98 * t) * Math.exp(-t * 14)) * e * 0.7;
  }, g, pan);
}
export function marimba(b, at, f, dur = 0.3, g = 0.4, pan = 0) {
  b.add(at, dur, t => (Math.sin(TAU * f * t) * Math.exp(-t * 14) + 0.35 * Math.sin(TAU * f * 4 * t) * Math.exp(-t * 50)) * Math.min(1, t / 0.002), g, pan);
}
export function pluck(b, at, f, dur = 0.4, g = 0.3, pan = 0, bright = 0.5, seed = 3) {
  const N = Math.max(2, Math.round(b.sr / f)), buf = new Float32Array(N), r = noiseGen(seed + N);
  let prev = 0;
  for (let i = 0; i < N; i++) { prev += (0.2 + bright * 0.8) * (r() - prev); buf[i] = prev; }
  let idx = 0;
  b.add(at, dur, (t) => {
    const v = buf[idx], nx = buf[(idx + 1) % N];
    buf[idx] = (v + nx) * 0.498; idx = (idx + 1) % N;
    return v * Math.min(1, (dur - t) / 0.02);
  }, g, pan);
}

// drums
export function kick(b, at, g = 0.9) {
  let ph = 0;
  b.add(at, 0.32, t => { ph += (48 + 130 * Math.exp(-t * 32)) / b.sr; return Math.tanh(Math.sin(ph * TAU) * 1.8) * Math.exp(-t * 11) * Math.min(1, t / 0.001); }, g);
}
export function snare(b, at, g = 0.5, seed = 5) {
  noise(b, at, 0.18, { f: 1900, q: 0.7, g: g * 1.1, curve: 3, seed });
  tone(b, at, 0.1, { f: 230, f1: 170, w: 'tri', g: g * 0.8 });
}
export function clap(b, at, g = 0.5, pan = 0) {
  for (let i = 0; i < 3; i++) noise(b, at + i * 0.011, 0.02, { f: 1300, q: 1.2, g, seed: 11 + i, pan });
  noise(b, at + 0.03, 0.16, { f: 1200, q: 1, g: g * 0.9, curve: 3, seed: 21, pan });
}
export function hat(b, at, g = 0.2, open = false, pan = 0.2) {
  noise(b, at, open ? 0.22 : 0.045, { f: 7000, mode: 'hp', q: 0.8, g, curve: 2.5, seed: 31 + Math.floor(at * 100), pan, a: 0.001 });
}
export function crash(b, at, g = 0.3, dur = 1.6) {
  noise(b, at, dur, { f: 5000, f1: 3500, mode: 'hp', q: 0.7, g, curve: 3, seed: 77, pan: -0.3 });
  noise(b, at, dur, { f: 6000, f1: 4000, mode: 'hp', q: 0.7, g, curve: 3, seed: 78, pan: 0.3 });
}

// ---------------------------------------------------------------- effects
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
export const SFX = {
  grab: (b, i = 0) => { const f = midi(72 + PENTA[i % PENTA.length]); marimba(b, 0, f, 0.22, 0.55); tone(b, 0, 0.08, { f: f * 2, w: 'tri', g: 0.12 }); noise(b, 0, 0.02, { f: 4000, g: 0.15 }); },
  token: (b, i = 0) => { const f = midi(84 + PENTA[i % 8]); tone(b, 0, 0.09, { f, w: 'sine', g: 0.25 }); tone(b, 0.03, 0.1, { f: f * 1.5, g: 0.12 }); },
  gold: b => { [72, 76, 79, 84, 88].forEach((n, i) => { bell(b, i * 0.05, midi(n), 0.7, 0.22); tone(b, i * 0.05, 0.12, { f: midi(n), w: 'sq', g: 0.06, lp: 3000 }); }); noise(b, 0, 0.5, { f: 6000, mode: 'hp', g: 0.08 }); },
  goldSoon: b => { bell(b, 0, midi(88), 0.5, 0.18); bell(b, 0.14, midi(91), 0.6, 0.18); },
  land: b => { tone(b, 0, 0.25, { f: 160, f1: 50, g: 0.6 }); bell(b, 0, midi(84), 0.5, 0.15); },
  cell: b => { tone(b, 0, 0.25, { f: 200, f1: 1200, w: 'saw', lp: 800, lp1: 5000, g: 0.25, curve: 1 }); [79, 86].forEach((n, i) => tone(b, 0.15 + i * 0.06, 0.12, { f: midi(n), w: 'sq', g: 0.1, lp: 4000 })); },
  tier: (b, i = 1) => { [0, 4, 7, 12].forEach((n, j) => tone(b, j * 0.045, 0.16, { f: midi(72 + n + i * 2), w: 'pulse', g: 0.13, lp: 5000 })); },
  boost: (b, i = 0) => { noise(b, 0, 0.32, { f: 500 + i * 80, f1: 3500, q: 1.4, g: 0.55, a: 0.01, seed: 3 + i }); tone(b, 0, 0.22, { f: 140, f1: 420, w: 'saw', lp: 1200, g: 0.22 }); tone(b, 0, 0.12, { f: 120, f1: 60, g: 0.4 }); },
  charged: b => tone(b, 0, 0.06, { f: 1320, f1: 1760, w: 'tri', g: 0.12 }),
  nope: b => { tone(b, 0, 0.07, { f: 150, w: 'sq', lp: 900, g: 0.2 }); tone(b, 0.08, 0.08, { f: 120, w: 'sq', lp: 900, g: 0.2 }); },
  clink: (b, i = 0) => { const f = midi(76 + PENTA[Math.min(10, i)]); bell(b, 0, f, 0.25, 0.2); tone(b, 0, 0.05, { f: f / 2, w: 'sq', lp: 2500, g: 0.08 }); },
  bank: (b, i = 0) => {
    kick(b, 0, 0.5);
    const ch = [[60, 64, 67], [60, 64, 67, 72], [62, 66, 69, 74, 78], [64, 68, 71, 76, 80, 83]][Math.min(3, i)];
    ch.forEach((n, j) => tone(b, j * 0.03, 0.35 + i * 0.12, { f: midi(n + 12), w: 'saw', lp: 4000, lp1: 800, g: 0.09, det: 0.006 }));
    noise(b, 0.02, 0.3, { f: 5000, mode: 'hp', g: 0.06 + i * 0.03 });
    if (i >= 2) bell(b, 0.12, midi(96), 0.8, 0.15);
  },
  rbank: b => { tone(b, 0, 0.18, { f: 330, f1: 262, w: 'tri', g: 0.16 }); tone(b, 0.09, 0.2, { f: 262, w: 'tri', g: 0.12 }); },
  post: (b, i = 0) => { tone(b, 0, 0.12, { f: 500 + i * 60, f1: 1500, w: 'sine', g: 0.35, curve: 1 }); noise(b, 0, 0.15, { f: 2000, f1: 6000, g: 0.15, seed: i + 1 }); tone(b, 0.07, 0.1, { f: 1760, w: 'tri', g: 0.15 }); },
  distract: b => { bell(b, 0, midi(88), 0.3, 0.25); bell(b, 0.09, midi(84), 0.4, 0.25); for (let i = 0; i < 6; i++) noise(b, 0.3 + i * 0.07 + (i % 2) * 0.02, 0.025, { f: 3000, g: 0.25, seed: i + 40 }); },
  broke: b => { tone(b, 0, 0.5, { f: 900, f1: 110, w: 'saw', lp: 3000, lp1: 300, g: 0.25, curve: 1 }); kick(b, 0, 0.7); bell(b, 0, midi(91), 0.5, 0.2); },
  pop: b => { tone(b, 0, 0.08, { f: 300, f1: 1400, g: 0.6, curve: 1 }); noise(b, 0, 0.12, { f: 2500, g: 0.4 }); },
  snag: b => { tone(b, 0, 0.16, { f: 300, f1: 1100, w: 'tri', g: 0.4, curve: 1, sweep: 0.1 }); tone(b, 0.1, 0.14, { f: 1100, f1: 1600, w: 'sq', lp: 4000, g: 0.1 }); pluck(b, 0.02, midi(67), 0.3, 0.4); },
  caught: b => { tone(b, 0, 0.2, { f: 200, f1: 70, g: 0.6 }); noise(b, 0, 0.35, { f: 3000, f1: 1200, q: 0.6, g: 0.35, shape: k => (1 - k) * (0.6 + 0.4 * Math.sin(k * 60)) }); [67, 63, 60].forEach((n, i) => tone(b, 0.08 + i * 0.1, 0.16, { f: midi(n), f1: midi(n - 1), w: 'sq', lp: 1800, g: 0.12 })); },
  dodge: b => { noise(b, 0, 0.25, { f: 6000, f1: 1500, g: 0.3, q: 2 }); bell(b, 0.03, midi(91), 0.4, 0.2); bell(b, 0.09, midi(96), 0.5, 0.2); },
  rescue: b => [72, 79, 84].forEach((n, i) => marimba(b, i * 0.06, midi(n), 0.3, 0.5)),
  shield: b => { bell(b, 0, 1200, 0.5, 0.3); tone(b, 0, 0.3, { f: 600, f1: 1800, g: 0.2 }); },
  // telegraphs, one voice per move
  warn0: b => { for (let i = 0; i < 3; i++) tone(b, i * 0.16, 0.1, { f: 880, w: 'sq', lp: 2500, g: 0.1, curve: 1 }); tone(b, 0.6, 0.12, { f: 1320, w: 'sq', lp: 3000, g: 0.12 }); },
  warn1: b => { tone(b, 0, 0.5, { f: 220, f1: 440, w: 'tri', g: 0.2, curve: 0.7 }); marimba(b, 0, midi(64), 0.3, 0.4); marimba(b, 0.12, midi(64), 0.3, 0.4); },
  warn2: b => { noise(b, 0, 0.8, { f: 800, f1: 3000, q: 0.8, g: 0.3, shape: k => k * k * (0.7 + 0.3 * Math.sin(k * 90)) }); [76, 72, 76, 72].forEach((n, i) => pluck(b, i * 0.12, midi(n), 0.25, 0.35, 0, 0.8)); },
  warn3: b => { tone(b, 0, 0.18, { f: 440, w: 'sq', lp: 1500, g: 0.12, curve: 0.5 }); tone(b, 0.2, 0.3, { f: 330, w: 'sq', lp: 1500, g: 0.12, curve: 0.5 }); },
  warn4: b => { [60, 64, 67, 71, 74, 78].forEach((n, i) => bell(b, i * 0.11, midi(n + 12), 0.5, 0.12)); },
  warn5: b => { tone(b, 0, 0.16, { f: 660, w: 'sine', g: 0.3 }); tone(b, 0.16, 0.3, { f: 523, w: 'sine', g: 0.3 }); },
  stamp: b => { kick(b, 0, 0.8); noise(b, 0, 0.12, { f: 1200, mode: 'lp', g: 0.6 }); },
  railUp: b => { for (let i = 0; i < 4; i++) { tone(b, i * 0.04, 0.08, { f: 300 + i * 50, w: 'tri', g: 0.2 }); noise(b, i * 0.04, 0.04, { f: 2000, g: 0.2, seed: i }); } },
  roll: b => noise(b, 0, 0.8, { f: 400, f1: 1600, q: 0.7, g: 0.45, shape: k => Math.sin(k * Math.PI) * (0.75 + 0.25 * Math.sin(k * 120)) }),
  insight: b => [72, 76, 79, 83, 86].forEach((n, i) => bell(b, i * 0.03, midi(n), 0.8, 0.12)),
  pad: b => tone(b, 0, 0.3, { f: 250, f1: 900, w: 'tri', g: 0.3, curve: 1 }),
  hypeFull: b => [72, 76, 79, 84, 88, 91].forEach((n, i) => tone(b, i * 0.05, 0.2, { f: midi(n), w: 'pulse', lp: 5000, g: 0.12 })),
  viral: b => {
    noise(b, 0, 0.36, { f: 400, f1: 6000, g: 0.5, shape: k => 0.3 + k * k });
    kick(b, 0, 0.6);
    kick(b, 0.35, 1); crash(b, 0.35, 0.18, 1.2);
    [48, 55, 60, 64, 67, 72].forEach(n => tone(b, 0.35, 1.1, { f: midi(n), w: 'saw', det: 0.008, lp: 6000, lp1: 600, g: 0.09 }));
    for (let i = 0; i < 8; i++) bell(b, 0.4 + i * 0.06, midi(84 + PENTA[i]), 0.3, 0.08);
  },
  tick: b => tone(b, 0, 0.08, { f: 1000, w: 'sq', lp: 3000, g: 0.12 }),
  count: b => { tone(b, 0, 0.25, { f: 440, w: 'sq', lp: 2500, g: 0.16 }); tone(b, 0, 0.25, { f: 220, w: 'tri', g: 0.3 }); },
  go: b => { [69, 73, 76, 81].forEach(n => tone(b, 0, 0.6, { f: midi(n), w: 'saw', det: 0.007, lp: 5000, lp1: 1000, g: 0.1 })); kick(b, 0, 0.8); noise(b, 0, 0.6, { f: 3000, f1: 300, g: 0.2 }); },
  surge: b => { for (let i = 0; i < 2; i++) [65, 69, 72].forEach(n => tone(b, i * 0.18, i ? 0.6 : 0.14, { f: midi(n), w: 'saw', det: 0.01, lp: 3000, g: 0.1, curve: 1 })); },
  alarm: b => { for (let i = 0; i < 3; i++) tone(b, i * 0.3, 0.28, { f: 300, f1: 600, w: 'saw', lp: 1800, g: 0.14, curve: 0.6 }); },
  win: b => {
    const seq = [[67, 0, 0.12], [72, 0.12, 0.12], [76, 0.24, 0.12], [79, 0.36, 0.3], [76, 0.66, 0.12], [79, 0.8, 1.2]];
    for (const [n, t, d] of seq) { tone(b, t, d + 0.1, { f: midi(n), w: 'saw', det: 0.006, lp: 4500, lp1: 1500, g: 0.16, curve: 1, hold: d * 0.5 }); tone(b, t, d + 0.1, { f: midi(n - 12), w: 'sq', lp: 2000, g: 0.08, curve: 1 }); }
    [48, 55, 60, 64].forEach(n => tone(b, 0.8, 1.6, { f: midi(n), w: 'saw', det: 0.008, lp: 2500, lp1: 500, g: 0.08 }));
    kick(b, 0.8, 0.9); crash(b, 0.8, 0.15, 1.8);
    crowd(b, 0.3, 2.6, 0.22);
  },
  lose: b => { [[67, 0], [66, 0.3], [65, 0.6]].forEach(([n, t]) => tone(b, t, 0.3, { f: midi(n - 12), w: 'saw', lp: 1200, g: 0.2, curve: 0.8, a: 0.03 })); tone(b, 0.9, 1, { f: midi(52), f1: midi(51), w: 'saw', lp: 1000, g: 0.2, vib: 0.02, vr: 6, curve: 1, a: 0.03 }); },
  click: b => { tone(b, 0, 0.06, { f: 600, f1: 900, w: 'tri', g: 0.3 }); },
  back: b => tone(b, 0, 0.07, { f: 700, f1: 450, w: 'tri', g: 0.25 }),
  hover: b => tone(b, 0, 0.03, { f: 1200, g: 0.06 }),
  perk: b => { [60, 67, 72, 76, 79].forEach((n, i) => { marimba(b, i * 0.05, midi(n + 12), 0.3, 0.4); }); bell(b, 0.25, midi(96), 0.7, 0.15); noise(b, 0, 0.3, { f: 1000, f1: 5000, g: 0.12 }); },
  rocket: b => noise(b, 0, 0.6, { f: 300, f1: 2500, g: 0.35, shape: k => Math.sin(k * Math.PI) }),
  tally: b => tone(b, 0, 0.03, { f: 1500, w: 'sq', lp: 4000, g: 0.06 }),
};
// Cartoon gibberish instead of voices: a few pitched blips per speaker.
SFX.babbleE = (b, i = 0) => babble(b, 150, i, 'saw');
SFX.babbleD = (b, i = 0) => babble(b, 210, i + 9, 'tri');
function babble(b, base, seed, w) {
  const r = noiseGen(seed * 977 + 5);
  for (let i = 0; i < 5; i++) { const f = base * (1 + r() * 0.25); tone(b, i * 0.075, 0.065, { f, f1: f * (1 + r() * 0.2), w, lp: 1400, g: w === 'saw' ? 0.12 : 0.22, a: 0.01, curve: 1 }); }
}
export function crowd(b, at, dur, g) {
  for (let i = 0; i < 4; i++) noise(b, at, dur, { f: 700 + i * 450, f1: 600 + i * 400, q: 1.5, g: g * 0.6, seed: 100 + i, pan: (i - 1.5) / 2, shape: k => Math.min(1, k * 6) * (1 - k) ** 1.5 * (0.8 + 0.2 * Math.sin(k * 40 + i)) });
}
const LEN = { win: 3.2, lose: 2, viral: 1.8, gold: 1.1, warn2: 0.9, warn4: 1.3, insight: 1, roll: 0.85, surge: 0.9, alarm: 1, perk: 1, bank: 1.1, hypeFull: 0.6, distract: 0.8, warn0: 0.8 };
export const VARIANTS = { grab: 11, token: 8, clink: 11, tier: 4, bank: 4, boost: 3, post: 3, babbleE: 3, babbleD: 3 };

export function renderSfx(name, i = 0, sr = 44100) {
  const b = new Bus(LEN[name] ?? 0.75, sr);
  SFX[name](b, i);
  const d = b.ch[0];
  let end = d.length;
  while (end > 1 && Math.abs(d[end - 1]) < 1e-4) end--;
  // Level every effect to its place in the mix.
  let sum = 0, peak = 1e-6;
  const win = Math.min(end, Math.round(sr * 0.4));
  for (let j = 0; j < end; j++) { const v = Math.abs(d[j]); if (v > peak) peak = v; if (j < win) sum += v * v; }
  const rms = Math.sqrt(sum / Math.max(1, win)) || 1e-6;
  const g = Math.min(10 ** ((LEVEL[name] ?? -20) / 20) / rms, 1.4 / peak);
  for (let j = 0; j < end; j++) d[j] = Math.tanh(d[j] * g);
  return d.slice(0, end);
}
const LEVEL = { grab: -21, token: -27, gold: -16, goldSoon: -22, land: -21, cell: -20, tier: -20, boost: -19, charged: -32, nope: -27, clink: -25, bank: -17,
  rbank: -28, post: -20, distract: -20, broke: -16, pop: -18, snag: -18, caught: -16, dodge: -19, rescue: -19, shield: -20,
  warn0: -22, warn1: -23, warn2: -21, warn3: -23, warn4: -21, warn5: -22, stamp: -19, railUp: -23, roll: -21, insight: -22, pad: -23,
  hypeFull: -19, viral: -15, tick: -25, count: -20, go: -16, surge: -18, alarm: -19, win: -15, lose: -18, click: -24, back: -25, hover: -36,
  perk: -18, rocket: -23, tally: -32, babbleE: -27, babbleD: -27 };

// ---------------------------------------------------------------- music
// One theme, five arrangements. Each renders as three equal-length stems
// (base, drive, hype) that the game fades with the action.
export const BPM = 120;
const SONGS = [
  // key root, progression [root offset, minor?], lead voice, comp voice
  { root: 60, prog: [[0, 0], [7, 0], [9, 1], [5, 0], [0, 0], [7, 0], [5, 0], [7, 0]], lead: 'pulse', comp: 'pluck', swing: 0 },      // keynote: bright C
  { root: 57, prog: [[0, 1], [0, 1], [8, 0], [10, 0], [0, 1], [3, 0], [8, 0], [7, 0]], lead: 'twang', comp: 'pluck', swing: 0.12, gallop: 1 }, // desert
  { root: 62, prog: [[0, 1], [5, 0], [10, 0], [3, 0], [8, 0], [5, 1], [10, 0], [7, 0]], lead: 'keys', comp: 'keys', swing: 0.16, seventh: 1 }, // fog lounge
  { root: 64, prog: [[0, 1], [8, 0], [3, 0], [10, 0], [0, 1], [8, 0], [5, 1], [7, 0]], lead: 'bell', comp: 'bell', swing: 0 },       // arctic
  { root: 58, prog: [[0, 0], [9, 1], [5, 0], [7, 0], [4, 1], [9, 1], [2, 1], [7, 0]], lead: 'saw', comp: 'saw', swing: 0 },        // orbit
  { root: 65, prog: [[0, 0], [9, 1], [2, 1], [7, 0], [0, 0], [9, 1], [5, 0], [7, 0]], lead: 'keys', comp: 'pluck', swing: 0.14, seventh: 1, calm: 1 }, // menu
];
// Melody in scale-free chord-relative steps: [16th, degree, len]. Degrees index chord tones then extensions.
const HOOK_A = [[0, 2, 2], [3, 2, 1], [4, 3, 2], [6, 4, 2], [8, 3, 3], [11, 2, 1], [12, 1, 2], [14, 2, 2]];
const HOOK_B = [[0, 4, 3], [3, 3, 1], [4, 2, 2], [6, 3, 2], [8, 1, 4], [12, 0, 2], [14, 1, 2]];
const HOOK_C = [[0, 3, 2], [2, 3, 1], [3, 4, 1], [4, 5, 3], [8, 4, 2], [10, 3, 2], [12, 4, 4]];
const HOOK_D = [[0, 5, 2], [2, 4, 2], [4, 3, 2], [6, 2, 2], [8, 3, 6]];
const FORM = [HOOK_A, HOOK_B, HOOK_A, HOOK_C, HOOK_A, HOOK_B, HOOK_C, HOOK_D];

function chordTones(root, [off, minor], seventh) {
  let r = root + off; if (r > root + 6) r -= 12;
  const third = minor ? 3 : 4;
  return [r, r + third, r + 7, r + (!seventh ? 12 : minor || off === 7 || off === 10 ? 10 : 11)];
}
function leadNote(tones, deg) {
  const [r, t, f] = tones;
  const set = [r, t, f, r + 12, t + 12, f + 12, r + 24];
  return set[deg] + 12;
}

export function lead(b, kind, at, n, dur, g, pan = 0) {
  const f = midi(n);
  switch (kind) {
    case 'pulse': tone(b, at, dur + 0.08, { f, w: 'pulse', lp: 3800, lp1: 1400, g: g * 0.8, hold: dur * 0.5, curve: 1.5, vib: 0.004, pan }); break;
    case 'twang': pluck(b, at, f, Math.max(0.35, dur + 0.2), g * 1.8, pan, 0.9); tone(b, at, dur, { f: f * 0.97, f1: f, sweep: 0.05, w: 'tri', g: g * 0.5, pan }); break;
    case 'keys': b.add(at, dur + 0.3, t => Math.sin(TAU * f * t + 1.2 * Math.exp(-t * 6) * Math.sin(TAU * f * t)) * Math.exp(-t * 3.5) * Math.min(1, t / 0.004) * Math.min(1, (dur + 0.3 - t) / 0.05), g * 1.1, pan); break;
    case 'bell': bell(b, at, f, Math.max(0.5, dur + 0.3), g * 0.9, pan); tone(b, at, dur, { f, w: 'tri', g: g * 0.4, pan }); break;
    default: tone(b, at, dur + 0.1, { f, w: 'saw', det: 0.008, lp: 5000, lp1: 1500, g: g * 0.75, hold: dur * 0.6, curve: 1.5, a: 0.01, vib: 0.005, pan });
      tone(b, at, dur + 0.1, { f: f / 2, w: 'saw', det: -0.006, lp: 2500, g: g * 0.35, hold: dur * 0.6, pan: -pan });
  }
}
function bass(b, at, n, dur, g, kind) {
  const f = midi(n);
  tone(b, at, dur, { f, w: kind === 'keys' ? 'tri' : 'saw', lp: 900, lp1: 180, g, hold: dur * 0.4, curve: 1.2 });
  tone(b, at, dur, { f, w: 'sine', g: g * 0.9, hold: dur * 0.5, curve: 1 });
}
function pad(b, at, notes, dur, g, bright = 1200) {
  notes.forEach((n, i) => tone(b, at, dur, { f: midi(n), w: 'saw', det: 0.007, lp: bright, g, a: Math.min(0.25, dur / 3), hold: dur * 0.5, curve: 1, pan: (i % 2 ? 0.5 : -0.5), ph: i * 0.21 }));
}
export { bass, pad, chordTones, leadNote, SONGS, FORM };

function reverb(b, mix = 0.18) {
  // Cheap stereo smear: a few cross-fed taps, wrapped for seamless loops.
  const [L, R] = b.ch, n = b.n, taps = [0.031, 0.047, 0.071, 0.113, 0.173, 0.251].map(s => Math.round(s * b.sr));
  const oL = new Float32Array(n), oR = new Float32Array(n);
  taps.forEach((d, i) => {
    const g = mix * (1 - i / taps.length) * 0.6, src = i % 2 ? L : R, dst = i % 2 ? oR : oL, d2 = d + i * 37;
    for (let j = 0; j < n; j++) dst[(j + d2) % n] += src[j] * g;
  });
  for (let j = 0; j < n; j++) { L[j] += oL[j]; R[j] += oR[j]; }
}

// Pre-render one-shots so a whole song mixes quickly.
function kit(sr) {
  const one = (sec, fn) => { const b = new Bus(sec, sr); fn(b); return b.ch[0]; };
  return { k: one(0.32, b => kick(b, 0, 1)), s: one(0.2, b => snare(b, 0, 1)), c: one(0.2, b => clap(b, 0, 1)), h: one(0.05, b => hat(b, 0, 1)), o: one(0.22, b => hat(b, 0, 1, true)) };
}

export function renderSong(idx, sr = 32000, only) {
  const S = SONGS[idx], beat = 60 / BPM, six = beat / 4, bar = beat * 4, bars = 8;
  const K = kit(sr), out = {};
  const T16 = (i, s) => i * bar + s * six + (s % 2 ? S.swing * six : 0) + (S.swing && s % 4 === 2 ? S.swing * six * 0.5 : 0);
  const cache = new Map();
  const cached = (key, sec, fn) => { let v = cache.get(key); if (!v) { const b = new Bus(sec, sr); fn(b); v = b.ch[0]; cache.set(key, v); } return v; };
  const mk = name => { const b = new Bus(bar * bars, sr, 2); b.wrap = true; out[name] = b; return b; };
  const want = n => !only || only.includes(n);
  const base = want('base') && mk('base'), drive = want('drive') && mk('drive'), hype = want('hype') && mk('hype');

  for (let i = 0; i < bars; i++) {
    const ch = S.prog[i], tones = chordTones(S.root, ch, S.seventh), r = tones[0];
    const B = (s, n, len, g, dst = base) => dst.mix(cached(`b${n}:${len}`, len * six + 0.02, b => bass(b, 0, n, len * six, 0.5, S.lead)), T16(i, s), g);
    if (base) {
      if (S.calm) { base.mix(K.k, T16(i, 0), 0.5); base.mix(K.k, T16(i, 10), 0.35); base.mix(K.c, T16(i, 4), 0.18); base.mix(K.c, T16(i, 12), 0.18); }
      else {
        for (const s of S.gallop ? [0, 6, 8] : S.seventh ? [0, 7, 10] : [0, 4, 8, 12]) base.mix(K.k, T16(i, s), 0.62);
        for (let s = 2; s < 16; s += 4) base.mix(K.h, T16(i, s), 0.22, 0.3);
      }
      if (S.calm) for (let s = 2; s < 16; s += 4) base.mix(K.h, T16(i, s), 0.1, -0.3);
      const bn = r - 24 + (r - 24 < 33 ? 12 : 0);
      if (S.calm || S.seventh) { B(0, bn, 5, 0.5); B(7, bn + 7, 2, 0.4); B(10, bn, 3, 0.45); B(14, bn + 12, 2, 0.3); }
      else if (S.gallop) for (const s of [0, 3, 4, 6, 8, 11, 12, 14]) B(s, s % 8 === 6 ? bn + 7 : bn, 2, 0.42);
      else for (let s = 0; s < 16; s += 2) B(s, s % 4 === 2 ? bn + 12 : bn, 2, 0.4);
      base.mix(cached(`p${r}${ch[1]}`, bar, b => pad(b, 0, tones.slice(0, 3), bar, 0.05, S.calm ? 900 : 1300)), i * bar, 1, 0);
      // comp
      const compPat = S.comp === 'bell' || S.comp === 'saw' ? [0, 2, 4, 6, 8, 10, 12, 14] : S.comp === 'keys' ? [0, 6, 10] : [2, 6, 10, 14];
      compPat.forEach((s, j) => {
        if (S.comp === 'keys') tones.forEach((n, q) => base.mix(cached(`c${n}`, 0.7, b => lead(b, 'keys', 0, n, 0.3, 0.2)), T16(i, s) + q * 0.008, 0.32, q % 2 ? 0.4 : -0.4));
        else if (S.comp === 'pluck') tones.slice(0, 3).forEach((n, q) => base.mix(cached(`c${n}`, 0.3, b => pluck(b, 0, midi(n + 12), 0.3, 0.5, 0, 0.6)), T16(i, s) + q * 0.012, 0.3, -0.35));
        else { const n = tones[[0, 1, 2, 3, 2, 1, 2, 3][j]] + 12; base.mix(cached(`c${n}`, 0.4, b => S.comp === 'bell' ? bell(b, 0, midi(n), 0.4, 0.3) : tone(b, 0, 0.2, { f: midi(n), w: 'saw', lp: 3000, lp1: 500, g: 0.25 })), T16(i, s), 0.4, j % 2 ? 0.45 : -0.45); }
      });
      if (S.calm && (i % 2 === 0 || i > 3)) for (const [s, d] of FORM[i]) if (s % 4 === 0 || i > 3) { const n = leadNote(tones, d) - 12; base.mix(cached(`m${n}`, 0.8, b => marimba(b, 0, midi(n + 12), 0.5, 0.5)), T16(i, s), 0.4, 0.2); }
    }
    if (drive) {
      for (const s of [4, 12]) { drive.mix(K.s, T16(i, s), 0.42); drive.mix(K.c, T16(i, s), 0.3, -0.1); }
      for (let s = 0; s < 16; s++) if (s % 2 || S.lead === 'saw') drive.mix(K.h, T16(i, s), s % 4 === 2 ? 0.16 : 0.1, -0.25);
      if (i % 4 === 3) for (const s of [13, 14, 15]) drive.mix(K.s, T16(i, s), 0.25 + (s - 13) * 0.06, 0.2);
      for (const [s, d, l] of FORM[i]) {
        let n = leadNote(tones, d); while (n > 88) n -= 12; while (n < 67) n += 12;
        drive.mix(cached(`l${n}:${l}`, l * six + 0.6, b => lead(b, S.lead, 0, n, l * six * 0.9, 0.3)), T16(i, s), 0.62, 0.1);
      }
    }
    if (hype) {
      for (let s = 0; s < 16; s++) { const n = tones[[0, 2, 1, 3, 2, 3, 1, 2][s % 8]] + 24 - (s % 8 > 5 ? 12 : 0); hype.mix(cached(`a${n}`, 0.14, b => tone(b, 0, 0.13, { f: midi(n), w: 'pulse', lp: 6000, lp1: 1500, g: 0.2 })), T16(i, s), 0.42, s % 2 ? 0.6 : -0.6); }
      for (let s = 2; s < 16; s += 4) hype.mix(K.o, T16(i, s), 0.16, 0.3);
      for (const s of [0, 3, 6, 10, 12]) hype.mix(cached(`st${r}${ch[1]}`, 0.3, b => tones.slice(0, 3).forEach(n => tone(b, 0, 0.28, { f: midi(n + 12), w: 'saw', det: 0.01, lp: 5000, lp1: 900, g: 0.12 }))), T16(i, s), 0.55);
      if (S.gallop || S.seventh) for (const s of [4, 12]) hype.mix(K.k, T16(i, s), 0.4);
    }
  }
  for (const k in out) {
    reverb(out[k], k === 'base' ? 0.22 : 0.3);
    let sum = 0;
    for (const c of out[k].ch) for (let j = 0; j < c.length; j++) sum += c[j] * c[j];
    const g = 10 ** ({ base: -21, drive: -21, hype: -25 }[k] / 20) / (Math.sqrt(sum / (out[k].n * 2)) || 1);
    for (const c of out[k].ch) for (let j = 0; j < c.length; j++) c[j] = Math.tanh(c[j] * g);
  }
  return out;
}
