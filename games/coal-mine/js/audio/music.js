// The score: slow airs in D minor for low strings, felt piano and a far-off
// colliery cornet.
import { RATE, rand } from './synth.js';

const TAU = Math.PI * 2;
export const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export class Track {
  constructor(sec, rate = RATE) { this.rate = rate; this.n = Math.ceil(sec * rate); this.L = new Float32Array(this.n); this.R = new Float32Array(this.n); }
  add(i, v, pan = 0) { if (i < 0 || i >= this.n) return; this.L[i] += v * Math.cos((pan + 1) * 0.7854); this.R[i] += v * Math.sin((pan + 1) * 0.7854); }
}

// Band-limited-ish wavetables, rebuilt per register.
const tables = new Map();
function table(kind, f, rate) {
  const top = Math.max(1, Math.min(40, Math.floor(rate / 2.5 / f)));
  const key = kind + top;
  if (tables.has(key)) return tables.get(key);
  const N = 2048, t = new Float32Array(N + 1);
  for (let h = 1; h <= top; h++) {
    let a;
    if (kind === 'string') a = (1 / h) * (h === 1 ? 0.8 : 1) / (1 + (h * f) / 2500) * (1 + 0.6 * Math.exp(-(((h * f - 500) / 300) ** 2)));
    else if (kind === 'brass') a = (1 / h ** 0.8) * (1 + 1.5 * Math.exp(-(((h * f - 1100) / 500) ** 2))) / (1 + ((h * f) / 3000) ** 2);
    else if (kind === 'soft') a = 1 / h ** 1.8;
    else if (kind === 'voice') { const F = h * f; a = (Math.exp(-(((F - 600) / 160) ** 2)) + 0.6 * Math.exp(-(((F - 1000) / 200) ** 2)) + 0.15 * Math.exp(-(((F - 2600) / 300) ** 2)) + 0.3 / h) / Math.sqrt(h); }
    else a = h === 1 ? 1 : 0;
    const ph = h * 1.7;
    for (let i = 0; i < N; i++) t[i] += a * Math.sin((TAU * h * i) / N + ph);
  }
  let m = 0; for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(t[i]));
  for (let i = 0; i < N; i++) t[i] /= m; t[N] = t[0];
  tables.set(key, t);
  return t;
}

// Sustained ensemble voice.
export function bow(tr, t0, dur, midi, amp, o = {}) {
  const { kind = 'string', att = 0.5, rel = 0.8, pan = 0, voices = 3, detune = 0.006, vib = 0.004, bright = 2400, swell = 0, seed = 1 } = o;
  const rate = tr.rate, f = hz(midi), tb = table(kind, f, rate), r = rand(seed + midi * 13 + Math.floor(t0 * 100));
  const s0 = Math.floor(t0 * rate), n = Math.floor((dur + rel) * rate);
  for (let v = 0; v < voices; v++) {
    const dt = voices > 1 ? 1 + detune * ((v / (voices - 1)) * 2 - 1) : 1, p = Math.max(-1, Math.min(1, pan + (voices > 1 ? ((v / (voices - 1)) - 0.5) * 0.7 : 0)));
    const gl = Math.cos((p + 1) * 0.7854) * amp / Math.sqrt(voices), gr = Math.sin((p + 1) * 0.7854) * amp / Math.sqrt(voices);
    let ph = r() * 2048, lp = 0, lp2 = 0; const vr = 4.6 + r() * 1.2, vp = r() * 6;
    const inc = ((f * dt) / rate) * 2048;
    let env = 0, k = 0.1, step = inc;
    for (let i = 0; i < n; i++) {
      const j = s0 + i; if (j >= tr.n) break;
      if ((i & 31) === 0) {
        const t = i / rate;
        env = t < att ? (t / att) ** 1.5 : t < dur ? 1 : Math.max(0, 1 - (t - dur) / rel) ** 2;
        if (swell) env *= 1 - swell + swell * Math.sin(Math.min(1, t / dur) * Math.PI);
        const fc = bright * (0.35 + 0.65 * env);
        k = 1 - Math.exp((-TAU * fc) / rate);
        step = inc * (1 + vib * Math.sin(TAU * vr * t + vp) * Math.min(1, t / 0.8));
      }
      ph += step; if (ph >= 2048) ph -= 2048;
      const q = ph | 0, x = tb[q] + (tb[q + 1] - tb[q]) * (ph - q);
      lp += k * (x - lp); lp2 += k * (lp - lp2);
      if (j >= 0) { tr.L[j] += lp2 * env * gl; tr.R[j] += lp2 * env * gr; }
    }
  }
}

// Felt piano: a few stretched partials, soft hammer.
export function piano(tr, t0, midi, amp, o = {}) {
  const { pan = (midi - 60) / 40, len = 4, hard = 0.5 } = o, rate = tr.rate, f = hz(midi), s0 = Math.floor(t0 * rate);
  const gl = Math.cos((pan + 1) * 0.7854) * amp, gr = Math.sin((pan + 1) * 0.7854) * amp;
  const base = 2.6 * (220 / f) ** 0.4;
  for (let h = 1; h <= 8; h++) {
    const fh = f * h * Math.sqrt(1 + 0.0004 * h * h); if (fh > rate / 2.4) break;
    const a = (1 / h ** (1.9 - hard)) * (h === 7 ? 0.3 : 1), dec = base / (1 + (h - 1) * 0.55);
    const n = Math.min(Math.floor(Math.min(len, dec * 5) * rate), tr.n - s0);
    // recursive oscillator pair, slightly detuned for the low partials
    for (const d of h < 3 ? [0.9994, 1.0007] : [1]) {
      const w = (TAU * fh * d) / rate, c = 2 * Math.cos(w), g = a * (h < 3 ? 0.55 : 1);
      let y1 = Math.sin(-w), y2 = Math.sin(-2 * w), e = g; const k = Math.exp(-1 / (dec * rate));
      for (let i = 0; i < n; i++) {
        const y = c * y1 - y2; y2 = y1; y1 = y;
        const v = y * e * (i < 200 ? i / 200 : 1) * (n - i < 2000 ? (n - i) / 2000 : 1); e *= k;
        if (s0 + i >= 0) { tr.L[s0 + i] += v * gl; tr.R[s0 + i] += v * gr; }
      }
    }
  }
}

// Plucked string (Karplus-Strong), for the harp-like undertow.
export function pluck(tr, t0, midi, amp, o = {}) {
  const { pan = 0, len = 2.5, damp = 0.996, seed = 3 } = o, rate = tr.rate, f = hz(midi), N = Math.max(2, Math.round(rate / f)), r = rand(seed + midi);
  const d = new Float32Array(N); let p = 0; for (let i = 0; i < N; i++) { p += (r() * 2 - 1 - p) * 0.5; d[i] = p; }
  const s0 = Math.floor(t0 * rate), n = Math.floor(len * rate);
  for (let i = 0, k = 0; i < n; i++) { const a = d[k], b = d[(k + 1) % N]; d[k] = (a + b) * 0.5 * damp; k = (k + 1) % N; tr.add(s0 + i, a * amp * (n - i < 1500 ? (n - i) / 1500 : 1), pan); }
}

export function drum(tr, t0, amp, o = {}) {
  const { f = 60, dec = 0.5, noise = 0.3, seed = 9, pan = 0, drop = 1.2 } = o, rate = tr.rate, r = rand(seed + Math.floor(t0 * 1000)), s0 = Math.floor(t0 * rate), n = Math.floor(dec * 5 * rate);
  let ph = 0, lp = 0;
  for (let i = 0; i < n; i++) { const t = i / rate, e = Math.exp(-t / dec); ph += (TAU * f * (1 + drop * Math.exp(-t / 0.03))) / rate; lp += ((r() * 2 - 1) - lp) * 0.15; tr.add(s0 + i, (Math.sin(ph) * e + lp * noise * Math.exp(-t / 0.05) * 3) * amp, pan); }
}

// Schroeder/Freeverb-style stereo reverb, in place.
export function reverb(tr, mix = 0.3, size = 0.86, damp = 0.35) {
  const sc = tr.rate / 44100, combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], aps = [556, 441, 341, 225];
  const out = [0, 1].map((c) => {
    const o = new Float32Array(tr.n), src = tr.L, src2 = tr.R;
    for (const cl of combs) {
      const N = Math.floor((cl + c * 23) * sc * 1.3), d = new Float32Array(N); let k = 0, f = 0;
      for (let i = 0; i < tr.n; i++) { const y = d[k]; f = y * (1 - damp) + f * damp; d[k] = (src[i] + src2[i]) * 0.015 + f * size; o[i] += y; if (++k >= N) k = 0; }
    }
    for (const al of aps) {
      const N = Math.floor((al + c * 23) * sc), d = new Float32Array(N); let k = 0;
      for (let i = 0; i < tr.n; i++) { const b = d[k], x = o[i]; o[i] = b - x; d[k] = x + b * 0.5; if (++k >= N) k = 0; }
    }
    return o;
  });
  for (let i = 0; i < tr.n; i++) { tr.L[i] += out[0][i] * mix * 3; tr.R[i] += out[1][i] * mix * 3; }
  return tr;
}
export function level(tr, peak = 0.8) {
  let m = 1e-6; for (let i = 0; i < tr.n; i++) m = Math.max(m, Math.abs(tr.L[i]), Math.abs(tr.R[i]));
  const k = peak / m; for (let i = 0; i < tr.n; i++) { tr.L[i] *= k; tr.R[i] *= k; }
  return tr;
}

// ---------------------------------------------------------------- the airs
// Chords as MIDI. D minor: Dm, Bb, F, C, Gm, A.
const CH = { Dm: [50, 57, 62, 65], Bb: [46, 53, 58, 62], F: [41, 53, 57, 60], C: [48, 55, 60, 64], Gm: [43, 55, 58, 62], A: [45, 52, 57, 61], Am: [45, 52, 57, 60], Dsus: [50, 57, 62, 64] };
export const chord = (n) => CH[n];

// The tune, in beats: [midi, beats]. Slow 3/4, like a hymn remembered badly.
export const TUNE = [
  [69, 2], [65, 1], [62, 2], [64, 1], [65, 1.5], [67, 0.5], [69, 1], [67, 3],
  [70, 2], [69, 1], [67, 2], [65, 1], [64, 1.5], [62, 0.5], [64, 1], [62, 3],
];
export const TUNE_B = [
  [74, 2], [72, 1], [70, 2], [69, 1], [67, 1.5], [69, 0.5], [70, 1], [69, 3],
  [65, 2], [67, 1], [69, 2], [65, 1], [64, 1], [61, 1], [64, 1], [62, 3],
];
export const PROG = ['Dm', 'Dm', 'Bb', 'C', 'Gm', 'C', 'A', 'Dm'];
export const PROG_B = ['Bb', 'Gm', 'Gm', 'F', 'Dm', 'F', 'A', 'Dm'];

export function melody(tr, t0, beat, notes, fn, transpose = 0) {
  let t = t0;
  for (const [m, b] of notes) { if (m) fn(t, b * beat, m + transpose); t += b * beat; }
  return t;
}

// Cues are rendered one at a time and played with long silences between.
export const CUES = [
  { name: 'lamp', sec: 62, build(tr) { // piano alone over a held fifth
    const beat = 60 / 52, bar = beat * 3;
    bow(tr, 0, 54, 38, 0.10, { att: 6, rel: 6, bright: 500, voices: 2 });
    bow(tr, 4, 48, 45, 0.05, { att: 8, rel: 6, bright: 600, voices: 2 });
    [...PROG, ...PROG_B].forEach((c, i) => {
      const n = CH[c], t = 2 + i * bar;
      piano(tr, t, n[0], 0.20, { len: 5 }); piano(tr, t + beat, n[1], 0.08); piano(tr, t + beat * 2, n[2], 0.08);
      if (i >= 8) bow(tr, t, bar, n[2], 0.035, { att: 1.2, rel: 1.5, bright: 1200 });
    });
    const end = melody(tr, 2, beat, TUNE, (t, d, m) => piano(tr, t, m, 0.2, { len: Math.max(2.5, d + 1.5) }));
    melody(tr, end, beat, TUNE_B, (t, d, m) => piano(tr, t, m, 0.19, { len: Math.max(2.5, d + 1.5) }));
  } },
  { name: 'deep', sec: 56, build(tr) { // no pulse: drones, a far cornet
    const seq = [['Dm', 0], ['Bb', 12], ['Gm', 24], ['A', 34], ['Dm', 42]];
    seq.forEach(([c, t], i) => {
      const d = (seq[i + 1] ? seq[i + 1][1] : 50) - t, n = CH[c];
      bow(tr, t, d, n[0] - (n[0] > 45 ? 12 : 0), 0.16, { att: 4, rel: 5, bright: 420, voices: 3 });
      bow(tr, t + 1, d - 1, n[1], 0.06, { att: 5, rel: 5, bright: 900, kind: 'voice', voices: 3 });
      bow(tr, t + 2, d - 2, n[3], 0.04, { att: 5, rel: 5, bright: 1400, kind: 'voice', voices: 3 });
    });
    const r = rand(77);
    for (let i = 0; i < 16; i++) piano(tr, 3 + i * 2.9 + r() * 1.5, [74, 77, 81, 76, 69, 72][Math.floor(r() * 6)], 0.05 + r() * 0.05, { pan: r() * 1.4 - 0.7, len: 5, hard: 0.2 });
    melody(tr, 14, 1.5, TUNE.slice(0, 8), (t, d, m) => bow(tr, t, d * 0.95, m - 12, 0.05, { kind: 'brass', att: 0.25, rel: 0.8, voices: 1, vib: 0.006, bright: 1300, pan: -0.4 }));
  } },
  { name: 'haul', sec: 50, build(tr) { // a trudge: low pulse and the tune on a tired cornet
    const beat = 60 / 66, bar = beat * 3;
    const prog = [...PROG, ...PROG.slice(0, 4), 'Gm', 'Dm', 'A', 'Dm'];
    prog.forEach((c, i) => {
      const n = CH[c], t = 1 + i * bar, root = n[0] < 45 ? n[0] + 12 : n[0];
      for (let k = 0; k < 3; k++) { pluck(tr, t + k * beat, k ? n[1] : root - 12, k ? 0.10 : 0.22, { len: 1.6, pan: k ? 0.3 : -0.1 }); }
      pluck(tr, t + beat * 1.5, n[2], 0.07, { pan: 0.4 }); pluck(tr, t + beat * 2.5, n[3], 0.06, { pan: -0.4 });
      drum(tr, t, 0.16, { f: 52, dec: 0.25, noise: 0.15 });
      bow(tr, t, bar, root - 12, 0.09, { att: 0.4, rel: 0.8, bright: 500, voices: 2 });
      bow(tr, t, bar, n[2], 0.035, { att: 0.8, rel: 1, bright: 1100 }); bow(tr, t, bar, n[3], 0.03, { att: 0.8, rel: 1, bright: 1100 });
    });
    const end = melody(tr, 1 + bar * 4, beat, TUNE, (t, d, m) => bow(tr, t, d * 0.92, m - 12, 0.075, { kind: 'brass', att: 0.09, rel: 0.35, voices: 2, detune: 0.003, vib: 0.005, bright: 1800, swell: 0.3 }));
    melody(tr, end, beat, TUNE.slice(8), (t, d, m) => piano(tr, t, m, 0.16));
  } },
  { name: 'home', sec: 16, build(tr) { // promotion: the band plays four bars in the major
    const beat = 0.62, bar = beat * 3, up = { D: [50, 57, 62, 66], G: [43, 55, 59, 62], A: [45, 57, 61, 64] };
    ['D', 'G', 'A', 'D'].forEach((c, i) => { const n = up[c], t = 0.2 + i * bar * 1.5, d = i === 3 ? 5 : bar * 1.5; n.forEach((m, k) => bow(tr, t, d, m, k ? 0.06 : 0.12, { kind: k ? 'brass' : 'string', att: 0.15, rel: i === 3 ? 3 : 0.4, bright: 2200, voices: 2 })); drum(tr, t, 0.25, { f: 55 }); });
    melody(tr, 0.2, beat * 1.5, [[74, 2], [73, 1], [71, 2], [74, 1], [73, 1.5], [71, 0.5], [69, 1], [74, 6]], (t, d, m) => bow(tr, t, d * 0.95, m - 12, 0.11, { kind: 'brass', att: 0.06, rel: 0.5, voices: 2, bright: 2600 }));
  } },
];

export function renderCue(i) {
  const c = CUES[i], tr = new Track(c.sec);
  c.build(tr);
  reverb(tr, 0.5, 0.88, 0.4);
  const f = Math.floor(3 * RATE);
  for (let k = 0; k < f; k++) { const g = k / f; tr.L[tr.n - 1 - k] *= g; tr.R[tr.n - 1 - k] *= g; }
  level(tr, 0.7);
  return [tr.L, tr.R];
}
