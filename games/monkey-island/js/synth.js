// Instruments and effects rendered straight into sample arrays. No audio files.
export const SR = 32000;
const TAU = Math.PI * 2;
export const hz = m => 440 * 2 ** ((m - 69) / 12);

function noise(seed = 1) { let a = seed * 9301 + 49297; return () => { a = (a * 16807) % 2147483647; return (a / 2147483647) * 2 - 1; }; }
const buf = sec => new Float32Array(Math.ceil(sec * SR));
function fadeOut(b, sec = 0.02) { const n = Math.min(b.length, Math.floor(sec * SR)); for (let i = 0; i < n; i++) b[b.length - 1 - i] *= i / n; return b; }
function norm(b, peak = 0.9) { let m = 0; for (const v of b) m = Math.max(m, Math.abs(v)); if (m > 0) for (let i = 0; i < b.length; i++) b[i] *= peak / m; return b; }

// Sum of decaying sine partials: [ratio, amp, decay seconds]
function partials(f, sec, list, attack = 0.002) {
  const b = buf(sec);
  for (const [ratio, amp, dec] of list) {
    const w = TAU * f * ratio / SR;
    if (f * ratio > SR / 2.2) continue;
    const k = Math.exp(-1 / (dec * SR));
    let e = amp;
    // recursive oscillator
    const c = 2 * Math.cos(w); let y1 = Math.sin(-w), y2 = Math.sin(-2 * w);
    for (let i = 0; i < b.length; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; b[i] += y * e; e *= k; if (e < 1e-5) break; }
  }
  const n = Math.floor(attack * SR);
  for (let i = 0; i < n; i++) b[i] *= i / n;
  return fadeOut(b);
}

function pluck(f, sec, { damp = 0.996, bright = 0.5, seed = 3, pick = 0.2 } = {}) {
  const b = buf(sec), n = SR / f, len = Math.floor(n), frac = n - len, r = noise(seed);
  const d = new Float32Array(len + 2);
  let lp = 0;
  for (let i = 0; i < d.length; i++) { lp += (r() - lp) * bright; d[i] = lp; }
  const off = Math.max(1, Math.floor(len * pick));
  const e = d.map((v, i) => v - (d[(i + off) % len]) * 0.6);
  let idx = 0, prev = 0;
  const ap = (1 - frac) / (1 + frac); let apx = 0, apy = 0;
  for (let i = 0; i < b.length; i++) {
    const cur = e[idx], nxt = e[(idx + 1) % len];
    const avg = (cur + nxt) * 0.5 * damp;
    const y = ap * (avg - apy) + apx; apx = avg; apy = y;
    e[idx] = y; idx = (idx + 1) % len;
    prev += (cur - prev) * 0.6; b[i] = prev;
  }
  return fadeOut(norm(b), 0.05);
}

// Band-limited-ish additive reed with delayed vibrato.
function reed(f, sec, { harm, vib = 5.2, depth = 0.006, attack = 0.04, release = 0.08, detune = 0, breath = 0, scoop = 0 }) {
  const b = buf(sec), r = noise(7), H = harm.map((a, i) => [i + 1, a]).filter(([h, a]) => a && f * h < SR / 2.4);
  const voices = detune ? [1, 1 + detune] : [1];
  // one wavetable cycle
  const T = 2048, tab = new Float32Array(T + 1);
  for (let i = 0; i <= T; i++) for (const [h, a] of H) tab[i] += a * Math.sin(TAU * h * i / T + h);
  let lp = 0;
  for (const v of voices) {
    let ph = v === 1 ? 0 : 0.3;
    for (let i = 0; i < b.length; i++) {
      const t = i / SR, on = Math.min(1, Math.max(0, (t - 0.15) / 0.3));
      const ff = f * v * (1 + Math.sin(TAU * vib * t) * depth * on) * (1 - scoop * Math.exp(-t * 30));
      ph = (ph + ff / SR) % 1;
      const x = ph * T, j = x | 0;
      b[i] += (tab[j] + (tab[j + 1] - tab[j]) * (x - j)) / voices.length;
    }
  }
  for (let i = 0; i < b.length; i++) {
    const t = i / SR, env = Math.min(1, t / attack) * Math.min(1, (sec - t) / release);
    if (breath) { lp += (r() - lp) * 0.2; b[i] += lp * breath * (1 + 2 * Math.exp(-t * 20)); }
    b[i] *= env * (0.85 + 0.15 * Math.exp(-t * 4));
  }
  return b;
}

function drum(sec, f0, f1, sweep, dec, click = 0.2, seed = 1) {
  const b = buf(sec), r = noise(seed); let ph = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR; ph += TAU * (f1 + (f0 - f1) * Math.exp(-t / sweep)) / SR;
    b[i] = Math.sin(ph) * Math.exp(-t / dec) + r() * click * Math.exp(-t / 0.006);
  }
  return fadeOut(b);
}
// State-variable filtered noise.
function hiss(sec, { f = 4000, f1 = f, q = 1, mode = 'bp', attack = 0.002, dec = 0.05, hold = 0, seed = 5, shape } = {}) {
  const b = buf(sec), r = noise(seed); let lo = 0, bp = 0, out = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR, u = t / sec, fc = Math.min(SR / 6.5, f * (f1 / f) ** u), F = 2 * Math.sin(Math.PI * fc / SR);
    for (let k = 0; k < 2; k++) { lo += F * bp; const hi = r() - lo - bp / q; bp += F * hi; out = mode === 'lp' ? lo : mode === 'hp' ? hi : bp; }
    const env = shape ? shape(u, t) : t < attack ? t / attack : t < attack + hold ? 1 : Math.exp(-(t - attack - hold) / dec);
    b[i] = out * env;
  }
  return fadeOut(b, 0.01);
}
function mixIn(dst, src, at = 0, g = 1) { const o = Math.floor(at * SR); for (let i = 0; i < src.length && o + i < dst.length; i++) dst[o + i] += src[i] * g; return dst; }
function glide(sec, fn, wave = 'sin', env = u => Math.sin(Math.PI * u) ** 0.5) {
  const b = buf(sec); let ph = 0;
  for (let i = 0; i < b.length; i++) {
    const u = i / b.length; ph = (ph + fn(u, i / SR) / SR) % 1;
    const v = wave === 'sin' ? Math.sin(TAU * ph) : wave === 'tri' ? 1 - 4 * Math.abs(ph - 0.5) : wave === 'sq' ? Math.tanh(4 * Math.sin(TAU * ph)) : (Math.sin(TAU * ph) + 0.5 * Math.sin(2 * TAU * ph) + 0.3 * Math.sin(3 * TAU * ph) + 0.2 * Math.sin(5 * TAU * ph)) / 1.6;
    b[i] = v * env(u, i / SR);
  }
  return fadeOut(b, 0.01);
}

export const INSTRUMENTS = {
  marimba: m => { const f = hz(m), d = 0.5 * (440 / f) ** 0.4; return norm(mixIn(partials(f, Math.min(1.4, d * 4), [[1, 1, d], [3.93, 0.35, d * 0.18], [9.2, 0.12, 0.02]]), hiss(0.02, { f: 1800, dec: 0.004 }), 0, 0.25)); },
  pan: m => { const f = hz(m); const b = partials(f, 1.6, [[1, 1, 0.55], [2, 0.7, 0.4], [3, 0.28, 0.22], [4.01, 0.16, 0.15], [2.01, 0.3, 0.5], [5.4, 0.05, 0.05]], 0.006); return norm(b); },
  kalimba: m => norm(partials(hz(m), 1.2, [[1, 1, 0.4], [5.95, 0.25, 0.05], [2, 0.1, 0.2]])),
  bell: m => norm(partials(hz(m), 2.6, [[1, 1, 1.1], [2.76, 0.5, 0.6], [5.4, 0.25, 0.3], [8.93, 0.12, 0.15], [0.5, 0.3, 1.2]])),
  celesta: m => norm(partials(hz(m), 1.5, [[1, 1, 0.5], [4, 0.3, 0.12], [2, 0.2, 0.3]])),
  guitar: m => pluck(hz(m), 1.1, { damp: 0.9965, bright: 0.55, seed: m }),
  pizz: m => pluck(hz(m), 0.45, { damp: 0.985, bright: 0.35, seed: m }),
  harp: m => pluck(hz(m), 1.8, { damp: 0.998, bright: 0.4, seed: m + 9, pick: 0.4 }),
  bass: m => { const f = hz(m); const b = partials(f, 0.9, [[1, 1, 0.45], [2, 0.45, 0.25], [3, 0.18, 0.12], [4, 0.08, 0.06]], 0.006); return norm(b); },
  accordion: m => norm(reed(hz(m), 1.6, { harm: [1, 0.8, 0.7, 0.45, 0.4, 0.25, 0.2, 0.12, 0.1, 0.06], detune: 0.004, depth: 0.001, attack: 0.035, release: 0.1 })),
  clarinet: m => norm(reed(hz(m), 1.6, { harm: [1, 0.05, 0.55, 0.04, 0.35, 0.03, 0.2, 0.02, 0.1, 0, 0.05], depth: 0.004, attack: 0.04, breath: 0.05 })),
  flute: m => norm(reed(hz(m), 1.6, { harm: [1, 0.3, 0.12, 0.04], depth: 0.006, vib: 5, attack: 0.06, breath: 0.12 })),
  whistle: m => norm(reed(hz(m), 1.6, { harm: [1, 0.08], depth: 0.009, vib: 5.8, attack: 0.03, breath: 0.06, scoop: 0.04 })),
  fiddle: m => norm(reed(hz(m), 1.6, { harm: [1, 0.75, 0.6, 0.5, 0.42, 0.3, 0.28, 0.2, 0.16, 0.12, 0.1, 0.08], depth: 0.006, vib: 5.6, attack: 0.06, release: 0.1 })),
  brass: m => norm(reed(hz(m), 1.6, { harm: [1, 0.9, 0.8, 0.7, 0.55, 0.45, 0.35, 0.25, 0.2, 0.15, 0.1], depth: 0.003, attack: 0.03, scoop: 0.02, detune: 0.003 })),
  bassoon: m => norm(reed(hz(m), 1.2, { harm: [0.6, 1, 0.8, 0.6, 0.3, 0.3, 0.15, 0.1], depth: 0.002, attack: 0.025 })),
  pad: m => norm(reed(hz(m), 4, { harm: [1, 0.5, 0.3, 0.15, 0.1, 0.05], detune: 0.006, depth: 0.003, vib: 0.7, attack: 0.7, release: 1.2 })),
  choir: m => { const f = hz(m); const form = h => { const x = f * h; return Math.exp(-(((x - 700) / 260) ** 2)) + 0.6 * Math.exp(-(((x - 1150) / 300) ** 2)) + 0.08; }; return norm(reed(f, 4, { harm: Array.from({ length: 16 }, (_, i) => form(i + 1) / (1 + i * 0.15)), detune: 0.007, depth: 0.005, vib: 4.6, attack: 0.6, release: 1.2, breath: 0.05 })); },
  // percussion, pitch ignored
  kick: () => norm(drum(0.35, 130, 48, 0.03, 0.12, 0.1)),
  conga: () => norm(mixIn(drum(0.35, 290, 220, 0.02, 0.09, 0.15), drum(0.2, 480, 400, 0.01, 0.03, 0), 0, 0.4)),
  bongo: () => norm(drum(0.2, 520, 410, 0.012, 0.05, 0.25, 3)),
  tumba: () => norm(drum(0.45, 190, 140, 0.03, 0.14, 0.12, 4)),
  shaker: () => norm(hiss(0.09, { f: 5200, mode: 'hp', attack: 0.02, dec: 0.02 })),
  hat: () => norm(hiss(0.06, { f: 6000, mode: 'hp', dec: 0.012, seed: 8 })),
  snare: () => norm(mixIn(hiss(0.22, { f: 2600, q: 0.7, dec: 0.06 }), drum(0.15, 240, 180, 0.02, 0.04, 0), 0, 0.5)),
  brush: () => norm(hiss(0.25, { f: 3500, q: 0.6, attack: 0.03, dec: 0.07, seed: 4 })),
  clave: () => norm(partials(2100, 0.12, [[1, 1, 0.025], [2.7, 0.2, 0.01]])),
  block: () => norm(partials(900, 0.12, [[1, 1, 0.025], [2.3, 0.4, 0.015]])),
  tamb: () => { const b = hiss(0.25, { f: 6500, mode: 'hp', dec: 0.06 }); return norm(mixIn(b, partials(5200, 0.2, [[1, 0.3, 0.05], [1.34, 0.3, 0.05], [1.71, 0.2, 0.04]]))); },
  timp: m => norm(mixIn(drum(1.4, hz(m) * 1.06, hz(m), 0.05, 0.45, 0.3), partials(hz(m), 1.2, [[1.5, 0.4, 0.3], [1.99, 0.25, 0.25]]))),
  cymbal: () => norm(hiss(1.8, { f: 5000, mode: 'hp', dec: 0.5, seed: 12 })),
};
export const SUSTAINED = new Set(['accordion', 'clarinet', 'flute', 'whistle', 'fiddle', 'brass', 'bassoon', 'pad', 'choir']);
export const UNPITCHED = new Set(['kick', 'conga', 'bongo', 'tumba', 'shaker', 'hat', 'snare', 'brush', 'clave', 'block', 'tamb', 'cymbal']);

const I = INSTRUMENTS;
const seq = (notes, gap, inst = 'marimba', tail = 1.2, g = 0.6) => { const b = buf(notes.length * gap + tail); notes.forEach((n, i) => n && mixIn(b, I[inst](n), i * gap, g)); return b; };
const clang = (f = 1, seed = 1) => {
  const b = partials(820 * f, 0.9, [[1, 0.6, 0.25], [1.51, 0.5, 0.3], [2.32, 0.45, 0.22], [2.97, 0.4, 0.18], [3.76, 0.35, 0.2], [4.93, 0.3, 0.12], [6.1, 0.2, 0.08]], 0.0005);
  mixIn(b, hiss(0.08, { f: 4500, mode: 'hp', dec: 0.015, seed }), 0, 0.8);
  return mixIn(b, hiss(0.5, { f: 3800, q: 3, dec: 0.12, seed: seed + 1 }), 0, 0.25);
};
const cat = (sec, ...parts) => { const b = buf(sec); for (const [s, at, g = 1] of parts) mixIn(b, s, at, g); return b; };

export const SFX = {
  click: () => partials(660, 0.08, [[1, 1, 0.015], [2.4, 0.3, 0.01]]),
  hover: () => partials(1200, 0.05, [[1, 1, 0.008]]),
  step0: () => mixIn(hiss(0.08, { f: 500, mode: 'lp', dec: 0.018 }), drum(0.08, 140, 90, 0.01, 0.02, 0), 0, 0.6),
  step1: () => mixIn(hiss(0.08, { f: 620, mode: 'lp', dec: 0.016, seed: 9 }), drum(0.08, 160, 100, 0.01, 0.02, 0), 0, 0.6),
  step2: () => mixIn(hiss(0.08, { f: 430, mode: 'lp', dec: 0.02, seed: 19 }), drum(0.08, 125, 85, 0.01, 0.025, 0), 0, 0.6),
  pick: () => seq([74, 78, 81, 86], 0.055, 'marimba', 0.8),
  coin: () => cat(1, [I.bell(93), 0, 0.5], [I.bell(98), 0.07, 0.6], [partials(3200, 0.3, [[1, 1, 0.08], [1.48, 0.7, 0.06]]), 0, 0.3]),
  nope: () => cat(0.4, [I.pizz(50), 0], [I.pizz(49), 0.11]),
  learned: () => seq([69, 73, 76, 81, 85], 0.07, 'celesta', 1.2),
  secret: () => cat(2, [seq([62, 65, 68, 71], 0.09, 'pizz', 0.6), 0], [I.bell(86), 0.4, 0.4]),
  deed: () => cat(2.2, [seq([67, 67, 67, 72], 0.11, 'brass', 1.6, 0.5).subarray(0, SR * 0.33), 0], [cut(I.brass(72), 0.9), 0.33, 0.5], [cut(I.brass(76), 0.9), 0.33, 0.35], [cut(I.brass(79), 0.9), 0.33, 0.3], [I.timp(43), 0.33, 0.6], [I.cymbal(), 0.33, 0.2]),
  goal: () => seq([79, 86], 0.08, 'celesta', 1),
  door: () => cat(0.7, [glide(0.35, u => 180 + 90 * Math.sin(u * 9) + u * 80, 'saw', u => Math.sin(Math.PI * u) * (0.6 + 0.4 * Math.sin(u * 90))), 0, 0.12], [drum(0.2, 120, 70, 0.02, 0.06, 0.3), 0.3, 0.7]),
  page: () => hiss(0.25, { f: 1500, f1: 4000, q: 0.8, shape: u => Math.sin(Math.PI * u) ** 2 }),
  clash0: () => clang(1, 1), clash1: () => clang(1.19, 5), clash2: () => clang(0.89, 9),
  swish: () => hiss(0.28, { f: 700, f1: 3500, q: 1.6, shape: u => Math.sin(Math.PI * u) ** 2 }),
  ouch: () => cat(0.6, [glide(0.4, u => 500 - 300 * u, 'saw', u => (1 - u) * 0.8), 0, 0.5], [drum(0.2, 200, 80, 0.03, 0.06), 0, 0.6]),
  thud: () => cat(0.6, [drum(0.5, 110, 40, 0.05, 0.15, 0.5), 0], [hiss(0.3, { f: 300, mode: 'lp', dec: 0.08 }), 0, 0.8]),
  knock: () => cat(0.4, [I.block(), 0], [drum(0.2, 300, 200, 0.01, 0.04), 0, 0.6], [I.block(), 0.13, 0.7]),
  thunder: () => cat(3.5, [hiss(3.4, { f: 900, f1: 90, mode: 'lp', q: 0.8, shape: (u, t) => Math.min(1, t * 30) * Math.exp(-t * 1.3) * (0.7 + 0.3 * Math.sin(t * 13) * Math.sin(t * 5.1)) }), 0], [hiss(0.4, { f: 3000, dec: 0.08 }), 0, 0.25]),
  ghost: () => cat(2.2, [glide(2, (u, t) => 300 + 500 * Math.sin(u * 2.5) + 18 * Math.sin(t * 34), 'sin', u => Math.sin(Math.PI * u)), 0, 0.35], [glide(2, (u, t) => 453 + 700 * Math.sin(u * 2.5) + 20 * Math.sin(t * 29), 'sin', u => Math.sin(Math.PI * u)), 0.1, 0.2], [hiss(2, { f: 400, f1: 2000, q: 4, shape: u => Math.sin(Math.PI * u) }), 0, 0.5]),
  freeze: () => { const b = buf(1.4), r = noise(4); for (let i = 0; i < 26; i++) mixIn(b, partials(2500 + (r() + 1) * 2000, 0.2, [[1, 1, 0.04], [1.5, 0.5, 0.03]]), i * 0.035 + (r() + 1) * 0.02, 0.3); return mixIn(b, hiss(1.2, { f: 5000, mode: 'hp', attack: 0.1, dec: 0.3 }), 0, 0.3); },
  splash: () => cat(1.2, [hiss(1.1, { f: 2500, f1: 500, q: 0.7, attack: 0.01, dec: 0.25 }), 0], ...[0, 1, 2, 3, 4].map(i => [glide(0.07, u => 400 + i * 90 + u * 500), 0.15 + i * 0.11, 0.25])),
  squawk: () => cat(0.7, ...[0, 0.3].map(at => [glide(0.26, (u, t) => 1100 + 500 * Math.sin(u * 3) - 300 * u + 60 * Math.sin(t * 400), 'saw', u => Math.sin(Math.PI * u) ** 0.4), at, 0.5])),
  flap: () => cat(0.8, ...[0, 1, 2, 3, 4, 5].map(i => [hiss(0.1, { f: 700, q: 1, shape: u => Math.sin(Math.PI * u), seed: i + 2 }), i * 0.11, 0.8])),
  tickle: () => seq([84, 88, 86, 91, 89, 93, 96], 0.05, 'pizz', 0.5),
  laugh: () => cat(1.6, ...Array.from({ length: 9 }, (_, i) => [glide(0.12, u => (620 - i * 18) * (1.1 - u * 0.25), 'saw', u => Math.sin(Math.PI * u)), i * 0.15, 0.5])),
  rumble: () => cat(2.6, [hiss(2.5, { f: 160, f1: 110, mode: 'lp', q: 1.2, shape: (u, t) => Math.sin(Math.PI * u) * (0.6 + 0.4 * Math.sin(t * 31)) }), 0], [hiss(2.5, { f: 600, q: 2, shape: (u, t) => Math.sin(Math.PI * u) * (Math.sin(t * 23) > 0.3 ? 1 : 0.3) }), 0, 0.12], [drum(0.6, 90, 35, 0.08, 0.25, 0.4), 1.9, 0.25]),
  chomp: () => cat(0.5, [drum(0.3, 180, 60, 0.02, 0.08, 0.8), 0], [I.block(), 0, 0.6], [I.clave(), 0.01, 0.3]),
  crunch: () => cat(0.6, ...[0, 0.07, 0.16, 0.3, 0.36].map((at, i) => [hiss(0.07, { f: 1800 + i * 300, dec: 0.02, seed: i + 3 }), at, 1])),
  creak: () => glide(0.7, (u, t) => 90 + 60 * u + 25 * Math.sin(t * 40), 'saw', (u, t) => Math.sin(Math.PI * u) * (0.5 + 0.5 * Math.sin(t * 170))),
  crank: () => cat(1.4, ...Array.from({ length: 8 }, (_, i) => [I.block(), i * 0.09, 0.5]), [seq([76, 83, 88, 95], 0.08, 'celesta', 0.6), 0.7, 0.6]),
  charge: () => cat(2.6, [seq([64, 68, 71, 76, 80, 83, 88, 92, 95], 0.08, 'celesta', 1.6, 0.4), 0], [cut(I.choir(64), 2.4), 0.1, 0.4], [cut(I.choir(71), 2.4), 0.1, 0.3]),
  magic: () => cat(1.6, [seq([88, 84, 91, 87, 96, 93, 100], 0.06, 'celesta', 1, 0.4), 0], [hiss(1, { f: 3000, f1: 6000, q: 2, shape: u => Math.sin(Math.PI * u) }), 0, 0.1]),
  spin: () => cat(0.8, ...Array.from({ length: 10 }, (_, i) => [I.clave(), 0.6 * (1 - (1 - i / 10) ** 1.5), 0.3])),
  banish: () => cat(4.5, [seq([60, 64, 67, 72, 76, 79, 84, 88, 91, 96], 0.1, 'harp', 2, 0.5), 0], ...[48, 55, 60, 64, 67].map(n => [cut(I.choir(n), 4), 0.3, 0.25]), [I.cymbal(), 1, 0.3], [glide(3, u => 200 + 1200 * u * u, 'sin', u => u * (1 - u) * 4), 0.5, 0.12]),
  win: () => cat(2, [cut(I.brass(67), 0.14), 0, 0.5], [cut(I.brass(72), 0.14), 0.15, 0.5], [cut(I.brass(76), 0.14), 0.3, 0.5], [cut(I.brass(79), 1), 0.45, 0.5], [cut(I.brass(72), 1), 0.45, 0.4], [cut(I.brass(64), 1), 0.45, 0.3], [I.timp(48), 0.45, 0.6]),
  lose: () => cat(2.2, ...[[58, 0], [57, 0.4], [56, 0.8]].map(([n, at]) => [cut(I.brass(n), 0.36), at, 0.5]), [glide(1, (u, t) => hz(55) * (1 + 0.02 * Math.sin(t * 30)) * (1 - u * 0.06), 'saw', u => Math.min(1, u * 10) * (1 - u)), 1.2, 0.5]),
  bottle: () => cat(0.8, [glide(0.12, u => 300 + 900 * u, 'sin', u => 1 - u), 0, 0.8], [I.celesta(88), 0.1, 0.4]),
  pop: () => glide(0.09, u => 350 + 700 * u, 'sin', u => 1 - u),
  bell: () => cat(2.6, [I.bell(76), 0, 0.6], [I.bell(76), 0.35, 0.5]),
  firework: () => cat(1.6, [drum(0.5, 100, 40, 0.05, 0.15, 1), 0, 0.8], ...Array.from({ length: 14 }, (_, i) => [hiss(0.03, { f: 4000, dec: 0.008, seed: i + 1 }), 0.25 + ((i * 0.618) % 1) * 1.1, 0.4])),
};
function cut(b, sec) { return fadeOut(b.slice(0, Math.floor(sec * SR)), Math.min(0.15, sec / 3)); }

// Seamless ambience loops.
export const AMBIENCE = {
  waves: () => loop(8, (t, r) => r(), 500, t => 0.35 + 0.65 * Math.sin(Math.PI * ((t / 4) % 1)) ** 2),
  fire: () => { const b = loop(6, (t, r) => r(), 300, () => 0.25), r = noise(21); for (let i = 0; i < 70; i++) mixIn(b, hiss(0.02, { f: 1500 + (r() + 1) * 1500, dec: 0.004, seed: i + 1 }), (r() + 1) * 2.9, 0.5 + r() * 0.5); return norm(b); },
  jungle: () => { const b = loop(8, (t, r) => r(), 900, t => 0.3 + 0.1 * Math.sin(t * TAU / 8)); for (let i = 0; i < 9; i++) { const f = 1800 + ((i * 733) % 1400); for (let k = 0; k < 3; k++) mixIn(b, glide(0.09, u => f * (1 + 0.4 * Math.sin(u * 3 + i))), 0.3 + i * 0.85 + k * 0.12, 0.05); } for (let i = 0; i < b.length; i++) b[i] += Math.sin(TAU * 4200 * i / SR) * 0.012 * (Math.sin(TAU * 30 * i / SR) > 0.2 ? 1 : 0) * (0.5 + 0.5 * Math.sin(TAU * i / SR / 2)); return b; },
  wind: () => loop(8, (t, r) => r(), 420, t => 0.5 + 0.4 * Math.sin(TAU * t / 8) + 0.1 * Math.sin(TAU * t / 2)),
  bubbles: () => { const b = buf(5), r = noise(8); for (let i = 0; i < 22; i++) { const f = 200 + (r() + 1) * 200; mixIn(b, glide(0.08, u => f * (1 + u)), (r() + 1) * 2.4, 0.3); } return b; },
};
function loop(sec, src, fc, env) {
  const n = sec * SR, x = SR, raw = new Float32Array(n + x), r = noise(sec); let a = 0, b = 0; const k = 1 - Math.exp(-TAU * fc / SR);
  for (let i = 0; i < raw.length; i++) { a += (src(i / SR, r) - a) * k; b += (a - b) * k; raw[i] = b; }
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) { const v = i < x ? raw[i] * (i / x) + raw[n + i] * (1 - i / x) : raw[i]; out[i] = v * env(i / SR); }
  return norm(out, 0.7);
}
export const renderSfx = name => norm(SFX[name](), 0.8);
