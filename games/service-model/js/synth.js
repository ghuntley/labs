// Sound effects and ambience beds, synthesized as sample arrays.
import { rng } from './util.js';

export const SR = 22050;
const TAU = Math.PI * 2;
let R = rng(11);
const buf = s => new Float32Array(Math.ceil(s * SR));
const noise = () => R() * 2 - 1;

// one-pole filters
function lp(x, f) { const k = 1 - Math.exp(-TAU * f / SR); let y = 0; for (let i = 0; i < x.length; i++) x[i] = y += (x[i] - y) * k; return x; }
function hp(x, f) { const k = 1 - Math.exp(-TAU * f / SR); let y = 0; for (let i = 0; i < x.length; i++) { y += (x[i] - y) * k; x[i] -= y; } return x; }
function bp(x, f, q = 2) { // state variable band-pass; f may be a function of 0..1
  let lo = 0, b = 0; const d = 1 / q; let k = 0;
  for (let i = 0; i < x.length; i++) {
    if (i % 32 === 0) k = 2 * Math.sin(Math.PI * Math.min(SR / 6.5, typeof f === 'function' ? f(i / x.length) : f) / SR);
    lo += k * b; const h = x[i] - lo - d * b; b += k * h; x[i] = b;
  }
  return x;
}
function mix(out, x, at = 0, g = 1) { const o = Math.floor(at * SR); for (let i = 0; i < x.length && o + i < out.length; i++) out[o + i] += x[i] * g; return out; }
function wrapMix(out, x, at, g = 1) { const o = Math.floor(at * SR); for (let i = 0; i < x.length; i++) out[(o + i) % out.length] += x[i] * g; return out; }
function nz(s, att = 0.002, dec = 8) { const x = buf(s); for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = noise() * Math.min(1, t / att) * Math.exp(-t * dec); } return x; }
function tone(s, f0, f1 = f0, { att = 0.004, dec = 6, wave = 'sin', vib = 0, vr = 6, hold = 0 } = {}) {
  const x = buf(s); let ph = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / SR, u = t / s, f = f0 * (f1 / f0) ** u * (1 + vib * Math.sin(TAU * vr * t)); ph += f / SR;
    const p = ph % 1, v = wave === 'sin' ? Math.sin(TAU * p) : wave === 'tri' ? 4 * Math.abs(p - 0.5) - 1 : wave === 'saw' ? 2 * p - 1 : wave === 'sq' ? (p < 0.5 ? 0.7 : -0.7) : Math.sin(TAU * p + 1.5 * Math.sin(TAU * p * 2));
    x[i] = v * Math.min(1, t / att) * (t < hold ? 1 : Math.exp(-(t - hold) * dec)) * Math.min(1, (s - t) / 0.01);
  }
  return x;
}
const bell = (f, s = 1, g = 1) => { const x = buf(s); for (const [m, a, d] of [[1, 1, 4], [2.01, 0.4, 6], [2.76, 0.25, 9], [5.4, 0.1, 14]]) mix(x, tone(s, f * m, f * m, { dec: d / s }), 0, a * g); return x; };
const clank = (f, s = 0.4) => { const x = buf(s); for (const [m, a] of [[1, 1], [1.47, 0.7], [2.09, 0.6], [2.56, 0.4], [3.9, 0.25]]) mix(x, tone(s, f * m * R.range(0.98, 1.02), f * m, { dec: 9 / s * (0.6 + m * 0.3), att: 0.001 }), 0, a * 0.4); mix(x, hp(nz(0.05, 0.001, 80), 1500), 0, 0.5); return x; };
const thump = (f = 90, s = 0.3) => mix(tone(s, f * 2, f * 0.6, { dec: 5 / s, att: 0.002 }), lp(nz(s, 0.002, 30), 600), 0, 1.5);
function norm(x, peak = 0.8) { let m = 1e-6; for (const v of x) m = Math.max(m, Math.abs(v)); const k = peak / m; for (let i = 0; i < x.length; i++) x[i] *= k; return x; }
function verb(x, wet = 0.25, len = 0.5) {
  const out = new Float32Array(x.length + Math.floor(len * SR)); out.set(x);
  for (const d of [0.0297, 0.0371, 0.0411, 0.0437]) { const n = Math.floor(d * SR), fb = 0.001 ** (d / len); const c = new Float32Array(out.length); let y = 0; for (let i = 0; i < out.length; i++) { y += ((i >= n ? c[i - n] : 0) - y) * 0.5; c[i] = (x[i] || 0) + y * fb; out[i] += c[i] * wet * 0.25; } }
  return out;
}
const seq = (notes, gap, s = 0.6, g = 1) => { const x = buf(notes.length * gap + s); notes.forEach((f, i) => mix(x, bell(f, s, g), i * gap)); return x; };
// D major pentatonic, shared with the score
export const NOTE = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99, 880, 987.77, 1174.66];

const step = (hard, i) => () => {
  R = rng(100 + i + (hard ? 10 : 0)); const x = buf(0.16);
  mix(x, thump(R.range(90, 120), 0.12), 0, 0.6);
  mix(x, bp(nz(0.12, 0.004, hard ? 45 : 25), hard ? R.range(1400, 2200) : R.range(500, 900), 1.2), 0.005, hard ? 0.7 : 1.2);
  if (hard) mix(x, clank(R.range(700, 900), 0.1), 0.01, 0.08);
  return norm(x, 0.5);
};

export const SFX = {
  step0: step(0, 0), step1: step(0, 1), step2: step(0, 2), step3: step(0, 3),
  hard0: step(1, 0), hard1: step(1, 1), hard2: step(1, 2), hard3: step(1, 3),
  ui: () => norm(mix(tone(0.08, 880, 990, { dec: 50 }), tone(0.05, 1760, 1760, { dec: 80 }), 0, 0.3), 0.35),
  confirm: () => norm(seq([NOTE[5], NOTE[8]], 0.06, 0.35), 0.4),
  back: () => norm(seq([NOTE[5], NOTE[3]], 0.06, 0.25), 0.3),
  use: () => { const x = buf(0.2); mix(x, bp(nz(0.03, 0.001, 120), 2500, 2)); mix(x, tone(0.15, 520, 700, { dec: 25, wave: 'tri' }), 0.01, 0.4); return norm(x, 0.45); },
  good: () => norm(mix(bell(NOTE[5], 0.5), bp(nz(0.15, 0.01, 20), 3000, 1), 0, 0.3), 0.5),
  perfect: () => norm(mix(seq([NOTE[8], NOTE[10]], 0.05, 0.7), bp(nz(0.2, 0.01, 15), 3500, 1), 0, 0.3), 0.55),
  miss: () => norm(mix(tone(0.2, 180, 130, { wave: 'tri', dec: 14 }), thump(110, 0.15), 0, 0.6), 0.45),
  pickup: () => norm(mix(tone(0.3, NOTE[6], NOTE[6], { dec: 12, wave: 'fm' }), bell(NOTE[9], 0.3), 0.04, 0.5), 0.45),
  task: () => norm(verb(seq([NOTE[3], NOTE[5], NOTE[7]], 0.09, 0.9), 0.3, 0.8), 0.5),
  right: () => norm(seq([NOTE[5], NOTE[8]], 0.08, 0.6), 0.45),
  wrong: () => { const x = buf(0.4); mix(x, lp(tone(0.14, 150, 150, { wave: 'sq', dec: 10 }), 900)); mix(x, lp(tone(0.2, 120, 110, { wave: 'sq', dec: 10 }), 900), 0.15); return norm(x, 0.4); },
  record: () => norm(verb(seq([NOTE[5], NOTE[6], NOTE[8], NOTE[10]], 0.07, 1), 0.35, 1), 0.5),
  goal: () => norm(mix(tone(0.5, NOTE[2], NOTE[2], { att: 0.03, dec: 7 }), tone(0.5, NOTE[3], NOTE[3], { att: 0.05, dec: 7 }), 0.08, 0.7), 0.25),
  scan: () => { const x = buf(1.4); mix(x, tone(1.2, 300, 1400, { att: 0.05, dec: 3, vib: 0.02, vr: 14 }), 0, 0.5); mix(x, bell(NOTE[9], 1.2), 0.05, 0.5); mix(x, bp(nz(1, 0.2, 4), u => 500 + u * 2500, 3), 0, 0.6); return norm(verb(x, 0.4, 1), 0.45); },
  dodge: () => { const x = bp(nz(0.35, 0.08, 10), u => 400 + 1600 * Math.sin(u * 3.1), 1.5); mix(x, tone(0.25, 200, 320, { wave: 'saw', att: 0.03, dec: 12 }), 0, 0.08); return norm(x, 0.5); },
  evade: () => norm(verb(mix(tone(0.6, 1200, 300, { dec: 5 }), bell(NOTE[10], 0.6), 0, 0.6), 0.4, 0.8), 0.45),
  hurt: () => { const x = buf(0.6); mix(x, thump(70, 0.4)); mix(x, clank(310, 0.5), 0, 0.8); mix(x, hp(nz(0.3, 0.001, 15), 2000), 0, 0.3); return norm(x, 0.8); },
  fail: () => { const x = buf(1.6); mix(x, lp(tone(1.4, 400, 40, { wave: 'saw', dec: 2 }), 1200), 0, 0.5); mix(x, thump(60, 0.6), 0.5); mix(x, clank(200, 0.8), 0.5, 0.6); return norm(x, 0.7); },
  warn: () => { const x = buf(0.5); for (let i = 0; i < 2; i++) mix(x, tone(0.12, 990, 990, { wave: 'tri', dec: 12 }), i * 0.16); return norm(x, 0.35); },
  wind: () => norm(mix(lp(tone(0.5, 120, 420, { wave: 'saw', att: 0.3, hold: 0.35, dec: 20 }), 1500), bp(nz(0.5, 0.3, 6), u => 600 + u * 1500, 4), 0, 0.5), 0.45),
  strike: () => norm(mix(thump(80, 0.35), clank(240, 0.3), 0, 0.5), 0.6),
  shot: () => norm(mix(lp(nz(0.3, 0.001, 18), 2500), thump(100, 0.2), 0, 0.6), 0.5),
  strain: () => norm(mix(lp(tone(0.12, 90, 130, { wave: 'saw', dec: 20 }), 1200), clank(500, 0.1), 0, 0.3), 0.35),
  danger: () => { const x = buf(1.4); mix(x, lp(tone(1.3, 73.4, 73.4, { wave: 'saw', att: 0.02, dec: 2.5 }), 700)); mix(x, lp(tone(1.3, 110, 110, { wave: 'saw', att: 0.02, dec: 3 }), 700), 0, 0.6); mix(x, thump(55, 0.8)); return norm(verb(x, 0.3, 1), 0.6); },
  commend: () => norm(verb(seq([NOTE[3], NOTE[5], NOTE[7], NOTE[8], NOTE[10]], 0.1, 1.4), 0.4, 1.2), 0.55),
  emote: () => norm(mix(tone(0.25, 600, 900, { dec: 15 }), tone(0.2, 900, 1200, { dec: 18 }), 0.08, 0.6), 0.3),
  door: () => { const x = buf(0.8); mix(x, lp(tone(0.5, 140, 190, { wave: 'saw', att: 0.1, dec: 5, vib: 0.05, vr: 23 }), 900), 0, 0.25); mix(x, thump(100, 0.25), 0.45); mix(x, clank(600, 0.15), 0.45, 0.4); return norm(x, 0.5); },
  card: () => norm(verb(mix(bell(NOTE[0], 2.5), bell(NOTE[3], 2), 0.02, 0.5), 0.4, 1.5), 0.4),

  // story cues
  glitch: () => { const x = buf(0.9); for (let i = 0; i < 14; i++) { const d = R.range(0.02, 0.08), f = R.range(100, 2500); mix(x, R() < 0.6 ? tone(d, f, f * R.range(0.5, 2), { wave: 'sq', dec: 5, att: 0.001 }) : nz(d, 0.001, 10), i * 0.06, R.range(0.3, 1)); } return norm(lp(x, 5000), 0.45); },
  reboot: () => { const x = buf(1.6); mix(x, tone(1, 80, 600, { att: 0.3, hold: 0.7, dec: 8, wave: 'tri' }), 0, 0.5); mix(x, seq([NOTE[3], NOTE[5], NOTE[8]], 0.12, 0.6), 0.8, 0.6); return norm(x, 0.5); },
  phone: () => { const x = buf(1.6); for (let k = 0; k < 2; k++) { const r = mix(tone(0.4, 400, 400, { hold: 0.35, dec: 60 }), tone(0.4, 450, 450, { hold: 0.35, dec: 60 })); mix(x, r, k * 0.6); } return norm(bp(x, 900, 0.8), 0.4); },
  bell: () => norm(verb(seq([659.25, 523.25], 0.45, 1.6), 0.3, 1), 0.5),
  click: () => norm(mix(bp(nz(0.05, 0.001, 100), 2000, 3), tone(0.05, 1200, 800, { dec: 80 }), 0, 0.5), 0.5),
  zap: () => { const x = buf(0.6); const z = tone(0.55, 110, 90, { wave: 'saw', dec: 5, vib: 0.3, vr: 40 }); for (let i = 0; i < z.length; i++) z[i] *= (Math.floor(i / 300) % 3 ? 1 : 0.2); mix(x, z); mix(x, hp(nz(0.5, 0.001, 7), 2500), 0, 0.6); return norm(x, 0.5); },
  thud: () => norm(verb(thump(60, 0.6), 0.25, 0.6), 0.8),
  buzz: () => norm(lp(tone(0.7, 120, 120, { wave: 'sq', hold: 0.5, dec: 20 }), 1500), 0.35),
  crush: () => { const x = buf(1.8); mix(x, thump(45, 1.2), 0.1, 1.5); mix(x, lp(nz(1.2, 0.005, 4), 1500), 0.1); for (let i = 0; i < 8; i++) mix(x, clank(R.range(150, 700), 0.4), 0.1 + R() * 0.6, 0.5); mix(x, hp(nz(0.8, 0.1, 4), 3000), 0.9, 0.2); return norm(verb(x, 0.4, 1.2), 0.85); },
  boom: () => { const x = buf(2.4); mix(x, tone(2, 90, 28, { dec: 2.5, att: 0.003 })); mix(x, lp(lp(nz(2.3, 0.003, 2.6), 900), 1200), 0, 3); mix(x, lp(nz(0.4, 0.001, 12), 4000), 0, 0.6); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * 1.5); return norm(verb(x, 0.3, 1.2), 0.9); },
  rubble: () => { const x = buf(1.2); mix(x, thump(60, 0.6)); mix(x, lp(nz(1, 0.005, 5), 1800), 0, 1.2); for (let i = 0; i < 10; i++) mix(x, clank(R.range(200, 900), 0.2), R() * 0.7, 0.3); return norm(x, 0.7); },
  steam: () => norm(bp(nz(1, 0.05, 3.5), 2600, 0.7), 0.4),
  smash: () => { const x = buf(1.2); mix(x, thump(80, 0.4)); mix(x, hp(nz(0.8, 0.001, 7), 2000), 0, 0.7); for (let i = 0; i < 16; i++) mix(x, tone(0.15, R.range(2500, 6000), 3000, { dec: 30 }), R() * 0.8, 0.15); return norm(x, 0.7); },
  horn: () => { const x = buf(1.8); for (const f of [110, 138.6, 164.8]) mix(x, tone(1.7, f, f * 0.98, { wave: 'saw', att: 0.08, hold: 1.2, dec: 8 })); return norm(verb(lp(lp(x, 1200), 1500), 0.4, 1.2), 0.7); },
  hatch: () => { const x = buf(2.2); mix(x, lp(nz(2, 0.3, 1.5), 300), 0, 3); mix(x, lp(tone(2, 50, 70, { wave: 'saw', att: 0.3, dec: 1.5, vib: 0.08, vr: 9 }), 500), 0, 0.6); mix(x, clank(180, 0.5), 1.6, 0.8); return norm(x, 0.7); },
  data: () => { const x = buf(0.7); for (let i = 0; i < 10; i++) { const f = R.pick(NOTE) * 2; mix(x, tone(0.05, f, f, { dec: 40, wave: 'tri' }), i * 0.06, 0.6); } return norm(x, 0.3); },
  alarm: () => { const x = buf(2); for (let i = 0; i < 3; i++) mix(x, lp(tone(0.55, 500, 800, { wave: 'saw', att: 0.05, hold: 0.4, dec: 15 }), 2000), i * 0.65); return norm(verb(x, 0.3, 0.8), 0.45); },
  fanfare: () => { const x = buf(1.8); [[293.66, 0, 0.15], [293.66, 0.18, 0.15], [440, 0.36, 0.3], [587.33, 0.7, 1]].forEach(([f, t, d]) => { mix(x, lp(tone(d + 0.1, f, f, { wave: 'saw', att: 0.02, hold: d * 0.7, dec: 8 }), 2200), t); mix(x, lp(tone(d + 0.1, f / 2, f / 2, { wave: 'saw', att: 0.02, hold: d * 0.7, dec: 8 }), 1500), t, 0.6); }); return norm(verb(x, 0.3, 0.8), 0.5); },
  static: () => { const x = bp(nz(1.2, 0.05, 1.5), 1800, 0.8); for (let i = 0; i < x.length; i++) x[i] *= 0.5 + 0.5 * Math.sin(i / SR * 37) * Math.sin(i / SR * 5.3); return norm(x, 0.35); },
  rattle: () => { const x = buf(1.3); for (let i = 0; i < 18; i++) mix(x, bell(R.range(2400, 3600), 0.12), i * 0.065 + R() * 0.02, R.range(0.3, 1)); return norm(x, 0.35); },
  paper: () => { const x = buf(0.6); for (let i = 0; i < 6; i++) mix(x, bp(nz(0.1, 0.01, 30), 2500, 1), R() * 0.45); return norm(x, 0.35); },
  sparks: () => { const x = buf(0.5); for (let i = 0; i < 12; i++) mix(x, hp(nz(0.02, 0.001, 200), 3000), R() * 0.45, R()); return norm(x, 0.35); },
};

// ------------------------------------------------------------------ ambience
function bed(s, f, g = 1) { // seamless filtered noise
  const n = Math.floor(s * SR), x = new Float32Array(n + SR); for (let i = 0; i < x.length; i++) x[i] = noise();
  f(x); const o = x.slice(0, n); for (let i = 0; i < SR; i++) { const k = i / SR; o[i] = x[i] * Math.sqrt(k) + x[n + i] * Math.sqrt(1 - k); }
  for (let i = 0; i < n; i++) o[i] *= g; return o;
}
function swell(x, cycles, depth, ph = 0) { for (let i = 0; i < x.length; i++) x[i] *= 1 - depth * (0.5 + 0.5 * Math.sin(TAU * cycles * i / x.length + ph)); return x; }
function hum(x, f, g) { const c = Math.round(f * x.length / SR); for (let i = 0; i < x.length; i++) x[i] += Math.sin(TAU * c * i / x.length) * g; return x; }
const L = 12;
const wind = () => { const x = swell(bed(L, a => bp(a, 400, 0.8)), 2, 0.6); const y = swell(bed(L, a => bp(a, 1100, 4)), 3, 0.9, 1); for (let i = 0; i < x.length; i++) x[i] += y[i] * 0.25; return x; };
const chirp = () => { const x = buf(1); const f = R.range(2500, 4200), n = R.int(2, 6); for (let i = 0; i < n; i++) mix(x, tone(0.09, f * R.range(0.9, 1.1), f * R.range(0.7, 1.4), { att: 0.02, dec: 30, vib: 0.04, vr: 40 }), i * 0.13); return x; };
const room = () => bed(L, a => lp(lp(a, 250), 250), 2);

export const BEDS = {
  wind: () => norm(wind(), 0.5),
  birds: () => { const x = bed(L, a => bp(a, 700, 0.6), 0.25); swell(x, 2, 0.5); for (let i = 0; i < 9; i++) wrapMix(x, chirp(), R() * L, R.range(0.04, 0.12)); return norm(x, 0.45); },
  hum: () => { const x = bed(L, a => lp(a, 500), 0.5); hum(x, 60, 0.08); hum(x, 120, 0.05); hum(x, 180.5, 0.02); return norm(x, 0.4); },
  house: () => { const x = room(); for (let i = 0; i < L; i++) wrapMix(x, bp(nz(0.04, 0.001, 120), i % 2 ? 1800 : 1400, 4), i, 0.5); return norm(x, 0.3); },
  hall: () => { const x = swell(bed(L, a => bp(a, 300, 1.5)), 1, 0.4); hum(x, 73.4, 0.03); hum(x, 110, 0.015); return norm(x, 0.35); },
  works: () => { const x = bed(L, a => lp(a, 400), 1); hum(x, 50, 0.06); for (let i = 0; i < 8; i++) { wrapMix(x, thump(55, 0.5), i * 1.5, 0.35); wrapMix(x, clank(R.range(200, 500), 0.5), i * 1.5 + 0.75, 0.12); } wrapMix(x, bp(nz(1.5, 0.2, 2), 2500, 0.8), 4, 0.08); return norm(x, 0.5); },
  cave: () => { const x = room(); for (let i = 0; i < 7; i++) { const f = R.range(700, 1400), d = tone(0.15, f, f * 1.6, { dec: 30 }); const t = R() * L; for (let e = 0; e < 4; e++) wrapMix(x, d, t + e * 0.23, 0.15 / (e + 1)); } return norm(x, 0.4); },
  fire: () => { const x = swell(bed(L, a => lp(a, 350), 1.5), 5, 0.3); for (let i = 0; i < 90; i++) wrapMix(x, hp(nz(0.015, 0.001, 250), 1500), R() * L, R.range(0.05, 0.4)); return norm(x, 0.5); },
  city: () => { const x = bed(L, a => lp(a, 600), 1); hum(x, 55, 0.05); hum(x, 240, 0.006); for (let i = 0; i < 5; i++) wrapMix(x, swell(bp(nz(3, 1.2, 1.5), 500, 1), 0, 0), R() * L, 0.3); for (let i = 0; i < 4; i++) wrapMix(x, tone(0.3, R.pick(NOTE) * 2, undefined, { dec: 10 }), R() * L, 0.02); return norm(x, 0.45); },
  war: () => { const x = wind(); for (let i = 0; i < 6; i++) { const b = lp(lp(nz(2.5, 0.02, 2.2), 200), 200); wrapMix(x, b, i * 2 + R(), R.range(3, 7)); } for (let i = 0; i < 3; i++) { const t = R() * L; for (let k = 0; k < 6; k++) wrapMix(x, lp(nz(0.08, 0.001, 50), 900), t + k * 0.11, 0.8); } return norm(x, 0.55); },
  rain: () => norm(bed(L, a => hp(lp(a, 5000), 500)), 0.35),
  engine: () => { const x = bed(3, a => lp(a, 200), 1); hum(x, 42, 0.3); hum(x, 84, 0.2); hum(x, 126, 0.08); swell(x, 30, 0.3); return norm(x, 0.5); },
};
export function render(name) { R = rng(name.length * 977 + name.charCodeAt(0)); return (SFX[name] || BEDS[name])(); }
