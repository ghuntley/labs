// Offline synthesiser. Every sound is rendered to PCM here, in a worker or in Node.
export const RATE = 32000;
const TAU = Math.PI * 2;
export const mtof = m => 440 * 2 ** ((m - 69) / 12);

let seed = 1234567;
export const reseed = s => { seed = (s >>> 0) || 1; };
export const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
export const noise = () => rnd() * 2 - 1;
export const buf = sec => new Float32Array(Math.max(1, Math.ceil(sec * RATE)));

// Wavetables keep additive timbres cheap.
const tables = {};
export function table(name, amps) {
  if (tables[name]) return tables[name];
  const N = 2048, t = new Float32Array(N + 1); let pk = 0;
  for (let i = 0; i < N; i++) { let v = 0; amps.forEach((a, k) => { v += a * Math.sin((TAU * (k + 1) * i) / N + k * 0.7); }); t[i] = v; pk = Math.max(pk, Math.abs(v)); }
  for (let i = 0; i < N; i++) t[i] /= pk; t[N] = t[0];
  return (tables[name] = t);
}
const series = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1));
export const W = {
  sine: table('sine', [1]),
  soft: table('soft', [1, 0.5, 0.25, 0.12, 0.06]),
  saw: table('saw', series(18, k => 1 / k)),
  warm: table('warm', series(12, k => 1 / (k * k * 0.6 + 0.4))),
  reed: table('reed', series(14, k => (k % 2 ? 1 : 0.45) / k ** 0.8)),
  brass: table('brass', series(16, k => (1 / k ** 0.7) * (k > 2 && k < 7 ? 1.3 : 1))),
  choir: table('choir', series(20, k => (Math.exp(-(((k - 3) / 1.6) ** 2)) + 0.6 * Math.exp(-(((k - 6) / 1.5) ** 2)) + 0.25 * Math.exp(-(((k - 13) / 2) ** 2)) + (k === 1 ? 0.8 : 0)))),
  str: table('str', series(16, k => (1 / k ** 1.1) * (k === 2 ? 1.2 : 1))),
  flute: table('flute', [1, 0.28, 0.12, 0.04]),
};

/** Oscillator voice. f may be a number or (u, t) => Hz. */
export function osc(out, t0, len, f, o = {}) {
  const { wave = W.sine, vol = 0.4, a = 0.005, d = 0, s = 1, r = 0.02, vib = 0, vibHz = 5.5, lp = 0, lp1 = 0, detune = 0, curve = 0, trem = 0, tremHz = 6 } = o;
  const i0 = Math.floor(t0 * RATE), n = Math.floor(len * RATE), fn = typeof f === 'function' ? f : null;
  let ph = o.ph ?? 0, z = 0, z2 = 0;
  const dk = 2 ** (detune / 1200), N = 2048;
  const k0 = lp ? 1 - Math.exp((-TAU * lp) / RATE) : 1, k1 = lp1 ? 1 - Math.exp((-TAU * lp1) / RATE) : k0;
  const A = Math.max(1, a * RATE), Rl = Math.max(1, r * RATE), D = d * RATE;
  let inc = fn ? 0 : (f * dk) / RATE;
  for (let i = 0; i < n; i++) {
    const j = i0 + i; if (j >= out.length) break;
    if (fn && (i & 15) === 0) inc = (fn(i / n, i / RATE) * dk) / RATE;
    let m = inc;
    if (vib) m *= 1 + vib * Math.sin((i / RATE) * vibHz * TAU) * Math.min(1, i / (RATE * 0.25));
    ph += m; ph -= Math.floor(ph);
    const x = ph * N, xi = x | 0; let v = wave[xi] + (wave[xi + 1] - wave[xi]) * (x - xi);
    if (lp) { const k = k0 + (k1 - k0) * (i / n); z += (v - z) * k; z2 += (z - z2) * k; v = z2; }
    let e = i < A ? i / A : D ? s + (1 - s) * Math.exp((-(i - A) / D) * 3) : 1;
    if (curve) e *= (1 - i / n) ** curve;
    if (n - i < Rl) e *= (n - i) / Rl;
    if (trem) e *= 1 - trem * (0.5 + 0.5 * Math.sin((i / RATE) * tremHz * TAU));
    if (j >= 0) out[j] += v * e * vol;
  }
  return out;
}

/** State-variable filtered noise. */
export function hiss(out, t0, len, o = {}) {
  const { vol = 0.3, fc = 1500, type = 'bp', q = 1, a = 0.003, curve = 2, r = 0.01, am = 0, crackle = 0 } = o;
  const i0 = Math.floor(t0 * RATE), n = Math.floor(len * RATE), fn = typeof fc === 'function' ? fc : null;
  let low = 0, band = 0, F = 0, g = 1; const damp = Math.max(0.15, 1 / q), A = Math.max(1, a * RATE), Rl = Math.max(1, r * RATE);
  const setF = hz => { F = Math.min(1.1, 2 * Math.sin((Math.PI * Math.min(hz, 6500)) / RATE)); };
  if (!fn) setF(fc);
  for (let i = 0; i < n; i++) {
    const j = i0 + i; if (j >= out.length) break;
    if (fn && (i & 15) === 0) setF(fn(i / n, i / RATE));
    if (crackle && (i & 127) === 0) g = rnd() < crackle ? 1.6 : 0.25 + rnd() * 0.5;
    const x = noise() * g;
    low += F * band; const high = x - low - damp * band; band += F * high;
    const v = type === 'lp' ? low : type === 'hp' ? high : band;
    let e = (i < A ? i / A : 1) * (curve ? (1 - i / n) ** curve : 1);
    if (n - i < Rl) e *= (n - i) / Rl;
    if (am) e *= 0.6 + 0.4 * Math.sin((i / RATE) * am * TAU);
    if (j >= 0) out[j] += v * e * vol;
  }
  return out;
}

/** Karplus–Strong plucked string: the lyre. */
export function pluck(out, t0, f, o = {}) {
  const { vol = 0.3, len = 1.6, bright = 0.5, decay = 0.996 } = o;
  const i0 = Math.floor(t0 * RATE), n = Math.floor(len * RATE), P = RATE / f, N = Math.max(2, Math.floor(P)), frac = P - N;
  const d = new Float32Array(N + 1); let z = 0;
  for (let i = 0; i <= N; i++) { z += (noise() - z) * (0.25 + bright * 0.7); d[i] = z; }
  let idx = 0, prev = 0;
  const dc = Math.min(0.9995, decay + (f > 400 ? 0.002 : 0));
  for (let i = 0; i < n; i++) {
    const j = i0 + i; if (j >= out.length) break;
    const a = d[idx], b = d[(idx + 1) % N], v = a + (b - a) * frac;
    const nv = (a + prev) * 0.5 * dc; prev = a; d[idx] = nv; idx = (idx + 1) % N;
    const e = Math.min(1, i / 40, (n - i) / 800);
    if (j >= 0) out[j] += v * e * vol * 1.8;
  }
  return out;
}
export function bell(out, t0, f, o = {}) {
  const { vol = 0.2, len = 1.2 } = o;
  [[1, 1, 1], [2.0, 0.5, 0.7], [2.76, 0.35, 0.5], [5.4, 0.15, 0.25]].forEach(([m, v, l]) => { if (f * m < 12000) osc(out, t0, len * l, f * m, { vol: vol * v, a: 0.002, curve: 3 }); });
  return out;
}
export function drum(out, t0, o = {}) {
  const { f = 110, f1 = 45, vol = 0.6, len = 0.4, skin = 0.3, tone = 900 } = o;
  osc(out, t0, len, (u, t) => f1 + (f - f1) * Math.exp(-t * 28), { vol, a: 0.002, curve: 2.5 });
  if (skin) hiss(out, t0, len * 0.4, { vol: vol * skin, fc: tone, type: 'lp', curve: 3 });
  return out;
}
export function metal(out, t0, f, vol = 0.2, len = 0.6) {
  [1, 1.48, 2.13, 2.71, 3.42].forEach((m, i) => osc(out, t0, len * (1 - i * 0.13), f * m, { vol: vol / (1 + i * 0.5), a: 0.001, curve: 4 }));
  hiss(out, t0, 0.05, { vol: vol, fc: 4000, type: 'hp', curve: 2 });
}

export function norm(b, peak = 0.8) {
  let m = 0; for (let i = 0; i < b.length; i++) { const v = Math.abs(b[i]); if (v > m) m = v; }
  if (m > 0) { const k = peak / m; for (let i = 0; i < b.length; i++) b[i] *= k; }
  const f = Math.min(b.length, 200); for (let i = 0; i < f; i++) b[b.length - 1 - i] *= i / f;
  return b;
}
const drive = (b, k = 2) => { for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * k); return b; };

// ---------------------------------------------------------------- sound bank
const S = (len, peak, fn) => () => { const b = buf(len); fn(b); return norm(b, peak); };
const V = (n, make) => Array.from({ length: n }, (_, i) => () => { reseed(1000 + i * 77); return make(i, 1 + (i - (n - 1) / 2) * 0.07)(); });
const sweep = (a, b, k = 1) => u => a + (b - a) * u ** k;
const ex = (a, b) => u => a * (b / a) ** u;

function thunder(b, len, big = 1) {
  hiss(b, 0, 0.12, { vol: 0.9, fc: 3500, type: 'hp', curve: 2 });
  hiss(b, 0, 0.5, { vol: 0.8, fc: sweep(5000, 600), type: 'lp', curve: 2, crackle: 0.5 });
  hiss(b, 0.03, len - 0.05, { vol: 1.4 * big, fc: sweep(900, 90, 0.5), type: 'lp', a: 0.03, curve: 1.8, crackle: 0.25 });
  osc(b, 0, len * 0.7, ex(120, 32), { vol: 0.8 * big, a: 0.005, curve: 2 });
  drive(b, 1.8);
}
const arp = (b, notes, gap, o = {}, inst = pluck) => notes.forEach((m, i) => inst(b, i * gap, mtof(m), o));
function brassChord(b, t0, notes, len, vol = 0.16) { for (const m of notes) for (const dt of [-7, 7]) osc(b, t0, len, mtof(m), { wave: W.brass, vol, a: 0.04, r: len * 0.5, lp: 3200, lp1: 700, detune: dt, d: 0.4, s: 0.6 }); }
function voice(b, f0, f1, len, vowel = W.choir, o = {}) {
  osc(b, 0, len, u => f0 + (f1 - f0) * u + Math.sin(u * 20) * (o.wob || 0), { wave: vowel, vol: 0.5, a: 0.02, r: len * 0.4, vib: 0.02, vibHz: 7, lp: o.lp || 2400, ...o.x });
}

export const BANK = {
  ui: S(0.12, 0.4, b => { pluck(b, 0, mtof(81), { len: 0.12, vol: 0.5 }); }),
  back: S(0.14, 0.35, b => pluck(b, 0, mtof(74), { len: 0.14, vol: 0.5 })),
  confirm: S(0.9, 0.55, b => arp(b, [62, 69, 74, 78], 0.05, { len: 0.7, vol: 0.4 })),
  jump: V(3, (i, k) => S(0.16, 0.3, b => { hiss(b, 0, 0.15, { vol: 0.5, fc: sweep(500 * k, 1400 * k), q: 1.5, a: 0.02, curve: 1.5 }); osc(b, 0, 0.1, sweep(180 * k, 300 * k), { vol: 0.2, curve: 2 }); })),
  jump2: S(0.3, 0.35, b => { hiss(b, 0, 0.28, { vol: 0.5, fc: sweep(900, 3200), q: 2, a: 0.02 }); bell(b, 0, mtof(86), { vol: 0.12, len: 0.28 }); }),
  land: V(2, (i, k) => S(0.14, 0.3, b => { drum(b, 0, { f: 120 * k, f1: 60, len: 0.12, skin: 0.6, tone: 600 }); })),
  dash: V(2, (i, k) => S(0.28, 0.45, b => { hiss(b, 0, 0.27, { vol: 0.7, fc: u => 3500 * k * (1 - u) + 500, q: 1.2, a: 0.01, curve: 1.6 }); osc(b, 0, 0.15, ex(900 * k, 200), { wave: W.soft, vol: 0.15, curve: 2 }); })),
  spark: V(4, (i, k) => S(0.16, 0.36, b => { osc(b, 0, 0.14, ex(1500 * k, 380 * k), { wave: W.reed, vol: 0.3, curve: 2.5, lp: 4000 }); hiss(b, 0, 0.08, { vol: 0.4, fc: 4500, type: 'hp', crackle: 0.6 }); })),
  bolt: V(4, (i, k) => S(0.24, 0.42, b => { hiss(b, 0, 0.2, { vol: 0.8, fc: sweep(5500 * k, 1200), type: 'bp', q: 0.8, curve: 2.2, crackle: 0.5 }); osc(b, 0, 0.16, ex(700 * k, 110), { wave: W.saw, vol: 0.35, curve: 2, lp: 3000, lp1: 500 }); drive(b, 2); })),
  heavy: V(2, (i, k) => S(0.45, 0.55, b => { hiss(b, 0, 0.4, { vol: 0.9, fc: sweep(5000, 400), type: 'lp', curve: 2.2, crackle: 0.5 }); osc(b, 0, 0.3, ex(420 * k, 60), { wave: W.saw, vol: 0.5, curve: 2, lp: 2500, lp1: 300 }); drum(b, 0, { f: 160, f1: 50, len: 0.25, vol: 0.6 }); drive(b, 2); })),
  hit: V(4, (i, k) => S(0.12, 0.4, b => { drum(b, 0, { f: 260 * k, f1: 90, len: 0.1, vol: 0.6, skin: 0.8, tone: 3000 }); hiss(b, 0, 0.05, { vol: 0.4, fc: 3000 * k, q: 1 }); })),
  block: V(2, (i, k) => S(0.3, 0.35, b => metal(b, 0, 620 * k, 0.3, 0.28))),
  kill: V(3, (i, k) => S(0.45, 0.55, b => { drum(b, 0, { f: 200 * k, f1: 45, len: 0.3, vol: 0.8, skin: 0.7, tone: 2500 }); hiss(b, 0, 0.4, { vol: 0.5, fc: sweep(3000, 300), curve: 2.5, q: 0.8 }); osc(b, 0, 0.2, ex(600 * k, 1200 * k), { vol: 0.12, curve: 3 }); })),
  smite: V(2, (i, k) => S(2.2, 0.95, b => { thunder(b, 2.2, 1.1 * k); })),
  clap: S(1.1, 0.8, b => { thunder(b, 1.1, 0.7); hiss(b, 0, 0.08, { vol: 1, fc: 1500, q: 0.7 }); }),
  wail: V(3, (i, k) => S(0.5, 0.5, b => {
    const f = u => (430 + Math.sin(Math.min(1, u * 1.4) * Math.PI) * 190 - u * 60) * k;
    osc(b, 0, 0.48, f, { wave: W.saw, vol: 0.4, a: 0.04, r: 0.15, vib: 0.03, vibHz: 11, lp: 2600, trem: 0.3, tremHz: 11 });
    osc(b, 0, 0.48, u => f(u) * 2, { wave: W.choir, vol: 0.3, a: 0.05, r: 0.15, vib: 0.03, vibHz: 11 });
    hiss(b, 0, 0.4, { vol: 0.08, fc: 2500, a: 0.05 });
  })),
  hurt: S(0.45, 0.7, b => { drum(b, 0, { f: 180, f1: 50, len: 0.3, vol: 0.9, skin: 1, tone: 2000 }); osc(b, 0, 0.35, ex(330, 110), { wave: W.reed, vol: 0.4, curve: 1.5, lp: 1800 }); drive(b, 2); }),
  dodge: S(0.6, 0.5, b => { hiss(b, 0, 0.3, { vol: 0.4, fc: sweep(1000, 6000), q: 2, a: 0.1, curve: 1 }); arp(b, [86, 93], 0.06, { vol: 0.25, len: 0.5 }, bell); }),
  refuse: S(0.14, 0.25, b => { osc(b, 0, 0.12, 140, { wave: W.reed, vol: 0.4, curve: 2, lp: 700 }); }),
  ready: S(0.5, 0.3, b => arp(b, [81, 88], 0.07, { vol: 0.2, len: 0.4 }, bell)),
  pickup: S(0.6, 0.4, b => { pluck(b, 0, mtof(74), { len: 0.6, vol: 0.5, bright: 0.8 }); bell(b, 0, mtof(86), { vol: 0.08, len: 0.4 }); }),
  heal: S(0.8, 0.45, b => arp(b, [74, 78, 81, 86], 0.06, { vol: 0.2, len: 0.55 }, bell)),
  coin: S(0.35, 0.3, b => { bell(b, 0, mtof(93), { vol: 0.2, len: 0.3 }); bell(b, 0.05, mtof(98), { vol: 0.15, len: 0.28 }); }),
  warn: S(0.3, 0.3, b => { osc(b, 0, 0.28, sweep(300, 520), { wave: W.reed, vol: 0.3, a: 0.05, curve: 1, lp: 1500, trem: 0.6, tremHz: 24 }); }),
  windup: V(2, (i, k) => S(0.3, 0.28, b => { osc(b, 0, 0.28, sweep(160 * k, 260 * k), { wave: W.saw, vol: 0.3, a: 0.08, curve: 1, lp: 900 }); hiss(b, 0, 0.25, { vol: 0.2, fc: sweep(800, 2000), a: 0.1, curve: 1 }); })),
  shriek: S(0.4, 0.28, b => osc(b, 0, 0.38, u => 1300 + Math.sin(u * 3) * 500, { wave: W.reed, vol: 0.3, a: 0.03, curve: 1.2, vib: 0.05, vibHz: 30, lp: 3500 })),
  lunge: S(0.25, 0.35, b => hiss(b, 0, 0.24, { vol: 0.7, fc: sweep(600, 2400), q: 1.4, a: 0.04, curve: 1.5 })),
  shootFoe: S(0.25, 0.3, b => { osc(b, 0, 0.2, ex(500, 150), { wave: W.soft, vol: 0.4, curve: 2 }); hiss(b, 0, 0.15, { vol: 0.3, fc: 1200 }); }),
  impact: V(3, (i, k) => S(0.8, 0.7, b => { drum(b, 0, { f: 110 * k, f1: 35, len: 0.6, vol: 1, skin: 1, tone: 1200 }); hiss(b, 0.02, 0.7, { vol: 0.6, fc: sweep(1500, 150), type: 'lp', curve: 2.5, crackle: 0.4 }); drive(b, 1.6); })),
  boom: S(0.9, 0.7, b => { drum(b, 0, { f: 140, f1: 30, len: 0.7, vol: 1 }); hiss(b, 0, 0.85, { vol: 1, fc: sweep(3000, 100, 0.5), type: 'lp', curve: 2 }); drive(b, 2); }),
  fire: S(0.7, 0.45, b => hiss(b, 0, 0.68, { vol: 0.8, fc: u => 400 + Math.sin(u * 3.14) * 1200, type: 'lp', a: 0.08, curve: 1.2, crackle: 0.2 })),
  slice: V(2, (i, k) => S(0.4, 0.45, b => { hiss(b, 0, 0.25, { vol: 0.7, fc: sweep(6000, 1500), q: 2, curve: 2 }); metal(b, 0, 1800 * k, 0.12, 0.35); })),
  snip: S(0.5, 0.6, b => { for (const t of [0, 0.07]) { hiss(b, t, 0.05, { vol: 0.8, fc: 5000, type: 'hp' }); metal(b, t, 2400, 0.2, 0.3); } }),
  splat: S(0.3, 0.4, b => { osc(b, 0, 0.2, ex(300, 80), { vol: 0.5, curve: 2 }); hiss(b, 0, 0.25, { vol: 0.6, fc: sweep(1800, 400), q: 3 }); }),
  bite: S(0.4, 0.6, b => { drum(b, 0, { f: 220, f1: 70, len: 0.2, vol: 0.8, skin: 1, tone: 3000 }); hiss(b, 0, 0.35, { vol: 0.5, fc: 2500, crackle: 0.5 }); }),
  roar: V(2, (i, k) => S(1.8, 0.8, b => {
    for (const m of [1, 1.06, 1.51]) osc(b, 0, 1.7, u => (95 - u * 40 + Math.sin(u * 3) * 25) * m * k, { wave: W.saw, vol: 0.4, a: 0.15, r: 0.7, lp: 1400, lp1: 300, trem: 0.5, tremHz: 31 });
    hiss(b, 0, 1.7, { vol: 0.7, fc: u => 500 + Math.sin(u * 3.14) * 900, q: 1.2, a: 0.15, curve: 1.2, am: 28 }); drive(b, 2.5);
  })),
  gong: S(2.6, 0.6, b => { drum(b, 0, { f: 90, f1: 40, len: 1, vol: 0.8 }); [1, 1.41, 1.93, 2.37, 2.98, 3.76].forEach((m, i) => osc(b, 0, 2.5 - i * 0.25, 98 * m, { vol: 0.25 / (1 + i * 0.4), a: 0.01 + i * 0.02, curve: 2.5 })); }),
  clash: V(3, (i, k) => S(0.5, 0.3, b => { metal(b, 0, 410 * k, 0.3, 0.48); metal(b, 0.012, 523 * k, 0.2, 0.4); })),
  chime: S(1.4, 0.5, b => { arp(b, [74, 78, 81, 86, 90], 0.06, { vol: 0.35, len: 1.1 }); bell(b, 0.25, mtof(86), { vol: 0.15, len: 1.1 }); }),
  grow: S(1.8, 0.6, b => { arp(b, [62, 66, 69, 74, 78, 81, 86, 90], 0.06, { vol: 0.35, len: 1.2 }); for (const m of [62, 69, 74, 78]) osc(b, 0.2, 1.5, mtof(m), { wave: W.choir, vol: 0.12, a: 0.3, r: 0.8, vib: 0.006 }); }),
  fanfare: S(2.6, 0.7, b => { brassChord(b, 0, [62, 69], 0.18); brassChord(b, 0.2, [62, 69], 0.18); brassChord(b, 0.4, [67, 71, 74], 0.4); brassChord(b, 0.85, [62, 66, 69, 74, 78], 1.7, 0.13); drum(b, 0.85, { f: 100, f1: 50, len: 0.8, vol: 0.6 }); drum(b, 0, { len: 0.3, vol: 0.4 }); [86, 90, 93, 98].forEach((m, i) => bell(b, 0.9 + i * 0.08, mtof(m), { vol: 0.08, len: 1 })); }),
  fall: S(1.8, 0.6, b => { brassChord(b, 0, [57, 60, 64], 0.5, 0.14); brassChord(b, 0.45, [53, 57, 60, 62], 1.3, 0.14); drum(b, 0, { f: 90, f1: 35, len: 1, vol: 0.7 }); }),
  kindle: S(1.5, 0.6, b => { osc(b, 0, 1.4, ex(110, 220), { wave: W.warm, vol: 0.4, a: 0.01, curve: 2 }); bell(b, 0, mtof(74), { vol: 0.3, len: 1.4 }); bell(b, 0.02, mtof(81), { vol: 0.2, len: 1.2 }); hiss(b, 0, 0.6, { vol: 0.3, fc: 4000, crackle: 0.5, type: 'hp' }); }),
  gulp: S(0.5, 0.7, b => { osc(b, 0, 0.18, ex(300, 90), { vol: 0.7, wave: W.soft, curve: 1 }); osc(b, 0.2, 0.25, ex(110, 260), { vol: 0.7, wave: W.soft, curve: 1.5 }); }),
  spew: S(0.9, 0.6, b => { osc(b, 0, 0.8, u => 130 - u * 50 + Math.sin(u * 40) * 20, { wave: W.saw, vol: 0.5, a: 0.05, curve: 1.2, lp: 900, trem: 0.7, tremHz: 18 }); hiss(b, 0.1, 0.7, { vol: 0.6, fc: sweep(700, 2000), q: 2, am: 16 }); }),
  rumble: S(1.8, 0.7, b => { hiss(b, 0, 1.75, { vol: 1, fc: 220, type: 'lp', a: 0.3, curve: 1.2, crackle: 0.3 }); osc(b, 0, 1.7, 42, { vol: 0.6, a: 0.3, curve: 1.2, wave: W.soft }); }),
  chain: S(0.9, 0.6, b => { for (let i = 0; i < 6; i++) metal(b, i * 0.06 + rnd() * 0.03, 500 + rnd() * 700, 0.2, 0.4); drum(b, 0, { f: 150, f1: 50, len: 0.4 }); }),
  dread: S(1.6, 0.5, b => { for (const m of [38, 39, 45]) osc(b, 0, 1.55, mtof(m), { wave: W.saw, vol: 0.3, a: 0.4, r: 0.6, lp: 300, lp1: 1200 }); }),
  rain: S(1.6, 0.35, b => { hiss(b, 0, 1.55, { vol: 0.5, fc: 3500, type: 'bp', q: 0.5, a: 0.3, curve: 1.2 }); arp(b, [81, 86, 88], 0.1, { vol: 0.2, len: 0.8 }); }),
  cheer: S(1.4, 0.4, b => { for (let i = 0; i < 9; i++) { const f = 220 + rnd() * 260; osc(b, rnd() * 0.15, 1.1, u => f * (1 + Math.sin(u * 3) * 0.15), { wave: W.choir, vol: 0.15, a: 0.15, r: 0.5, vib: 0.02, vibHz: 5 + i }); } hiss(b, 0, 1.3, { vol: 0.4, fc: 1400, q: 0.6, a: 0.2, curve: 1.3 }); }),
  knock: S(0.5, 0.6, b => { for (const t of [0, 0.2]) drum(b, t, { f: 190, f1: 120, len: 0.12, vol: 0.8, skin: 0.8, tone: 1500 }); }),
  crack: S(0.8, 0.75, b => { hiss(b, 0, 0.5, { vol: 1, fc: 3000, type: 'hp', crackle: 0.35, curve: 2 }); drum(b, 0, { f: 130, f1: 40, len: 0.6, vol: 0.9 }); for (let i = 0; i < 5; i++) bell(b, rnd() * 0.2, 2000 + rnd() * 3000, { vol: 0.08, len: 0.4 }); }),
  shatter: S(2.4, 0.9, b => { thunder(b, 2.3, 1); for (let i = 0; i < 24; i++) bell(b, rnd() * 0.8, 1800 + rnd() * 4500, { vol: 0.07, len: 0.5 }); }),
  ascend: S(3, 0.9, b => { thunder(b, 2.8, 1); brassChord(b, 0.3, [50, 57, 62, 66, 69], 2.6, 0.12); for (const m of [74, 78, 81]) osc(b, 0.3, 2.6, mtof(m), { wave: W.choir, vol: 0.1, a: 0.5, r: 1.2, vib: 0.006 }); }),
  // murmured voices under captions
  v_low: S(0.5, 0.4, b => { voice(b, 85, 70, 0.48, W.saw, { lp: 600, wob: 6 }); }),
  v_mid: S(0.32, 0.3, b => { voice(b, 150, 135, 0.14); osc(b, 0.15, 0.16, sweep(140, 165), { wave: W.choir, vol: 0.5, a: 0.02, r: 0.08 }); }),
  v_high: S(0.32, 0.28, b => { voice(b, 290, 320, 0.14); osc(b, 0.15, 0.16, sweep(330, 280), { wave: W.choir, vol: 0.5, a: 0.02, r: 0.08 }); }),
  v_muse: S(0.9, 0.25, b => arp(b, [69, 76], 0.09, { vol: 0.4, len: 0.75 })),
  v_goat: S(0.6, 0.4, b => osc(b, 0, 0.58, sweep(420, 360), { wave: W.reed, vol: 0.5, a: 0.04, r: 0.2, vib: 0.06, vibHz: 9, trem: 0.7, tremHz: 9, lp: 2200 })),
  v_beast: S(0.6, 0.4, b => { osc(b, 0, 0.58, sweep(70, 55), { wave: W.saw, vol: 0.6, a: 0.05, r: 0.2, lp: 700, trem: 0.6, tremHz: 26 }); drive(b, 2); }),
};
