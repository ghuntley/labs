// Offline synthesiser. Renders every sound and song in the game to plain sample arrays.
export const SR = 32000;
const TAU = Math.PI * 2;
const mtof = m => 440 * 2 ** ((m - 69) / 12);

function noiseGen(seed = 1) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 2147483648 - 1; }; }

// State-variable filter.
class SVF {
  constructor() { this.l = 0; this.b = 0; }
  run(x, fc, q = 0.7) {
    const f = 2 * Math.sin(Math.PI * Math.min(fc, 4200) / SR), d = Math.min(1.4, 1 / q);
    this.l += f * this.b; const h = x - this.l - d * this.b; this.b += f * h; this.h = h; return this.l;
  }
}
const buf = sec => new Float32Array(Math.max(1, Math.ceil(sec * SR)));
function norm(b, peak = 0.9) { let m = 1e-6; for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i])); const k = peak / m; for (let i = 0; i < b.length; i++) b[i] *= k; return b; }
function fadeEdges(b, a = 0.002, z = 0.01) { const na = a * SR | 0, nz = z * SR | 0; for (let i = 0; i < na && i < b.length; i++) b[i] *= i / na; for (let i = 0; i < nz && i < b.length; i++) b[b.length - 1 - i] *= i / nz; return b; }

// ---------- one-shot building blocks ----------
function tone(b, t0, dur, f0, f1, amp, o = {}) {
  const i0 = t0 * SR | 0, n = dur * SR | 0, at = (o.a ?? 0.003) * SR, dec = o.dec ?? 5, type = o.type || 'sin';
  let ph = o.ph || 0;
  for (let i = 0; i < n && i0 + i < b.length; i++) {
    const u = i / n, f = f0 * (f1 / f0) ** (o.curve ? Math.min(1, u * o.curve) : u);
    ph += f / SR; const x = ph % 1;
    let v = type === 'sin' ? Math.sin(x * TAU) : type === 'sq' ? (x < (o.pw || 0.5) ? 1 : -1) : type === 'saw' ? x * 2 - 1 : 1 - 4 * Math.abs(x - 0.5);
    if (o.fm) v = Math.sin(x * TAU + Math.sin(x * TAU * o.fm) * (o.fmi || 1) * (1 - u));
    const env = Math.min(1, i / at) * Math.exp(-dec * u) * Math.min(1, (n - i) / (0.005 * SR));
    b[i0 + i] += v * env * amp;
  }
}
function hiss(b, t0, dur, amp, o = {}) {
  const i0 = t0 * SR | 0, n = dur * SR | 0, r = noiseGen(o.seed || 7), F = new SVF(), at = (o.a ?? 0.002) * SR, dec = o.dec ?? 5;
  const f0 = o.f0 || 2000, f1 = o.f1 || f0;
  for (let i = 0; i < n && i0 + i < b.length; i++) {
    const u = i / n; F.run(r(), f0 * (f1 / f0) ** u, o.q || 0.8);
    const v = o.mode === 'lp' ? F.l : o.mode === 'hp' ? F.h : F.b;
    const env = (o.swell ? Math.sin(Math.PI * u) ** o.swell : Math.min(1, i / at) * Math.exp(-dec * u)) * Math.min(1, (n - i) / (0.004 * SR));
    b[i0 + i] += v * env * amp;
  }
}
function loopify(b, sec = 0.15) { // crossfade tail into head for a seamless loop
  const n = sec * SR | 0, out = b.slice(0, b.length - n);
  for (let i = 0; i < n; i++) { const k = i / n; out[i] = b[i] * Math.sqrt(k) + b[b.length - n + i] * Math.sqrt(1 - k); }
  return out;
}

// ---------- sound effects ----------
const SFX = {
  ollie: v => { const b = buf(0.25); hiss(b, 0, 0.05, 1, { f0: 1800 + v * 200, q: 1.5, dec: 7, seed: v + 1 }); tone(b, 0, 0.09, 190 + v * 15, 110, 0.9, { dec: 6 }); tone(b, 0, 0.05, 720 + v * 60, 600, 0.3, { dec: 8 }); hiss(b, 0.03, 0.16, 0.25, { f0: 3000, f1: 5000, swell: 1, seed: 9 + v }); return b; },
  land: v => { const b = buf(0.35); for (const [t, a] of [[0, 1], [0.028 + v * 0.006, 0.7]]) { hiss(b, t, 0.08, a, { f0: 1200 + v * 150, q: 1, dec: 6, seed: 3 + v + t * 100 }); tone(b, t, 0.14, 130, 60, a, { dec: 5 }); tone(b, t, 0.06, 420 + v * 40, 380, 0.35 * a, { dec: 7 }); } hiss(b, 0.02, 0.25, 0.2, { f0: 500, mode: 'lp', dec: 5 }); return b; },
  push: v => { const b = buf(0.3); hiss(b, 0, 0.26, 1, { f0: 700 + v * 100, f1: 1500, q: 0.9, swell: 1.5, seed: 20 + v }); return b; },
  flip: v => { const b = buf(0.4); for (let i = 0; i < 4; i++) hiss(b, i * 0.08, 0.09, 0.8, { f0: 900 + i * 250 + v * 80, f1: 2200, q: 1.4, swell: 1, seed: 30 + i + v }); return b; },
  catch: () => { const b = buf(0.1); hiss(b, 0, 0.05, 1, { f0: 1400, dec: 8 }); tone(b, 0, 0.06, 240, 160, 0.6); return b; },
  clack: v => { const b = buf(0.4); for (const [f, a] of [[523, 1], [1187, 0.7], [1873, 0.5], [2741, 0.3]]) tone(b, 0, 0.35, f * (1 + v * 0.07), f * (1 + v * 0.07), a * 0.4, { dec: 7 }); hiss(b, 0, 0.05, 0.8, { f0: 3500, dec: 6 }); return b; },
  kerb: () => { const b = buf(0.15); tone(b, 0, 0.08, 150, 90, 1); hiss(b, 0, 0.04, 0.5, { f0: 1500 }); tone(b, 0.05, 0.07, 140, 90, 0.6); return b; },
  bonk: () => { const b = buf(0.3); tone(b, 0, 0.2, 110, 50, 1, { dec: 5 }); hiss(b, 0, 0.12, 0.6, { f0: 600, mode: 'lp' }); return b; },
  bail: () => { const b = buf(0.9); tone(b, 0, 0.3, 120, 40, 1); hiss(b, 0, 0.3, 0.9, { f0: 900, f1: 300, mode: 'lp' }); hiss(b, 0.05, 0.6, 0.35, { f0: 1800, f1: 700, dec: 3 }); for (let i = 0; i < 4; i++) { hiss(b, 0.25 + i * 0.13, 0.05, 0.5 - i * 0.1, { f0: 1600, seed: i + 4 }); tone(b, 0.25 + i * 0.13, 0.06, 300, 250, 0.3 - i * 0.06); } return b; },
  crash: () => { const b = buf(1.1); tone(b, 0, 0.4, 100, 35, 1); hiss(b, 0, 0.5, 1, { f0: 2500, f1: 400, dec: 5 }); for (const f of [310, 467, 689, 1130]) tone(b, 0, 0.6, f, f * 0.98, 0.25, { dec: 6, fm: 1.41, fmi: 2 }); for (let i = 0; i < 8; i++) tone(b, 0.1 + i * 0.07 + (i % 3) * 0.02, 0.1, 3000 + (i * 731) % 2500, 3500, 0.12, { dec: 6 }); return b; },
  coin: () => { const b = buf(0.4); hiss(b, 0, 0.12, 0.5, { f0: 5000, mode: 'hp', dec: 4 }); tone(b, 0, 0.03, 900, 500, 0.5); tone(b, 0.03, 0.12, 1046, 1046, 0.5, { type: 'tri', dec: 3 }); tone(b, 0.09, 0.3, 1568, 1568, 0.5, { type: 'tri', dec: 5 }); return b; },
  bank: () => { const b = buf(0.7); [72, 76, 79, 84].forEach((m, i) => { tone(b, i * 0.055, 0.4, mtof(m), mtof(m), 0.4, { type: 'sq', pw: 0.25, dec: 5 }); tone(b, i * 0.055, 0.4, mtof(m + 12), mtof(m + 12), 0.15, { dec: 6 }); }); return b; },
  cash: () => { const b = buf(0.6); hiss(b, 0, 0.06, 0.6, { f0: 3000 }); tone(b, 0.05, 0.5, 2093, 2093, 0.5, { fm: 3.5, fmi: 1.5, dec: 6 }); tone(b, 0.05, 0.5, 2637, 2637, 0.4, { dec: 6 }); return b; },
  boost: () => { const b = buf(0.9); hiss(b, 0, 0.08, 0.8, { f0: 4000, mode: 'hp' }); hiss(b, 0.03, 0.8, 0.8, { f0: 400, f1: 3500, q: 1.2, swell: 0.7 }); tone(b, 0, 0.6, 110, 440, 0.4, { type: 'saw', dec: 3 }); for (let i = 0; i < 14; i++) tone(b, 0.05 + i * 0.045, 0.04, 1500 + ((i * 977) % 2000), 3000, 0.15); return b; },
  whoosh: () => { const b = buf(0.6); hiss(b, 0, 0.55, 1, { f0: 500, f1: 1800, q: 1.5, swell: 2 }); return b; },
  smash: v => { const b = buf(0.7); hiss(b, 0, 0.2, 1, { f0: 2200, dec: 6, seed: v + 50 }); tone(b, 0, 0.15, 160, 70, 0.8); for (const f of [410, 655, 1020]) tone(b, 0.01, 0.5, f + v * 30, f, 0.3, { fm: 2.76, fmi: 2, dec: 6 }); for (let i = 0; i < 5; i++) hiss(b, 0.12 + i * 0.09, 0.05, 0.4, { f0: 2500 + i * 300, seed: i + 70 }); return b; },
  thud: () => { const b = buf(0.4); tone(b, 0, 0.25, 140, 55, 1); hiss(b, 0, 0.15, 0.6, { f0: 700, mode: 'lp' }); voice(b, 0.03, 0.22, 190, 130, 'o', 0.6); return b; },
  honk: v => { const b = buf(0.6); for (const f of [v ? 370 : 415, v ? 466 : 523]) { tone(b, 0, 0.16, f, f, 0.4, { type: 'sq', dec: 0.3, a: 0.01 }); tone(b, 0.2, 0.35, f, f, 0.4, { type: 'sq', dec: 0.5, a: 0.01 }); } return lowpass(b, 1800); },
  whistle: () => { const b = buf(0.7); let ph = 0; for (let i = 0; i < b.length; i++) { const t = i / SR, on = t < 0.15 || (t > 0.22 && t < 0.65); ph += (2800 + Math.sin(t * 190) * 180) / SR; b[i] = on ? Math.sin(ph * TAU) * (0.6 + 0.4 * Math.sin(t * 190)) * 0.6 : 0; } return b; },
  refuse: () => { const b = buf(0.14); tone(b, 0, 0.12, 150, 130, 0.6, { type: 'sq', dec: 3 }); return lowpass(b, 900); },
  click: () => { const b = buf(0.06); tone(b, 0, 0.05, 900, 1300, 0.6, { type: 'tri', dec: 5 }); return b; },
  back: () => { const b = buf(0.08); tone(b, 0, 0.07, 900, 500, 0.6, { type: 'tri', dec: 5 }); return b; },
  tick: () => { const b = buf(0.12); tone(b, 0, 0.1, 1320, 1320, 0.6, { type: 'sq', dec: 4 }); return lowpass(b, 3000); },
  go: () => { const b = buf(0.6); tone(b, 0, 0.5, 1760, 1760, 0.5, { type: 'sq', dec: 3 }); tone(b, 0, 0.5, 880, 880, 0.4, { type: 'saw', dec: 3 }); return lowpass(b, 4000); },
  gate: () => { const b = buf(0.5); tone(b, 0, 0.15, 880, 880, 0.5, { type: 'tri' }); tone(b, 0.08, 0.4, 1318, 1318, 0.5, { type: 'tri' }); tone(b, 0.08, 0.4, 1760, 1760, 0.2); return b; },
  pager: () => { const b = buf(0.8); for (let i = 0; i < 4; i++) tone(b, (i >> 1) * 0.4 + (i & 1) * 0.13, 0.09, 2900, 2900, 0.5, { type: 'sq', dec: 0.2 }); return lowpass(b, 5000); },
  shutter: () => { const b = buf(0.35); hiss(b, 0, 0.03, 1, { f0: 3000 }); hiss(b, 0.07, 0.05, 0.8, { f0: 1800, seed: 3 }); tone(b, 0.1, 0.25, 2000, 6000, 0.08, { dec: 3 }); return b; },
  alert: () => { const b = buf(0.7); for (let i = 0; i < 2; i++) { tone(b, i * 0.3, 0.15, 660, 660, 0.5, { type: 'saw', dec: 1 }); tone(b, i * 0.3 + 0.15, 0.15, 880, 880, 0.5, { type: 'saw', dec: 1 }); } return lowpass(b, 2500); },
  warn: () => { const b = buf(0.5); tone(b, 0, 0.45, 300, 900, 0.6, { type: 'saw', dec: 0.5, a: 0.05 }); voice(b, 0, 0.3, 160, 200, 'e', 0.8); return lowpass(b, 2500); },
  cheer: () => { const b = buf(2.2); const r = noiseGen(5); for (let i = 0; i < 14; i++) voice(b, Math.abs(r()) * 0.3, 1.2 + Math.abs(r()) * 0.6, 180 + Math.abs(r()) * 220, 220 + Math.abs(r()) * 200, i % 2 ? 'a' : 'e', 0.12); hiss(b, 0, 2.1, 0.5, { f0: 1500, q: 0.5, swell: 0.8 }); return b; },
  tape: () => { const b = buf(1.2); [67, 71, 74, 79, 83, 86].forEach((m, i) => tone(b, i * 0.07, 0.7, mtof(m), mtof(m), 0.3, { fm: 2, fmi: 1.2, dec: 5 })); return b; },
  skitch: () => { const b = buf(0.3); tone(b, 0, 0.2, 200, 120, 0.8); tone(b, 0, 0.25, 620, 600, 0.3, { fm: 1.41, fmi: 2 }); hiss(b, 0, 0.06, 0.6, { f0: 1200 }); return b; },
  // stingers
  passed: () => { const b = buf(3.2); const seq = [[0, 60, 0.14], [0.15, 64, 0.14], [0.3, 67, 0.14], [0.45, 72, 0.4], [0.9, 70, 0.14], [1.05, 72, 1.8]]; for (const [t, m, d] of seq) for (const k of [0, 4, 7, -12]) brass(b, t, d + 0.1, mtof(m + k), 0.22); kick(b, 0.45, 1); kick(b, 1.05, 1); snare(b, 0.9, 0.6); crash(b, 1.05, 0.5); crash(b, 0.45, 0.3); return b; },
  failed: () => { const b = buf(2.4); [[0, 55], [0.4, 54], [0.8, 53], [1.2, 52]].forEach(([t, m], i) => { brass(b, t, i === 3 ? 1.1 : 0.38, mtof(m), 0.5, i === 3 ? 6 : 0); brass(b, t, i === 3 ? 1.1 : 0.38, mtof(m - 12), 0.3); }); return b; },
  busted: () => { const b = buf(2.2); for (const m of [45, 48, 51, 57]) brass(b, 0, 1.8, mtof(m), 0.3); kick(b, 0, 1.2); tone(b, 0, 1.5, 80, 30, 0.8, { dec: 3 }); hiss(b, 0, 1.2, 0.4, { f0: 3000, f1: 200, dec: 4 }); return b; },
  news: () => { const b = buf(3.4); const mel = [[0, 62], [0.18, 62], [0.36, 69], [0.72, 67], [0.9, 69], [1.08, 74]]; for (const [t, m] of mel) { brass(b, t, t > 1 ? 1.8 : 0.17, mtof(m), 0.35); brass(b, t, t > 1 ? 1.8 : 0.17, mtof(m - 5), 0.2); } for (let i = 0; i < 12; i++) tone(b, i * 0.09, 0.08, mtof(86), mtof(86), 0.08, { type: 'sq', dec: 4 }); for (const t of [0, 0.36, 0.72, 1.08]) { tone(b, t, 0.6, 98, 70, 0.8, { dec: 4 }); } for (const m of [50, 57, 62, 66]) brass(b, 1.08, 2, mtof(m), 0.18); crash(b, 1.08, 0.4); return b; },
  hit: () => { const b = buf(2.5); tone(b, 0, 2.2, 90, 28, 1, { dec: 3.5 }); hiss(b, 0, 1.5, 0.7, { f0: 4000, f1: 100, mode: 'lp', dec: 4 }); kick(b, 0, 1); for (const m of [40, 47, 52]) brass(b, 0, 1.6, mtof(m), 0.25); return b; },
  riser: () => { const b = buf(1.6); hiss(b, 0, 1.6, 0.8, { f0: 300, f1: 6000, q: 2, dec: 0 }); for (let i = 0; i < b.length; i++) b[i] *= (i / b.length) ** 2; tone(b, 0, 1.6, 110, 880, 0.15, { type: 'saw', a: 1.4, dec: 0 }); return b; },
};
function lowpass(b, fc) { const F = new SVF(); for (let i = 0; i < b.length; i++) b[i] = F.run(b[i], fc, 0.7); return b; }
const VOWEL = { a: [800, 1200], e: [500, 1800], o: [500, 900], i: [300, 2300], u: [350, 700] };
function voice(b, t0, dur, f0, f1, vw, amp) {
  const i0 = t0 * SR | 0, n = dur * SR | 0, A = new SVF(), Bq = new SVF(), [F1, F2] = VOWEL[vw]; let ph = 0;
  for (let i = 0; i < n && i0 + i < b.length; i++) {
    const u = i / n; ph += (f0 + (f1 - f0) * u) * (1 + 0.01 * Math.sin(i / 300)) / SR; const x = (ph % 1) * 2 - 1;
    A.run(x, F1, 5); Bq.run(x, F2, 6);
    b[i0 + i] += (A.b + Bq.b * 0.6) * Math.sin(Math.PI * u) ** 0.6 * amp * 0.5;
  }
}
function brass(b, t0, dur, f, amp, vib = 0) {
  const i0 = t0 * SR | 0, n = dur * SR | 0, F = new SVF(); let p1 = 0, p2 = 0.3;
  for (let i = 0; i < n && i0 + i < b.length; i++) {
    const t = i / SR, u = i / n, ff = f * (1 + (vib ? Math.sin(t * vib * TAU) * 0.012 : 0));
    p1 += ff / SR; p2 += ff * 1.006 / SR;
    const env = Math.min(1, t / 0.02) * Math.min(1, (1 - u) * 5) * (1 - 0.3 * u);
    b[i0 + i] += F.run(((p1 % 1) + (p2 % 1)) - 1, 600 + 3500 * env * Math.exp(-t * 2), 1) * env * amp;
  }
}

// ---------- loops ----------
const LOOPS = {
  roll: () => { const b = buf(2.2), r = noiseGen(11), F = new SVF(), G = new SVF(); for (let i = 0; i < b.length; i++) { const x = r(), t = i / SR; F.run(x, 260, 1.2); G.run(x, 900, 2); b[i] = F.l * 1.0 + G.b * 0.25 * (1 + 0.5 * Math.sin(t * 70)); } for (let k = 0; k < 9; k++) tone(b, k * 0.23 + (k % 2) * 0.05, 0.04, 180, 120, 0.25); return loopify(b); },
  rough: () => { const b = buf(2.2), r = noiseGen(12), F = new SVF(); for (let i = 0; i < b.length; i++) { F.run(r(), 500 + 200 * Math.sin(i / 900), 0.8); b[i] = F.b * (0.6 + 0.4 * Math.sin(i / 500)); } return loopify(b); },
  grind: () => { const b = buf(1.7), r = noiseGen(13), F = new SVF(), G = new SVF(); for (let i = 0; i < b.length; i++) { const x = r(), t = i / SR; F.run(x, 2600 + 500 * Math.sin(t * 23), 6); G.run(x, 4100 + 300 * Math.sin(t * 31), 8); b[i] = (F.b + G.b * 0.6) * (0.7 + 0.3 * Math.sin(t * 90)) + Math.sin(t * TAU * 1320) * 0.03; } return loopify(b); },
  scrape: () => { const b = buf(1.7), r = noiseGen(14), F = new SVF(); let m = 0; for (let i = 0; i < b.length; i++) { if (i % 200 === 0) m = 0.5 + Math.abs(r()); F.run(r(), 1100, 1.2); b[i] = F.b * m; } return loopify(b); },
  wind: () => { const b = buf(3.2), r = noiseGen(15), F = new SVF(); for (let i = 0; i < b.length; i++) { F.run(r(), 500 + 250 * Math.sin(i / SR * 2), 1); b[i] = F.b; } return loopify(b, 0.4); },
  siren: () => { const b = buf(2.4), F = new SVF(); let ph = 0; const n = b.length; for (let i = 0; i < n; i++) { const u = i / n, f = 650 + 650 * (0.5 - 0.5 * Math.cos(u * TAU)); ph += f / SR; const x = ph % 1; b[i] = F.run((x < 0.5 ? 0.6 : -0.6) + (x * 2 - 1) * 0.4, 2200, 0.8); } return b; },
  engine: () => { const b = buf(1), F = new SVF(); for (let i = 0; i < b.length; i++) { const t = i / SR; let v = 0; for (const [h, a] of [[40, 1], [80, 0.7], [120, 0.5], [160, 0.3], [60, 0.3]]) v += Math.sin(t * TAU * h) * a; v *= 0.7 + 0.3 * Math.sin(t * TAU * 20); b[i] = F.run(Math.tanh(v), 500); } return b; },
  heli: () => { const b = buf(2), r = noiseGen(16), F = new SVF(); for (let i = 0; i < b.length; i++) { const t = i / SR, e = Math.exp(-((t * 11) % 1) * 6); F.run(r(), 400, 1); b[i] = F.l * e * 1.5 + Math.sin(t * TAU * 55) * e * 0.5; } return b; },
  city: () => { const b = buf(6.5), r = noiseGen(17), F = new SVF(), G = new SVF(); let br = 0; for (let i = 0; i < b.length; i++) { br = br * 0.995 + r() * 0.05; const t = i / SR; F.run(br, 300, 0.7); G.run(r(), 1200 + 300 * Math.sin(t), 0.6); b[i] = F.l + G.b * 0.04 * (1 + Math.sin(t * 1.3)); } for (let k = 0; k < 7; k++) { const t = 0.4 + k * 0.83 + (k % 3) * 0.1; for (let j = 0; j < 3; j++) tone(b, t + j * 0.11, 0.08, 3200 + k * 90, 4200 - j * 300, 0.03, { dec: 2, a: 0.02 }); } return loopify(b, 0.5); },
  surf: () => { const b = buf(8.6), r = noiseGen(18), F = new SVF(); for (let i = 0; i < b.length; i++) { const t = i / SR, w = 0.5 + 0.5 * Math.sin(t / 8 * TAU * 2 - 1.5); F.run(r(), 300 + w * 1800, 0.6); b[i] = F.l * (0.25 + w * w); } return loopify(b, 0.6); },
};

export const SFX_NAMES = Object.keys(SFX), LOOP_NAMES = Object.keys(LOOPS);
export const VARIANTS = { ollie: 3, land: 3, push: 3, flip: 2, clack: 2, smash: 2, honk: 2 };
export function renderSfx(name, v = 0) { return fadeEdges(norm(SFX[name](v), 0.9)); }
export function renderLoop(name) { return norm(LOOPS[name](), 0.8); }

// ---------- drums ----------
const drumCache = {};
function drum(k, fn) { return drumCache[k] || (drumCache[k] = fn()); }
function mixIn(b, t0, s, amp, wrapAt = 0) { const i0 = Math.round(t0 * SR); for (let i = 0; i < s.length; i++) { let j = i0 + i; if (j >= b.length) { if (!wrapAt) break; j %= b.length; } if (j >= 0) b[j] += s[i] * amp; } }
const K = () => drum('k', () => { const b = buf(0.4); tone(b, 0, 0.38, 160, 48, 1, { dec: 5, curve: 4 }); hiss(b, 0, 0.012, 0.4, { f0: 3000 }); for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * 1.8); return b; });
const S = () => drum('s', () => { const b = buf(0.28); tone(b, 0, 0.12, 230, 170, 0.6, { dec: 5 }); hiss(b, 0, 0.26, 0.9, { f0: 2400, q: 0.6, dec: 6 }); hiss(b, 0, 0.2, 0.3, { f0: 5000, mode: 'hp', dec: 6, seed: 3 }); return b; });
const Hh = () => drum('h', () => { const b = buf(0.06); hiss(b, 0, 0.06, 1, { f0: 7000, mode: 'hp', dec: 6 }); return b; });
const OH = () => drum('o', () => { const b = buf(0.3); hiss(b, 0, 0.3, 1, { f0: 6500, mode: 'hp', dec: 5 }); return b; });
const CR = () => drum('c', () => { const b = buf(1.8); hiss(b, 0, 1.8, 1, { f0: 5000, mode: 'hp', dec: 4.5 }); hiss(b, 0, 1.2, 0.5, { f0: 3200, q: 1, dec: 5, seed: 4 }); return b; });
const CL = () => drum('cl', () => { const b = buf(0.25); for (let i = 0; i < 3; i++) hiss(b, i * 0.011, 0.02, 1, { f0: 1300, q: 1.5, seed: i + 1 }); hiss(b, 0.033, 0.2, 1, { f0: 1300, q: 1.2, dec: 6 }); return b; });
const kick = (b, t, a, w) => mixIn(b, t, K(), a, w), snare = (b, t, a, w) => mixIn(b, t, S(), a, w), crash = (b, t, a, w) => mixIn(b, t, CR(), a, w);

// ---------- instruments (cached per note) ----------
const noteCache = new Map();
function note(kind, m, dur) {
  const key = kind + m + ':' + dur.toFixed(3);
  let b = noteCache.get(key); if (b) return b;
  const f = mtof(m);
  if (kind === 'gtr' || kind === 'mute') {
    // power chord through a hard clipper and a cabinet filter
    const mute = kind === 'mute', d = mute ? Math.min(dur, 0.16) : dur; b = buf(d + 0.03);
    const fs = [f, f * 1.4983, f * 2, f * 1.004], ph = [0, 0.2, 0.5, 0.7], F = new SVF(), F0 = new SVF(), G = new SVF(), n = b.length;
    for (let i = 0; i < n; i++) {
      const t = i / SR; let v = 0;
      for (let k = 0; k < 4; k++) { ph[k] += fs[k] / SR; v += ((ph[k] % 1) * 2 - 1) * (k === 2 ? 0.5 : 1); }
      const env = Math.min(1, t / 0.004) * (mute ? Math.exp(-t * 22) : Math.exp(-t * 1.2)) * Math.min(1, (n - i) / 600);
      v = Math.tanh(F0.run(v, 1800, 0.7) * (mute ? 2.5 : 3.5) * (0.4 + env));
      G.run(F.run(v, mute ? 1000 : 1900, 0.8), 160, 0.7);
      b[i] = G.h * env * 0.5;
    }
  } else if (kind === 'bass' || kind === 'sub') {
    b = buf(dur + 0.02); const F = new SVF(); let ph = 0; const n = b.length;
    for (let i = 0; i < n; i++) { const t = i / SR; ph += f / SR; const x = ph % 1; const env = Math.min(1, t / 0.005) * Math.min(1, (n - i) / 500) * (kind === 'sub' ? 1 : 0.6 + 0.4 * Math.exp(-t * 6));
      const v = kind === 'sub' ? Math.sin(x * TAU) + 0.3 * Math.sin(x * TAU * 2) : F.run(x * 2 - 1, 300 + 900 * Math.exp(-t * 12), 1.2) + Math.sin(x * TAU) * 0.6; b[i] = Math.tanh(v * 1.3) * env * 0.6; }
  } else if (kind === 'acid') {
    b = buf(dur + 0.02); const F = new SVF(); let ph = 0; const n = b.length;
    for (let i = 0; i < n; i++) { const t = i / SR; ph += f / SR; const env = Math.min(1, t / 0.003) * Math.min(1, (n - i) / 400); b[i] = Math.tanh(F.run((ph % 1) * 2 - 1, 250 + 2800 * Math.exp(-t * 14), 5) * 2) * env * 0.4; }
  } else if (kind === 'lead') {
    b = buf(dur + 0.05); const F = new SVF(); let p1 = 0, p2 = 0; const n = b.length;
    for (let i = 0; i < n; i++) { const t = i / SR, vib = 1 + Math.sin(t * 34) * 0.006 * Math.min(1, t * 4); p1 += f * vib / SR; p2 += f * 1.007 * vib / SR; const env = Math.min(1, t / 0.01) * Math.min(1, (n - i) / 1500); b[i] = F.run(Math.tanh((((p1 % 1) * 2 - 1) + ((p2 % 1) < 0.4 ? 0.7 : -0.7)) * 1.5), 3200, 0.8) * env * 0.35; }
  } else if (kind === 'keys') {
    b = buf(dur + 0.3); tone(b, 0, dur + 0.3, f, f, 0.5, { fm: 1, fmi: 1.6, dec: 4 }); tone(b, 0, 0.3, f * 2, f * 2, 0.08, { dec: 8 });
  } else if (kind === 'stab') {
    b = buf(dur + 0.1); brass(b, 0, dur + 0.1, f, 0.6);
  } else if (kind === 'pad') {
    b = buf(dur + 0.4); const F = new SVF(); const ph = [0, 0.3, 0.6], n = b.length;
    for (let i = 0; i < n; i++) { const t = i / SR; let v = 0; for (let k = 0; k < 3; k++) { ph[k] += f * (0.994 + k * 0.006) / SR; v += (ph[k] % 1) * 2 - 1; } b[i] = F.run(v, 1400, 0.7) * Math.min(1, t / 0.25) * Math.min(1, (n - i) / (0.4 * SR)) * 0.18; }
  } else if (kind === 'pluck') {
    b = buf(0.5); const N = Math.round(SR / f), r = noiseGen(m), d = new Float32Array(N).map(() => r()); for (let i = 0; i < b.length; i++) { const j = i % N; b[i] = d[j] * 0.5; d[j] = (d[j] + d[(j + 1) % N]) * 0.497; }
  }
  noteCache.set(key, b); return b;
}

// ---------- songs ----------
// Each song: 16 bars. Chords are semitone roots (MIDI). Patterns are 16 steps per bar.
export const SONGS = [
  { id: 'punk', station: 'ZK-FM 97.7', title: 'No Worries, No Future', artist: 'The Bin Chickens', bpm: 176, style: 'punk' },
  { id: 'breaks', station: 'Triple Z 102.1', title: 'Smoko Break', artist: 'DJ Sausage Roll', bpm: 132, style: 'breaks' },
  { id: 'hop', station: 'Chill 94.5', title: 'Corner Store', artist: 'MC Flat White', bpm: 90, style: 'hop' },
  { id: 'chase', station: '', title: 'Pursuit', artist: '', bpm: 150, style: 'chase' },
];

function stereo(sec) { return [buf(sec), buf(sec)]; }
function put(out, t, s, amp, pan = 0) { const l = amp * Math.min(1, 1 - pan), r = amp * Math.min(1, 1 + pan); mixIn(out[0], t, s, l, 1); mixIn(out[1], t, s, r, 1); }

export function renderSong(id, bars = 16) {
  const song = SONGS.find(s => s.id === id), spb = 60 / song.bpm, st = spb / 4, bar = spb * 4;
  const out = stereo(bar * bars), r = noiseGen(id.length * 977);
  const at = (b, s) => b * bar + s * st;
  const pat = (b, p, fn) => { for (let i = 0; i < 16; i++) if (p[i] !== '.') fn(at(b, i), p[i], i); };

  if (song.style === 'punk') {
    const A = [40, 40, 45, 47, 40, 40, 45, 47], B = [48, 43, 45, 47, 48, 43, 50, 47];
    const mel = [[76, 0, 4], [74, 4, 2], [72, 6, 2], [71, 8, 6], [74, 16, 4], [71, 20, 4], [67, 24, 6], [72, 32, 4], [76, 36, 4], [81, 40, 6], [79, 48, 4], [78, 52, 4], [75, 56, 8]];
    for (let b = 0; b < bars; b++) {
      const sec = b % 16, ch = sec < 8 ? A[sec] : B[sec - 8], chorus = sec >= 8;
      if (sec % 4 === 0) put(out, at(b, 0), CR(), 0.35, 0.3);
      pat(b, chorus ? 'x...x.x.x...x.x.' : 'x.....x.x.x.....', t => put(out, t, K(), 0.9));
      pat(b, sec % 8 === 7 ? '....x.......xxxx' : '....x.......x...', t => put(out, t, S(), 0.7));
      pat(b, 'x.x.x.x.x.x.x.x.', (t, _, i) => put(out, t, chorus ? OH() : Hh(), chorus ? 0.07 : i % 4 ? 0.14 : 0.22, -0.3));
      for (let i = 0; i < 16; i += 2) {
        const open = chorus || i === 0 || (sec % 2 && i >= 12);
        const g = note(open ? 'gtr' : 'mute', ch + 12, st * 2);
        const lv = chorus ? 0.3 : open ? 0.36 : 0.5; put(out, at(b, i), g, lv, -0.7); put(out, at(b, i) + 0.012, g, lv * 0.9, 0.7);
        put(out, at(b, i), note('bass', ch, st * 1.8), 0.55);
      }
      if (chorus && sec % 4 === 0) for (const [m, s, d] of mel) if (b + s / 16 < bars) put(out, at(b, s), note('lead', m, d * st), 0.5, 0.1);
      if (!chorus && sec % 2 === 1) for (const [m, s] of [[64, 8], [67, 10], [71, 12], [69, 14]]) put(out, at(b, s), note('pluck', m + 12, 0.5), 0.35, 0.4);
    }
  } else if (song.style === 'breaks' || song.style === 'chase') {
    const chasey = song.style === 'chase';
    const roots = chasey ? [38, 38, 41, 37] : [40, 40, 43, 45];
    const acid = chasey ? [0, 0, 12, 0, 3, 0, 12, 0, 0, 10, 0, 12, 1, 0, 12, 3] : [0, -1, 0, 12, -1, 0, 10, -1, 0, -1, 7, 0, -1, 12, 3, 5];
    for (let b = 0; b < bars; b++) {
      const sec = b % 16, root = roots[(sec >> 1) % 4], full = sec >= 2 || chasey;
      if (sec % 4 === 0) put(out, at(b, 0), CR(), 0.3, -0.3);
      pat(b, sec % 2 ? 'x.x.......xx..x.' : 'x.x.......x.....', t => put(out, t, K(), 1));
      pat(b, sec % 4 === 3 ? '....x..x.x..xxxx' : '....x..x.x..x..x', (t, _, i) => put(out, t, S(), i === 4 || i === 12 ? 0.8 : 0.3, i % 3 ? 0.15 : -0.15));
      pat(b, 'xxxxxxxxxxxxxxxx', (t, _, i) => put(out, t + (i % 2) * st * 0.12, i % 4 === 2 ? OH() : Hh(), i % 4 === 2 ? 0.1 : 0.14, 0.35));
      if (full) acid.forEach((n, i) => { if (n >= 0) put(out, at(b, i), note('acid', root + 12 + n, st * 0.9), 0.4, -0.2 + (i % 4) * 0.13); });
      pat(b, 'x.....x...x.....', t => put(out, t, note('sub', root, st * 3), 0.6));
      if (sec % 2 === 0 || chasey) for (const s of chasey ? [0, 3, 6] : [0, 3]) for (const k of [12, 15, 19, 24]) put(out, at(b, s + (sec % 4 === 2 ? 8 : 0)), note('stab', root + k + 12, st * 1.5), 0.16, k % 2 ? 0.5 : -0.5);
      if (sec >= 8 && !chasey) { const mel = [76, 79, 83, 81, 79, 76, 74, 76]; for (let i = 0; i < 4; i++) put(out, at(b, i * 4 + 2), note('lead', mel[(i + sec * 2) % 8], st * 1.6), 0.22, 0.3); }
      if (chasey && sec % 2 === 1) for (let i = 0; i < 8; i++) put(out, at(b, i * 2), note('pluck', root + 36 + [0, 3, 7, 6][i % 4], 0.5), 0.3, i % 2 ? 0.6 : -0.6);
    }
  } else {
    const prog = [[45, [57, 60, 64, 67]], [41, [57, 60, 64, 65]], [43, [55, 59, 62, 65]], [40, [55, 59, 62, 64]]];
    for (let b = 0; b < bars; b++) {
      const sec = b % 16, [root, ch] = prog[sec % 4], sw = i => (i % 2 ? st * 0.18 : 0);
      pat(b, sec % 2 ? 'x......x..x....x' : 'x......x.x......', (t, _, i) => put(out, t + sw(i), K(), 0.95));
      pat(b, '....x.......x...', t => { put(out, t, S(), 0.6); put(out, t, CL(), 0.3); });
      pat(b, 'x.x.x.x.x.x.x.xx', (t, _, i) => put(out, t + sw(i), Hh(), 0.12 + (i % 4 === 0 ? 0.08 : 0), 0.3));
      for (const [s, d] of [[0, 6], [7, 3], [10, 5]]) ch.forEach((m, k) => put(out, at(b, s) + k * 0.012, note('keys', m, st * d), 0.2, (k - 1.5) * 0.3));
      put(out, at(b, 0), note('sub', root - 12, st * 5), 0.6); put(out, at(b, 7), note('sub', root - 12, st * 2), 0.5); put(out, at(b, 10), note('sub', root - 5, st * 4), 0.5);
      if (sec >= 4) { const scale = [69, 72, 74, 76, 79, 81]; for (let i = 0; i < 16; i += 2) if (r() > 0.45) put(out, at(b, i), note(sec >= 8 ? 'lead' : 'pluck', scale[Math.abs(r() * 5.99) | 0], st * 1.8), sec >= 8 ? 0.16 : 0.4, -0.3); }
    }
  }
  // gentle bus glue and normalise
  let peak = 1e-6;
  for (const c of out) for (let i = 0; i < c.length; i++) { c[i] = Math.tanh(c[i] * 0.9); peak = Math.max(peak, Math.abs(c[i])); }
  for (const c of out) for (let i = 0; i < c.length; i++) c[i] *= 0.89 / peak;
  noteCache.clear();
  return out;
}
