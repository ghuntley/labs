// Offline synthesis. Every sound in the game is rendered to PCM here.
export let RATE = 32000;
export const setRate = r => { RATE = r; };
const TAU = Math.PI * 2;
export const hz = m => 440 * 2 ** ((m - 69) / 12);
let seed = 22222;
export const reseed = s => { seed = (Math.imul(s, 2654435761) >>> 0) || 1; };
export const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
const nz = () => rnd() * 2 - 1;
export const buf = sec => new Float32Array(Math.max(1, Math.ceil(sec * RATE)));

// band-limited-ish wavetables
const tables = new Map();
function table(name) {
  let t = tables.get(name); if (t) return t;
  const N = 2048; t = new Float32Array(N + 1);
  const H = { sine: k => (k === 1 ? 1 : 0), saw: k => (k <= 24 ? 1 / k : 0), soft: k => (k <= 10 ? 1 / (k * k * 0.6 + 0.4) : 0), square: k => (k % 2 && k < 24 ? 1 / k : 0), pulse: k => (k < 20 ? Math.sin(k * Math.PI * 0.25) / k : 0), tri: k => (k % 2 && k < 12 ? ((k >> 1) % 2 ? -1 : 1) / (k * k) : 0), organ: k => [0, 1, 0.6, 0.4, 0.3, 0, 0.2, 0, 0.15][k] || 0 }[name];
  let pk = 0; for (let k = 1; k <= 24; k++) { const a = H(k); if (!a) continue; for (let i = 0; i < N; i++) t[i] += a * Math.sin((TAU * k * i) / N); }
  for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(t[i])); for (let i = 0; i < N; i++) t[i] /= pk; t[N] = t[0];
  tables.set(name, t); return t;
}

// Subtractive voice with a swept two-pole lowpass.
export function tone(o, t0, len, f, p = {}) {
  const { w = 'saw', v = 0.3, a = 0.005, d = 0.2, s = 0.6, r = 0.08, cut = 3000, env = 0, fd = 0.15, q = 0.3, det = 0, to = 0, glide = 0, vib = 0, vr = 5.5, drive = 0 } = p;
  const tb = table(w), i0 = Math.floor(t0 * RATE), n = Math.floor((len + r) * RATE), nl = len * RATE;
  let p1 = rnd(), p2 = rnd(), p3 = rnd(), lo = 0, bp = 0, F = 0.5;
  const dt1 = 1, dt2 = 2 ** (det / 1200), dt3 = 2 ** (-det / 1200), damp = 1.4 - q * 1.2;
  const voices = det ? 3 : 1, g = v / (det ? 1.8 : 1);
  for (let i = 0; i < n; i++) {
    const j = i0 + i; if (j >= o.length) break; if (j < 0) continue;
    const t = i / RATE;
    let fr = f;
    if (to) fr = f * (to / f) ** Math.min(1, t / (glide || len));
    if (vib) fr *= 1 + vib * Math.sin(t * vr * TAU) * Math.min(1, t * 4);
    const inc = fr / RATE;
    p1 += inc * dt1; p1 -= p1 | 0; let x = tb[(p1 * 2048) | 0];
    if (voices > 1) { p2 += inc * dt2; p2 -= p2 | 0; p3 += inc * dt3; p3 -= p3 | 0; x += tb[(p2 * 2048) | 0] + tb[(p3 * 2048) | 0]; }
    if ((i & 15) === 0) { const c = Math.min(RATE * 0.16, cut + env * Math.exp(-t / fd)); F = 2 * Math.sin((Math.PI * c) / RATE); }
    lo += F * bp; const hi = x - lo - damp * bp; bp += F * hi; x = lo;
    if (drive) x = Math.tanh(x * drive);
    let e = t < a ? t / a : s + (1 - s) * Math.exp(-(t - a) / d);
    if (i > nl) e *= Math.max(0, 1 - (i - nl) / (r * RATE));
    o[j] += x * e * g;
  }
  return o;
}
export function fm(o, t0, len, f, { v = 0.3, I = 2, ratio = 2, dec = 5, idec = 8, a = 0.003, to = 0 } = {}) {
  const i0 = Math.floor(t0 * RATE), n = Math.floor(len * RATE); let pc = 0, pm = 0;
  for (let i = 0; i < n; i++) { const j = i0 + i; if (j >= o.length) break; const t = i / RATE, fr = to ? f * (to / f) ** (i / n) : f; pc += (fr / RATE) * TAU; pm += ((fr * ratio) / RATE) * TAU; const e = Math.min(1, t / a) * Math.exp(-t * dec) * Math.min(1, (n - i) / 200); if (j >= 0) o[j] += Math.sin(pc + I * Math.exp(-t * idec) * Math.sin(pm)) * e * v; }
  return o;
}
export function noise(o, t0, len, { v = 0.3, f = 2000, to = 0, type = 'bp', q = 1, a = 0.002, dec = 6, hold = 0, shape = null } = {}) {
  const i0 = Math.floor(t0 * RATE), n = Math.floor(len * RATE), damp = 1 / q; let lo = 0, bp = 0, F = 0;
  for (let i = 0; i < n; i++) {
    const j = i0 + i; if (j >= o.length) break; const u = i / n, t = i / RATE;
    if ((i & 15) === 0) F = Math.min(1, 2 * Math.sin((Math.PI * Math.min(RATE * 0.16, to ? f * (to / f) ** u : f)) / RATE));
    lo += F * bp; const hi = nz() - lo - damp * bp; bp += F * hi;
    const x = type === 'lp' ? lo : type === 'hp' ? hi : bp;
    let e = shape ? shape(u) : Math.min(1, t / a) * (t < hold ? 1 : Math.exp(-(t - hold) * dec));
    e *= Math.min(1, (n - i) / 150);
    if (j >= 0) o[j] += x * e * v;
  }
  return o;
}
// Formant voice for barks, meows and howls. keys: [[u, f0, F1, F2, amp], ...]
export function voice(o, t0, len, keys, { v = 0.5, rough = 0, breath = 0.1, q = 5 } = {}) {
  const i0 = Math.floor(t0 * RATE), n = Math.floor(len * RATE); let ph = 0, l1 = 0, b1 = 0, l2 = 0, b2 = 0, l3 = 0, b3 = 0, k = 0, A = 0, B = 0, f0 = 100, amp = 0, jit = 0;
  const C3 = 2 * Math.sin((Math.PI * 2800) / RATE), dm = 1 / q;
  for (let i = 0; i < n; i++) {
    const j = i0 + i; if (j >= o.length) break; const u = i / n;
    if ((i & 15) === 0) {
      while (k < keys.length - 2 && keys[k + 1][0] < u) k++;
      const P = keys[k], Q = keys[k + 1], w = Math.min(1, Math.max(0, (u - P[0]) / (Q[0] - P[0] || 1))), L = c => P[c] + (Q[c] - P[c]) * w;
      jit = jit * 0.95 + nz() * 0.05; f0 = L(1) * (1 + jit * rough); A = 2 * Math.sin((Math.PI * L(2)) / RATE); B = 2 * Math.sin((Math.PI * Math.min(L(3), 6000)) / RATE); amp = L(4);
    }
    ph += f0 / RATE; ph -= ph | 0;
    const src = (ph < 0.4 ? Math.sin((ph / 0.4) * Math.PI) : -0.3 * Math.sin(((ph - 0.4) / 0.6) * Math.PI)) * 1.5 + (1 - ph * 2) * 0.4 + nz() * breath;
    l1 += A * b1; b1 += A * (src - l1 - dm * b1); l2 += B * b2; b2 += B * (src - l2 - dm * b2); l3 += C3 * b3; b3 += C3 * (src - l3 - 0.3 * b3);
    if (j >= 0) o[j] += Math.tanh((b1 + b2 * 0.7 + b3 * 0.25) * 0.5) * amp * v * Math.min(1, (n - i) / 100);
  }
  return o;
}
export function norm(b, peak = 0.8) { let m = 1e-6; for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i])); const g = peak / m; for (let i = 0; i < b.length; i++) b[i] *= g; return b; }

// ------------------------------------------------------------ drums
export const drum = {
  kick(o, t, v = 1) { const i0 = Math.floor(t * RATE), n = 0.32 * RATE; let ph = 0; for (let i = 0; i < n && i0 + i < o.length; i++) { const s = i / RATE; ph += ((48 + 110 * Math.exp(-s * 32)) / RATE) * TAU; o[i0 + i] += Math.tanh(Math.sin(ph) * 1.6) * Math.exp(-s * 14) * v * Math.min(1, i / 30); } noise(o, t, 0.012, { v: v * 0.25, f: 3000, dec: 200 }); },
  snare(o, t, v = 1) { // gated eighties snare
    fm(o, t, 0.12, 210, { v: v * 0.5, I: 1, ratio: 1.5, dec: 30, to: 160 });
    noise(o, t, 0.26, { v: v * 0.75, f: 2400, q: 0.6, shape: u => (u < 0.04 ? 1 : u < 0.75 ? 0.75 - u * 0.45 : (0.41 * (1 - u)) / 0.25) });
    noise(o, t, 0.2, { v: v * 0.3, f: 6000, type: 'hp', dec: 14 });
  },
  clap(o, t, v = 1) { for (let i = 0; i < 3; i++) noise(o, t + i * 0.011, i === 2 ? 0.18 : 0.02, { v: v * 0.8, f: 1300, q: 1.2, dec: i === 2 ? 18 : 60 }); },
  hat(o, t, v = 1, open = false) { noise(o, t, open ? 0.25 : 0.05, { v: v * 0.4, f: 7000, type: 'hp', dec: open ? 12 : 70 }); },
  tom(o, t, v = 1, f = 140) { fm(o, t, 0.4, f * 1.5, { v: v * 0.8, I: 0.6, ratio: 1, dec: 9, to: f * 0.6 }); noise(o, t, 0.15, { v: v * 0.2, f: 900, dec: 20 }); },
  crash(o, t, v = 1) { noise(o, t, 1.8, { v: v * 0.35, f: 5500, type: 'hp', dec: 2.6 }); noise(o, t, 1.2, { v: v * 0.15, f: 3500, q: 0.8, dec: 4 }); },
  shaker(o, t, v = 1) { noise(o, t, 0.06, { v: v * 0.3, f: 6000, q: 1.5, a: 0.015, dec: 50 }); },
};

// ------------------------------------------------------------ effects
const S = (len, fn, peak = 0.7, sd = 1) => () => { reseed(sd); const b = buf(len); fn(b); return norm(b, peak); };
const V = (n, len, fn, peak) => Array.from({ length: n }, (_, i) => S(len, b => fn(b, i), peak, 31 + i * 7));
const arp = (b, notes, gap, fn, t0 = 0) => notes.forEach((m, i) => fn(b, t0 + i * gap, hz(m), i));
const bell = (b, t, f, v = 0.3, len = 0.8) => fm(b, t, len, f, { v, I: 2.2, ratio: 3.5, dec: 5, idec: 9 });
const pluck = (b, t, f, v = 0.3) => tone(b, t, 0.08, f, { w: 'square', v, d: 0.06, s: 0, r: 0.08, cut: 1500, env: 4000, fd: 0.05 });
const brass = (b, t, f, len, v = 0.25) => tone(b, t, len, f, { w: 'saw', det: 12, v, a: 0.02, d: 0.3, s: 0.7, r: 0.15, cut: 1200, env: 2500, fd: 0.2 });
function barkAt(b, t, p = 1, len = 0.17, v = 0.6) {
  voice(b, t, len, [[0, 330 * p, 500, 1100, 0], [0.12, 520 * p, 850, 1500, 1], [0.45, 430 * p, 750, 1300, 0.85], [1, 260 * p, 450, 900, 0]], { v, rough: 0.5, breath: 0.5, q: 3 });
  noise(b, t, len * 0.7, { v: v * 0.25, f: 1400 * p, q: 1.2, dec: 25 });
}
function meowAt(b, t, p = 1, len = 0.5, v = 0.5) { voice(b, t, len, [[0, 480 * p, 400, 2200, 0], [0.2, 640 * p, 700, 2000, 1], [0.55, 700 * p, 1000, 1500, 0.9], [1, 430 * p, 500, 900, 0]], { v, rough: 0.08, breath: 0.08, q: 6 }); }
function yowlAt(b, t, p = 1, len = 0.4) { voice(b, t, len, [[0, 700 * p, 900, 2200, 0], [0.1, 1000 * p, 1200, 2400, 1], [0.6, 800 * p, 1000, 1800, 0.7], [1, 400 * p, 600, 1200, 0]], { v: 0.5, rough: 0.6, breath: 0.4, q: 4 }); }
function howlAt(b, t, len, p = 1, v = 0.5) { voice(b, t, len, [[0, 300 * p, 400, 800, 0], [0.15, 520 * p, 600, 1000, 1], [0.3, 560 * p, 620, 1050, 1], [0.75, 540 * p, 600, 1000, 0.85], [1, 380 * p, 450, 850, 0]], { v, rough: 0.06, breath: 0.06, q: 4 }); }
const thump = (b, t, v = 0.8, f = 150) => fm(b, t, 0.25, f, { v, I: 1.5, ratio: 1, dec: 16, idec: 30, to: 45 });

export const BANK = {
  bark: V(5, 0.24, (b, i) => barkAt(b, 0, [1, 1.12, 0.9, 1.22, 1.05][i], 0.15 + (i % 3) * 0.025), 0.62),
  woof: V(2, 0.5, (b, i) => { barkAt(b, 0, 1 + i * 0.1); barkAt(b, 0.22, 1.08 + i * 0.1); }, 0.55),
  hit: V(4, 0.16, (b, i) => { thump(b, 0, 0.7, 170 + i * 25); noise(b, 0, 0.08, { v: 0.6, f: 1800 + i * 400, q: 0.9, dec: 45 }); }, 0.42),
  chomp: S(0.35, b => { thump(b, 0, 1, 200); noise(b, 0, 0.05, { v: 0.9, f: 3000, dec: 60 }); noise(b, 0.06, 0.06, { v: 0.7, f: 2200, dec: 60 }); barkAt(b, 0.02, 0.8, 0.2, 0.4); }, 0.65),
  crit: S(0.4, b => { thump(b, 0, 0.8, 220); bell(b, 0, hz(88), 0.3, 0.35); noise(b, 0, 0.1, { v: 0.5, f: 5000, type: 'hp', dec: 30 }); }, 0.55),
  ankle: S(0.3, b => { noise(b, 0, 0.12, { v: 0.7, f: 1500, to: 6000, q: 2, shape: u => Math.sin(u * Math.PI) }); thump(b, 0.08, 0.8, 260); fm(b, 0.08, 0.15, 900, { v: 0.3, I: 3, ratio: 1.41, dec: 25 }); }, 0.6),
  shake: S(0.55, b => { voice(b, 0, 0.5, [[0, 140, 500, 1200, 0], [0.1, 160, 600, 1300, 1], [0.8, 150, 600, 1200, 0.9], [1, 120, 400, 900, 0]], { rough: 2, breath: 0.8, q: 2.5 }); for (let i = 0; i < b.length; i++) b[i] *= 0.6 + 0.4 * Math.sin((i / RATE) * TAU * 22); }, 0.55),
  flip: S(1.2, b => { noise(b, 0, 0.5, { v: 0.3, f: 2500, to: 300, q: 1, shape: u => 1 - u }); thump(b, 0, 1.2, 130); noise(b, 0, 0.7, { v: 1, f: 1200, to: 300, type: 'lp', dec: 6 }); for (let i = 0; i < 9; i++) fm(b, 0.03 + rnd() * 0.4, 0.3, 2000 + rnd() * 3000, { v: 0.15, I: 2, ratio: 2.76, dec: 18 }); drum.crash(b, 0, 0.8); thump(b, 0.45, 0.5, 110); }, 0.85),
  hurt: V(3, 0.22, (b, i) => { thump(b, 0, 0.8, 130 + i * 15); noise(b, 0, 0.12, { v: 0.5, f: 900, dec: 30 }); }, 0.42),
  heavy: S(0.6, b => { thump(b, 0, 1.2, 160); noise(b, 0, 0.35, { v: 0.8, f: 2500, to: 400, dec: 10 }); voice(b, 0.05, 0.25, [[0, 700, 900, 1800, 0], [0.2, 900, 1000, 2000, 1], [1, 600, 700, 1500, 0]], { v: 0.35, q: 4 }); }, 0.75),
  warn: S(0.7, b => { noise(b, 0, 0.65, { v: 0.6, f: 3500, to: 6000, q: 1.5, shape: u => Math.min(1, u * 8) * (1 - u * 0.6) }); tone(b, 0, 0.5, 220, { w: 'square', to: 440, v: 0.12, cut: 1500, s: 1, a: 0.05 }); }, 0.5),
  dodge: S(0.3, b => noise(b, 0, 0.28, { v: 0.8, f: 600, to: 3000, q: 1.5, shape: u => Math.sin(u * Math.PI) }), 0.45),
  perfect: S(0.9, b => { noise(b, 0, 0.25, { v: 0.6, f: 800, to: 5000, q: 1.5, shape: u => Math.sin(u * Math.PI) }); arp(b, [84, 88, 91, 96], 0.04, (b, t, f) => bell(b, t, f, 0.3, 0.6), 0.05); thump(b, 0.1, 0.8, 200); }, 0.7),
  kill: V(3, 0.5, (b, i) => { yowlAt(b, 0, 1 + i * 0.15, 0.3); noise(b, 0.05, 0.35, { v: 0.4, f: 1200, to: 200, dec: 10 }); thump(b, 0, 0.6); }, 0.5),
  meow: V(3, 0.6, (b, i) => meowAt(b, 0, [1, 0.8, 1.25][i], 0.45 + i * 0.05), 0.4),
  coin: S(0.25, b => { fm(b, 0, 0.08, hz(88), { v: 0.4, I: 1, ratio: 2, dec: 30 }); fm(b, 0.05, 0.2, hz(93), { v: 0.4, I: 1, ratio: 2, dec: 18 }); }, 0.25),
  loot: S(0.8, b => { arp(b, [76, 79, 83, 88], 0.06, (b, t, f) => bell(b, t, f, 0.3, 0.5)); }, 0.45),
  lootNew: S(1.3, b => { arp(b, [72, 76, 79, 84, 88, 91], 0.06, (b, t, f) => { bell(b, t, f, 0.25, 0.7); pluck(b, t, f, 0.2); }); noise(b, 0, 0.8, { v: 0.1, f: 7000, type: 'hp', dec: 4 }); }, 0.55),
  heal: S(0.6, b => arp(b, [72, 76, 79, 84], 0.07, (b, t, f) => fm(b, t, 0.35, f, { v: 0.3, I: 0.8, ratio: 2, dec: 8, a: 0.02 })), 0.4),
  buff: S(0.6, b => { tone(b, 0, 0.4, 200, { to: 600, v: 0.3, det: 15, cut: 800, env: 2000, fd: 0.4, s: 0.8 }); fm(b, 0.3, 0.3, 1200, { v: 0.15, dec: 10 }); }, 0.45),
  howl: S(1.6, b => howlAt(b, 0, 1.5, 1), 0.55),
  chorus: S(2.6, b => { howlAt(b, 0, 2.2, 1); howlAt(b, 0.15, 2.2, 1.26, 0.4); howlAt(b, 0.3, 2.1, 0.75, 0.4); howlAt(b, 0.4, 2, 1.5, 0.25); }, 0.65),
  frenzy: S(1.6, b => { tone(b, 0, 0.5, 110, { to: 880, v: 0.3, det: 20, cut: 3000, s: 1 }); for (const m of [57, 64, 69, 73, 76]) brass(b, 0.5, hz(m), 0.7, 0.2); drum.crash(b, 0.5, 1); drum.kick(b, 0.5, 1); barkAt(b, 0.5, 1.2, 0.2); }, 0.8),
  ready: S(0.5, b => arp(b, [81, 88], 0.08, (b, t, f) => bell(b, t, f, 0.3, 0.35)), 0.35),
  bossIn: S(1.8, b => { for (const m of [40, 47, 52, 55]) brass(b, 0, hz(m), 1.1, 0.25); drum.kick(b, 0, 1); thump(b, 0, 1, 90); yowlAt(b, 0.2, 0.55, 0.9); noise(b, 0, 1.5, { v: 0.3, f: 400, to: 100, type: 'lp', dec: 2 }); }, 0.8),
  bossDown: S(2.2, b => { thump(b, 0, 1, 120); noise(b, 0, 0.8, { v: 0.6, f: 3000, to: 100, type: 'lp', dec: 4 }); yowlAt(b, 0, 0.8, 0.6); [[67, 0.45], [72, 0.58], [76, 0.71]].forEach(([m, t]) => brass(b, t, hz(m), 0.1)); for (const m of [60, 64, 67, 72, 79]) brass(b, 0.86, hz(m), 0.9, 0.18); drum.crash(b, 0.86, 0.8); }, 0.8),
  fanfare: S(3, b => { [[72, 0, 0.12], [72, 0.15, 0.12], [72, 0.3, 0.12], [76, 0.45, 0.4], [74, 0.9, 0.15], [76, 1.07, 0.15], [79, 1.25, 1.3]].forEach(([m, t, l]) => { brass(b, t, hz(m), l, 0.3); brass(b, t, hz(m - 12), l, 0.15); }); for (const m of [48, 55, 60, 64]) brass(b, 1.25, hz(m), 1.3, 0.14); drum.crash(b, 1.25, 0.8); drum.kick(b, 0.45); drum.kick(b, 1.25); for (let i = 0; i < 6; i++) drum.snare(b, 0.9 + i * 0.058, 0.3 + i * 0.08); arp(b, [84, 88, 91, 96, 100], 0.07, (b, t, f) => bell(b, t, f, 0.12), 1.3); }, 0.85),
  nuke: S(1.2, b => { noise(b, 0, 0.6, { v: 0.8, f: 300, to: 6000, q: 1.2, shape: u => Math.sin(u * Math.PI) }); tone(b, 0, 0.5, 100, { to: 1600, v: 0.25, w: 'square', cut: 3000, s: 1 }); for (let i = 0; i < 5; i++) thump(b, 0.4 + i * 0.08, 0.7, 200 - i * 20); drum.crash(b, 0.5, 0.6); }, 0.75),
  ko: S(1.4, b => { voice(b, 0, 0.5, [[0, 800, 900, 1800, 0], [0.15, 1000, 1000, 2000, 1], [1, 500, 600, 1200, 0]], { v: 0.4 }); [67, 63, 60, 55].forEach((m, i) => tone(b, 0.4 + i * 0.18, i === 3 ? 0.4 : 0.14, hz(m), { w: 'tri', v: 0.4, s: 0.7, cut: 2000 })); }, 0.55),
  unlock: S(1.4, b => { arp(b, [69, 73, 76, 81, 85], 0.07, (b, t, f) => { pluck(b, t, f, 0.3); bell(b, t, f * 2, 0.12, 0.6); }); for (const m of [57, 64, 69, 73]) tone(b, 0.35, 0.6, hz(m), { det: 14, v: 0.12, a: 0.05, cut: 2500, r: 0.4 }); }, 0.6),
  ach: S(1, b => { arp(b, [79, 84, 88], 0.08, (b, t, f) => bell(b, t, f, 0.3, 0.7)); }, 0.42),
  learn: S(0.7, b => arp(b, [74, 78, 81, 86], 0.06, (b, t, f) => pluck(b, t, f, 0.35)), 0.45),
  rebirth: S(3.4, b => { noise(b, 0, 1.2, { v: 0.4, f: 200, to: 5000, shape: u => u * u }); for (const m of [48, 55, 60, 64, 67, 71, 74]) tone(b, 1.0, 1.6, hz(m), { det: 16, v: 0.12, a: 0.3, s: 0.9, r: 0.7, cut: 2200 }); arp(b, [72, 76, 79, 83, 86, 91, 95], 0.09, (b, t, f) => bell(b, t, f, 0.15, 1), 1.0); thump(b, 1.0, 0.8, 80); barkAt(b, 2.3, 1.6, 0.12, 0.4); }, 0.8),
  ui: S(0.06, b => tone(b, 0, 0.02, 900, { w: 'tri', to: 1300, v: 0.5, d: 0.02, s: 0, r: 0.03, cut: 5000 }), 0.22),
  tab: S(0.12, b => { noise(b, 0, 0.08, { v: 0.3, f: 2500, to: 4500, shape: u => Math.sin(u * Math.PI) }); pluck(b, 0, 660, 0.3); }, 0.22),
  alloc: S(0.1, b => tone(b, 0, 0.04, 500, { w: 'square', to: 750, v: 0.3, d: 0.04, s: 0, r: 0.04, cut: 2500 }), 0.22),
  buy: S(0.4, b => { pluck(b, 0, hz(83), 0.4); tone(b, 0.06, 0.1, hz(88), { w: 'square', v: 0.3, d: 0.1, s: 0, r: 0.2, cut: 4000 }); }, 0.35),
  deny: S(0.18, b => { tone(b, 0, 0.12, 140, { w: 'square', v: 0.4, cut: 900, s: 0.8, r: 0.03 }); tone(b, 0, 0.12, 148, { w: 'square', v: 0.4, cut: 900, s: 0.8, r: 0.03 }); }, 0.3),
  equip: S(0.3, b => { noise(b, 0, 0.12, { v: 0.5, f: 3000, q: 0.7, dec: 25 }); fm(b, 0.08, 0.2, 1568, { v: 0.3, I: 1.5, ratio: 2.4, dec: 20 }); }, 0.4),
  splash: S(1.2, b => { noise(b, 0, 1.1, { v: 0.9, f: 2500, to: 400, type: 'lp', dec: 4, a: 0.01 }); for (let i = 0; i < 10; i++) fm(b, 0.1 + rnd() * 0.7, 0.08, 500 + rnd() * 900, { v: 0.15, I: 0, to: 1500 + rnd() * 900, dec: 30 }); }, 0.6),
  spell: S(0.8, b => { for (let i = 0; i < 6; i++) fm(b, i * 0.07, 0.15, 300 + i * 90, { v: 0.3, I: 1, to: 600 + i * 200, dec: 15 }); bell(b, 0.4, hz(91), 0.15, 0.4); }, 0.45),
  dig: S(0.7, b => { for (let i = 0; i < 3; i++) noise(b, i * 0.16, 0.14, { v: 0.7, f: 700, q: 0.8, dec: 20 }); fm(b, 0.45, 0.25, 300, { v: 0.3, to: 80, I: 1, dec: 10 }); }, 0.5),
  pet: S(0.4, b => { fm(b, 0, 0.12, 500, { v: 0.4, I: 0.5, to: 800, dec: 14 }); fm(b, 0.12, 0.2, 700, { v: 0.4, I: 0.5, to: 1100, dec: 12 }); }, 0.35),
  gift: S(0.7, b => { arp(b, [76, 81, 85], 0.08, (b, t, f) => fm(b, t, 0.4, f, { v: 0.3, I: 1.2, ratio: 4, dec: 9 })); }, 0.42),
  alarm: S(1.4, b => { for (let i = 0; i < 3; i++) tone(b, i * 0.4, 0.32, 440, { to: 660, w: 'saw', det: 10, v: 0.25, cut: 2000, s: 1, a: 0.03 }); }, 0.5),
  shield: S(0.6, b => { for (let i = 0; i < 12; i++) fm(b, rnd() * 0.15, 0.4, 1500 + rnd() * 4000, { v: 0.15, I: 2, ratio: 1.41, dec: 12 }); noise(b, 0, 0.3, { v: 0.5, f: 5000, type: 'hp', dec: 12 }); }, 0.55),
};
