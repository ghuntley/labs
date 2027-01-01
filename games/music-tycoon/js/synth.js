// A small software synthesizer. Every instrument is generated from maths into
// mono sample arrays; nothing is loaded from disk.

export let SR = 32000;
export function setRate(sr) { if (sr !== SR) { SR = sr; cache.clear(); tables.clear(); } }
const TAU = Math.PI * 2;
export const hz = m => 440 * 2 ** ((m - 69) / 12);
const cache = new Map(), tables = new Map();

export function noiseGen(seed = 1) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 2147483648 - 1; };
}
export const buf = sec => new Float32Array(Math.max(1, Math.ceil(sec * SR)));
export function fade(b, out = 0.01, inn = 0) {
  const n = Math.min(b.length, Math.floor(out * SR));
  for (let i = 0; i < n; i++) b[b.length - 1 - i] *= i / n;
  const m = Math.min(b.length, Math.floor(inn * SR));
  for (let i = 0; i < m; i++) b[i] *= i / m;
  return b;
}
export function norm(b, peak = 0.9) {
  let m = 1e-9; for (let i = 0; i < b.length; i++) { const v = Math.abs(b[i]); if (v > m) m = v; }
  const g = peak / m; for (let i = 0; i < b.length; i++) b[i] *= g;
  return b;
}
export function rmsNorm(b, target = 0.2, win = 0.4) {
  const n = Math.min(b.length, Math.floor(win * SR)); let s = 0;
  for (let i = 0; i < n; i++) s += b[i] * b[i];
  const g = target / Math.sqrt(s / n + 1e-12);
  let m = 0; for (let i = 0; i < b.length; i++) { b[i] *= g; m = Math.max(m, Math.abs(b[i])); }
  if (m > 1.6) for (let i = 0; i < b.length; i++) b[i] *= 1.6 / m;
  return b;
}
export function add(dst, src, at = 0, g = 1) {
  const o = Math.floor(at * SR), n = Math.min(src.length, dst.length - o);
  for (let i = Math.max(0, -o); i < n; i++) dst[o + i] += src[i] * g;
  return dst;
}

// ---------------------------------------------------------------- filters
export function biquad(type, f, q = 0.707, db = 0) {
  const w = TAU * Math.min(f, SR * 0.45) / SR, cs = Math.cos(w), sn = Math.sin(w), al = sn / (2 * q), A = 10 ** (db / 40);
  let b0, b1, b2, a0, a1, a2;
  switch (type) {
    case 'lp': b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; break;
    case 'hp': b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; break;
    case 'bp': b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; break;
    case 'peak': b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cs; a2 = 1 - al / A; break;
    case 'hs': { const s = 2 * Math.sqrt(A) * al; b0 = A * ((A + 1) + (A - 1) * cs + s); b1 = -2 * A * ((A - 1) + (A + 1) * cs); b2 = A * ((A + 1) + (A - 1) * cs - s); a0 = (A + 1) - (A - 1) * cs + s; a1 = 2 * ((A - 1) - (A + 1) * cs); a2 = (A + 1) - (A - 1) * cs - s; break; }
    default: { const s = 2 * Math.sqrt(A) * al; b0 = A * ((A + 1) - (A - 1) * cs + s); b1 = 2 * A * ((A - 1) - (A + 1) * cs); b2 = A * ((A + 1) - (A - 1) * cs - s); a0 = (A + 1) + (A - 1) * cs + s; a1 = -2 * ((A - 1) + (A + 1) * cs); a2 = (A + 1) + (A - 1) * cs - s; }
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
export function filt(b, type, f, q, db) {
  const [b0, b1, b2, a1, a2] = biquad(type, f, q, db);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < b.length; i++) {
    const x = b[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y; b[i] = y;
  }
  return b;
}
// Chamberlin-style state variable filter with a moving cutoff (fn of seconds).
export function sweep(b, cut, q = 0.8, mode = 'lp') {
  let ic1 = 0, ic2 = 0, g = 0, k = 1 / q, a1 = 0, a2 = 0, a3 = 0;
  for (let i = 0; i < b.length; i++) {
    if ((i & 15) === 0) {
      const fc = Math.max(20, Math.min(SR * 0.45, cut(i / SR)));
      g = Math.tan(Math.PI * fc / SR); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2;
    }
    const v3 = b[i] - ic2, v1 = a1 * ic1 + a2 * v3, v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1; ic2 = 2 * v2 - ic2;
    b[i] = mode === 'lp' ? v2 : mode === 'bp' ? v1 : b[i] - k * v1 - v2;
  }
  return b;
}
export function drive(b, amt = 2, asym = 0) {
  for (let i = 0; i < b.length; i++) { const x = b[i] * amt + asym; b[i] = Math.tanh(x) - Math.tanh(asym); }
  return b;
}

// ---------------------------------------------------------------- oscillators
const TN = 2048;
function table(key, fn) {
  let t = tables.get(key);
  if (t) return t;
  t = new Float32Array(TN + 1);
  const amps = fn();
  for (let h = 0; h < amps.length; h++) {
    const a = amps[h]; if (!a) continue;
    const w = TAU * (h + 1) / TN, ph = h * 0.7;
    for (let i = 0; i < TN; i++) t[i] += a * Math.sin(w * i + ph);
  }
  t[TN] = t[0];
  norm(t, 1);
  tables.set(key, t);
  return t;
}
const band = f => Math.max(1, Math.min(60, Math.floor(SR * 0.42 / f)));
const bucket = f => { const n = band(f); return [48, 32, 24, 16, 12, 8, 6, 4, 2, 1].find(k => k <= n); };
function wave(kind, f) {
  const n = Math.min(band(f), bucket(f));
  return table(kind + n, () => Array.from({ length: n }, (_, i) => {
    const h = i + 1;
    if (kind === 'saw') return 1 / h;
    if (kind === 'sq') return h % 2 ? 1 / h : 0;
    if (kind === 'pulse') return Math.sin(Math.PI * h * 0.25) / h;
    if (kind === 'tri') return h % 2 ? (((h - 1) / 2) % 2 ? -1 : 1) / (h * h) : 0;
    if (kind === 'soft') return 1 / (h * h * 0.6 + 0.4);
    if (kind === 'organ') return [1, 0.8, 0.6, 0.5, 0, 0.3, 0, 0.25][i] ?? 0;
    if (kind === 'organ2') return [1, 1, 0.8, 0.7, 0, 0.5, 0, 0.5, 0, 0.2, 0, 0.2][i] ?? 0;
    if (kind === 'reed') return [1, 0.25, 0.7, 0.2, 0.45, 0.15, 0.3, 0.1, 0.15, 0.06, 0.08][i] ?? 0.02;
    if (kind === 'glottal') return 1 / h ** 1.25;
    if (kind === 'vox') return h === 1 ? 1 : 0.8 / h ** 1.5;
    if (kind === 'hollow') return h % 2 ? 1 / h ** 1.3 : 0.25 / h;
    return 1 / h;
  }));
}
// Adds an oscillator into b. f may be a number or fn(t).
function osc(b, tab, f, g = 1, ph = 0, vib = null) {
  const fixed = typeof f === 'number';
  let inc = fixed ? f / SR : 0;
  for (let i = 0; i < b.length; i++) {
    if ((!fixed || vib) && (i & 31) === 0) { const t = i / SR; inc = (fixed ? f : f(t)) * (vib ? vib(t) : 1) / SR; }
    ph += inc; ph -= Math.floor(ph);
    const x = ph * TN, j = x | 0;
    b[i] += (tab[j] + (tab[j + 1] - tab[j]) * (x - j)) * g;
  }
  return b;
}
function env(b, a, d, s) {
  const A = Math.max(1, a * SR), k = Math.exp(-1 / (Math.max(0.001, d) * SR));
  let e = 1;
  for (let i = 0; i < b.length; i++) {
    if (i < A) b[i] *= i / A; else { e = s + (e - s) * k; b[i] *= e; }
  }
  return b;
}
// Decaying sine partials [ratio, amp, decay].
function partials(f, sec, list, attack = 0.002, b = buf(sec)) {
  for (const [ratio, amp, dec] of list) {
    const fr = f * ratio; if (fr > SR * 0.45) continue;
    const w = TAU * fr / SR, c = 2 * Math.cos(w), k = Math.exp(-1 / (dec * SR));
    let y1 = Math.sin(-w), y2 = Math.sin(-2 * w), e = amp;
    const n = Math.min(b.length, Math.floor(dec * 7 * SR));
    for (let i = 0; i < n; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; b[i] += y * e; e *= k; }
  }
  return fade(b, 0.02, attack);
}
function fm(f, sec, ratio, index, idec, adec, { attack = 0.002, floor = 0, b = buf(sec), g = 1 } = {}) {
  const w = TAU * f / SR, ki = Math.exp(-1 / (idec * SR)), ka = Math.exp(-1 / (adec * SR));
  let I = index, e = g;
  const lim = Math.min(1, (SR * 0.4) / (f * ratio * (index + 1)) + 0.2);
  for (let i = 0; i < b.length; i++) {
    const p = w * i;
    b[i] += Math.sin(p + (floor + I) * lim * Math.sin(p * ratio)) * e;
    I *= ki; e *= ka;
  }
  return fade(b, 0.02, attack);
}
// Extended Karplus-Strong string.
function ks(f, sec, { damp = 0.996, bright = 0.5, pick = 0.18, seed = 1, decay } = {}) {
  const b = buf(sec), r = noiseGen(seed + Math.round(f));
  const period = SR / f - 0.5, len = Math.max(2, Math.floor(period)), frac = period - len;
  const d = new Float32Array(len);
  let lp = 0;
  for (let i = 0; i < len; i++) { lp += (r() - lp) * bright; d[i] = lp; }
  const off = Math.max(1, Math.round(len * pick));
  const e = new Float32Array(len);
  let mean = 0;
  for (let i = 0; i < len; i++) { e[i] = d[i] - d[(i + off) % len]; mean += e[i]; }
  mean /= len; for (let i = 0; i < len; i++) e[i] -= mean;
  const loss = decay ? 0.001 ** (1 / (decay * f)) : damp;
  const c = (1 - frac) / (1 + frac);
  let idx = 0, apx = 0, apy = 0, prev = e[len - 1];
  for (let i = 0; i < b.length; i++) {
    const cur = e[idx];
    const v = 0.5 * (cur + prev) * loss; prev = cur;
    const y = c * (v - apy) + apx; apx = v; apy = y;
    e[idx] = y; b[i] = cur;
    if (++idx >= len) idx = 0;
  }
  return fade(b, 0.03, 0.001);
}
function noise(sec, seed = 1) { const b = buf(sec), r = noiseGen(seed); for (let i = 0; i < b.length; i++) b[i] = r(); return b; }
function decayEnv(b, dec, att = 0.001, hold = 0) {
  const k = Math.exp(-1 / (dec * SR)), A = att * SR, H = A + hold * SR; let e = 1;
  for (let i = 0; i < b.length; i++) { if (i < A) b[i] *= i / A; else if (i > H) { b[i] *= e; e *= k; } }
  return b;
}
function thump(sec, f0, f1, sw, dec, click = 0, shape = 0) {
  const b = buf(sec), r = noiseGen(9); let ph = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    ph += TAU * (f1 + (f0 - f1) * Math.exp(-t / sw)) / SR;
    let v = Math.sin(ph) * Math.exp(-t / dec);
    if (shape) v = Math.tanh(v * shape) / Math.tanh(shape);
    b[i] = v + (click ? r() * click * Math.exp(-t / 0.004) : 0);
  }
  return fade(b, 0.01, 0.0005);
}
function metal(sec, base, dec, seed = 3) {
  // Six detuned square partials, the classic analogue cymbal recipe.
  const b = buf(sec), rs = [2, 3, 4.16, 5.43, 6.79, 8.21];
  for (const k of rs) { const inc = base * k / SR; let p = k * 0.13 % 1; for (let i = 0; i < b.length; i++) { p += inc; if (p >= 1) p -= 1; b[i] += p < 0.5 ? 0.16 : -0.16; } }
  add(b, noise(sec, seed), 0, 0.5);
  filt(b, 'hp', 6500, 0.7); filt(b, 'hp', 5000, 0.7);
  return fade(decayEnv(b, dec), 0.01);
}
const vibrato = (rate, depth, delay = 0.18) => t => 1 + Math.sin(TAU * rate * t) * depth * Math.min(1, Math.max(0, (t - delay) / 0.25));

// ---------------------------------------------------------------- drums
const nz = (sec, type, f, q, dec, seed = 1, att = 0.0005) => fade(decayEnv(filt(noise(sec, seed), type, f, q), dec, att), 0.005);
export const DRUMS = {
  kick: () => { const b = thump(0.4, 160, 55, 0.028, 0.11, 0.25, 2.2); add(b, nz(0.03, 'bp', 3000, 1, 0.005), 0, 0.5); return b; },
  kickSoft: () => thump(0.35, 110, 58, 0.03, 0.11, 0.08, 1.2),
  kick808: () => thump(1.1, 130, 46, 0.04, 0.42, 0.12, 1.6),
  kick909: () => { const b = thump(0.5, 240, 50, 0.022, 0.17, 0.3, 2.6); add(b, nz(0.02, 'hp', 2500, 0.7, 0.004), 0, 0.4); return b; },
  kickHard: () => { const b = thump(0.35, 190, 58, 0.02, 0.1, 0.4, 3); add(b, nz(0.03, 'bp', 4200, 1.2, 0.006), 0, 0.9); return b; },
  snare: () => { const b = nz(0.3, 'bp', 3200, 0.5, 0.07, 2); filt(b, 'hp', 400); add(b, thump(0.2, 260, 185, 0.015, 0.05), 0, 0.9); add(b, thump(0.1, 420, 330, 0.01, 0.025), 0, 0.3); return b; },
  snareTight: () => { const b = nz(0.2, 'bp', 4200, 0.6, 0.045, 4); add(b, thump(0.12, 320, 230, 0.01, 0.035), 0, 0.8); return b; },
  snareBig: () => { const b = nz(0.5, 'bp', 2400, 0.45, 0.13, 5); filt(b, 'hp', 300); add(b, thump(0.3, 240, 165, 0.02, 0.08, 0.2, 2), 0, 1); return drive(norm(b), 1.8); },
  snareGated: () => { const b = filt(noise(0.32, 6), 'bp', 2200, 0.4); filt(b, 'hp', 350); for (let i = 0; i < b.length; i++) { const t = i / SR; b[i] *= t < 0.24 ? 1 - t * 1.6 : Math.max(0, 0.6 - (t - 0.24) * 20); } add(b, thump(0.25, 250, 170, 0.02, 0.08, 0.3, 2), 0, 1.1); return b; },
  snare808: () => { const b = nz(0.25, 'hp', 1800, 0.7, 0.06, 7); add(b, thump(0.15, 260, 180, 0.01, 0.04), 0, 0.8); add(b, thump(0.1, 480, 330, 0.01, 0.02), 0, 0.4); return b; },
  clap: () => { const b = buf(0.35); for (let k = 0; k < 3; k++) add(b, nz(0.03, 'bp', 1300, 1.2, 0.006, 10 + k), k * 0.011, 1); add(b, nz(0.3, 'bp', 1250, 1.1, 0.06, 14), 0.03, 0.9); return b; },
  snap: () => add(nz(0.08, 'bp', 2400, 2.5, 0.012, 3), thump(0.05, 1800, 1200, 0.005, 0.01), 0, 0.3),
  rim: () => add(partials(820, 0.08, [[1, 1, 0.012], [2.1, 0.6, 0.01], [0.55, 0.5, 0.015]]), nz(0.03, 'bp', 3000, 1, 0.004), 0, 0.6),
  hat: () => metal(0.08, 310, 0.018),
  hatOpen: () => metal(0.45, 310, 0.13, 4),
  hatLoose: () => { const b = nz(0.12, 'hp', 6000, 0.8, 0.03, 8); return add(b, metal(0.12, 400, 0.025), 0, 0.6); },
  ride: () => { const b = metal(1.2, 420, 0.35, 5); add(b, partials(3150, 0.8, [[1, 0.12, 0.3], [1.48, 0.08, 0.25], [2.13, 0.05, 0.15]]), 0, 0.8); return b; },
  crash: () => { const b = metal(2, 280, 0.6, 6); add(b, nz(2, 'hp', 3500, 0.6, 0.5, 12), 0, 0.5); return b; },
  tomLo: () => thump(0.5, 150, 95, 0.05, 0.16, 0.15, 1.3),
  tomMid: () => thump(0.45, 210, 135, 0.05, 0.14, 0.15, 1.3),
  tomHi: () => thump(0.4, 290, 190, 0.04, 0.12, 0.15, 1.3),
  shaker: () => nz(0.1, 'bp', 6500, 1.2, 0.025, 21, 0.015),
  tamb: () => { const b = nz(0.2, 'hp', 7000, 1, 0.05, 22, 0.004); add(b, metal(0.2, 900, 0.04), 0, 0.5); return b; },
  cowbell: () => { const b = buf(0.35); osc(b, wave('sq', 540), 540, 0.5); osc(b, wave('sq', 800), 800, 0.5); filt(b, 'bp', 900, 1.5); return fade(decayEnv(b, 0.07)); },
  conga: () => thump(0.3, 360, 300, 0.01, 0.08, 0.2),
  congaLo: () => thump(0.35, 250, 205, 0.012, 0.1, 0.2),
  brush: () => nz(0.25, 'bp', 3500, 0.5, 0.07, 30, 0.03),
  stomp: () => add(thump(0.3, 120, 70, 0.02, 0.07, 0.1), nz(0.15, 'lp', 900, 0.7, 0.03), 0, 0.8),
  scratch: () => { const b = buf(0.28); const f = t => 300 + 900 * Math.sin(Math.PI * Math.min(1, t / 0.14)) ** 2; osc(b, wave('saw', 800), f, 0.6); add(b, noise(0.28, 4), 0, 0.3); sweep(b, t => f(t) * 3, 2, 'bp'); for (let i = 0; i < b.length; i++) b[i] *= Math.sin(Math.PI * ((i / SR / 0.14) % 1)); return b; },
};

// ---------------------------------------------------------------- tonal one-shots
// len: rendered seconds. gate: whether note-off damps the sound. rel: release seconds.
const I = {};
const def = (name, len, rel, make, level = 0.2) => { I[name] = { len, rel, make, level }; };

def('piano', 2.6, 0.12, (f, m) => {
  const b = buf(2.6), d = 1.6 * (260 / f) ** 0.45, B = 0.0004;
  const list = [];
  for (let h = 1; h <= 12; h++) {
    const r = h * Math.sqrt(1 + B * h * h), a = (h === 1 ? 1 : 0.9 / h ** 1.15) * (h === 7 ? 0.4 : 1);
    list.push([r, a, d / (1 + (h - 1) * 0.45)], [r * 1.0008, a * 0.5, d * 1.8 / (1 + (h - 1) * 0.5)]);
  }
  partials(f, 2.6, list, 0.003, b);
  add(b, nz(0.04, 'bp', Math.min(4000, f * 4), 1, 0.008, m), 0, 0.25);
  return b;
});
def('rhodes', 2.4, 0.12, f => {
  const d = 1.3 * (260 / f) ** 0.3;
  const b = fm(f, 2.4, 1, 1.6, 0.25, d, { floor: 0.25 });
  fm(f, 2.4, 14, 0.8, 0.02, 0.08, { b, g: 0.25 });
  for (let i = 0; i < b.length; i++) b[i] *= 1 + 0.12 * Math.sin(TAU * 4.5 * i / SR);
  return b;
});
def('wurli', 1.6, 0.08, f => drive(fm(f, 1.6, 1, 2.6, 0.18, 0.7, { floor: 0.6 }), 1.5));
def('clav', 0.7, 0.03, (f, m) => { const b = ks(f, 0.7, { bright: 0.95, decay: 0.9, pick: 0.1, seed: m }); return filt(filt(b, 'hp', 300), 'peak', 1800, 1.2, 8); });
def('organ', 3, 0.04, f => {
  const b = buf(3); osc(b, wave('organ', f), f, 1, 0, t => 1 + 0.002 * Math.sin(TAU * 6.3 * t));
  partials(f * 3, 0.5, [[1, 0.5, 0.12]], 0.002, b);
  for (let i = 0; i < b.length; i++) b[i] *= 1 + 0.15 * Math.sin(TAU * 6.3 * i / SR);
  return fade(b, 0.05, 0.006);
}, 0.14);
def('organ2', 3, 0.05, f => { const b = buf(3); osc(b, wave('organ2', f), f, 1, 0, t => 1 + 0.003 * Math.sin(TAU * 5.8 * t)); osc(b, wave('organ', f / 2), f / 2, 0.4); return fade(drive(b, 1.4), 0.05, 0.01); }, 0.13);
def('vibes', 2.2, 0.3, f => { const b = partials(f, 2.2, [[1, 1, 0.9], [4, 0.25, 0.2], [10, 0.06, 0.04]], 0.003); for (let i = 0; i < b.length; i++) b[i] *= 1 + 0.25 * Math.sin(TAU * 5 * i / SR); return b; });
def('bell', 2, 0.6, f => fm(f, 2, 3.5, 2.2, 0.4, 0.7), 0.13);
def('glock', 1.4, 0.5, f => partials(f, 1.4, [[1, 1, 0.5], [2.76, 0.35, 0.15], [5.4, 0.15, 0.06]]), 0.12);
def('marimba', 0.8, 0.2, f => partials(f, 0.8, [[1, 1, 0.22], [4, 0.3, 0.04], [9.8, 0.08, 0.01]]));
def('musicbox', 1.5, 0.5, f => partials(f, 1.5, [[1, 1, 0.5], [3, 0.2, 0.2], [5.9, 0.15, 0.05]]), 0.13);

def('acoustic', 2, 0.15, (f, m) => { const b = ks(f, 2, { bright: 0.6, decay: 3.2 * (200 / f) ** 0.3, pick: 0.2, seed: m }); filt(b, 'peak', 110, 1.2, 5); filt(b, 'peak', 220, 1.5, 3); return filt(b, 'hs', 3000, 0.7, 3); }, 0.16);
def('nylon', 1.8, 0.15, (f, m) => filt(ks(f, 1.8, { bright: 0.35, decay: 2.2, pick: 0.3, seed: m }), 'peak', 200, 1, 4), 0.17);
def('clean', 2, 0.08, (f, m) => { const b = ks(f, 2, { bright: 0.75, decay: 3.5, pick: 0.13, seed: m }); return filt(filt(b, 'peak', 2400, 1, 4), 'lp', 5500); }, 0.16);
def('muted', 0.35, 0.04, (f, m) => filt(ks(f, 0.35, { bright: 0.6, decay: 0.25, pick: 0.15, seed: m }), 'lp', 3000), 0.2);
def('twang', 1.6, 0.1, (f, m) => filt(ks(f, 1.6, { bright: 0.95, decay: 2.4, pick: 0.08, seed: m }), 'peak', 3000, 1, 6), 0.15);
def('banjo', 0.8, 0.1, (f, m) => filt(ks(f, 0.8, { bright: 0.95, decay: 0.7, pick: 0.1, seed: m }), 'peak', 1500, 1.5, 8), 0.15);
def('harp', 2.2, 0.6, (f, m) => ks(f, 2.2, { bright: 0.4, decay: 3, pick: 0.45, seed: m }), 0.17);
def('pizz', 0.5, 0.1, (f, m) => filt(ks(f, 0.5, { bright: 0.4, decay: 0.4, seed: m }), 'lp', 2500));

// Power chords are rendered whole so the strings intermodulate in the amp.
function amp(f, sec, { gain = 8, decay = 3, fifth = true, oct = true, tone = 3800, seed = 1, tight = 0 }) {
  const b = buf(sec);
  const notes = [1, ...(fifth ? [1.4983] : []), ...(oct ? [2] : [])];
  notes.forEach((k, i) => {
    const s = ks(f * k, sec, { bright: 0.7, decay, pick: 0.15, seed: seed + i });
    // A little oscillator body keeps the sustain singing.
    const body = buf(sec); osc(body, wave('saw', f * k), f * k * 1.001, 0.25); decayEnv(body, decay * 0.5);
    add(s, norm(body, 0.3), 0, 1);
    add(b, norm(s, 0.8), i * 0.004, 1);
  });
  filt(b, 'hp', tight || 90);
  drive(b, gain, 0.1); filt(b, 'lp', tone, 0.9); drive(b, 1.5);
  filt(b, 'lp', tone * 1.1, 0.7); filt(b, 'peak', 120, 1, 3); filt(b, 'peak', 1800, 1, 3);
  return fade(b, 0.05, 0.002);
}
def('crunch', 2, 0.06, (f, m) => decayEnv(amp(f, 2, { gain: 4, seed: m, tone: 3600 }), 1.4), 0.13);
def('dist', 2.2, 0.06, (f, m) => decayEnv(amp(f, 2.2, { gain: 14, seed: m, tone: 3400, decay: 5 }), 2.5), 0.12);
def('chug', 0.3, 0.03, (f, m) => decayEnv(amp(f, 0.3, { gain: 14, seed: m, tone: 2600, decay: 0.5, oct: false, tight: 140 }), 0.09), 0.17);
def('fuzz', 1.8, 0.06, (f, m) => { const b = amp(f, 1.8, { gain: 30, seed: m, tone: 2800, fifth: false, oct: false, decay: 4 }); return decayEnv(b, 1.5); }, 0.12);

def('bass', 1.6, 0.05, (f, m) => { const b = ks(f, 1.6, { bright: 0.3, decay: 2.5, pick: 0.25, seed: m }); norm(b, 0.6); partials(f, 1.6, [[1, 0.8, 0.8], [2, 0.35, 0.4]], 0.004, b); return filt(drive(b, 1.3), 'lp', 1400); }, 0.26);
def('pickbass', 1.4, 0.04, (f, m) => { const b = norm(ks(f, 1.4, { bright: 0.6, decay: 2.2, pick: 0.15, seed: m }), 0.7); partials(f, 1.4, [[1, 0.7, 0.7], [2, 0.3, 0.4]], 0.003, b); return filt(drive(b, 2), 'lp', 2400); }, 0.24);
def('upright', 1.2, 0.08, f => { const b = partials(f, 1.2, [[1, 1, 0.45], [2, 0.5, 0.25], [3, 0.2, 0.12], [4, 0.08, 0.06]], 0.008); add(b, nz(0.05, 'lp', 600, 1, 0.012), 0, 0.5); return b; }, 0.28);
def('slap', 0.8, 0.04, (f, m) => { const b = norm(ks(f, 0.8, { bright: 0.95, decay: 1.2, pick: 0.1, seed: m }), 0.8); partials(f, 0.8, [[1, 0.8, 0.4]], 0.002, b); filt(b, 'peak', 2500, 1, 6); return filt(b, 'peak', 500, 1, -5); }, 0.25);
def('sub', 1.8, 0.08, f => { const b = buf(1.8); let ph = 0; for (let i = 0; i < b.length; i++) { const t = i / SR; ph += TAU * f * (1 + 0.6 * Math.exp(-t / 0.015)) / SR; b[i] = Math.tanh(1.8 * Math.sin(ph)) * Math.exp(-t / 0.9); } return fade(b, 0.05, 0.002); }, 0.3);
def('synbass', 1.2, 0.04, f => { const b = buf(1.2); osc(b, wave('saw', f), f, 0.7); osc(b, wave('sq', f), f * 0.5, 0.4); sweep(b, t => 180 + f * 2 + 2200 * Math.exp(-t / 0.09), 1.6); return fade(env(b, 0.003, 0.4, 0.6), 0.03); }, 0.24);
def('moogbass', 1.4, 0.05, f => { const b = buf(1.4); osc(b, wave('saw', f), f, 0.6); osc(b, wave('saw', f), f * 1.006, 0.6, 0.3); osc(b, wave('tri', f), f, 0.6); sweep(b, t => 150 + f * 2.5 + 900 * Math.exp(-t / 0.15), 2); return fade(env(drive(b, 1.5), 0.004, 0.5, 0.7), 0.03); }, 0.25);
def('fmbass', 0.8, 0.04, f => fm(f, 0.8, 1, 3.5, 0.08, 0.35, { floor: 0.5 }), 0.26);
def('reese', 2, 0.08, f => { const b = buf(2); osc(b, wave('saw', f), f * 0.994, 0.5); osc(b, wave('saw', f), f * 1.007, 0.5, 0.5); filt(b, 'lp', 700, 1); partials(f, 2, [[1, 0.6, 5]], 0.005, b); return fade(b, 0.05, 0.01); }, 0.24);

function supersaw(f, sec, n = 5, spread = 0.012, kind = 'saw') {
  const b = buf(sec), tab = wave(kind, f);
  for (let k = 0; k < n; k++) { const d = n === 1 ? 0 : (k / (n - 1) - 0.5) * 2; osc(b, tab, f * (1 + d * spread), 1 / Math.sqrt(n), (k * 0.37) % 1); }
  return b;
}
def('pluck', 0.9, 0.15, f => { const b = supersaw(f, 0.9, 3, 0.006); sweep(b, t => 300 + f + 5000 * Math.exp(-t / 0.07), 1.2); return fade(decayEnv(b, 0.22, 0.002), 0.05); }, 0.18);
def('arp', 0.5, 0.08, f => { const b = buf(0.5); osc(b, wave('pulse', f), f, 0.8); osc(b, wave('saw', f), f * 1.005, 0.5); sweep(b, t => 500 + f * 1.5 + 3500 * Math.exp(-t / 0.08), 1.5); return fade(decayEnv(b, 0.16, 0.002), 0.03); }, 0.15);
def('stab', 0.6, 0.08, f => { const b = supersaw(f, 0.6, 5, 0.01); sweep(b, t => 600 + 5000 * Math.exp(-t / 0.1), 1); return fade(decayEnv(b, 0.18, 0.003), 0.03); }, 0.15);
def('housestab', 0.6, 0.08, f => { const b = fm(f, 0.6, 1, 2.5, 0.12, 0.25, { floor: 0.8 }); fm(f * 2, 0.6, 1, 1, 0.1, 0.15, { b, g: 0.4 }); return b; }, 0.17);
def('saw', 2.5, 0.15, f => { const b = supersaw(f, 2.5, 5, 0.011); sweep(b, t => 1800 + f * 2 + 2500 * Math.exp(-t / 0.3), 0.8); return fade(env(b, 0.01, 0.6, 0.75), 0.05); }, 0.12);
def('pad', 4, 0.6, f => { const b = supersaw(f, 4, 4, 0.008); sweep(b, t => 700 + f * 1.5 + 300 * Math.sin(t * 1.3), 0.7); return fade(b, 0.3, 0.35); }, 0.1);
def('warmpad', 4, 0.6, f => { const b = supersaw(f, 4, 3, 0.006, 'soft'); osc(b, wave('tri', f), f * 2, 0.2); filt(b, 'lp', 1600); return fade(b, 0.3, 0.4); }, 0.12);
def('glass', 4, 0.7, f => { const b = buf(4); for (const [k, a] of [[1, 1], [2, 0.4], [3, 0.15], [4.01, 0.12]]) osc(b, wave('tri', f * k), f * k * (1 + a * 0.002), a, a); for (let i = 0; i < b.length; i++) b[i] *= 0.8 + 0.2 * Math.sin(TAU * 0.7 * i / SR); return fade(b, 0.3, 0.5); }, 0.1);
def('strings', 3.5, 0.3, f => { const b = buf(3.5), tab = wave('saw', f); for (let k = 0; k < 4; k++) osc(b, tab, f * (1 + (k - 1.5) * 0.004), 0.5, k * 0.29, vibrato(5 + k * 0.3, 0.003, 0.1)); filt(b, 'lp', Math.min(5000, 1500 + f * 4), 0.6); filt(b, 'peak', 400, 1, 3); filt(b, 'hp', 150); return fade(b, 0.2, 0.12); }, 0.11);
def('strstab', 0.5, 0.1, f => { const b = supersaw(f, 0.5, 4, 0.007); filt(b, 'lp', 4500); filt(b, 'hp', 250); return fade(decayEnv(b, 0.13, 0.012), 0.05); }, 0.14);
def('brass', 1.6, 0.08, f => { const b = buf(1.6), tab = wave('saw', f), sc = t => 1 - 0.02 * Math.exp(-t / 0.03); osc(b, tab, f, 0.6, 0, sc); osc(b, tab, f * 1.004, 0.6, 0.4, sc); osc(b, tab, f * 0.997, 0.5, 0.7, sc); sweep(b, t => f * 1.5 + 400 + 3200 * Math.min(1, t / 0.04) * (0.45 + 0.55 * Math.exp(-t / 0.15)), 1); return fade(env(drive(b, 1.3), 0.02, 0.3, 0.7), 0.05); }, 0.14);
def('synbrass', 1.6, 0.12, f => { const b = supersaw(f, 1.6, 3, 0.008); sweep(b, t => 400 + f + 2800 * Math.min(1, t / 0.08) * (0.6 + 0.4 * Math.exp(-t / 0.3)), 1.3); return fade(env(b, 0.03, 0.4, 0.8), 0.05); }, 0.13);

const VOWELS = { a: [[800, 1, 90], [1150, 0.5, 100], [2900, 0.25, 140]], o: [[480, 1, 70], [820, 0.45, 80], [2800, 0.12, 140]], u: [[340, 1, 60], [700, 0.25, 80], [2600, 0.06, 140]], e: [[480, 1, 70], [1900, 0.4, 110], [2600, 0.3, 140]], i: [[300, 1, 60], [2300, 0.35, 110], [3000, 0.3, 140]] };
function formant(src, v, shift = 1) {
  const out = new Float32Array(src.length);
  for (const [fc, g, bw] of VOWELS[v]) { const c = filt(src.slice(), 'bp', fc * shift, (fc * shift) / (bw * 1.6)); for (let i = 0; i < out.length; i++) out[i] += c[i] * g; }
  return out;
}
def('choir', 3.5, 0.4, f => { const b = buf(3.5), tab = wave('glottal', f); for (let k = 0; k < 4; k++) osc(b, tab, f * (1 + (k - 1.5) * 0.005), 0.5, k * 0.21, vibrato(4.8 + k * 0.4, 0.005, 0)); add(b, noise(3.5, 3), 0, 0.08); return fade(formant(b, 'a', f > 300 ? 1.15 : 1), 0.2, 0.25); }, 0.11);
def('oohs', 3.5, 0.4, f => { const b = buf(3.5), tab = wave('glottal', f); for (let k = 0; k < 3; k++) osc(b, tab, f * (1 + (k - 1) * 0.005), 0.5, k * 0.3, vibrato(5 + k * 0.3, 0.005, 0)); return fade(formant(b, 'u', f > 300 ? 1.2 : 1), 0.2, 0.2); }, 0.13);

export const INSTRUMENTS = I;
export function sample(name, m = 60) {
  const drum = DRUMS[name];
  const key = drum ? name : name + m;
  let s = cache.get(key);
  if (s) return s;
  if (drum) s = norm(drum(), 0.9);
  else { const d = I[name]; if (!d) throw new Error('unknown instrument ' + name); s = rmsNorm(d.make(hz(m), m), d.level); }
  if (cache.size > 900) cache.delete(cache.keys().next().value);
  cache.set(key, s);
  return s;
}

// ---------------------------------------------------------------- legato lead voices
// Renders a whole monophonic line so notes can glide into each other.
// notes: [{t, d, m, v}] in seconds, sorted.
const LEADS = {
  voice: { kind: 'vox', vib: [5.3, 0.007], glide: 0.04, att: 0.035, rel: 0.1, formant: true, breath: 0.07, scoop: 0.025, core: 0.5, detune: 0.004 },
  robot: { kind: 'glottal', vib: [5, 0], glide: 0.004, att: 0.01, rel: 0.05, formant: true, breath: 0.01, scoop: 0 },
  talk: { kind: 'vox', vib: [5, 0.002], glide: 0.02, att: 0.012, rel: 0.04, formant: true, breath: 0.1, scoop: -0.08, speech: true, core: 0.35 },
  sax: { kind: 'reed', vib: [5.2, 0.006], glide: 0.03, att: 0.03, rel: 0.07, cut: 5, breath: 0.06, scoop: 0.025, drv: 1.8 },
  trumpet: { kind: 'saw', vib: [5.5, 0.005], glide: 0.02, att: 0.025, rel: 0.06, cut: 6, scoop: 0.02, drv: 1.5, blat: 1 },
  flute: { kind: 'soft', vib: [5, 0.006], glide: 0.03, att: 0.05, rel: 0.08, cut: 2.5, breath: 0.12 },
  whistle: { kind: 'tri', vib: [5.8, 0.01], glide: 0.05, att: 0.03, rel: 0.06, cut: 2, breath: 0.04, scoop: 0.04 },
  harmonica: { kind: 'pulse', vib: [5.5, 0.006], glide: 0.04, att: 0.03, rel: 0.06, cut: 4, breath: 0.05, scoop: 0.05, bp: 1400 },
  fiddle: { kind: 'saw', vib: [5.6, 0.007], glide: 0.04, att: 0.06, rel: 0.1, cut: 7, breath: 0.02, peak: 2500 },
  guitar: { kind: 'saw', vib: [5.8, 0.01], glide: 0.04, att: 0.005, rel: 0.08, cut: 8, drv: 8, cab: 3200, pluck: 0.5, scoop: 0.03 },
  moog: { kind: 'saw', vib: [5.5, 0.005], glide: 0.05, att: 0.008, rel: 0.08, cut: 5, detune: 0.006, q: 1.8, fenv: 4 },
  square: { kind: 'sq', vib: [5.5, 0.005], glide: 0.025, att: 0.006, rel: 0.08, cut: 6, detune: 0.004, fenv: 3 },
  supersaw: { kind: 'saw', vib: [5.5, 0.003], glide: 0.02, att: 0.008, rel: 0.15, cut: 10, detune: 0.012, voices: 5, fenv: 4 },
  theremin: { kind: 'soft', vib: [6, 0.014], glide: 0.09, att: 0.06, rel: 0.15, cut: 3 },
  steel: { kind: 'soft', vib: [4.5, 0.006], glide: 0.09, att: 0.09, rel: 0.2, cut: 6, detune: 0.003 },
};
export const LEAD_NAMES = Object.keys(LEADS);
const VOW = ['a', 'o', 'e', 'a', 'u', 'o', 'a', 'o'];

export function leadLine(name, notes, total, seed = 1) {
  const L = LEADS[name], out = buf(total);
  if (!notes.length) return out;
  const n = out.length, freq = new Float32Array(n), amp = new Float32Array(n), age = new Float32Array(n), vow = new Uint8Array(n);
  let maxF = 0;
  const gl = 1 - Math.exp(-1 / (L.glide * SR)), ka = 1 - Math.exp(-1 / (L.att * SR * 0.5)), kr = Math.exp(-1 / (L.rel * SR * 0.4));
  let cur = hz(notes[0].m), e = 0, idx = 0, lastEnd = -1;
  const r = noiseGen(seed);
  const vows = notes.map((_, i) => (Math.abs(Math.floor(r() * 100)) + i) % VOW.length);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    while (idx < notes.length - 1 && t >= notes[idx + 1].t) { lastEnd = notes[idx].t + notes[idx].d; idx++; }
    const no = notes[idx], on = t >= no.t && t < no.t + no.d, a = t - no.t;
    let target = hz(no.m);
    if (L.scoop && on) target *= 1 - L.scoop * Math.exp(-a / 0.04);
    if (L.speech && on) target *= 1 + 0.12 * Math.sin(Math.min(1, a / no.d) * Math.PI) - 0.06;
    if (on && a < 1.5 / SR && no.t - lastEnd > 0.08) cur = target;
    cur += (target - cur) * gl;
    const vd = L.vib[1] * Math.min(1, Math.max(0, (a - 0.16) / 0.25));
    freq[i] = cur * (1 + vd * Math.sin(TAU * L.vib[0] * t));
    if (freq[i] > maxF) maxF = freq[i];
    let tgt = on ? (no.v ?? 0.8) : 0;
    if (on && L.pluck) tgt *= 1 - L.pluck * 0.6 * (1 - Math.exp(-a / 0.5));
    if (on && L.speech) tgt *= Math.min(1, (no.d - a) / 0.03 + 0.2);
    // Re-articulate repeated or detached notes.
    if (on && a < 0.012 && idx > 0 && !L.speech && (notes[idx - 1].m === no.m || L.pluck)) e *= 0.97;
    e = tgt > e ? e + (tgt - e) * ka : (on ? e + (tgt - e) * 0.002 : e * kr);
    amp[i] = e; age[i] = on ? a : 1; vow[i] = vows[idx];
  }
  const tab = wave(L.kind, maxF), nv = L.voices ?? (L.detune ? 2 : 1);
  for (let k = 0; k < nv; k++) {
    const det = nv === 1 ? 1 : 1 + ((k / (nv - 1)) - 0.5) * 2 * L.detune;
    let ph = k * 0.31;
    const g = 1 / Math.sqrt(nv);
    for (let i = 0; i < n; i++) {
      if (amp[i] < 1e-4) continue;
      ph += freq[i] * det / SR; ph -= ph | 0;
      const x = ph * TN, j = x | 0;
      out[i] += (tab[j] + (tab[j + 1] - tab[j]) * (x - j)) * g;
    }
  }
  if (L.breath) for (let i = 0; i < n; i++) if (amp[i] > 1e-4) out[i] += r() * L.breath * (age[i] < 0.05 ? 2.5 : 1);
  let res = out;
  if (L.formant) {
    // Three gliding band-passes morph between vowels.
    res = new Float32Array(n);
    const shift = maxF > 420 ? 1.18 : 1.05;
    const st = [0, 1, 2].map(() => ({ f: 600, g: 0, ic1: 0, ic2: 0, a1: 0, a2: 0, a3: 0, k: 0.2 }));
    for (let i = 0; i < n; i++) {
      if ((i & 31) === 0) {
        const V = VOWELS[VOW[vow[i]]];
        for (let k = 0; k < 3; k++) {
          const s = st[k]; let fc = V[k][0] * shift;
          if (k === 0 && fc < freq[i] * 1.1) fc = freq[i] * 1.1;
          s.f += (fc - s.f) * 0.08; s.g += (V[k][1] - s.g) * 0.08;
          s.k = (V[k][2] * (L.core ? 2.6 : 1.8)) / s.f;
          const g = Math.tan(Math.PI * Math.min(s.f, SR * 0.45) / SR);
          s.a1 = 1 / (1 + g * (g + s.k)); s.a2 = g * s.a1; s.a3 = g * s.a2;
        }
      }
      const x = out[i]; let y = 0;
      for (let k = 0; k < 3; k++) {
        const s = st[k], v3 = x - s.ic2, v1 = s.a1 * s.ic1 + s.a2 * v3, v2 = s.ic2 + s.a2 * s.ic1 + s.a3 * v3;
        s.ic1 = 2 * v1 - s.ic1; s.ic2 = 2 * v2 - s.ic2; y += v1 * s.k * s.g * (k ? 1.6 : 1);
      }
      res[i] = y;
    }
    if (L.speech) { // consonant ticks
      for (const no of notes) if (r() > -0.3) add(res, nz(0.03, 'bp', 3500 + r() * 1500, 1.5, 0.008, (no.t * 1000) | 0), Math.max(0, no.t - 0.01), 0.25);
    }
    if (L.core) {
      // A rounded fundamental under the formants keeps the synthetic singer sweet.
      let e1 = 0; for (let i = 0; i < n; i += 8) e1 += res[i] * res[i];
      const cg = Math.sqrt(e1 / (n / 8)) * L.core * 1.6; let ph = 0;
      for (let i = 0; i < n; i++) { ph += TAU * freq[i] / SR; if (amp[i] > 1e-4) res[i] += (Math.sin(ph) + 0.3 * Math.sin(2 * ph)) * cg; }
    }
    filt(res, 'peak', 3000, 1, 3);
  } else {
    let ic1 = 0, ic2 = 0, a1 = 0, a2 = 0, a3 = 0; const k = 1 / (L.q ?? 0.9);
    for (let i = 0; i < n; i++) {
      if ((i & 31) === 0) {
        let fc = freq[i] * L.cut * (0.6 + amp[i] * 0.6);
        if (L.fenv) fc = freq[i] * 2 + freq[i] * L.cut * 0.5 + freq[i] * L.fenv * Math.exp(-age[i] / 0.15);
        if (L.blat) fc *= 0.5 + 0.7 * Math.min(1, age[i] / 0.05);
        const g = Math.tan(Math.PI * Math.min(fc, SR * 0.45) / SR);
        a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2;
      }
      const v3 = out[i] - ic2, v1 = a1 * ic1 + a2 * v3, v2 = ic2 + a2 * ic1 + a3 * v3;
      ic1 = 2 * v1 - ic1; ic2 = 2 * v2 - ic2; out[i] = v2;
    }
  }
  for (let i = 0; i < n; i++) res[i] *= amp[i];
  if (L.drv) { norm(res, 1); drive(res, L.drv); if (L.drv > 3) for (let i = 0; i < n; i++) res[i] *= Math.min(1, amp[i] * 1.5); }
  if (L.cab) { filt(res, 'lp', L.cab, 0.8); filt(res, 'lp', L.cab * 1.3); filt(res, 'hp', 150); filt(res, 'peak', 1500, 1, 4); }
  if (L.bp) filt(res, 'peak', L.bp, 1.2, 8);
  if (L.peak) { filt(res, 'peak', L.peak, 1, 4); filt(res, 'peak', 500, 1, 3); }
  // Level by the loud parts only.
  let s = 0, c = 0; for (let i = 0; i < n; i += 4) if (amp[i] > 0.3) { s += res[i] * res[i]; c++; }
  const g = c ? 0.2 / Math.sqrt(s / c + 1e-12) : 1;
  for (let i = 0; i < n; i++) res[i] *= g;
  return res;
}
export { noise, decayEnv, thump, partials, nz, osc, wave, env, fm };
