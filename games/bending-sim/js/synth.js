// Offline synthesiser for every sound and score in the game. Pure JS, no Web Audio,
// so the same code renders in a worker and for capture.
const TAU = Math.PI * 2;
export const hz = n => 440 * Math.pow(2, (n - 69) / 12);
const rng = seed => { let s = (seed * 2654435761) >>> 0 || 9; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 2147483648 - 1; }; };

export class Track {
  constructor(sec, sr, stereo = false, loop = false) { this.sr = sr; this.n = Math.ceil(sec * sr); this.L = new Float32Array(this.n); this.R = stereo ? new Float32Array(this.n) : null; this.loop = loop; }
  put(buf, at, g = 1, pan = 0) {
    const o = Math.round(at * this.sr), gl = this.R ? g * Math.sqrt((1 - pan) / 2) * 1.41 : g, gr = g * Math.sqrt((1 + pan) / 2) * 1.41;
    for (let i = 0; i < buf.length; i++) {
      let j = o + i; if (j < 0) continue;
      if (j >= this.n) { if (!this.loop) break; j %= this.n; }
      this.L[j] += buf[i] * gl; if (this.R) this.R[j] += buf[i] * gr;
    }
    return this;
  }
}

// ---- primitives, each returns a mono Float32Array
const buf = (sr, d) => new Float32Array(Math.max(1, Math.ceil(d * sr)));
function env(t, d, a, curve = 2) { return t < a ? t / a : Math.pow(Math.max(0, 1 - (t - a) / (d - a)), curve); }

export function osc(sr, d, { f = 440, f1 = f, a = 0.005, curve = 2, type = 'sin', g = 1, vib = 0, vr = 5, sweep = d, parts } = {}) {
  const o = buf(sr, d); let ph = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / sr, k = Math.min(1, t / sweep);
    const fr = f * Math.pow(f1 / f, k) * (vib ? 1 + vib * Math.sin(TAU * vr * t) : 1);
    ph += fr / sr; const p = ph - Math.floor(ph);
    let v;
    if (parts) { v = 0; for (let h = 0; h < parts.length; h++) v += parts[h] * Math.sin(TAU * ph * (h + 1)); }
    else v = type === 'sin' ? Math.sin(TAU * p) : type === 'tri' ? 1 - 4 * Math.abs(p - 0.5) : type === 'saw' ? 2 * p - 1 : p < 0.5 ? 0.6 : -0.6;
    o[i] = v * env(t, d, a, curve) * g;
  }
  return o;
}
// State-variable filtered noise.
export function nz(sr, d, { f = 1000, f1 = f, q = 0.8, mode = 'bp', a = 0.005, curve = 2, g = 1, seed = 1, am = 0, amDepth = 0, shape } = {}) {
  const o = buf(sr, d), r = rng(seed); let lo = 0, bd = 0;
  const damp = 1 / q, fmax = Math.min(sr / 6.5, sr / Math.PI * Math.asin(Math.min(1, (Math.sqrt(damp * damp + 4) - damp) * 0.45)));
  for (let i = 0; i < o.length; i++) {
    const t = i / sr, fc = Math.min(fmax, f * Math.pow(f1 / f, t / d)), F = 2 * Math.sin(Math.PI * fc / sr);
    const x = r();
    lo += F * bd; const hi = x - lo - damp * bd; bd += F * hi;
    let v = mode === 'lp' ? lo : mode === 'hp' ? hi : bd;
    let e = shape ? shape(t / d) : env(t, d, a, curve);
    if (am) e *= 1 - amDepth * (0.5 + 0.5 * Math.sin(TAU * am * t));
    o[i] = v * e * g;
  }
  return o;
}
function lp(o, sr, fc) { const k = 1 - Math.exp(-TAU * fc / sr); let y = 0; for (let i = 0; i < o.length; i++) { y += k * (o[i] - y); o[i] = y; } return o; }
function mix(sr, d, ...layers) { const t = new Track(d, sr); for (const [b, at = 0, g = 1] of layers) t.put(b, at, g); return t.L; }

// ---- instruments
export function pluck(sr, f, d = 1.6, bright = 0.5, seed = 1) { // Karplus-Strong, guzheng-like
  const o = buf(sr, d), N = Math.max(2, Math.round(sr / f)), line = new Float32Array(N), r = rng(seed + N);
  let prev = 0; for (let i = 0; i < N; i++) { prev += (r() - prev) * (0.3 + bright * 0.6); line[i] = prev; }
  const decay = 0.996 + Math.min(0.0035, f / 200000);
  for (let i = 0, k = 0; i < o.length; i++) {
    const nx = (k + 1) % N, v = line[k];
    line[k] = (v + line[nx]) * 0.5 * decay; o[i] = v * 1.6; k = nx;
    if (i > o.length - 400) o[i] *= (o.length - i) / 400;
  }
  return o;
}
export function flute(sr, f, d, seed = 1) {
  const o = buf(sr, d), br = nz(sr, d, { f: f * 2, q: 3, seed, shape: () => 1 }); let ph = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / sr, att = Math.min(1, t / 0.08), rel = Math.min(1, (d - t) / 0.15);
    const bend = t < 0.07 ? 0.97 + 0.03 * t / 0.07 : 1, vib = 1 + 0.006 * Math.sin(TAU * 5.2 * t) * Math.min(1, t / 0.4);
    ph += f * bend * vib / sr;
    o[i] = (Math.sin(TAU * ph) + 0.25 * Math.sin(2 * TAU * ph) + 0.08 * Math.sin(3 * TAU * ph) + br[i] * 0.5) * att * rel * 0.5;
  }
  return o;
}
export function strings(sr, f, d, { a = 0.5, bright = 1200, voices = 3 } = {}) {
  const o = buf(sr, d);
  for (let v = 0; v < voices; v++) {
    let ph = v * 0.37; const fr = f * (1 + (v - (voices - 1) / 2) * 0.006);
    for (let i = 0; i < o.length; i++) { ph += fr / sr; o[i] += ((ph - Math.floor(ph)) * 2 - 1) / voices; }
  }
  lp(o, sr, bright); lp(o, sr, bright * 1.3);
  for (let i = 0; i < o.length; i++) { const t = i / sr; o[i] *= Math.min(1, t / a) * Math.min(1, (d - t) / Math.min(0.6, d / 2)); }
  return o;
}
export function bowed(sr, f, d, f0 = f) { // erhu-ish lead
  const o = buf(sr, d); let ph = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / sr, k = Math.min(1, t / 0.09), fr = f0 * Math.pow(f / f0, k) * (1 + 0.008 * Math.sin(TAU * 5.8 * t) * Math.min(1, t / 0.3));
    ph += fr / sr;
    o[i] = (Math.sin(TAU * ph) * 0.6 + Math.sin(2 * TAU * ph) * 0.45 + Math.sin(3 * TAU * ph) * 0.3 + Math.sin(4 * TAU * ph) * 0.12 + Math.sin(5 * TAU * ph) * 0.08) * Math.min(1, t / 0.07) * Math.min(1, (d - t) / 0.12) * 0.5;
  }
  return o;
}
export function taiko(sr, f = 70, d = 0.9, seed = 1) {
  return mix(sr, d, [osc(sr, d, { f: f * 2.2, f1: f, sweep: 0.08, curve: 3.5, a: 0.002 })], [osc(sr, d * 0.5, { f: f * 3.1, f1: f * 1.6, sweep: 0.1, curve: 4 }), 0, 0.3], [nz(sr, 0.12, { f: 900, f1: 200, mode: 'lp', seed, curve: 3 }), 0, 0.9]);
}
export const block = (sr, f = 900) => mix(sr, 0.12, [osc(sr, 0.1, { f, f1: f * 0.9, curve: 4, a: 0.001 })], [osc(sr, 0.05, { f: f * 2.7, curve: 4, a: 0.001 }), 0, 0.3]);
export function bell(sr, f, d = 2.5) {
  return mix(sr, d, ...[[1, 1, 1], [2.0, 0.5, 0.7], [2.76, 0.35, 0.5], [5.4, 0.15, 0.25], [0.5, 0.3, 1]].map(([m, g, l]) => [osc(sr, d * l, { f: f * m, curve: 3, a: 0.002 }), 0, g * 0.5]));
}
export function gong(sr, f = 110, d = 4) {
  return mix(sr, d, ...[1, 1.48, 2.03, 2.51, 3.2, 4.1].map((m, i) => [osc(sr, d * (1 - i * 0.1), { f: f * m, f1: f * m * 0.985, curve: 2.5, a: 0.01 + i * 0.03 }), 0, 0.4 / (1 + i * 0.5)]), [nz(sr, 1.5, { f: 3000, q: 0.7, a: 0.05, seed: 4 }), 0, 0.12]);
}
export function reverb(tr, wet = 0.25, size = 1) {
  const sr = tr.sr;
  [tr.L, tr.R].forEach((ch, c) => {
    if (!ch) return;
    const out = new Float32Array(ch.length);
    for (const dl of [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0617]) {
      const n = Math.round((dl * size + c * 0.0013) * sr * 1.7), line = new Float32Array(n); let k = 0, y = 0;
      const reps = tr.loop ? 2 : 1;
      for (let r = 0; r < reps; r++) for (let i = 0; i < ch.length; i++) {
        const v = line[k]; y += (v - y) * 0.35; line[k] = ch[i] + y * 0.8; if (++k >= n) k = 0;
        if (r === reps - 1) out[i] += v / 6;
      }
    }
    for (let i = 0; i < ch.length; i++) ch[i] += out[i] * wet * 2;
  });
  return tr;
}
function norm(o, peak = 0.8) {
  let m = 1e-6; for (let i = 0; i < o.length; i++) m = Math.max(m, Math.abs(o[i]));
  const g = peak / m; for (let i = 0; i < o.length; i++) o[i] *= g;
  const f = Math.min(200, o.length >> 2); for (let i = 0; i < f; i++) o[o.length - 1 - i] *= i / f;
  return o;
}

// ---- sound effects: name -> [variants, peak, build(sr, v)]
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
export const SFX = {
  surge: [3, 0.7, (sr, v) => mix(sr, 0.9, [nz(sr, 0.9, { f: 500, f1: 2200, q: 0.9, a: 0.04, seed: v + 1 })], [nz(sr, 0.6, { f: 3000, f1: 1200, q: 0.6, a: 0.08, seed: v + 9 }), 0.05, 0.5],
    ...[0, 1, 2, 3, 4].map(i => [osc(sr, 0.07, { f: 300 + i * 90 + v * 40, f1: 700 + i * 150, curve: 1.5 }), 0.05 + i * 0.07 + v * 0.013, 0.18]))],
  frost: [3, 0.5, (sr, v) => mix(sr, 1.0, [nz(sr, 0.7, { f: 5000, f1: 7000, mode: 'hp', a: 0.03, seed: v + 3 }), 0, 0.35], ...[0, 1, 2, 3, 4, 5].map(i => [osc(sr, 0.5, { f: hz(88 + PENTA[(i * 3 + v) % 8]), curve: 4, a: 0.001 }), i * 0.045, 0.3]))],
  raise: [3, 0.9, (sr, v) => mix(sr, 1.0, [osc(sr, 0.7, { f: 110 + v * 8, f1: 38, sweep: 0.3, curve: 2.5, a: 0.003 })], [nz(sr, 0.9, { f: 700, f1: 120, mode: 'lp', seed: v + 5, a: 0.004 }), 0, 1.4], [nz(sr, 0.15, { f: 1800, q: 1, seed: v + 6 }), 0, 0.5],
    ...[0, 1, 2, 3].map(i => [nz(sr, 0.06, { f: 1200 + i * 300, q: 2, seed: i + v * 7 }), 0.15 + i * 0.09, 0.4]))],
  cleave: [3, 0.9, (sr, v) => mix(sr, 1.0, [nz(sr, 0.08, { f: 2500, q: 0.7, seed: v + 2, a: 0.001 }), 0, 1], [osc(sr, 0.6, { f: 90, f1: 32, sweep: 0.25, curve: 2.5 })], [nz(sr, 0.9, { f: 400, f1: 90, mode: 'lp', seed: v + 8, am: 23, amDepth: 0.6 }), 0.02, 1.6])],
  blaze: [3, 0.7, (sr, v) => mix(sr, 0.9, [nz(sr, 0.9, { f: 300, f1: 1400, q: 0.7, a: 0.03, seed: v + 11, curve: 1.5 })], [nz(sr, 0.7, { f: 200, mode: 'lp', a: 0.02, seed: v + 12 }), 0, 1.5], ...crackle(sr, 10, 0.7, v))],
  smelt: [2, 0.8, (sr, v) => mix(sr, 1.2, [osc(sr, 1.1, { f: 55, f1: 82, type: 'saw', a: 0.08, curve: 1.5 })].map(l => [lp(l[0], sr, 300)]), [nz(sr, 1.2, { f: 250, f1: 700, q: 1.2, a: 0.1, seed: v + 4, am: 9, amDepth: 0.5 }), 0, 1], ...[0, 1, 2].map(i => [osc(sr, 0.15, { f: 120 + i * 30, f1: 260, curve: 2 }), 0.2 + i * 0.22, 0.4]))],
  gale: [3, 0.6, (sr, v) => mix(sr, 1.1, [nz(sr, 1.1, { f: 350 + v * 60, f1: 1300, q: 2.2, seed: v + 20, shape: x => Math.sin(Math.PI * Math.pow(x, 0.6)) })], [nz(sr, 1.0, { f: 900, f1: 500, q: 5, seed: v + 21, shape: x => Math.sin(Math.PI * x) }), 0.05, 0.5])],
  vortex: [2, 0.7, (sr, v) => mix(sr, 1.6, [nz(sr, 1.6, { f: 300, f1: 1100, q: 2.5, seed: v + 30, am: 7, amDepth: 0.7, shape: x => Math.sin(Math.PI * Math.pow(x, 0.7)) })], [nz(sr, 1.6, { f: 160, mode: 'lp', seed: 3, shape: x => Math.sin(Math.PI * x) }), 0, 1.2])],
  // sustained beds, looped while a stroke is held or the world is busy
  bedWater: [1, 0.5, sr => loopify(nz(sr, 2.4, { f: 900, q: 0.5, seed: 41, shape: () => 1, am: 3, amDepth: 0.25 }), sr)],
  bedEarth: [1, 0.6, sr => loopify(nz(sr, 2.4, { f: 160, mode: 'lp', seed: 42, shape: () => 1, am: 11, amDepth: 0.5 }), sr)],
  bedFire: [1, 0.5, sr => loopify(mix(sr, 2.4, [nz(sr, 2.4, { f: 420, q: 0.6, seed: 43, shape: () => 1, am: 5, amDepth: 0.3 })], ...crackle(sr, 40, 2.3, 3)), sr)],
  bedAir: [1, 0.5, sr => loopify(nz(sr, 2.4, { f: 600, q: 1.8, seed: 44, shape: x => 0.7 + 0.3 * Math.sin(x * TAU * 2) }), sr)],
  bedRain: [1, 0.4, sr => loopify(nz(sr, 2.4, { f: 3500, q: 0.5, seed: 45, shape: () => 1 }), sr)],
  steam: [2, 0.45, (sr, v) => nz(sr, 1.3, { f: 4500, f1: 2500, q: 0.7, a: 0.03, seed: v + 50, curve: 1.5 })],
  freeze: [2, 0.45, (sr, v) => mix(sr, 0.5, ...[0, 1, 2, 3, 4].map(i => [nz(sr, 0.03, { f: 3000 + i * 500, q: 3, seed: i + v * 5, a: 0.001 }), i * 0.035, 1]), [osc(sr, 0.4, { f: 2400 + v * 300, curve: 4 }), 0.05, 0.3])],
  shatter: [3, 0.7, (sr, v) => mix(sr, 0.8, [nz(sr, 0.25, { f: 4000, mode: 'hp', seed: v + 60, a: 0.001, curve: 3 })], ...Array.from({ length: 9 }, (_, i) => [osc(sr, 0.25, { f: 2000 + ((i * 733 + v * 311) % 3500), curve: 4, a: 0.001 }), (i * 0.037) % 0.3, 0.25]), [osc(sr, 0.2, { f: 200, f1: 80 }), 0, 0.5])],
  thunder: [2, 1, (sr, v) => mix(sr, 3, [nz(sr, 0.3, { f: 3000, f1: 500, mode: 'lp', seed: v + 70, a: 0.001, curve: 2 }) ], [nz(sr, 3, { f: 300, f1: 60, mode: 'lp', seed: v + 71, a: 0.02, am: 6, amDepth: 0.5, curve: 2 }), 0.03, 3])],
  splash: [3, 0.4, (sr, v) => mix(sr, 0.5, [nz(sr, 0.45, { f: 1200 + v * 200, f1: 500, q: 0.8, seed: v + 80 })], [osc(sr, 0.1, { f: 250 + v * 50, f1: 600 }), 0.02, 0.4])],
  thud: [3, 0.5, (sr, v) => mix(sr, 0.35, [osc(sr, 0.3, { f: 140 + v * 20, f1: 50, sweep: 0.1, curve: 3 })], [nz(sr, 0.15, { f: 800, mode: 'lp', seed: v + 90 }), 0, 0.8])],
  burn: [2, 0.3, (sr, v) => mix(sr, 0.5, [nz(sr, 0.5, { f: 700, f1: 300, seed: v + 95, a: 0.02 })], ...crackle(sr, 6, 0.4, v + 9))],
  clank: [3, 0.35, (sr, v) => mix(sr, 0.4, ...[1, 2.41, 3.93].map((m, i) => [osc(sr, 0.35 - i * 0.08, { f: (420 + v * 70) * m, curve: 4, a: 0.001 }), 0, 0.5]))],
  boom: [2, 1, (sr, v) => mix(sr, 2.6, [osc(sr, 1.8, { f: 90, f1: 28, sweep: 0.8, curve: 2, a: 0.003 })], [nz(sr, 2.5, { f: 2500, f1: 80, mode: 'lp', seed: v + 100, a: 0.002, curve: 2.5 }), 0, 1.5], ...crackle(sr, 25, 1.8, v + 4))],
  crack: [1, 0.9, sr => mix(sr, 1.6, [gong(sr, 98, 1.6), 0, 0.6], [nz(sr, 0.5, { f: 2000, f1: 200, mode: 'lp', seed: 5, a: 0.001, curve: 3 })], [taiko(sr, 55, 1)])],
  hurt: [2, 0.6, (sr, v) => mix(sr, 0.7, [bell(sr, hz(57 - v), 0.7), 0, 0.6], [taiko(sr, 90, 0.4), 0, 0.8])],
  horn: [1, 0.6, sr => mix(sr, 1.8, [lp(osc(sr, 1.7, { f: hz(45), f1: hz(45.3), type: 'saw', a: 0.25, curve: 0.8, vib: 0.004 }), sr, 700)], [lp(osc(sr, 1.7, { f: hz(52), type: 'saw', a: 0.3, curve: 0.8 }), sr, 600), 0, 0.6])],
  chime: [1, 0.4, sr => mix(sr, 1.2, [bell(sr, hz(81), 1.2)], [pluck(sr, hz(81), 0.8), 0, 0.5])],
  discover: [1, 0.55, sr => mix(sr, 2, ...[0, 2, 4, 7].map((s, i) => [bell(sr, hz(74 + s + 5), 1.4), i * 0.08, 0.5]))],
  ready: [1, 0.55, sr => mix(sr, 1.8, ...[62, 69, 74, 78, 81].map((n, i) => [pluck(sr, hz(n), 1.2, 0.8), i * 0.06, 0.6]), [bell(sr, hz(86), 1.5), 0.3, 0.4])],
  ascend: [1, 0.9, sr => mix(sr, 3.5, [gong(sr, 73.4, 3.5)], [taiko(sr, 50, 1.2)], ...[50, 57, 62, 66, 69].map(n => [strings(sr, hz(n), 3, { a: 0.3, bright: 2000 }), 0, 0.35]), [nz(sr, 1.5, { f: 300, f1: 5000, q: 1, shape: x => x < 0.3 ? x / 0.3 : (1 - x) / 0.7 }), 0, 0.3])],
  link: [1, 0.6, sr => mix(sr, 1.2, [bell(sr, hz(74), 1.2)], [bell(sr, hz(81), 1.2), 0.06, 0.8], [taiko(sr, 80, 0.5), 0, 0.7])],
  select: [1, 0.3, sr => mix(sr, 0.3, [block(sr, 1100)], [pluck(sr, hz(86), 0.3, 0.7), 0, 0.4])],
  click: [1, 0.3, sr => block(sr, 700)],
  back: [1, 0.3, sr => block(sr, 480)],
  refuse: [1, 0.35, sr => mix(sr, 0.25, [block(sr, 220)], [block(sr, 196), 0.09, 1])],
  ping: [1, 0.4, sr => mix(sr, 0.8, [bell(sr, hz(88), 0.8)], [bell(sr, hz(93), 0.6), 0.1, 0.6])],
  tick: [1, 0.2, sr => block(sr, 1500)],
  win: [1, 0.8, sr => { const t = new Track(4.5, sr); [62, 66, 69, 74, 78, 81, 86].forEach((n, i) => t.put(pluck(sr, hz(n), 2, 0.7), i * 0.09, 0.5)); [50, 57, 62, 66].forEach(n => t.put(strings(sr, hz(n), 3.8, { a: 0.4, bright: 1800 }), 0.5, 0.3)); t.put(gong(sr, 147, 3.5), 0.6, 0.4); t.put(flute(sr, hz(86), 1.6), 0.9, 0.4); t.put(taiko(sr, 60), 0.6, 0.8); return reverb(t, 0.25).L; }],
  lose: [1, 0.7, sr => { const t = new Track(4, sr); [69, 65, 64, 62, 57].forEach((n, i) => t.put(bowed(sr, hz(n), i === 4 ? 1.8 : 0.5, hz(n + 1)), i * 0.42, 0.4)); t.put(gong(sr, 73, 3.5), 0, 0.5); t.put(strings(sr, hz(38), 3.5, { bright: 500 }), 0.2, 0.5); return reverb(t, 0.3).L; }],
};
function crackle(sr, n, span, seed) { const r = rng(seed + 17); return Array.from({ length: n }, (_, i) => [nz(sr, 0.012 + (r() + 1) * 0.01, { f: 1500 + (r() + 1) * 1500, q: 1.5, seed: i + seed, a: 0.001 }), (r() + 1) / 2 * span, 0.3 + (r() + 1) * 0.3]); }
function loopify(o, sr) { const x = Math.floor(sr * 0.3), n = o.length - x, out = o.slice(0, n); for (let i = 0; i < x; i++) { const k = i / x; out[i] = o[i] * Math.sqrt(k) + o[n + i] * Math.sqrt(1 - k); } return out; }

export function renderSfx(name, v = 0, sr = 32000) {
  const [, peak, fn] = SFX[name];
  const o = fn(sr, v);
  if (name.startsWith('bed')) { let m = 1e-6; for (const s of o) m = Math.max(m, Math.abs(s)); for (let i = 0; i < o.length; i++) o[i] *= peak / m; return o; }
  return norm(o, peak);
}
export const streakRate = n => Math.pow(2, PENTA[Math.min(PENTA.length - 1, n)] / 12);

// ---- music. Each song: root, scale, tempo, progression, lead voice.
const MIN = [0, 3, 5, 7, 10], MAJ = [0, 2, 4, 7, 9], YO = [0, 2, 5, 7, 9], INSEN = [0, 1, 5, 7, 10], HIRA = [0, 2, 3, 7, 8];
export const SONGS = [
  { root: 62, scale: MAJ, bpm: 84, prog: [0, -3, 5, 7], lead: 'flute' },      // reedwater
  { root: 57, scale: MIN, bpm: 92, prog: [0, -4, 3, -2], lead: 'bowed' },     // emberwood
  { root: 64, scale: HIRA, bpm: 76, prog: [0, -4, -2, 0], lead: 'bell' },     // frostmere
  { root: 60, scale: INSEN, bpm: 96, prog: [0, 1, 0, -2], lead: 'flute' },    // dunes
  { root: 55, scale: MIN, bpm: 100, prog: [0, 1, -2, 0], lead: 'bowed' },     // cinderfall
  { root: 62, scale: YO, bpm: 104, prog: [0, -2, -5, -7], lead: 'bowed' },    // confluence
  { root: 62, scale: MAJ, bpm: 66, prog: [0, -3, -7, -5], lead: 'flute' },    // title
];
export const SONG_BARS = 8;
export const songLen = i => SONG_BARS * 4 * 60 / SONGS[i].bpm;

// Three stems of equal length: calm bed, war drums, soaring lead.
export function renderSong(i, sr = 24000) {
  const S = SONGS[i], beat = 60 / S.bpm, len = songLen(i), r = rng(i * 101 + 7), R01 = () => (r() + 1) / 2;
  const mk = () => new Track(len, sr, true, true);
  const calm = mk(), war = mk(), soar = mk();
  const deg = d => { const n = S.scale.length, o = Math.floor(d / n); return S.root + S.scale[((d % n) + n) % n] + 12 * o; };
  const cache = new Map(), P = (n, d = 1.4, b = 0.5) => { const k = n + ':' + d; if (!cache.has(k)) cache.set(k, pluck(sr, hz(n), d, b)); return cache.get(k); };
  // motif reused with variation
  const motif = Array.from({ length: 8 }, () => Math.floor(R01() * 5));
  const rhythm = [[0, 1.5, 2, 3], [0, 1, 1.5, 2.5], [0, 0.5, 1, 2, 3], [0, 2, 3]][i % 4];
  let d = 5;
  for (let bar = 0; bar < SONG_BARS; bar++) {
    const t0 = bar * 4 * beat, ch = S.root + S.prog[(bar >> 1) % 4] - 12;
    if (bar % 2 === 0) {
      for (const [iv, pan] of [[0, -0.4], [7, 0.4], [12, 0], [S.scale === MAJ || S.scale === YO ? 16 : 15, 0.2]]) calm.put(strings(sr, hz(ch + iv), beat * 8 + 0.5, { a: 1.2, bright: 900 }), t0, 0.16, pan);
      calm.put(osc(sr, beat * 8, { f: hz(ch - 12), a: 0.5, curve: 0.7 }), t0, 0.22);
    }
    // plucked arpeggio
    const arp = [0, 2, 4, 5, 7, 5, 4, 2];
    for (let s = 0; s < 8; s++) {
      if (i === 6 && s % 2) continue;
      if (R01() < 0.15) continue;
      calm.put(P(deg(arp[(s + (bar % 2) * 2) % 8] + [0, 3, 1, 4][(bar >> 1) % 4] * (S.prog[(bar >> 1) % 4] ? 1 : 0)) - 12), t0 + s * beat / 2, 0.2 + (s % 4 === 0 ? 0.08 : 0), (s % 2 ? 0.35 : -0.35));
    }
    // melody on calm stem in the second half, on soar always
    let prev = hz(deg(d));
    rhythm.forEach((b, k) => {
      const step = motif[(k + bar * 3) % 8] - 2;
      d = Math.max(3, Math.min(11, d + step + (bar % 4 === 3 && k === rhythm.length - 1 ? -1 : 0)));
      if (bar % 4 === 3 && k === rhythm.length - 1) d = 5;
      const dur = ((rhythm[k + 1] ?? 4) - b) * beat, f = hz(deg(d) + (S.lead === 'bell' ? 12 : 0));
      const voice = S.lead === 'flute' ? flute(sr, f, dur * 1.05, k) : S.lead === 'bell' ? bell(sr, f, 1.8) : bowed(sr, f, dur * 1.02, prev);
      prev = f;
      if (bar >= 4 || i === 6) { if (!(i === 6 && bar % 2)) calm.put(voice, t0 + b * beat, 0.2, 0.1); }
      soar.put(S.lead === 'bowed' ? flute(sr, f * 2 > 1400 ? f : f * 2, dur, k + 3) : bowed(sr, hz(deg(d)), dur, hz(deg(d))), t0 + b * beat, 0.26, -0.15);
    });
    soar.put(strings(sr, hz(ch + 12), beat * 4 + 0.3, { a: 0.2, bright: 2200 }), t0, 0.16, 0.3);
    soar.put(strings(sr, hz(ch + 19), beat * 4 + 0.3, { a: 0.2, bright: 2200 }), t0, 0.12, -0.3);
    // drums
    const pat = bar % 4 === 3 ? [0, 0.75, 1.5, 2, 2.5, 3, 3.25, 3.5, 3.75] : [0, 0.75, 1.5, 2.5, 3];
    pat.forEach((b, k) => war.put(drum(sr, k === 0 ? 52 : b % 1 === 0 ? 68 : 96), t0 + b * beat, k === 0 ? 0.75 : 0.45, (k % 3 - 1) * 0.3));
    for (let s = 0; s < 8; s++) war.put(block(sr, s % 2 ? 1300 : 800), t0 + s * beat / 2 + (s % 2 ? 0 : beat / 4), 0.07, 0.5);
    for (let s = 0; s < 8; s++) war.put(P(ch + (s % 4 === 3 ? 7 : 0) - (ch > 50 ? 12 : 0) + 12, 0.4, 0.9), t0 + s * beat / 2, 0.22, -0.2);
    if (bar % 4 === 0) war.put(gong(sr, hz(S.root - 24), 3), t0, 0.25);
  }
  const out = {};
  for (const [k, t, pk] of [['calm', calm, 0.5], ['war', war, 0.55], ['soar', soar, 0.45]]) {
    reverb(t, k === 'war' ? 0.15 : 0.3, 1.2);
    let m = 1e-6; for (let j = 0; j < t.n; j++) m = Math.max(m, Math.abs(t.L[j]), Math.abs(t.R[j]));
    for (let j = 0; j < t.n; j++) { t.L[j] *= pk / m; t.R[j] *= pk / m; }
    out[k] = [t.L, t.R];
  }
  return out;
}
const drums = new Map();
export function drum(sr, f) { const k = sr + ':' + f; if (!drums.has(k)) drums.set(k, taiko(sr, f, f < 60 ? 1.1 : 0.6, f)); return drums.get(k); }
