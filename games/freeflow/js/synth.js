// Every sound in the game is synthesised here into plain sample arrays.
// The same bank feeds live playback and offline rendering for capture.

export const RATE = 32000;
const TAU = Math.PI * 2;
function rng(seed) { let s = (seed * 2654435761) >>> 0 || 7; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const buf = sec => new Float32Array(Math.ceil(sec * RATE));

// state-variable filter
class SVF {
  constructor() { this.a = 0; this.b = 0; }
  run(x, f, q = 0.7) {
    const g = Math.tan(Math.PI * Math.min(f, RATE * 0.45) / RATE), k = 1 / q, a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2;
    const v3 = x - this.b, v1 = a1 * this.a + a2 * v3, v2 = this.b + a2 * this.a + a3 * v3;
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.lp = v2; this.bp = v1; this.hp = x - k * v1 - v2; return this;
  }
}
const expd = (t, d) => Math.exp(-t / d);
const att = (t, a) => (t < a ? t / a : 1);

/** Sine or other wave sweeping from f0 to f1. */
function tone(o, { at = 0, f0, f1 = f0, sweep = 0.1, dur = 0.3, a = 0.002, d = dur / 4, g = 1, wave = 'sin', hold = 0, vib = 0, vibHz = 6 }) {
  let ph = 0; const s0 = Math.floor(at * RATE), n = Math.min(o.length - s0, Math.floor(dur * RATE));
  for (let i = 0; i < n; i++) {
    const t = i / RATE, k = Math.min(1, t / sweep), f = f0 * Math.pow(f1 / f0, k) * (vib ? 1 + vib * Math.sin(t * vibHz * TAU) : 1);
    ph = (ph + f / RATE) % 1;
    const v = wave === 'sin' ? Math.sin(ph * TAU) : wave === 'saw' ? ph * 2 - 1 : wave === 'sq' ? (ph < 0.5 ? 0.7 : -0.7) : wave === 'tri' ? 1 - 4 * Math.abs(ph - 0.5) : Math.sin(ph * TAU + Math.sin(ph * TAU * 2) * 1.5);
    o[s0 + i] += v * g * att(t, a) * (t < hold ? 1 : expd(t - hold, d)) * Math.min(1, (n - i) / 200);
  }
  return o;
}
/** Filtered noise with a moving cutoff. */
function noise(o, r, { at = 0, f0 = 1000, f1 = f0, sweep, dur = 0.3, a = 0.002, d = dur / 4, g = 1, q = 0.8, type = 'bp', hold = 0, am = 0, amHz = 30 }) {
  const F = new SVF(), s0 = Math.floor(at * RATE), n = Math.min(o.length - s0, Math.floor(dur * RATE)); sweep ??= dur;
  for (let i = 0; i < n; i++) {
    const t = i / RATE, f = f0 * Math.pow(f1 / f0, Math.min(1, t / sweep));
    F.run(r() * 2 - 1, f, q);
    o[s0 + i] += F[type] * g * att(t, a) * (t < hold ? 1 : expd(t - hold, d)) * (am ? 1 - am * (0.5 + 0.5 * Math.sin(t * amHz * TAU)) : 1) * Math.min(1, (n - i) / 200);
  }
  return o;
}
function finish(o, peak = 0.9, drive = 0) {
  if (drive) for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * drive);
  let m = 1e-6; for (let i = 0; i < o.length; i++) m = Math.max(m, Math.abs(o[i]));
  const k = peak / m; for (let i = 0; i < o.length; i++) o[i] *= k;
  return o;
}
/** Make a seamless loop by cross-fading the tail into the head. */
function loop(o, fade = 0.25) {
  const n = Math.floor(fade * RATE), out = o.slice(0, o.length - n);
  for (let i = 0; i < n; i++) { const k = i / n; out[i] = o[i] * Math.sqrt(k) + o[out.length + i] * Math.sqrt(1 - k); }
  return out;
}
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// ---------- effects ----------
// Each recipe: (r, variant) => samples. `n` variants are rendered.
const SFX = {
  swing: [4, (r, v) => { const o = buf(0.22); noise(o, r, { f0: 500 + v * 90, f1: 2200 + r() * 800, sweep: 0.08, dur: 0.2, a: 0.04, d: 0.04, q: 1.6 }); return finish(o, 0.35); }],
  hit: [5, (r, v) => { const o = buf(0.3), p = 0.9 + v * 0.06;
    tone(o, { f0: 190 * p, f1: 55, sweep: 0.07, dur: 0.25, d: 0.06, g: 1.2 });
    noise(o, r, { f0: 2600 * p, f1: 900, dur: 0.12, d: 0.022, g: 1.6, q: 0.9 });
    noise(o, r, { f0: 700, dur: 0.15, d: 0.03, g: 1.2, type: 'lp' });
    noise(o, r, { f0: 5000, dur: 0.03, d: 0.006, g: 0.6, type: 'hp' });
    return finish(o, 0.8, 2.2); }],
  heavy: [3, (r, v) => { const o = buf(0.9), p = 0.92 + v * 0.08;
    tone(o, { f0: 160 * p, f1: 34, sweep: 0.18, dur: 0.8, d: 0.2, g: 1.6 });
    noise(o, r, { f0: 3500, f1: 300, sweep: 0.4, dur: 0.7, d: 0.12, g: 1.5, type: 'lp' });
    noise(o, r, { f0: 1800 * p, dur: 0.1, d: 0.025, g: 2 });
    noise(o, r, { f0: 6000, dur: 0.05, d: 0.01, g: 0.8, type: 'hp' });
    return finish(o, 0.95, 3); }],
  // a brawler's power strike: a crack and a short body thump
  crunch: [4, (r, v) => { const o = buf(0.45), p = 0.9 + v * 0.07;
    tone(o, { f0: 170 * p, f1: 42, sweep: 0.1, dur: 0.4, d: 0.1, g: 1.5 });
    noise(o, r, { f0: 3200 * p, f1: 700, sweep: 0.12, dur: 0.25, d: 0.05, g: 1.8 });
    noise(o, r, { at: 0.012, f0: 1400, dur: 0.08, d: 0.015, g: 1.4, q: 2 });
    noise(o, r, { f0: 900, f1: 200, dur: 0.35, d: 0.08, g: 1.2, type: 'lp' });
    return finish(o, 0.9, 2.8); }],
  thud: [3, (r, v) => { const o = buf(0.5), p = 0.9 + v * 0.1;
    tone(o, { f0: 110 * p, f1: 38, sweep: 0.12, dur: 0.45, d: 0.11, g: 1.6 });
    noise(o, r, { f0: 500, f1: 150, dur: 0.4, d: 0.08, g: 1.6, type: 'lp' });
    noise(o, r, { at: 0.09, f0: 400, dur: 0.2, d: 0.04, g: 0.6, type: 'lp' });
    return finish(o, 0.75, 2); }],
  grab: [2, (r, v) => { const o = buf(0.25);
    noise(o, r, { f0: 1800 + v * 400, f1: 900, dur: 0.06, d: 0.012, g: 1.5 });
    noise(o, r, { at: 0.03, f0: 700, f1: 1500, dur: 0.2, a: 0.04, d: 0.05, g: 0.7, q: 1.2 });
    return finish(o, 0.5); }],
  hurt: [3, (r, v) => { const o = buf(0.4);
    tone(o, { f0: 130 + v * 15, f1: 45, sweep: 0.12, dur: 0.35, d: 0.09, g: 1.4 });
    noise(o, r, { f0: 1200, f1: 300, dur: 0.25, d: 0.06, g: 1.5, type: 'lp' });
    tone(o, { f0: 98, f1: 80, dur: 0.2, d: 0.06, g: 0.3, wave: 'saw' });
    return finish(o, 0.85, 2.5); }],
  ko: [2, (r, v) => { const o = buf(1.1);
    tone(o, { f0: 220 - v * 30, f1: 30, sweep: 0.3, dur: 1, d: 0.25, g: 1.5 });
    noise(o, r, { f0: 5000, f1: 200, sweep: 0.7, dur: 1, d: 0.2, g: 1.3, type: 'lp' });
    tone(o, { f0: 1200, f1: 300, sweep: 0.25, dur: 0.4, d: 0.08, g: 0.25, wave: 'fm' });
    return finish(o, 0.95, 3); }],
  block: [3, (r, v) => { const o = buf(0.35), f = 620 + v * 70;
    for (const [m, g] of [[1, 1], [1.51, 0.6], [2.37, 0.4], [3.1, 0.25]]) tone(o, { f0: f * m, dur: 0.33, d: 0.06, g });
    noise(o, r, { f0: 3000, dur: 0.06, d: 0.012, g: 1.5 }); tone(o, { f0: 150, f1: 80, dur: 0.1, d: 0.03 });
    return finish(o, 0.55); }],
  armor: [2, (r, v) => { const o = buf(0.3);
    tone(o, { f0: 310 + v * 40, dur: 0.25, d: 0.05, wave: 'fm' }); tone(o, { f0: 467, dur: 0.2, d: 0.04, g: 0.6 }); tone(o, { f0: 110, f1: 60, dur: 0.2, d: 0.05, g: 1.5 });
    return finish(o, 0.6, 1.5); }],
  counter: [1, r => { const o = buf(0.6);
    tone(o, { f0: 1760, dur: 0.5, d: 0.12, g: 0.5 }); tone(o, { f0: 2637, dur: 0.5, d: 0.1, g: 0.35 }); tone(o, { at: 0.05, f0: 3520, dur: 0.5, d: 0.12, g: 0.25 });
    noise(o, r, { f0: 1500, f1: 7000, sweep: 0.1, dur: 0.2, a: 0.01, d: 0.05, g: 0.8, q: 2 });
    tone(o, { f0: 200, f1: 60, dur: 0.2, d: 0.05 });
    return finish(o, 0.7); }],
  perfect: [1, r => { const o = buf(1.0);
    [76, 83, 88, 95].forEach((m, i) => tone(o, { at: i * 0.035, f0: mtof(m), dur: 0.8, d: 0.2, g: 0.4 }));
    noise(o, r, { f0: 6000, f1: 400, sweep: 0.5, dur: 0.7, a: 0.02, d: 0.18, g: 0.7, q: 1.5 });
    tone(o, { f0: 120, f1: 40, sweep: 0.4, dur: 0.7, d: 0.2, g: 0.8 });
    return finish(o, 0.7); }],
  warn: [1, () => { const o = buf(0.25); tone(o, { f0: 1320, f1: 1760, sweep: 0.05, dur: 0.2, d: 0.05, wave: 'tri' }); tone(o, { at: 0.06, f0: 2640, dur: 0.15, d: 0.04, g: 0.4 }); return finish(o, 0.32); }],
  danger: [1, () => { const o = buf(0.45); for (let i = 0; i < 2; i++) { tone(o, { at: i * 0.13, f0: 330, f1: 300, dur: 0.12, hold: 0.06, d: 0.02, wave: 'saw', g: 0.6 }); tone(o, { at: i * 0.13, f0: 466, f1: 440, dur: 0.12, hold: 0.06, d: 0.02, wave: 'sq', g: 0.4 }); }
    const F = new SVF(); for (let i = 0; i < o.length; i++) o[i] = F.run(o[i], 2200).lp; return finish(o, 0.4); }],
  aim: [1, () => { const o = buf(0.3); tone(o, { f0: 500, f1: 1100, sweep: 0.25, dur: 0.3, a: 0.05, hold: 0.15, d: 0.04, wave: 'tri' }); return finish(o, 0.2); }],
  evade: [3, (r, v) => { const o = buf(0.35); noise(o, r, { f0: 2400 - v * 300, f1: 500, sweep: 0.25, dur: 0.33, a: 0.03, d: 0.08, q: 1.2 }); return finish(o, 0.45); }],
  dash: [3, (r, v) => { const o = buf(0.6); noise(o, r, { f0: 300, f1: 2500 + v * 400, sweep: 0.2, dur: 0.55, a: 0.06, d: 0.13, q: 1 }); tone(o, { f0: 90, f1: 50, dur: 0.3, d: 0.08, g: 0.5 }); return finish(o, 0.5); }],
  vanish: [2, (r, v) => { const o = buf(0.3); for (let i = 0; i < 4; i++) tone(o, { at: i * 0.035, f0: 2400 - i * 350 + v * 200, f1: 900, sweep: 0.04, dur: 0.06, d: 0.02, wave: 'tri', g: 0.6 }); noise(o, r, { f0: 5000, f1: 1500, dur: 0.2, d: 0.05, g: 0.6 }); return finish(o, 0.4); }],
  bolt: [4, (r, v) => { const o = buf(0.3), p = 0.9 + v * 0.08;
    tone(o, { f0: 1500 * p, f1: 220, sweep: 0.16, dur: 0.28, d: 0.07, wave: 'fm' }); tone(o, { f0: 760 * p, f1: 140, sweep: 0.14, dur: 0.25, d: 0.06, wave: 'saw', g: 0.3 });
    noise(o, r, { f0: 4000, f1: 1200, dur: 0.15, d: 0.04, g: 0.5 }); return finish(o, 0.42); }],
  pop: [3, (r, v) => { const o = buf(0.5); noise(o, r, { f0: 3000 - v * 400, f1: 200, sweep: 0.3, dur: 0.48, d: 0.1, type: 'lp' }); tone(o, { f0: 140, f1: 45, dur: 0.3, d: 0.07 }); return finish(o, 0.55, 2); }],
  boom: [3, (r, v) => { const o = buf(2.4);
    tone(o, { f0: 110 - v * 10, f1: 26, sweep: 0.6, dur: 2, d: 0.5, g: 1.6 });
    noise(o, r, { f0: 4000, f1: 120, sweep: 1.4, dur: 2.3, d: 0.5, g: 1.8, type: 'lp' });
    noise(o, r, { f0: 180, dur: 2.3, a: 0.05, d: 0.7, g: 3, type: 'lp', am: 0.5, amHz: 9 + v * 3 });
    for (let i = 0; i < 14; i++) noise(o, r, { at: 0.1 + r() * 1.2, f0: 800 + r() * 2500, dur: 0.05, d: 0.01, g: 0.25 * r() });
    return finish(o, 1, 2.5); }],
  charge: [1, r => { const o = buf(1.6);
    tone(o, { f0: 110, f1: 440, sweep: 1.3, dur: 1.6, a: 0.5, hold: 1.2, d: 0.12, wave: 'saw', g: 0.35, vib: 0.02, vibHz: 14 });
    tone(o, { f0: 220, f1: 1320, sweep: 1.3, dur: 1.6, a: 0.6, hold: 1.2, d: 0.12, g: 0.5, vib: 0.03, vibHz: 22 });
    tone(o, { f0: 331, f1: 1980, sweep: 1.3, dur: 1.6, a: 0.7, hold: 1.2, d: 0.1, g: 0.25 });
    noise(o, r, { f0: 400, f1: 5000, sweep: 1.3, dur: 1.6, a: 0.9, hold: 1.2, d: 0.1, g: 0.8, q: 2 });
    return finish(o, 0.5); }],
  beam: [1, r => { const o = buf(2.2);
    tone(o, { f0: 300, f1: 50, sweep: 0.3, dur: 1, d: 0.3, g: 1.5 });
    noise(o, r, { f0: 6000, f1: 900, sweep: 0.5, dur: 2.1, hold: 1.1, d: 0.3, g: 1.2, type: 'lp', am: 0.3, amHz: 37 });
    noise(o, r, { f0: 2500, dur: 2.1, hold: 1.0, d: 0.3, g: 0.5, q: 3, am: 0.6, amHz: 23 });
    tone(o, { f0: 82, f1: 73, sweep: 1.5, dur: 2.1, hold: 1.1, d: 0.3, wave: 'saw', g: 0.5, vib: 0.03, vibHz: 11 });
    tone(o, { f0: 660, f1: 600, sweep: 1.5, dur: 2, hold: 1.0, d: 0.25, wave: 'fm', g: 0.15, vib: 0.02, vibHz: 17 });
    return finish(o, 0.9, 2); }],
  burst: [1, r => { const o = buf(1.2); tone(o, { f0: 400, f1: 40, sweep: 0.4, dur: 1, d: 0.25, g: 1.3 }); noise(o, r, { f0: 600, f1: 5000, sweep: 0.15, dur: 1.1, d: 0.22, g: 1.2, type: 'lp' }); tone(o, { f0: 900, f1: 200, sweep: 0.5, dur: 0.8, d: 0.2, wave: 'fm', g: 0.3 }); return finish(o, 0.85, 2); }],
  quake: [1, r => { const o = buf(3.2);
    tone(o, { f0: 90, f1: 22, sweep: 1.2, dur: 3, d: 0.9, g: 2 });
    noise(o, r, { f0: 6000, f1: 100, sweep: 2, dur: 3.1, d: 0.8, g: 1.6, type: 'lp' });
    noise(o, r, { f0: 120, dur: 3.1, a: 0.1, hold: 0.8, d: 0.7, g: 4, type: 'lp' });
    return finish(o, 1, 3); }],
  rock: [3, (r, v) => { const o = buf(1.6);
    tone(o, { f0: 90 + v * 10, f1: 35, sweep: 0.2, dur: 0.8, d: 0.2, g: 1.3 });
    noise(o, r, { f0: 2500, f1: 250, sweep: 0.5, dur: 1.5, d: 0.3, g: 1.4, type: 'lp' });
    for (let i = 0; i < 26; i++) { const at = Math.pow(r(), 1.6) * 1.3; noise(o, r, { at, f0: 300 + r() * 1800, dur: 0.08, d: 0.015, g: 1.2 * (1 - at / 1.5), q: 2 }); }
    return finish(o, 0.85, 2); }],
  splash: [1, r => { const o = buf(1.2); noise(o, r, { f0: 1200, f1: 3000, dur: 1.1, a: 0.02, d: 0.3, q: 0.6 }); noise(o, r, { f0: 400, dur: 0.5, d: 0.12, type: 'lp' }); return finish(o, 0.5); }],
  land: [2, r => { const o = buf(0.25); tone(o, { f0: 100, f1: 50, dur: 0.2, d: 0.05 }); noise(o, r, { f0: 600, dur: 0.2, d: 0.04, type: 'lp' }); return finish(o, 0.35); }],
  hex: [1, () => { const o = buf(1); [0, 1, 6, 11].forEach((s, i) => tone(o, { at: i * 0.05, f0: mtof(72 + s), f1: mtof(60 + s), sweep: 0.8, dur: 0.8, a: 0.02, d: 0.25, g: 0.4, vib: 0.04, vibHz: 9 })); return finish(o, 0.45); }],
  stun: [1, () => { const o = buf(0.6); tone(o, { f0: 1400, f1: 700, sweep: 0.5, dur: 0.6, d: 0.18, vib: 0.08, vibHz: 18, wave: 'tri' }); return finish(o, 0.3); }],
  power: [1, r => { const o = buf(2.6);
    tone(o, { f0: 55, f1: 220, sweep: 1.5, dur: 1.6, a: 1.2, hold: 1.5, d: 0.05, wave: 'saw', g: 0.5 });
    tone(o, { f0: 82.5, f1: 330, sweep: 1.5, dur: 1.6, a: 1.2, hold: 1.5, d: 0.05, wave: 'saw', g: 0.4 });
    noise(o, r, { f0: 200, f1: 6000, sweep: 1.5, dur: 1.6, a: 1.3, hold: 1.5, d: 0.04, g: 1, q: 1.5 });
    return finish(o, 0.6); }],
  awaken: [1, r => { const o = buf(3);
    tone(o, { f0: 140, f1: 30, sweep: 0.5, dur: 2.5, d: 0.6, g: 1.6 });
    noise(o, r, { f0: 7000, f1: 300, sweep: 1.5, dur: 2.8, d: 0.6, g: 1.2, type: 'lp' });
    for (const m of [52, 59, 64, 68, 71, 76]) { tone(o, { f0: mtof(m), dur: 2.8, a: 0.02, hold: 0.4, d: 0.7, wave: 'saw', g: 0.12 }); tone(o, { f0: mtof(m) * 1.006, dur: 2.8, a: 0.02, hold: 0.4, d: 0.7, wave: 'saw', g: 0.12 }); }
    return finish(o, 0.95, 1.5); }],
  ready: [1, () => { const o = buf(0.8); [76, 83, 88].forEach((m, i) => { tone(o, { at: i * 0.07, f0: mtof(m), dur: 0.6, d: 0.15, wave: 'tri', g: 0.6 }); tone(o, { at: i * 0.07, f0: mtof(m + 12), dur: 0.4, d: 0.08, g: 0.2 }); }); return finish(o, 0.4); }],
  flow: [1, r => { const o = buf(0.6); noise(o, r, { f0: 800, f1: 5000, sweep: 0.3, dur: 0.55, a: 0.15, d: 0.1, q: 3 }); tone(o, { f0: mtof(64), f1: mtof(76), sweep: 0.2, dur: 0.5, a: 0.05, d: 0.12, g: 0.4, wave: 'tri' }); return finish(o, 0.3); }],
  chime: [1, () => { const o = buf(0.5); tone(o, { f0: mtof(76), dur: 0.5, d: 0.1, wave: 'tri' }); tone(o, { f0: mtof(88), dur: 0.3, d: 0.05, g: 0.3 }); return finish(o, 0.25); }],
  refuse: [1, () => { const o = buf(0.2); tone(o, { f0: 150, dur: 0.07, hold: 0.04, d: 0.01, wave: 'sq' }); tone(o, { at: 0.09, f0: 120, dur: 0.09, hold: 0.05, d: 0.01, wave: 'sq' }); const F = new SVF(); for (let i = 0; i < o.length; i++) o[i] = F.run(o[i], 900).lp; return finish(o, 0.3); }],
  lost: [1, () => { const o = buf(0.4); tone(o, { f0: mtof(71), f1: mtof(59), sweep: 0.3, dur: 0.4, d: 0.12, wave: 'tri' }); return finish(o, 0.25); }],
  ui: [1, () => { const o = buf(0.08); tone(o, { f0: 900, f1: 1300, sweep: 0.03, dur: 0.07, d: 0.015, wave: 'tri' }); return finish(o, 0.22); }],
  ok: [1, r => { const o = buf(0.5); tone(o, { f0: 160, f1: 50, dur: 0.3, d: 0.08 }); tone(o, { f0: mtof(64), dur: 0.4, d: 0.1, wave: 'saw', g: 0.15 }); tone(o, { f0: mtof(71), dur: 0.4, d: 0.1, wave: 'saw', g: 0.15 }); noise(o, r, { f0: 3000, dur: 0.1, d: 0.02, g: 0.4 }); return finish(o, 0.5, 1.5); }],
  back: [1, () => { const o = buf(0.12); tone(o, { f0: 800, f1: 450, sweep: 0.08, dur: 0.11, d: 0.03, wave: 'tri' }); return finish(o, 0.22); }],
  gong: [1, r => { const o = buf(2.5); for (const [m, g] of [[1, 1], [2.01, 0.5], [2.76, 0.4], [4.07, 0.25], [5.4, 0.15]]) tone(o, { f0: 98 * m, dur: 2.4, d: 0.7 / Math.sqrt(m), g }); noise(o, r, { f0: 1500, dur: 0.2, d: 0.04, g: 0.5 }); return finish(o, 0.6); }],
  win: [1, () => { const o = buf(2.6); [[64, 0], [68, 0.12], [71, 0.24], [76, 0.4]].forEach(([m, at], i) => { for (const dt of [0.997, 1.003]) tone(o, { at, f0: mtof(m) * dt, dur: i === 3 ? 2.1 : 0.3, a: 0.01, hold: i === 3 ? 0.8 : 0.08, d: i === 3 ? 0.4 : 0.06, wave: 'saw', g: 0.3 }); });
    for (const m of [52, 59, 64]) tone(o, { at: 0.4, f0: mtof(m), dur: 2.1, hold: 0.8, d: 0.4, wave: 'saw', g: 0.25 });
    const F = new SVF(); for (let i = 0; i < o.length; i++) o[i] = F.run(o[i], 3500).lp; return finish(o, 0.55); }],
  lose: [1, () => { const o = buf(2.4); [[64, 0], [63, 0.3], [60, 0.6], [57, 0.9]].forEach(([m, at], i) => tone(o, { at, f0: mtof(m), dur: i === 3 ? 1.5 : 0.5, a: 0.02, hold: i === 3 ? 0.5 : 0.15, d: 0.3, wave: 'tri' })); tone(o, { at: 0.9, f0: mtof(45), dur: 1.5, hold: 0.4, d: 0.35 }); return finish(o, 0.5); }],
};

const LOOPS = {
  aura: r => { const o = buf(2.25); noise(o, r, { f0: 500, dur: 2.3, a: 0, hold: 3, g: 1.5, type: 'lp', am: 0.4, amHz: 13 }); noise(o, r, { f0: 2200, dur: 2.3, a: 0, hold: 3, g: 0.25, q: 2, am: 0.7, amHz: 21 });
    tone(o, { f0: 55, dur: 2.3, a: 0, hold: 3, wave: 'saw', g: 0.3 }); tone(o, { f0: 110.5, dur: 2.3, a: 0, hold: 3, wave: 'saw', g: 0.15 }); return finish(loop(o), 0.5); },
  wind: r => { const o = buf(3.25); noise(o, r, { f0: 700, dur: 3.3, a: 0, hold: 4, q: 0.7, am: 0.3, amHz: 0.7 }); noise(o, r, { f0: 1800, dur: 3.3, a: 0, hold: 4, g: 0.3, q: 3, am: 0.5, amHz: 1.3 }); return finish(loop(o), 0.5); },
  struggle: r => { const o = buf(2.25); noise(o, r, { f0: 1200, dur: 2.3, a: 0, hold: 3, type: 'lp', am: 0.5, amHz: 31 }); tone(o, { f0: 73, dur: 2.3, a: 0, hold: 3, wave: 'saw', g: 0.5, vib: 0.04, vibHz: 8 }); tone(o, { f0: 440, dur: 2.3, a: 0, hold: 3, wave: 'fm', g: 0.15, vib: 0.05, vibHz: 12 }); return finish(loop(o), 0.6); },
};

// ---------- instruments (rendered at a reference pitch) ----------
const INST = {
  kick: [0, r => { const o = buf(0.45); tone(o, { f0: 150, f1: 45, sweep: 0.08, dur: 0.45, d: 0.12 }); noise(o, r, { f0: 3000, dur: 0.02, d: 0.004, g: 0.4 }); return finish(o, 0.9, 1.8); }],
  snare: [0, r => { const o = buf(0.35); noise(o, r, { f0: 2200, dur: 0.33, d: 0.07, q: 0.6 }); tone(o, { f0: 220, f1: 170, sweep: 0.05, dur: 0.15, d: 0.04, g: 0.8 }); return finish(o, 0.7); }],
  hat: [0, r => { const o = buf(0.08); noise(o, r, { f0: 8000, dur: 0.08, d: 0.015, type: 'hp' }); return finish(o, 0.35); }],
  crash: [0, r => { const o = buf(2); noise(o, r, { f0: 5000, dur: 2, d: 0.5, type: 'hp' }); return finish(o, 0.4); }],
  taiko: [0, r => { const o = buf(1); tone(o, { f0: 110, f1: 62, sweep: 0.15, dur: 1, d: 0.25 }); noise(o, r, { f0: 500, dur: 0.3, d: 0.06, type: 'lp', g: 0.8 }); return finish(o, 0.9, 1.5); }],
  tom: [0, r => { const o = buf(0.5); tone(o, { f0: 180, f1: 110, sweep: 0.1, dur: 0.5, d: 0.12 }); noise(o, r, { f0: 900, dur: 0.1, d: 0.02, g: 0.5 }); return finish(o, 0.7); }],
  bass: [40, () => { const o = buf(0.6), f = mtof(40); tone(o, { f0: f, dur: 0.6, hold: 0.1, d: 0.15, wave: 'saw' }); tone(o, { f0: f / 2, dur: 0.6, hold: 0.15, d: 0.15 });
    const F = new SVF(); for (let i = 0; i < o.length; i++) o[i] = F.run(o[i], 200 + 1400 * expd(i / RATE, 0.08), 1.2).lp; return finish(o, 0.8, 1.5); }],
  guitar: [52, () => { const o = buf(0.7), f = mtof(52); for (const [m, g] of [[1, 1], [1.4983, 0.8], [2, 0.5], [1.004, 0.7]]) tone(o, { f0: f * m, dur: 0.7, hold: 0.12, d: 0.18, wave: 'saw', g });
    for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * 5) * expd(i / RATE, 0.3); const F = new SVF(), H = new SVF(); for (let i = 0; i < o.length; i++) o[i] = H.run(F.run(o[i], 2800, 0.9).lp, 110).hp; return finish(o, 0.6); }],
  lead: [76, () => { const o = buf(1.2), f = mtof(76); for (const d of [0.995, 1.005]) tone(o, { f0: f * d, dur: 1.2, a: 0.015, hold: 0.5, d: 0.2, wave: 'saw', vib: 0.006, vibHz: 5.5 });
    for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * 2.5); const F = new SVF(); for (let i = 0; i < o.length; i++) o[i] = F.run(o[i], 3200).lp; return finish(o, 0.5); }],
  brass: [60, () => { const o = buf(1.6), f = mtof(60); for (const d of [0.994, 1, 1.006]) tone(o, { f0: f * d, dur: 1.6, a: 0.04, hold: 0.7, d: 0.3, wave: 'saw' });
    const F = new SVF(); for (let i = 0; i < o.length; i++) { const t = i / RATE; o[i] = F.run(o[i], 500 + 2200 * att(t, 0.08) * (0.4 + 0.6 * expd(t, 0.3))).lp; } return finish(o, 0.6); }],
  strings: [64, () => { const o = buf(0.4), f = mtof(64); for (const d of [0.993, 1, 1.007]) tone(o, { f0: f * d, dur: 0.4, a: 0.012, hold: 0.06, d: 0.08, wave: 'saw' });
    const F = new SVF(); for (let i = 0; i < o.length; i++) o[i] = F.run(o[i], 2600).lp; return finish(o, 0.5); }],
  pad: [57, () => { const o = buf(3.4), f = mtof(57); for (const d of [0.992, 0.997, 1.003, 1.008]) tone(o, { f0: f * d, dur: 3.4, a: 0.8, hold: 2.2, d: 0.4, wave: 'saw' });
    const F = new SVF(); for (let i = 0; i < o.length; i++) o[i] = F.run(o[i], 1100).lp; return finish(o, 0.5); }],
  choir: [64, () => { const o = buf(3.2), f = mtof(64); for (const d of [0.995, 1, 1.005]) tone(o, { f0: f * d, dur: 3.2, a: 0.5, hold: 2.1, d: 0.35, wave: 'saw', vib: 0.005, vibHz: 5 + d });
    const A = new SVF(), B = new SVF(); for (let i = 0; i < o.length; i++) o[i] = A.run(o[i], 750, 4).bp + B.run(o[i], 1150, 5).bp * 0.7; return finish(o, 0.5); }],
  pluck: [69, r => { // Karplus-Strong
    const o = buf(1.6), n = Math.round(RATE / mtof(69)), d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = r() * 2 - 1;
    for (let i = 0; i < o.length; i++) { const j = i % n; o[i] = d[j]; d[j] = 0.497 * (d[j] + d[(j + 1) % n]); } return finish(o, 0.5); }],
  flute: [76, r => { const o = buf(1.4), f = mtof(76); tone(o, { f0: f * 0.97, f1: f, sweep: 0.08, dur: 1.4, a: 0.08, hold: 0.7, d: 0.2, vib: 0.008, vibHz: 5 }); tone(o, { f0: f * 2, dur: 1.4, a: 0.1, hold: 0.6, d: 0.2, g: 0.15 }); noise(o, r, { f0: f * 2, dur: 1.2, a: 0.05, hold: 0.5, d: 0.2, g: 0.12, q: 4 }); return finish(o, 0.45); }],
};

export const SOUND_NAMES = Object.keys(SFX);
export const LOOP_NAMES = Object.keys(LOOPS);
export const INST_NAMES = Object.keys(INST);
export const variants = n => SFX[n]?.[0] ?? 0;
const cache = new Map();
const memo = (k, f) => { let v = cache.get(k); if (!v) cache.set(k, v = f()); return v; };
export const renderSfx = (n, v = 0) => memo(`s:${n}:${v}`, () => SFX[n][1](rng(n.length * 131 + v * 17 + n.charCodeAt(0)), v));
export const renderLoop = n => memo(`l:${n}`, () => LOOPS[n](rng(n.length * 7 + 3)));
export const renderInst = n => memo(`i:${n}`, () => INST[n][1](rng(n.length * 31 + 1)));
export const instRate = (n, midi) => (INST[n][0] ? Math.pow(2, (midi - INST[n][0]) / 12) : midi || 1);

// ---------- score ----------
// Sixteen steps a bar. `heat` 0..1 adds layers.
const MIN = [0, 2, 3, 5, 7, 8, 10];
export const SONGS = {
  menu: { bpm: 84, root: 52, prog: [[0, 0], [-4, 1], [3, 1], [-2, 1]], style: 'menu' },
  calm: { bpm: 70, root: 50, prog: [[0, 0], [-2, 1], [-4, 1], [-5, 0]], style: 'calm' },
  battle: { bpm: 150, root: 52, prog: [[0, 0], [0, 0], [-4, 1], [-2, 1], [0, 0], [3, 1], [-4, 1], [-5, 1]], style: 'rock' },
  duel: { bpm: 132, root: 50, prog: [[0, 0], [-4, 1], [-7, 0], [-5, 1], [0, 0], [1, 1], [-4, 1], [-5, 1]], style: 'epic' },
  awaken: { bpm: 160, root: 52, prog: [[0, 0], [-4, 1], [3, 1], [-2, 1], [-4, 1], [-2, 1], [0, 0], [0, 0]], style: 'hero' },
};
export const barSec = id => 240 / (SONGS[id] ?? SONGS.battle).bpm;
const chord = (root, [deg, maj]) => [0, maj ? 4 : 3, 7].map(i => root + deg + i);
const RIFF = [0, -1, 0, 0, -1, 0, 3, -1, 0, -1, 0, 5, -1, 3, 7, 5];
const MEL = [
  [[0, 7, 4], [4, 10, 2], [6, 12, 6], [12, 10, 2], [14, 7, 2]],
  [[0, 5, 6], [6, 7, 2], [8, 3, 8]],
  [[0, 3, 3], [3, 5, 3], [6, 7, 2], [8, 12, 4], [12, 15, 4]],
  [[0, 14, 6], [6, 12, 2], [8, 11, 8]],
];

/** Notes for one bar: [step, inst, midi, gain, pan]. */
export function scoreBar(id, bar, heat = 0.6) {
  const S = SONGS[id] ?? SONGS.battle, out = [], r = rng(bar * 977 + S.bpm);
  const ch = S.prog[bar % S.prog.length], tri = chord(S.root, ch), low = S.root - 12 + (ch[0] < -4 ? ch[0] + 12 : ch[0]);
  const N = (s, i, m, g, p = 0) => out.push([s, i, m, g, p]);
  const phrase = bar % 8, fill = phrase === 7 || phrase === 3;
  switch (S.style) {
    case 'menu':
      tri.forEach((m, i) => N(0, 'pad', m, 0.32, i - 1));
      N(0, 'taiko', 1, 0.7); N(10, 'taiko', 1.2, 0.4); if (bar % 2) N(14, 'taiko', 1.4, 0.3);
      for (let s = 0; s < 16; s += 2) if (r() < 0.6) N(s, 'pluck', tri[(s / 2 + bar) % 3] + 12 + (s > 8 ? 12 : 0) * (bar % 2), 0.3, r() - 0.5);
      if (bar % 4 >= 2) for (const [s, d] of MEL[bar % 4].slice(0, 3)) N(s, 'flute', S.root + 24 + d - 12, 0.25, 0.2);
      N(0, 'bass', low, 0.5);
      break;
    case 'calm':
      if (bar % 2 === 0) tri.forEach((m, i) => N(0, 'pad', m, 0.3, i - 1));
      for (let s = 0; s < 16; s += 4) if (r() < 0.55) N(s + (r() < 0.3 ? 2 : 0), 'pluck', S.root + 12 + MIN[Math.floor(r() * 7)], 0.35, r() - 0.5);
      if (bar % 4 === 1) { N(2, 'flute', S.root + 19, 0.25); N(8, 'flute', S.root + 17, 0.22); }
      N(0, 'taiko', 0.8, 0.25);
      break;
    case 'rock': case 'hero': {
      const hero = S.style === 'hero';
      for (let s = 0; s < 16; s++) {
        if (s % 8 === 0 || s === 6 || (s === 11 && heat > 0.5) || (hero && s % 4 === 0)) N(s, 'kick', 1, 0.8);
        if (s === 4 || s === 12) N(s, 'snare', 1, 0.7);
        if (s % 2 === 0 || heat > 0.7) N(s, 'hat', 1, s % 4 === 2 ? 0.5 : 0.3, 0.3);
        if (s % 2 === 0) N(s, 'bass', low + (s === 14 ? 7 : 0), 0.55);
        if (heat > 0.25 && RIFF[s] >= 0) N(s, 'guitar', S.root + ch[0] + (ch[0] < -4 ? 12 : 0) + (ch[0] === 0 ? RIFF[s] : 0), 0.26, s % 4 ? -0.5 : 0.5);
        if (hero && s % 2 === 0) N(s, 'strings', tri[(s / 2) % 3] + 12, 0.22, -0.3);
      }
      if (phrase === 0) N(0, 'crash', 1, 0.6, -0.3);
      if (fill) for (let s = 12; s < 16; s++) N(s, 'tom', 1.5 - (s - 12) * 0.18, 0.6, (s - 13.5) / 3);
      if (heat > 0.55 || hero) for (const [s, d] of MEL[bar % 4]) N(s, 'lead', S.root + 12 + d, hero ? 0.24 : 0.2, 0.15);
      if (hero) { tri.forEach((m, i) => { N(0, 'brass', m, 0.2, i - 1); if (bar % 2 === 0) N(0, 'choir', m + 12, 0.22, 1 - i); }); }
      else if (bar % 2 === 0) tri.forEach((m, i) => N(0, 'pad', m + 12, 0.16, i - 1));
      break;
    }
    case 'epic':
      for (let s = 0; s < 16; s++) {
        if ([0, 3, 6, 8, 11].includes(s) || (heat > 0.6 && s === 14)) N(s, 'taiko', s % 8 === 0 ? 1 : 1.3, s % 8 === 0 ? 0.9 : 0.55, s % 2 ? 0.4 : -0.4);
        if (heat > 0.3 && (s === 4 || s === 12)) N(s, 'snare', 0.85, 0.6);
        if (heat > 0.2 || s % 2 === 0) N(s, 'strings', [tri[0], tri[0], tri[2], tri[1]][s % 4] + (s % 8 > 5 ? 12 : 0), s % 4 === 0 ? 0.34 : 0.22, -0.4);
        if (s % 4 === 0 || s === 14) N(s, 'bass', low, 0.55);
      }
      if (fill) for (let s = 8; s < 16; s += 1) if (s > 11 || s % 2 === 0) N(s, 'tom', 1.3 - (s - 8) * 0.07, 0.5);
      N(0, 'brass', tri[0] - 12, 0.4); N(0, 'brass', tri[2] - 12, 0.3); N(6, 'brass', tri[0], 0.25, 0.3);
      if (bar % 2 === 0) tri.forEach((m, i) => N(0, 'choir', m + 12, 0.26, i - 1));
      if (heat > 0.55) for (const [s, d] of MEL[(bar + 1) % 4]) N(s, 'brass', S.root + 12 + d, 0.3, 0.2);
      if (phrase === 0) N(0, 'crash', 0.8, 0.6);
      break;
  }
  return out;
}

/** Map a simulation event to a cue: [name, gain, opts] or null. */
export function cueFor(e, me, content, combo = 0) {
  const mine = e.a === me, hurt = e.b === me, mv = content?.moveList[e.mv];
  if (mv?.sound && SFX[mv.sound] && (e.type === 'fire' || e.type === 'beamFire' || e.type === 'swing' || e.type === 'burst')) return [mv.sound, 1];
  switch (e.type) {
    case 'swing': return ['swing', mine ? 0.8 : 0.4, e.w > 0.3 ? { rate: 0.8 } : undefined];
    case 'hit': {
      if (mv && (mv.kind === 'beam')) return Math.random() < 0.3 ? ['pop', 0.4] : null;
      if (mv && mv.kind === 'blast') return ['pop', 0.5];
      if (hurt) return ['hurt', 1, { duck: e.w >= 2 }];
      if (e.w >= 2 && mv?.toss > 0 && mv.kind !== 'finisher' && !mv.flags.includes('execute')) return ['crunch', mine ? 1 : 0.6];
      if (e.w >= 2) return ['heavy', 1, { duck: mine }];
      return ['hit', mine ? 0.9 : 0.5, { rate: 1 + Math.min(combo, 30) * 0.006 }];
    }
    case 'thud': return ['thud', Math.min(1, 0.7 * e.v), { rate: e.v > 1.2 ? 0.85 : 1 }];
    case 'grab': return ['grab', mine ? 0.9 : 0.5];
    case 'beatdown': return mine && e.w ? ['dash', 0.7, { rate: 1.3 }] : null;
    case 'lastStand': return mine ? ['flow', 0.8, { rate: 0.6, duck: true }] : null;
    case 'ko': return ['ko', 0.7, { duck: true }];
    case 'finalBlow': return ['quake', 1, { duck: true }];
    case 'counter': return mv?.paired ? ['counter', 0.6] : [e.v ? 'perfect' : 'counter', 1, { duck: true }];
    case 'perfect': return ['perfect', 1, { duck: true }];
    case 'deflect': return ['counter', 0.7];
    case 'telegraph': return hurt ? [e.w === 2 ? 'danger' : e.w === 3 ? 'aim' : 'warn', 1] : null;
    case 'evade': case 'escape': return ['evade', mine ? 1 : 0.5];
    case 'vanish': return ['vanish', 0.8];
    case 'whiff': return mine && e.v ? ['evade', 0.5, { rate: 1.4 }] : null;
    case 'comboBreak': return mine && e.v >= 8 && e.w ? ['lost', 1] : null;
    case 'fire': return ['bolt', mine ? 0.8 : 0.5, { rate: e.v > 1.5 ? 0.5 : 1 }];
    case 'explode': return e.v > 2.5 ? ['boom', Math.min(1, 0.5 + e.v / 12), { duck: true }] : e.b < 0 ? ['pop', 0.6] : null;
    case 'beamCharge': return ['charge', mine ? 1 : 0.7, { rate: Math.max(0.7, Math.min(1.8, 1.3 / Math.max(0.4, e.v + 0.3))) }];
    case 'beamFire': return ['beam', 1, { rate: e.v > 2.5 ? 0.8 : e.v < 0.6 ? 1.5 : 1, duck: true }];
    case 'clashStart': return ['boom', 1, { duck: true }];
    case 'clashEnd': return ['quake', 0.9, { duck: true }];
    case 'break': return ['rock', Math.min(1, 0.5 + e.v / 8)];
    case 'crater': return e.w < 0 ? ['splash', 0.8] : e.v > 8 ? ['quake', 0.8, { duck: true }] : null;
    case 'crash': return ['rock', 0.7, { rate: 1.2 }];
    case 'lunge': return e.v > 9 || e.w ? ['dash', mine ? 0.8 : 0.5] : null;
    case 'block': return ['block', 0.9];
    case 'armor': return ['armor', 0.8];
    case 'stun': return ['stun', 0.8];
    case 'finisher': return mv?.paired ? ['flow', 0.9, { rate: 0.8, duck: true }] : ['burst', 0.7, { rate: 1.3, duck: true }];
    case 'transform': return ['power', 1, { rate: Math.max(0.8, Math.min(1.8, 1.5 / Math.max(0.5, e.v * 0.6))), duck: true }];
    case 'transformed': return e.v ? ['awaken', 1, { duck: true }] : ['lost', 1];
    case 'refuse': return mine ? ['refuse', 0.8] : null;
    case 'burst': return ['burst', 1, { duck: true }];
    case 'land': return e.v > 5 ? ['land', 1] : null;
    case 'takeoff': return mine ? ['dash', 0.6] : null;
    case 'shockwave': return [e.w === 3 || e.v > 20 ? 'quake' : 'boom', 1, { duck: true }];
    case 'hex': return ['hex', 1];
    case 'flow': return mine ? ['flow', 1] : null;
    case 'ready': return mine ? ['ready', 1] : null;
    case 'respawn': return ['ready', 0.7];
    case 'spawn': return e.v > 0 ? ['gong', 0.8] : null;
  }
  return null;
}
