// Offline synthesis for every sound effect and music loop. Pure functions
// returning Float32Arrays, so the same code runs in a worker and in tests.

export const SFX_RATE = 32000, MUSIC_RATE = 32000;
const TAU = Math.PI * 2;
const mtof = m => 440 * 2 ** ((m - 69) / 12);

function noiseGen(seed = 1) {
  let s = seed * 2654435761 >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) / 2147483648) - 1; };
}

// Chamberlin state-variable filter.
function svf() {
  let lo = 0, bp = 0;
  return (x, f, q = 0.7, mode = 0) => {
    const F = Math.min(0.9, 2 * Math.sin(Math.PI * Math.min(f, 12000) / SR));
    lo += F * bp; const hi = x - lo - q * bp; bp += F * hi;
    return mode === 0 ? lo : mode === 1 ? bp : hi;
  };
}
let SR = SFX_RATE;
const buf = sec => new Float32Array(Math.ceil(sec * SR));

// Generic voice: osc with pitch sweep and envelope, mixed into out.
function tone(out, { at = 0, dur = 0.2, f0 = 440, f1 = f0, type = 'sine', vol = 0.5, a = 0.003, curve = 2, vib = 0, vibHz = 6, sweep = 1, detune = 0, pw = 0.5, hold = 0 }) {
  const s0 = Math.floor(at * SR), n = Math.floor(dur * SR);
  let ph = 0, ph2 = 0.3;
  for (let i = 0; i < n && s0 + i < out.length; i++) {
    const t = i / SR, k = i / n;
    let f = f0 * (f1 / f0) ** Math.min(1, k / sweep);
    if (vib) f *= 1 + vib * Math.sin(TAU * vibHz * t);
    ph += f / SR; ph -= Math.floor(ph);
    let v = osc(type, ph, pw);
    if (detune) { ph2 += f * (1 + detune) / SR; ph2 -= Math.floor(ph2); v = (v + osc(type, ph2, pw)) * 0.6; }
    const e = t < a ? t / a : k < hold ? 1 : (1 - (k - hold) / (1 - hold)) ** curve;
    out[s0 + i] += v * e * vol;
  }
}
function osc(type, p, pw) {
  switch (type) {
    case 'square': return p < pw ? 0.7 : -0.7;
    case 'saw': return (2 * p - 1) * 0.8;
    case 'tri': return 1 - 4 * Math.abs(p - 0.5);
    default: return Math.sin(TAU * p);
  }
}
function hiss(out, { at = 0, dur = 0.2, f0 = 2000, f1 = f0, q = 0.8, mode = 0, vol = 0.5, a = 0.002, curve = 2, seed = 1, hold = 0, am = 0 }) {
  const s0 = Math.floor(at * SR), n = Math.floor(dur * SR), rnd = noiseGen(seed), flt = svf();
  let f = f0;
  for (let i = 0; i < n && s0 + i < out.length; i++) {
    const t = i / SR, k = i / n;
    if ((i & 15) === 0) f = f0 * (f1 / f0) ** k;
    let e = t < a ? t / a : k < hold ? 1 : (1 - (k - hold) / (1 - hold)) ** curve;
    if (am) e *= 0.6 + 0.4 * Math.sin(TAU * am * t);
    out[s0 + i] += flt(rnd(), f, q, mode) * e * vol;
  }
}
function finish(out, gain = 0.9, drive = 1) {
  let peak = 1e-6;
  for (let i = 0; i < out.length; i++) { if (drive !== 1) out[i] = Math.tanh(out[i] * drive); peak = Math.max(peak, Math.abs(out[i])); }
  const g = gain / peak, fade = Math.min(out.length, 200);
  for (let i = 0; i < out.length; i++) out[i] *= g;
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  return out;
}
const arp = (out, notes, { at = 0, step = 0.06, dur = 0.15, type = 'square', vol = 0.3, ...rest } = {}) =>
  notes.forEach((m, i) => tone(out, { at: at + i * step, dur, f0: mtof(m), type, vol, ...rest }));

function boom(seed, size = 1) {
  const o = buf(1.1 * size + 0.2);
  tone(o, { dur: 0.5 * size, f0: 150, f1: 32, vol: 1.2, curve: 1.6, sweep: 0.6 });
  tone(o, { dur: 0.12, f0: 320, f1: 60, type: 'tri', vol: 0.6 });
  hiss(o, { dur: 1.1 * size, f0: 5000, f1: 120, vol: 1.6, curve: 2.4, seed, q: 0.9 });
  hiss(o, { dur: 0.08, f0: 6000, f1: 1500, mode: 2, vol: 0.5, seed: seed + 7 });
  hiss(o, { at: 0.03, dur: 0.7 * size, f0: 900, f1: 200, mode: 1, q: 0.5, vol: 0.9, seed: seed + 3, am: 23 + seed * 3 });
  const r = noiseGen(seed + 11);
  for (let i = 0; i < 9; i++) hiss(o, { at: 0.1 + (r() * 0.5 + 0.5) * 0.6 * size, dur: 0.03, f0: 2500 + r() * 1500, mode: 1, q: 0.4, vol: 0.25, seed: seed + i });
  return finish(o, 0.95, 2.2);
}

const SFX = {
  drop: v => { const o = buf(0.16); tone(o, { dur: 0.14, f0: 260 + v * 20, f1: 90, vol: 1, curve: 1.5 }); tone(o, { dur: 0.05, f0: 900, f1: 500, type: 'tri', vol: 0.3 }); hiss(o, { dur: 0.04, f0: 1500, vol: 0.4, seed: v + 1 }); return finish(o, 0.6); },
  boom: v => boom(v * 17 + 3, 1 + v * 0.08),
  bigboom: v => { const o = boom(91 + v, 1.6); return o; },
  brick: v => { const o = buf(0.4); const r = noiseGen(v + 5);
    for (let i = 0; i < 7; i++) hiss(o, { at: i * 0.035 + r() * 0.01 + 0.01, dur: 0.09, f0: 700 + r() * 400 + 500, f1: 300, mode: 1, q: 0.5, vol: 1 - i * 0.1, seed: i + v * 9 });
    return finish(o, 0.45); },
  pick: () => { const o = buf(0.4); arp(o, [76, 79, 84, 88], { step: 0.045, dur: 0.16, type: 'square', pw: 0.25, vol: 0.3 }); arp(o, [88, 91, 96], { at: 0.05, step: 0.05, dur: 0.2, type: 'sine', vol: 0.3 }); return finish(o, 0.5); },
  power: () => { const o = buf(0.8); arp(o, [72, 76, 79, 84, 88, 91, 96], { step: 0.05, dur: 0.3, type: 'saw', vol: 0.2, detune: 0.01 }); tone(o, { dur: 0.6, f0: 300, f1: 1800, vol: 0.2 }); return finish(o, 0.55); },
  sick: () => { const o = buf(0.7); tone(o, { dur: 0.65, f0: 500, f1: 110, type: 'saw', vib: 0.12, vibHz: 11, vol: 0.5, curve: 1 }); tone(o, { dur: 0.6, f0: 240, f1: 80, type: 'square', vib: 0.2, vibHz: 7, vol: 0.3 }); return finish(o, 0.45); },
  cure: () => { const o = buf(0.4); arp(o, [79, 86, 91], { step: 0.07, dur: 0.25, type: 'sine', vol: 0.5 }); return finish(o, 0.35); },
  kick: v => { const o = buf(0.2); tone(o, { dur: 0.12, f0: 200 + v * 30, f1: 70, vol: 1 }); hiss(o, { dur: 0.05, f0: 3000, mode: 1, vol: 0.8, seed: v + 2 }); hiss(o, { at: 0.03, dur: 0.16, f0: 800, f1: 3000, mode: 1, vol: 0.3, a: 0.04 }); return finish(o, 0.6); },
  thud: () => { const o = buf(0.12); tone(o, { dur: 0.1, f0: 160, f1: 80, vol: 1 }); hiss(o, { dur: 0.04, f0: 900, vol: 0.5 }); return finish(o, 0.4); },
  punch: () => { const o = buf(0.35); tone(o, { dur: 0.18, f0: 180, f1: 50, vol: 1.2 }); hiss(o, { dur: 0.12, f0: 4000, f1: 600, vol: 1 }); tone(o, { at: 0.06, dur: 0.28, f0: 400, f1: 1400, vol: 0.25, a: 0.03 }); return finish(o, 0.7, 2); },
  grab: () => { const o = buf(0.15); tone(o, { dur: 0.12, f0: 300, f1: 700, type: 'tri', vol: 0.8 }); return finish(o, 0.45); },
  throw: () => { const o = buf(0.4); hiss(o, { dur: 0.38, f0: 500, f1: 2500, mode: 1, q: 0.4, vol: 1, a: 0.1, curve: 1.5 }); tone(o, { dur: 0.3, f0: 500, f1: 1100, vol: 0.15, a: 0.05 }); return finish(o, 0.45); },
  land: () => { const o = buf(0.15); tone(o, { dur: 0.13, f0: 220, f1: 70, vol: 1 }); return finish(o, 0.5); },
  hop: () => { const o = buf(0.1); tone(o, { dur: 0.09, f0: 300, f1: 180, vol: 1 }); return finish(o, 0.3); },
  boing: () => { const o = buf(0.4); tone(o, { dur: 0.38, f0: 180, f1: 420, vib: 0.25, vibHz: 18, vol: 1, curve: 1.2 }); return finish(o, 0.45); },
  bonk: () => { const o = buf(0.6); tone(o, { dur: 0.12, f0: 700, f1: 300, type: 'tri', vol: 1 }); tone(o, { dur: 0.08, f0: 1250, f1: 1100, vol: 0.5 });
    for (let i = 0; i < 4; i++) tone(o, { at: 0.15 + i * 0.1, dur: 0.08, f0: 2200, f1: 3000, vol: 0.25 }); return finish(o, 0.6); },
  click: () => { const o = buf(0.12); tone(o, { dur: 0.03, f0: 1800, type: 'square', vol: 0.5 }); tone(o, { at: 0.04, dur: 0.06, f0: 2600, type: 'square', vol: 0.5 }); return finish(o, 0.35); },
  line: () => { const o = buf(0.5); for (let i = 0; i < 6; i++) tone(o, { at: i * 0.05, dur: 0.12, f0: 240 + i * 50, f1: 100 + i * 20, vol: 0.8 }); return finish(o, 0.6); },
  nope: () => { const o = buf(0.1); tone(o, { dur: 0.08, f0: 140, f1: 120, type: 'square', vol: 0.5, curve: 1 }); return finish(o, 0.18); },
  fizz: () => { const o = buf(0.35); hiss(o, { dur: 0.33, f0: 5000, f1: 1500, mode: 1, vol: 1, seed: 4 }); tone(o, { dur: 0.2, f0: 900, f1: 200, type: 'tri', vol: 0.3 }); return finish(o, 0.3); },
  warp: () => { const o = buf(0.6); tone(o, { dur: 0.55, f0: 200, f1: 1600, vib: 0.15, vibHz: 25, vol: 0.6, a: 0.05, curve: 1 }); tone(o, { dur: 0.55, f0: 1600, f1: 300, type: 'tri', vol: 0.3, a: 0.05 }); return finish(o, 0.4); },
  spring: () => { const o = buf(0.6); tone(o, { dur: 0.58, f0: 150, f1: 900, vib: 0.18, vibHz: 14, type: 'tri', vol: 1, curve: 1.2, sweep: 0.7 }); return finish(o, 0.5); },
  swap: () => { const o = buf(0.5); tone(o, { dur: 0.45, f0: 300, f1: 1200, type: 'square', pw: 0.3, vol: 0.3, vib: 0.1, vibHz: 20 }); tone(o, { dur: 0.45, f0: 1200, f1: 300, type: 'tri', vol: 0.5 }); return finish(o, 0.4); },
  wall: v => { const o = buf(0.3); tone(o, { dur: 0.25, f0: 110 + v * 8, f1: 40, vol: 1 }); hiss(o, { dur: 0.2, f0: 1200, f1: 200, vol: 0.8, seed: v + 20 }); return finish(o, 0.5, 2); },
  hurry: () => { const o = buf(1.3); for (let i = 0; i < 4; i++) { tone(o, { at: i * 0.3, dur: 0.28, f0: 600, f1: 1000, type: 'saw', vol: 0.4, hold: 0.7, curve: 1 }); tone(o, { at: i * 0.3, dur: 0.28, f0: 603, f1: 1004, type: 'square', vol: 0.2, hold: 0.7 }); } return finish(o, 0.4); },
  ghost: () => { const o = buf(0.9); tone(o, { dur: 0.85, f0: 500, f1: 800, vib: 0.06, vibHz: 6, vol: 0.6, a: 0.2, curve: 1.2 }); tone(o, { dur: 0.85, f0: 755, f1: 1100, vib: 0.05, vibHz: 5, vol: 0.2, a: 0.25 }); return finish(o, 0.3); },
  revive: () => { const o = buf(0.9); arp(o, [60, 64, 67, 72, 76, 79, 84], { step: 0.06, dur: 0.4, type: 'tri', vol: 0.5 }); hiss(o, { dur: 0.8, f0: 3000, f1: 9000, mode: 1, vol: 0.2, a: 0.3 }); return finish(o, 0.5); },
  appear: () => { const o = buf(0.2); tone(o, { dur: 0.18, f0: 1200, f1: 2400, vol: 0.5 }); return finish(o, 0.15); },
  // Deaths, one per style.
  die0: () => { const o = buf(1.0); tone(o, { dur: 0.5, f0: 900, f1: 1500, type: 'saw', vib: 0.08, vibHz: 30, vol: 0.4, curve: 0.8 }); hiss(o, { at: 0.45, dur: 0.5, f0: 3000, f1: 300, vol: 0.8 }); return finish(o, 0.55); }, // charred
  die1: () => { const o = buf(1.3); tone(o, { dur: 1.0, f0: 400, f1: 2400, vol: 0.6, curve: 0.6, vib: 0.03, vibHz: 9 }); tone(o, { at: 1.05, dur: 0.25, f0: 3200, vol: 0.5 }); tone(o, { at: 1.05, dur: 0.25, f0: 4800, vol: 0.3 }); return finish(o, 0.5); }, // launched
  die2: () => { const o = buf(0.9); tone(o, { dur: 0.5, f0: 200, f1: 900, type: 'tri', vol: 0.6, curve: 0.3 }); hiss(o, { at: 0.5, dur: 0.3, f0: 6000, f1: 500, vol: 1.4 }); tone(o, { at: 0.5, dur: 0.1, f0: 900, f1: 100, vol: 1 }); return finish(o, 0.6); }, // balloon pop
  die3: () => { const o = buf(1.2); arp(o, [72, 76, 79, 84, 88], { step: 0.12, dur: 0.6, type: 'sine', vol: 0.4, a: 0.03 }); tone(o, { dur: 1.1, f0: mtof(91), vib: 0.01, vol: 0.2, a: 0.3 }); return finish(o, 0.45); }, // angel
  die4: () => { const o = buf(1.1); tone(o, { dur: 1.05, f0: 700, f1: 60, type: 'square', pw: 0.3, vib: 0.1, vibHz: 8, vol: 0.4, curve: 0.8 }); return finish(o, 0.45); }, // melt
  die5: () => { const o = buf(1.0); for (let i = 0; i < 10; i++) tone(o, { at: i * 0.07, dur: 0.06, f0: 120 + (i % 3) * 900, type: 'saw', vol: 0.6, curve: 0.5 }); hiss(o, { dur: 0.8, f0: 4000, mode: 2, vol: 0.4, am: 30 }); return finish(o, 0.5); }, // zap
  die6: () => { const o = buf(1.1); tone(o, { dur: 1.0, f0: 1200, f1: 100, vib: 0.3, vibHz: 12, type: 'tri', vol: 0.8, curve: 0.8 }); return finish(o, 0.5); }, // spin out
  die7: () => { const o = buf(1.2); for (let i = 0; i < 14; i++) tone(o, { at: 0.35 + ((i * 37) % 14) * 0.03, dur: 0.25, f0: 2500 + ((i * 911) % 3000), vol: 0.3 }); hiss(o, { at: 0.35, dur: 0.4, f0: 7000, mode: 2, vol: 0.6 }); tone(o, { dur: 0.3, f0: 1500, f1: 3000, vol: 0.3 }); return finish(o, 0.5); }, // shatter
  die8: () => { const o = buf(0.6); tone(o, { dur: 0.3, f0: 140, f1: 35, vol: 1.3 }); hiss(o, { dur: 0.25, f0: 2000, f1: 200, vol: 1 }); tone(o, { at: 0.15, dur: 0.3, f0: 1500, f1: 2200, vol: 0.3, vib: 0.1, vibHz: 20 }); return finish(o, 0.7, 2); }, // flattened
  // Jingles
  ready: () => { const o = buf(0.5); arp(o, [67, 67], { step: 0.18, dur: 0.14, type: 'square', vol: 0.4 }); return finish(o, 0.35); },
  go: () => { const o = buf(0.8); for (const m of [72, 76, 79, 84]) tone(o, { dur: 0.7, f0: mtof(m), type: 'saw', vol: 0.25, detune: 0.008, curve: 1.5 }); hiss(o, { dur: 0.5, f0: 8000, mode: 2, vol: 0.3 }); return finish(o, 0.5); },
  win: () => { const o = buf(1.8); const mel = [[72, 0], [72, 0.12], [72, 0.24], [76, 0.36], [79, 0.6], [76, 0.78], [84, 0.96]];
    for (const [m, t] of mel) { const d = t > 0.9 ? 0.8 : 0.2; tone(o, { at: t, dur: d, f0: mtof(m), type: 'saw', vol: 0.3, detune: 0.007, hold: 0.4, curve: 1 }); tone(o, { at: t, dur: d, f0: mtof(m - 12), type: 'square', vol: 0.15, hold: 0.4 }); }
    for (const m of [48, 55, 64]) tone(o, { at: 0.96, dur: 0.8, f0: mtof(m), type: 'tri', vol: 0.4 }); return finish(o, 0.55); },
  lose: () => { const o = buf(1.8); [67, 66, 65, 64].forEach((m, i) => tone(o, { at: i * 0.32, dur: i === 3 ? 0.8 : 0.3, f0: mtof(m - 12), f1: mtof(m - 12.6), type: 'saw', vol: 0.4, vib: i === 3 ? 0.03 : 0.005, vibHz: 6, hold: 0.5, curve: 1, a: 0.02 }));
    const f = svf(); for (let i = 0; i < o.length; i++) o[i] = f(o[i], 1400); return finish(o, 0.5); },
  draw: () => { const o = buf(1.0); arp(o, [72, 71, 72, 71], { step: 0.16, dur: 0.2, type: 'tri', vol: 0.6 }); tone(o, { at: 0.64, dur: 0.35, f0: mtof(66), type: 'tri', vol: 0.6 }); return finish(o, 0.45); },
  champ: () => { const o = buf(3.2); const mel = [[67, 0, .15], [72, .15, .15], [76, .3, .15], [79, .45, .4], [76, .9, .15], [79, 1.05, .5], [81, 1.6, .2], [83, 1.8, .2], [84, 2.0, 1.1]];
    for (const [m, t, d] of mel) { tone(o, { at: t, dur: d + 0.08, f0: mtof(m), type: 'saw', vol: 0.3, detune: 0.008, hold: 0.6, curve: 1, vib: d > 0.5 ? 0.006 : 0 }); tone(o, { at: t, dur: d + 0.08, f0: mtof(m - 5 + (m === 76 || m === 81 ? 1 : 0)), type: 'square', pw: 0.3, vol: 0.12, hold: 0.6 }); }
    [[48, 0, 1], [53, 1.05, .55], [55, 1.6, .4], [48, 2, 1.1]].forEach(([m, t, d]) => { tone(o, { at: t, dur: d, f0: mtof(m), type: 'tri', vol: 0.6, hold: 0.5 }); tone(o, { at: t, dur: 0.2, f0: 140, f1: 45, vol: 0.8 }); });
    hiss(o, { at: 2, dur: 1.1, f0: 7000, mode: 2, vol: 0.25 }); return finish(o, 0.6); },
  tick: () => { const o = buf(0.06); tone(o, { dur: 0.05, f0: 1300, f1: 1600, type: 'tri', vol: 1 }); return finish(o, 0.3); },
  ui: () => { const o = buf(0.07); tone(o, { dur: 0.06, f0: 600, f1: 800, type: 'tri', vol: 1 }); return finish(o, 0.25); },
  select: () => { const o = buf(0.25); arp(o, [79, 86], { step: 0.06, dur: 0.16, type: 'square', pw: 0.25, vol: 0.4 }); return finish(o, 0.35); },
  back: () => { const o = buf(0.2); arp(o, [81, 74], { step: 0.06, dur: 0.12, type: 'tri', vol: 0.6 }); return finish(o, 0.3); },
};
export const VARIANTS = { boom: 4, drop: 3, brick: 3, kick: 2, wall: 3, bigboom: 1 };
export const SFX_NAMES = Object.keys(SFX);
export function renderSfx(name, v = 0) { SR = SFX_RATE; return SFX[name](v); }

// ------------------------------------------------------------------ music
// A small 90s-style sequencer: FM bass, detuned leads, brass stabs, drums.

function fm(out, at, dur, f, { ratio = 1, index = 2, decay = 6, vol = 0.3, a = 0.004, rel = 0.03, sus = 0.3, fb = 0 }) {
  const s0 = Math.floor(at * SR), n = Math.floor((dur + rel) * SR), w = TAU * f / SR;
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let e = t < a ? t / a : sus + (1 - sus) * Math.exp(-(t - a) * decay);
    if (t > dur) e *= Math.max(0, 1 - (t - dur) / rel);
    const I = index * (0.25 + 0.75 * Math.exp(-t * decay * 1.3));
    const m = Math.sin(w * ratio * i + prev * fb); prev = m;
    out[(s0 + i) % out.length] += Math.sin(w * i + I * m) * e * vol;
  }
}
function pad(out, at, dur, f, { vol = 0.1, a = 0.01, rel = 0.08, cut = 3000, cut1 = cut, voices = 2, spread = 0.008, type = 'saw', vib = 0, sus = 0.7, decay = 4, pw = 0.5 }) {
  const s0 = Math.floor(at * SR), n = Math.floor((dur + rel) * SR), flt = svf();
  const ph = [0, 0.37, 0.71], inc = [];
  for (let v = 0; v < voices; v++) inc.push(f * (1 + spread * (v - (voices - 1) / 2)) / SR);
  let c = cut;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    if ((i & 31) === 0) c = cut1 + (cut - cut1) * Math.exp(-t * decay);
    const vm = vib && t > 0.12 ? 1 + vib * Math.sin(TAU * 5.5 * t) : 1;
    let x = 0;
    for (let v = 0; v < voices; v++) { ph[v] += inc[v] * vm; if (ph[v] >= 1) ph[v] -= 1; x += osc(type, ph[v], pw); }
    let e = t < a ? t / a : sus + (1 - sus) * Math.exp(-(t - a) * decay);
    if (t > dur) e *= Math.max(0, 1 - (t - dur) / rel);
    out[(s0 + i) % out.length] += flt(x / voices, c, 0.8) * e * vol;
  }
}
function drumKit() {
  const k = buf(0.25); tone(k, { dur: 0.22, f0: 170, f1: 50, vol: 1, sweep: 0.35, curve: 2.2 }); hiss(k, { dur: 0.01, f0: 4000, vol: 0.3 });
  const s = buf(0.22); tone(s, { dur: 0.1, f0: 240, f1: 170, type: 'tri', vol: 0.6 }); hiss(s, { dur: 0.2, f0: 5000, f1: 2500, mode: 1, q: 1, vol: 0.9, seed: 3 });
  const h = buf(0.05); hiss(h, { dur: 0.045, f0: 8000, mode: 2, vol: 0.6, seed: 5 });
  const oh = buf(0.25); hiss(oh, { dur: 0.24, f0: 7500, mode: 2, vol: 0.5, seed: 6 });
  const cl = buf(0.2); for (let i = 0; i < 3; i++) hiss(cl, { at: i * 0.012, dur: i === 2 ? 0.16 : 0.02, f0: 1400, mode: 1, q: 0.6, vol: 1, seed: 8 + i });
  const tm = buf(0.3); tone(tm, { dur: 0.28, f0: 200, f1: 90, vol: 1 });
  const cr = buf(1.2); hiss(cr, { dur: 1.2, f0: 6000, f1: 4000, mode: 2, vol: 0.5, seed: 12, curve: 2.5 });
  return { k: finish(k, 1, 1.5), s: finish(s, 0.8), h: finish(h, 0.35), o: finish(oh, 0.3), c: finish(cl, 0.6), t: finish(tm, 0.7), x: finish(cr, 0.35) };
}
function mixIn(out, smp, at, vol) {
  const s0 = Math.floor(at * SR);
  for (let i = 0; i < smp.length; i++) out[(s0 + i) % out.length] += smp[i] * vol;
}

const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phryg: [0, 1, 4, 5, 7, 8, 10], mixo: [0, 2, 4, 5, 7, 9, 10], harm: [0, 2, 3, 5, 7, 8, 11] };
const deg = (song, d) => { const sc = SCALES[song.scale]; const o = Math.floor(d / 7); return song.key + sc[((d % 7) + 7) % 7] + 12 * o; };

// Each song: 8-bar progression (scale degrees), 16-step patterns, and a
// hand-written 2-bar motif [step, degree offset, length] developed over it.
export const SONGS = {
  menu: { bpm: 112, key: 60, scale: 'mixo', prog: [0, 0, 6, 3, 0, 0, 6, 4], swing: 0.12,
    kick: 'x..x..x...x..x..', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.xo', bass: 'x..x..x.x.x...x.', stab: '..x..x....x..x..',
    lead: 'brass', motif: [[0, 4, 2], [3, 4, 1], [4, 5, 2], [6, 4, 2], [8, 2, 3], [12, 0, 2], [14, 2, 2], [16, 4, 3], [20, 7, 2], [22, 6, 2], [24, 4, 6]] },
  meadow: { bpm: 138, key: 62, scale: 'major', prog: [0, 4, 5, 3, 0, 4, 3, 4], swing: 0.06,
    kick: 'x...x...x...x.x.', snare: '....x.......x...', hat: 'x.xox.xox.xox.xo', bass: 'x.ox.ox.x.ox.oxo', stab: '..x...x...x...x.',
    lead: 'square', motif: [[0, 0, 2], [2, 2, 2], [4, 4, 3], [7, 2, 1], [8, 4, 2], [10, 7, 4], [14, 6, 2], [16, 5, 2], [18, 4, 2], [20, 2, 2], [22, 4, 4], [28, 1, 2], [30, 2, 2]] },
  temple: { bpm: 126, key: 62, scale: 'phryg', prog: [0, 0, 1, 0, 0, 6, 1, 0], swing: 0,
    kick: 'x.....x.x.....x.', snare: '...t....c..t..t.', hat: 'x.xxx.xxx.xxx.xx', bass: 'x..x..x.x..x..x.', stab: 'x.....x.........',
    lead: 'reed', motif: [[0, 4, 3], [3, 5, 1], [4, 4, 2], [6, 3, 1], [7, 2, 1], [8, 1, 2], [10, 2, 2], [12, 0, 4], [16, 2, 2], [18, 3, 2], [20, 4, 3], [23, 5, 1], [24, 7, 4], [28, 5, 2], [30, 4, 2]] },
  foundry: { bpm: 132, key: 57, scale: 'dorian', prog: [0, 0, 3, 3, 0, 0, 6, 4], swing: 0.1,
    kick: 'x..x..x...x.x...', snare: '....x..x.x..x...', hat: 'xxxxxxxxxxxxxxxx', bass: 'x.xx.ox..x.xo.x.', stab: '...x.....x....x.',
    lead: 'brass', motif: [[0, 0, 1], [2, 0, 1], [3, 2, 2], [6, 3, 2], [8, 4, 3], [12, 3, 1], [14, 2, 2], [16, 6, 2], [18, 7, 3], [22, 4, 2], [24, 3, 2], [26, 2, 4]] },
  mine: { bpm: 120, key: 57, scale: 'minor', prog: [0, 5, 2, 6, 0, 5, 3, 4], swing: 0,
    kick: 'x.....x...x.....', snare: '....x.......x...', hat: '..x...x...x...xx', bass: 'x..x..x...x..x..', stab: 'x.......x.......',
    lead: 'bell', arp: true, motif: [[0, 7, 3], [3, 4, 3], [6, 2, 2], [8, 4, 4], [12, 5, 2], [14, 4, 2], [16, 2, 3], [19, 4, 3], [22, 7, 2], [24, 9, 6]] },
  jungle: { bpm: 128, key: 65, scale: 'major', prog: [0, 3, 0, 4, 5, 3, 1, 4], swing: 0.14,
    kick: 'x..x..x...x..x..', snare: '..t.x..t..t.x.t.', hat: 'x.x.x.x.x.x.x.x.', bass: 'x..x..x...x.x...', stab: '.x..x..x.x..x..x',
    lead: 'marimba', motif: [[0, 4, 1], [2, 4, 1], [3, 5, 2], [6, 4, 2], [8, 2, 1], [10, 0, 2], [12, 2, 2], [14, 4, 2], [16, 7, 2], [19, 5, 2], [22, 4, 2], [24, 2, 1], [26, 4, 1], [27, 2, 3]] },
  rink: { bpm: 144, key: 64, scale: 'major', prog: [0, 5, 3, 4, 0, 5, 1, 4], swing: 0,
    kick: 'x...x...x...x...', snare: '....c.......c...', hat: '..o...o...o...o.', bass: '..x...x...x..xx.', stab: 'x..x..x...x.x...',
    lead: 'bell', motif: [[0, 7, 2], [2, 6, 2], [4, 4, 2], [6, 7, 3], [10, 9, 2], [12, 8, 2], [14, 7, 2], [16, 4, 2], [18, 5, 2], [20, 4, 2], [22, 2, 4], [26, 4, 2], [28, 1, 4]] },
  manor: { bpm: 116, key: 57, scale: 'harm', prog: [0, 0, 5, 4, 0, 3, 4, 4], swing: 0.16,
    kick: 'x.....x.x.......', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.x.', bass: 'x...x.x.x...x.x.', stab: 'x..x....x..x....',
    lead: 'organ', motif: [[0, 0, 2], [2, 2, 2], [4, 4, 4], [8, 3, 2], [10, 2, 2], [12, 1, 4], [16, -1, 2], [18, 1, 2], [20, 4, 4], [24, 3, 1], [25, 2, 1], [26, 1, 2], [28, 0, 4]] },
  reactor: { bpm: 150, key: 57, scale: 'minor', prog: [0, 0, 5, 6, 0, 0, 3, 4], swing: 0,
    kick: 'x...x...x...x...', snare: '....x.......x.x.', hat: 'xxoxxxoxxxoxxxox', bass: 'xoxoxoxoxoxoxoxo', stab: 'x.....x.....x...',
    lead: 'saw', arp: true, motif: [[0, 0, 3], [3, 0, 3], [6, 2, 2], [8, 4, 3], [11, 3, 3], [14, 2, 2], [16, 4, 3], [19, 4, 3], [22, 6, 2], [24, 7, 6], [30, 6, 2]] },
  hurry: { bpm: 168, key: 58, scale: 'harm', prog: [0, 0, 1, 1, 0, 0, 4, 4], swing: 0,
    kick: 'x.x.x.x.x.x.x.x.', snare: '....x..x....x.xx', hat: 'xxxxxxxxxxxxxxxx', bass: 'xoxoxoxoxoxoxoxo', stab: 'x..x..x.x..x..x.',
    lead: 'saw', arp: true, motif: [[0, 7, 1], [2, 6, 1], [4, 7, 1], [6, 4, 2], [8, 7, 1], [10, 6, 1], [12, 7, 2], [14, 8, 2], [16, 7, 1], [18, 6, 1], [20, 4, 2], [22, 3, 2], [24, 4, 4], [28, 6, 4]] },
};

function leadNote(kind, out, at, dur, f, vol) {
  switch (kind) {
    case 'brass': return pad(out, at, dur, f, { vol: vol * 1.3, a: 0.02, cut: 900, cut1: 3200, decay: 12, voices: 3, vib: 0.005 });
    case 'square': return pad(out, at, dur, f, { vol, type: 'square', pw: 0.3, cut: 5000, cut1: 2500, voices: 2, vib: 0.006, spread: 0.006 });
    case 'reed': return pad(out, at, dur, f, { vol: vol * 1.1, type: 'square', pw: 0.18, cut: 2600, cut1: 1800, voices: 1, vib: 0.012, a: 0.03 });
    case 'bell': return fm(out, at, dur, f * 2, { ratio: 3.5, index: 1.6, decay: 5, sus: 0.1, vol: vol * 0.8, rel: 0.3 });
    case 'marimba': return fm(out, at, Math.min(dur, 0.2), f, { ratio: 4, index: 1.8, decay: 14, sus: 0, vol: vol * 1.5, rel: 0.15 });
    case 'organ': fm(out, at, dur, f, { ratio: 2, index: 0.8, decay: 2, sus: 0.8, vol: vol * 0.8 }); return fm(out, at, dur, f * 2, { ratio: 1.5, index: 0.3, sus: 0.8, vol: vol * 0.3 });
    default: return pad(out, at, dur, f, { vol: vol * 1.2, cut: 6000, cut1: 2200, voices: 3, spread: 0.012, decay: 8 });
  }
}

// Renders a seamless stereo loop.
export function renderSong(name, { bars = 16 } = {}) {
  SR = MUSIC_RATE;
  const S = SONGS[name], st = 60 / S.bpm / 4;
  const len = Math.round(bars * 16 * st * SR);
  const drums = new Float32Array(len), bass = new Float32Array(len), chords = new Float32Array(len), lead = new Float32Array(len), extra = new Float32Array(len);
  const kit = drumKit();
  const T_ = i => (i + (i % 2 ? S.swing * 2 : 0)) * st;
  for (let bar = 0; bar < bars; bar++) {
    const root = S.prog[bar % 8], b0 = bar * 16, sect = Math.floor(bar / 4) % 4;
    const fill = bar % 8 === 7;
    if (bar % 8 === 0) mixIn(drums, kit.x, T_(b0), 0.8);
    for (let i = 0; i < 16; i++) {
      const t = T_(b0 + i);
      if (S.kick[i] === 'x') mixIn(drums, kit.k, t, 0.9);
      const sn = S.snare[i];
      if (fill && i >= 12) mixIn(drums, i % 2 ? kit.t : kit.s, t, 0.5 + (i - 12) * 0.12);
      else if (sn !== '.') mixIn(drums, sn === 'x' ? kit.s : kit[sn], t, sn === 'x' && i % 4 ? 0.35 : 0.7);
      const h = S.hat[i];
      if (h !== '.') mixIn(drums, h === 'o' ? kit.o : kit.h, t, i % 4 === 2 ? 0.8 : 0.5);
      const bs = S.bass[i];
      if (bs !== '.') {
        let n = 1; while (i + n < 16 && S.bass[i + n] === '.' && n < 3) n++;
        const walk = i >= 12 && bar % 2 ? [0, 2, 4, 6][i - 12] : 0;
        const m = deg(S, root + walk) - 24 + (bs === 'o' ? 12 : 0);
        fm(bass, t, n * st * 0.85, mtof(m < 33 ? m + 12 : m), { ratio: 1, index: 2.6, decay: 10, sus: 0.35, vol: 0.32, fb: 0.4 });
      }
      if (S.stab[i] === 'x') {
        let n = 1; while (i + n < 16 && S.stab[i + n] === '.' && n < 6) n++;
        for (const iv of [0, 2, 4]) {
          let m = deg(S, root + iv); while (m > S.key + 7) m -= 12;
          if (S.lead === 'marimba') fm(chords, t, 0.1, mtof(m + 12), { ratio: 2, index: 1.2, decay: 16, sus: 0, vol: 0.12, rel: 0.1 });
          else pad(chords, t, Math.max(0.08, n * st * (n > 4 ? 1 : 0.6)), mtof(m), { vol: 0.11, cut: 3500, cut1: 900, decay: 10, sus: 0.5, rel: 0.1 });
        }
      }
      if ((S.arp || sect >= 2) && i % 2 === (S.arp ? i % 2 : 0)) {
        const iv = [0, 2, 4, 7, 4, 2][(i >> (S.arp ? 0 : 1)) % 6];
        fm(extra, t, st * 0.8, mtof(deg(S, root + iv) + 12), { ratio: 2, index: 1.5, decay: 18, sus: 0, vol: 0.09, rel: 0.05 });
      }
    }
    if (bar % 2 === 0) {
      const phrase = (bar / 2) % 4;
      for (const [s, d, l] of S.motif) {
        const r = S.prog[(bar + (s >= 16 ? 1 : 0)) % 8];
        let shift = r > 3 ? r - 7 : r;
        if (S.scale === 'phryg' || name === 'hurry') shift = Math.min(shift, 1) * (r === 4 ? 0 : 1);
        let dd = d + (phrase === 0 ? 0 : Math.round(shift / 2) * (s % 4 === 0 ? 0 : 1));
        if (s % 8 === 0 && phrase !== 0) dd = [0, 2, 4].reduce((best, iv) => { const c = shift + iv + (d > 5 ? 7 : 0) - (shift + iv > 6 ? 7 : 0); return Math.abs(c - d) < Math.abs(best - d) ? c : best; }, shift);
        if (phrase === 3 && s >= 24) dd = s >= 28 || l >= 4 ? 7 * (d > 3 ? 1 : 0) : dd;
        if (sect === 2 && s >= 16 && phrase % 2 === 0) dd += 2;
        const m = deg(S, dd) + (S.key < 60 ? 12 : 0);
        const t = T_(b0 + s), dur = l * st * 0.9;
        if (sect === 1 && phrase === 2 && name !== 'hurry') { if (s % 4 === 0) leadNote(S.lead, lead, t, dur, mtof(m + 12), 0.12); continue; }
        leadNote(S.lead, lead, t, dur, mtof(m), 0.2);
        if (sect === 3) leadNote(S.lead === 'bell' ? 'square' : 'bell', lead, t, dur, mtof(deg(S, dd + 2) + (S.key < 60 ? 12 : 0)) / (S.lead === 'bell' ? 1 : 2), 0.08);
      }
    }
  }
  // Stereo mix with a ping-pong echo on the lead.
  const L = new Float32Array(len), R = new Float32Array(len);
  const dl = Math.round(st * 3 * SR), dl2 = Math.round(st * 2 * SR), wide = Math.round(0.011 * SR);
  let peak = 0;
  for (let i = 0; i < len; i++) {
    const e1 = lead[(i - dl + len) % len], e2 = lead[(i - 2 * dl + len) % len];
    const c2 = chords[(i + wide) % len], x2 = extra[(i - dl2 + len) % len];
    const base = drums[i] * 0.5 + bass[i] * 0.7;
    L[i] = Math.tanh((base + chords[i] * 0.9 + c2 * 0.4 + lead[i] * 1.5 + e1 * 0.28 + extra[i] * 0.5 + x2 * 0.6) * 0.9);
    R[i] = Math.tanh((base + c2 * 0.9 + chords[i] * 0.4 + lead[i] * 1.5 + e2 * 0.28 + extra[i] * 0.9 + x2 * 0.3) * 0.9);
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  }
  const g = 0.85 / (peak || 1);
  for (let i = 0; i < len; i++) { L[i] *= g; R[i] *= g; }
  return [L, R];
}
