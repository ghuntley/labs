// Tiny offline synthesizer. Every sound in the game is rendered to PCM here,
// in a worker in the browser or in Node for capture.
export const RATE = 32000;
const TAU = Math.PI * 2;
export const mtof = m => 440 * 2 ** ((m - 69) / 12);

let seed = 22222;
export const reseed = s => { seed = s >>> 0 || 1; };
export const noise = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 2147483648 - 1; };

export const buf = sec => new Float32Array(Math.ceil(sec * RATE));

// Band-limited-ish oscillators by phase (0..1).
const sq = (p, d = 0.5) => ((p % 1) < d ? 1 : -1);
const tri = p => { p %= 1; return p < 0.5 ? p * 4 - 1 : 3 - p * 4; };
const saw = p => (p % 1) * 2 - 1;
const sin = p => Math.sin(p * TAU);
// soft square: a few odd harmonics, gentler on the ears
const table = fn => { const N = 2048, t = new Float32Array(N + 1); for (let i = 0; i <= N; i++) t[i] = fn(i / N); return p => { const x = (p - Math.floor(p)) * N, i = x | 0; return t[i] + (t[i + 1] - t[i]) * (x - i); }; };
const softT = {};
const soft = (p, n = 4) => (softT[n] ??= table(q => { let v = 0; for (let k = 1; k <= n * 2; k += 2) v += Math.sin(q * TAU * k) / k; return v * 0.9; }))(p);
const pulse = table(q => { let v = 0; for (let k = 1; k <= 7; k++) v += (Math.sin(Math.PI * k * 0.25) / k) * Math.cos(q * TAU * k); return v * 1.4; });
const warm = table(q => { let v = 0; for (let k = 1; k <= 10; k++) v += Math.sin(q * TAU * k) / (k * (1 + k * 0.15)); return v * 0.8; });
export const OSC = { sq, tri, saw, sin, soft, pulse, warm };

/**
 * Render one voice into out at time t0.
 * f: Hz or fn(t01, t) ; wave ; env via a (attack) and curve ; len seconds
 */
export function tone(out, t0, len, f, { wave = sin, vol = 0.5, a = 0.004, d = 3, hold = 0, vib = 0, vibHz = 6, lp = 0, fm = 0, fmRatio = 2, fmDecay = 6, rel = 0.01, shape } = {}) {
  const i0 = Math.floor(t0 * RATE), n = Math.floor(len * RATE);
  let ph = 0, mph = 0, z = 0;
  const fn = typeof f === 'function' ? f : null;
  const k = lp ? 1 - Math.exp((-TAU * lp) / RATE) : 1;
  for (let i = 0; i < n; i++) {
    const j = i0 + i; if (j >= out.length) break;
    const t = i / RATE, u = i / n;
    let fr = fn ? fn(u, t) : f;
    if (vib) fr *= 1 + vib * Math.sin(t * vibHz * TAU);
    ph += fr / RATE;
    let v;
    if (fm) { mph += (fr * fmRatio) / RATE; v = Math.sin(ph * TAU + fm * Math.exp(-t * fmDecay) * Math.sin(mph * TAU)); }
    else v = wave(ph);
    if (lp) { z += (v - z) * k; v = z; }
    let e = t < a ? t / a : shape ? shape(u, t) : t < a + hold ? 1 : Math.exp(-(t - a - hold) * d * (1 / Math.max(len, 0.03)) * 1.6);
    const left = (n - i) / RATE; if (left < rel) e *= left / rel;
    if (j >= 0) out[j] += v * e * vol;
  }
  return out;
}
// Filtered noise burst. fc: Hz or fn(u). type lp|hp|bp
export function hiss(out, t0, len, { vol = 0.4, fc = 2000, type = 'bp', q = 1, a = 0.002, d = 4, shape, am = 0, amDepth = 0 } = {}) {
  const i0 = Math.floor(t0 * RATE), n = Math.floor(len * RATE);
  let low = 0, band = 0; const fn = typeof fc === 'function' ? fc : null, damp = 1 / q;
  for (let i = 0; i < n; i++) {
    const j = i0 + i; if (j >= out.length) break;
    const t = i / RATE, u = i / n;
    const F = Math.min(0.95, 2 * Math.sin((Math.PI * Math.min(fn ? fn(u) : fc, 7000)) / RATE));
    const x = noise();
    low += F * band; const high = x - low - damp * band; band += F * high;
    const v = type === 'lp' ? low : type === 'hp' ? high : band;
    let e = t < a ? t / a : shape ? shape(u, t) : Math.exp(-u * d);
    if (am) e *= 1 - amDepth * (0.5 + 0.5 * Math.sin(t * am * TAU));
    const left = (n - i) / RATE; if (left < 0.008) e *= left / 0.008;
    if (j >= 0) out[j] += v * e * vol;
  }
  return out;
}
const glide = (a, b, c = 1) => u => a * (b / a) ** (u ** c);
function norm(b, peak = 0.8) { let m = 0; for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i])); if (m > 0) for (let i = 0; i < b.length; i++) b[i] *= peak / m; return b; }
const S = (len, fn, peak = 0.8) => () => { const b = buf(len); fn(b); return norm(b, peak); };
const arp = (b, notes, step, o = {}, len = 0.18, t0 = 0) => notes.forEach((m, i) => tone(b, t0 + i * step, o.len ?? len, mtof(m), { wave: p => pulse(p), vol: 0.3, d: 3, ...o }));
const bell = (b, t, m, len = 0.5, vol = 0.3) => tone(b, t, len, mtof(m), { fm: 2.2, fmRatio: 3.5, fmDecay: 9, vol, d: 3.5 });
const marimba = (b, t, m, len = 0.3, vol = 0.4) => { tone(b, t, len, mtof(m), { fm: 1.5, fmRatio: 4, fmDecay: 40, vol, d: 4 }); };

// Gibberish syllables for the giants: a buzzy source through two formants.
const VOWELS = [[800, 1200], [500, 1900], [320, 2300], [500, 900], [350, 800], [650, 1700]];
function voice(base, n, mood = 0, seedv = 1) {
  return S(n * 0.085 + 0.08, b => {
    reseed(seedv * 977);
    for (let s = 0; s < n; s++) {
      const [f1, f2] = VOWELS[Math.floor((noise() * 0.5 + 0.5) * 5.99)];
      const p0 = base * (1 + noise() * 0.12 + mood * (s / n) * 0.35), len = 0.075 + (noise() * 0.5 + 0.5) * 0.03, t0 = s * 0.082;
      const i0 = Math.floor(t0 * RATE), N = Math.floor(len * RATE);
      let ph = 0, l1 = 0, b1 = 0, l2 = 0, b2 = 0;
      const F1 = 2 * Math.sin((Math.PI * f1) / RATE), F2 = 2 * Math.sin((Math.PI * f2) / RATE);
      for (let i = 0; i < N && i0 + i < b.length; i++) {
        const u = i / N; ph += (p0 * (1 + 0.08 * Math.sin(u * 3))) / RATE;
        const x = saw(ph) + noise() * 0.05;
        l1 += F1 * b1; b1 += F1 * (x - l1 - 0.25 * b1); l2 += F2 * b2; b2 += F2 * (x - l2 - 0.3 * b2);
        b[i0 + i] += (b1 + b2 * 0.6 + x * 0.08) * Math.sin(Math.PI * u) ** 0.7;
      }
    }
  }, 0.6);
}

export const BANK = {
  jump: [0, 1, 2].map(i => S(0.16, b => { tone(b, 0, 0.15, glide(280 + i * 30, 620 + i * 50, 0.7), { wave: tri, vol: 0.6, d: 2 }); tone(b, 0, 0.1, glide(300 + i * 30, 600), { wave: pulse, vol: 0.12, d: 3 }); }, 0.5)),
  jump2: S(0.22, b => { tone(b, 0, 0.2, u => 400 + 600 * u + Math.sin(u * 40) * 60, { wave: tri, d: 2 }); }, 0.5),
  land: [0, 1].map(i => S(0.1, b => { reseed(5 + i); tone(b, 0, 0.09, glide(150, 60), { vol: 0.8, d: 4 }); hiss(b, 0, 0.05, { fc: 900, type: 'lp', vol: 0.5 }); }, 0.45)),
  step: [0, 1, 2].map(i => S(0.05, b => { reseed(50 + i); tone(b, 0, 0.04, glide(500 + i * 80, 300), { d: 4, wave: tri }); }, 0.25)),
  // the signature: a piezo chirp with a throat
  beep: [0, 1, 2].map(i => S(0.24, b => {
    const f = [1568, 1760, 1661][i];
    tone(b, 0, 0.07, glide(f * 0.8, f), { wave: p => sq(p, 0.3), vol: 0.25, hold: 0.04, d: 3, lp: 5000 });
    tone(b, 0.085, 0.13, u => f * 1.26 * (1 + 0.03 * Math.sin(u * 30)) * (u > 0.7 ? 1 + (u - 0.7) * 0.5 : 1), { wave: p => sq(p, 0.3), vol: 0.25, hold: 0.07, d: 3, lp: 5000 });
    tone(b, 0, 0.2, glide(500, 800), { wave: tri, vol: 0.25, d: 3 });
  }, 0.55)),
  honk: S(0.5, b => { for (const [f, dt] of [[233, 0], [294, 0.005], [349, 0.01]]) tone(b, dt, 0.45, u => f * (u < 0.1 ? 0.9 + u : 1), { wave: saw, vol: 0.3, hold: 0.28, d: 6, lp: 2200, vib: 0.01, vibHz: 30 }); }, 0.7),
  kick: [0, 1, 2].map(i => S(0.18, b => { reseed(90 + i); hiss(b, 0, 0.17, { fc: u => 600 + 2600 * Math.sin(u * Math.PI) + i * 200, q: 1.5, vol: 0.8, shape: u => Math.sin(u * Math.PI) }); tone(b, 0, 0.08, glide(220, 110), { vol: 0.4 }); }, 0.5)),
  bonk: [0, 1].map(i => S(0.2, b => { tone(b, 0, 0.18, glide(190 + i * 25, 120), { fm: 3, fmRatio: 1.41, fmDecay: 30, vol: 0.8, d: 4 }); tone(b, 0, 0.05, 1200, { wave: tri, vol: 0.2, d: 5 }); }, 0.7)),
  click: S(0.08, b => { reseed(3); hiss(b, 0, 0.015, { fc: 3500, vol: 1, type: 'hp' }); tone(b, 0, 0.03, 900, { wave: p => sq(p), vol: 0.3, d: 5 }); hiss(b, 0.04, 0.02, { fc: 2500, vol: 0.6 }); }, 0.6),
  press: S(0.4, b => { reseed(8); hiss(b, 0, 0.03, { fc: 3000, vol: 1 }); tone(b, 0, 0.15, glide(160, 50), { vol: 1, d: 4 }); arp(b, [84, 91], 0.06, { wave: p => sq(p), vol: 0.18, lp: 5000 }, 0.12, 0.05); }, 0.75),
  steer: S(0.2, b => { arp(b, [79, 86], 0.05, { vol: 0.3 }, 0.12); tone(b, 0, 0.12, glide(400, 1200), { wave: tri, vol: 0.3 }); }, 0.55),
  refuse: S(0.16, b => { tone(b, 0, 0.07, 180, { wave: p => soft(p), vol: 0.4, hold: 0.04 }); tone(b, 0.08, 0.07, 150, { wave: p => soft(p), vol: 0.4, hold: 0.04 }); }, 0.35),
  hack: S(0.4, b => { reseed(12); for (let i = 0; i < 9; i++) tone(b, i * 0.03, 0.035, 400 + ((i * 733) % 1800), { wave: p => sq(p, 0.25), vol: 0.25, hold: 0.02 }); tone(b, 0.05, 0.3, glide(200, 2400), { wave: saw, vol: 0.15, lp: 3000 }); }, 0.5),
  eat: [0, 1, 2].map(i => S(0.26, b => { reseed(30 + i * 7); for (let k = 0; k < 3; k++) { hiss(b, k * 0.075, 0.06, { fc: 1400 + k * 300 + i * 200, q: 1.2, vol: 0.9, d: 5 }); tone(b, k * 0.075, 0.06, glide(300 + k * 60, 180), { vol: 0.5, wave: tri }); } }, 0.6)),
  coin: S(0.35, b => { tone(b, 0, 0.3, mtof(84), { fm: 1.2, fmRatio: 2, fmDecay: 12, vol: 0.5, d: 4 }); tone(b, 0, 0.08, mtof(96), { wave: tri, vol: 0.15 }); }, 0.5),
  catch: S(0.4, b => { bell(b, 0, 88, 0.35, 0.4); bell(b, 0.05, 95, 0.3, 0.25); }, 0.5),
  bop: S(0.22, b => { tone(b, 0, 0.2, u => 260 + 300 * Math.sin(Math.min(1, u * 1.5) * 1.6), { vol: 0.8, d: 3 }); hiss(b, 0, 0.02, { fc: 2000, vol: 0.4 }); }, 0.65),
  poop: [0, 1].map(i => S(0.32, b => { reseed(70 + i); tone(b, 0, 0.16, u => 140 - 60 * u + Math.sin(u * 90) * 30 + i * 15, { wave: saw, vol: 0.5, lp: 900, hold: 0.08, d: 4 }); tone(b, 0.17, 0.12, glide(300, 900, 0.5), { vol: 0.6, d: 3 }); }, 0.65)),
  splat: [0, 1, 2].map(i => S(0.3, b => { reseed(200 + i); hiss(b, 0, 0.22, { fc: u => 3000 - 2400 * u, q: 2, vol: 1, d: 5 }); tone(b, 0, 0.12, glide(500 + i * 80, 70), { vol: 0.9, d: 3 }); tone(b, 0.06, 0.1, glide(300, 1000), { vol: 0.3 }); }, 0.8)),
  pop: S(0.12, b => tone(b, 0, 0.1, glide(400, 1400, 0.4), { vol: 0.8, d: 4 }), 0.55),
  boom: S(1.0, b => { reseed(4); hiss(b, 0, 0.95, { fc: u => 2500 * (1 - u) ** 2 + 120, type: 'lp', vol: 1, d: 4 }); tone(b, 0, 0.6, glide(120, 32), { vol: 1, d: 3 }); }, 0.95),
  hurt: S(0.45, b => { tone(b, 0, 0.4, u => 700 - 450 * u + Math.sin(u * 60) * 50, { wave: pulse, vol: 0.4, d: 2, lp: 3500 }); tone(b, 0, 0.12, glide(200, 60), { vol: 0.9 }); hiss(b, 0, 0.1, { fc: 1500, vol: 0.6 }); }, 0.8),
  waveWarn: S(0.7, b => { for (let i = 0; i < 6; i++) tone(b, i * 0.1, 0.09, glide(200 + i * 40, 500 + i * 60), { vol: 0.5 }); reseed(2); hiss(b, 0, 0.7, { fc: 500, vol: 0.5, shape: u => u }); }, 0.5),
  wave: S(1.5, b => { reseed(44); hiss(b, 0, 1.5, { fc: u => 400 + 2200 * Math.sin(u * Math.PI), q: 0.7, vol: 1, shape: u => Math.sin(u * Math.PI) ** 0.8, am: 9, amDepth: 0.3 }); hiss(b, 0, 1.4, { fc: 300, type: 'lp', vol: 0.8, shape: u => Math.sin(u * Math.PI) }); for (let i = 0; i < 10; i++) tone(b, 0.1 + i * 0.11, 0.07, glide(300 + ((i * 97) % 300), 900), { vol: 0.15 }); }, 0.7),
  splash: S(0.5, b => { reseed(45); hiss(b, 0, 0.45, { fc: u => 3500 - 2500 * u, vol: 1, d: 4 }); tone(b, 0, 0.3, glide(600, 150), { wave: tri, vol: 0.4 }); }, 0.7),
  warn: S(0.3, b => { tone(b, 0, 0.1, 1320, { wave: p => soft(p, 3), vol: 0.4, hold: 0.06 }); tone(b, 0.14, 0.12, 1320, { wave: p => soft(p, 3), vol: 0.4, hold: 0.07 }); }, 0.4),
  needle: S(0.4, b => { tone(b, 0, 0.35, glide(2400, 1800), { fm: 3, fmRatio: 2.76, fmDecay: 10, vol: 0.4, d: 4 }); tone(b, 0, 0.1, glide(300, 80), { vol: 0.8 }); }, 0.65),
  thud: S(0.5, b => { reseed(6); tone(b, 0, 0.4, glide(130, 38), { vol: 1, d: 3.5 }); hiss(b, 0, 0.2, { fc: 700, type: 'lp', vol: 0.9, d: 5 }); }, 0.9),
  knock: S(0.2, b => { tone(b, 0, 0.15, glide(420, 300), { fm: 2, fmRatio: 2.4, fmDecay: 40, vol: 0.8, d: 5 }); }, 0.7),
  rattle: S(1.6, b => { reseed(17); for (let i = 0; i < 22; i++) { const t = i * 0.068; hiss(b, t, 0.05, { fc: 2500 + (i % 3) * 900, q: 2, vol: 0.7 * Math.sin((i / 22) * Math.PI) + 0.1, d: 5 }); tone(b, t, 0.05, 180 + (i % 4) * 50, { vol: 0.4, wave: tri }); } }, 0.6),
  zap: S(0.35, b => { reseed(23); tone(b, 0, 0.3, u => 1800 - 1500 * u + Math.sin(u * 200) * 200, { wave: saw, vol: 0.4, d: 3 }); hiss(b, 0, 0.25, { fc: 4000, type: 'hp', vol: 0.5 }); }, 0.55),
  power: S(0.3, b => arp(b, [76, 83, 88, 95], 0.045, { vol: 0.3, wave: tri }, 0.14), 0.5),
  good: S(0.8, b => { arp(b, [72, 76, 79, 84], 0.07, { vol: 0.25 }, 0.2); [84, 88, 91].forEach(m => bell(b, 0.28, m, 0.5, 0.22)); tone(b, 0.28, 0.4, mtof(72), { wave: tri, vol: 0.4 }); }, 0.7),
  yes: S(0.4, b => { arp(b, [76, 79, 84], 0.06, { vol: 0.3 }, 0.2); }, 0.55),
  learn: S(1.0, b => { [72, 76, 79, 83, 86, 91].forEach((m, i) => bell(b, i * 0.07, m + 12, 0.5, 0.2)); }, 0.55),
  goal: S(0.7, b => { arp(b, [79, 84, 88], 0.08, { vol: 0.25, wave: tri }, 0.3); bell(b, 0.24, 91, 0.45, 0.3); }, 0.55),
  mult: S(0.25, b => arp(b, [84, 91], 0.05, { vol: 0.3, wave: tri }, 0.16), 0.4),
  arrive: S(0.4, b => { marimba(b, 0, 67, 0.25); marimba(b, 0.1, 74, 0.3); }, 0.5),
  tick: S(0.05, b => tone(b, 0, 0.04, 1800, { wave: tri, d: 5 }), 0.3),
  resist: S(0.35, b => { tone(b, 0, 0.14, 233, { wave: saw, lp: 1200, vol: 0.5, hold: 0.1 }); tone(b, 0.16, 0.18, 185, { wave: saw, lp: 1200, vol: 0.5, hold: 0.12 }); }, 0.55),
  busted: S(1.1, b => { [0, 0.16, 0.32].forEach((t, i) => [55, 58, 61].forEach(m => tone(b, t, i === 2 ? 0.75 : 0.14, mtof(m - (i === 2 ? 1 : 0)), { wave: saw, lp: 1800, vol: 0.25, hold: i === 2 ? 0.3 : 0.08, d: 3 }))); tone(b, 0.32, 0.6, glide(110, 40), { vol: 0.8 }); }, 0.85),
  ahem: voice(190, 2, -0.5, 4),
  creak: S(0.7, b => { tone(b, 0, 0.65, u => 90 + 50 * Math.sin(u * 3) + noise() * 8, { wave: p => sq(p, 0.1), vol: 0.5, lp: 1400, shape: u => Math.sin(u * Math.PI) * (0.6 + 0.4 * Math.sin(u * 80)) }); }, 0.45),
  cheer: S(1.8, b => { reseed(77); for (let k = 0; k < 7; k++) hiss(b, k * 0.03, 1.6, { fc: 500 + k * 260, q: 3, vol: 0.5, shape: (u, t) => Math.min(1, t * 6) * (1 - u) ** 1.5 * (0.7 + 0.3 * Math.sin(t * (11 + k * 3) + k)) }); for (let i = 0; i < 40; i++) hiss(b, (noise() * 0.5 + 0.5) * 1.4, 0.02, { fc: 1800, vol: 0.5, d: 5 }); }, 0.6),
  aww: S(0.9, b => { reseed(78); for (let k = 0; k < 5; k++) tone(b, 0, 0.85, u => (260 + k * 23) * (1 - u * 0.25), { wave: saw, lp: 800, vol: 0.2, shape: u => Math.sin(u * Math.PI) }); }, 0.4),
  faint: S(1.3, b => { [67, 66, 65, 64].forEach((m, i) => tone(b, i * 0.24, i === 3 ? 0.55 : 0.22, mtof(m), { wave: p => soft(p, 5), vol: 0.35, hold: 0.12, d: 2, vib: i === 3 ? 0.02 : 0, vibHz: 7, lp: 2000 })); }, 0.65),
  win: S(1.8, b => { arp(b, [72, 72, 72, 76, 79, 76, 79], 0.1, { vol: 0.22 }, 0.14); [72, 76, 79, 84].forEach(m => tone(b, 0.72, 1.0, mtof(m), { wave: pulse, vol: 0.14, hold: 0.4, d: 3, vib: 0.006 })); [84, 88, 91, 96].forEach((m, i) => bell(b, 0.72 + i * 0.06, m, 0.8, 0.15)); tone(b, 0.72, 0.9, mtof(48), { wave: tri, vol: 0.5, hold: 0.3 }); }, 0.75),
  evolve: S(2.2, b => { for (let i = 0; i < 24; i++) tone(b, 1.3 * (1 - (1 - i / 24) ** 1.5) * 0.95, 0.1, mtof(60 + [0, 4, 7, 11, 12, 14][i % 6] + Math.floor(i / 6) * 5), { wave: pulse, vol: 0.18 }); reseed(9); hiss(b, 0, 1.3, { fc: u => 300 + 4000 * u * u, vol: 0.4, shape: u => u * u }); [60, 64, 67, 72, 76].forEach(m => tone(b, 1.3, 0.9, mtof(m), { wave: p => soft(p, 3), vol: 0.18, hold: 0.2 })); [84, 91, 96].forEach((m, i) => bell(b, 1.3 + i * 0.05, m, 0.8, 0.2)); tone(b, 1.3, 0.5, glide(150, 40), { vol: 0.7 }); }, 0.8),
  zoom: S(0.9, b => { arp(b, [60, 64, 67, 72, 76, 79, 84, 88, 91, 96], 0.05, { vol: 0.22 }, 0.2); }, 0.6),
  ui: S(0.07, b => tone(b, 0, 0.06, glide(700, 1000), { wave: tri, d: 3 }), 0.35),
  back: S(0.08, b => tone(b, 0, 0.07, glide(700, 450), { wave: tri, d: 3 }), 0.35),
  stun: S(0.3, b => tone(b, 0, 0.28, u => 900 + Math.sin(u * 25) * 300, { vol: 0.4, wave: tri }), 0.35),
  spawn: S(0.3, b => { for (let i = 0; i < 3; i++) tone(b, i * 0.08, 0.08, glide(150 + i * 50, 400 + i * 80), { vol: 0.5 }); }, 0.4),
  v_duncan: [0, 1, 2, 3].map(i => voice(330, 4 + (i % 3), [0.5, -0.3, 0.8, 0][i], i + 1)),
  v_tank: [0, 1, 2].map(i => voice(520, 3 + i, [0.8, 0.2, -0.4][i], i + 11)),
  v_pruitt: [0, 1, 2].map(i => voice(210, 5, [-0.5, 0, -0.2][i], i + 21)),
  v_dad: [0, 1].map(i => voice(105, 4, [-0.3, 0.2][i], i + 31)),
  v_nan: [0, 1].map(i => voice(280, 5, [0.3, -0.3][i], i + 41)),
};
