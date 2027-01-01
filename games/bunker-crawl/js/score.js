// The score: a weary camp waltz and a two-layer descent theme in D minor.
// `base` and `fight` share a tempo and length so combat can fade in over exploration.
import { rng } from './util.js';

export const RATE = 24000, BPM = 96, BARS = 8;
const TAU = Math.PI * 2, hz = m => 440 * 2 ** ((m - 69) / 12);
// i - VI - iv - V, two bars each-ish
export const PROG = [[38, [0, 3, 7, 10]], [38, [0, 3, 7, 14]], [34, [0, 4, 7, 11]], [34, [0, 4, 7, 14]], [31, [0, 3, 7, 10]], [31, [0, 3, 7, 14]], [33, [0, 4, 7, 10]], [33, [0, 4, 7, 13]]];

class Mix {
  constructor(sec, seed) { this.n = Math.round(sec * RATE); this.L = new Float32Array(this.n); this.R = new Float32Array(this.n); this.r = rng(seed); }
  // Voices wrap around the loop end so tails are seamless.
  add(at, dur, g, pan, fn) {
    const o = Math.floor(at * RATE), n = Math.floor(dur * RATE), gl = g * Math.cos((pan + 1) * Math.PI / 4), gr = g * Math.sin((pan + 1) * Math.PI / 4);
    for (let i = 0; i < n; i++) { const s = fn(i / RATE, i / n), k = (o + i) % this.n; this.L[k] += s * gl; this.R[k] += s * gr; }
  }
  pad(at, dur, m, g, pan = 0, cut = 0.05) {
    const f = hz(m); let a = this.r(), b = this.r(), c = this.r(), lp = 0, lp2 = 0;
    this.add(at, dur, g, pan, (t, u) => {
      a = (a + f / RATE) % 1; b = (b + f * 1.007 / RATE) % 1; c = (c + f * 0.994 / RATE) % 1;
      lp += ((a + b + c) * 0.66 - 1 - lp) * cut; lp2 += (lp - lp2) * cut * 1.5;
      return lp2 * Math.min(1, u * 4, (1 - u) * 3);
    });
  }
  // Karplus-Strong string.
  pluck(at, m, g, pan = 0, dur = 1.6, damp = 0.996) {
    const n = Math.max(2, Math.round(RATE / hz(m))), buf = Float32Array.from({ length: n }, () => this.r() * 2 - 1);
    for (let i = 1; i < n; i++) buf[i] = buf[i] * 0.5 + buf[i - 1] * 0.5;
    let i = 0;
    this.add(at, dur, g, pan, (t, u) => { const j = (i + 1) % n, s = buf[i]; buf[i] = (s + buf[j]) * 0.5 * damp; i = j; return s * Math.min(1, (1 - u) * 8); });
  }
  bass(at, dur, m, g, cut = 0.08) {
    const f = hz(m); let a = 0, lp = 0;
    this.add(at, dur, g, 0, (t, u) => { a = (a + f / RATE) % 1; lp += (a * 2 - 1 - lp) * (cut * (0.3 + Math.exp(-t * 10))); return (lp + Math.sin(a * TAU) * 0.8) * Math.min(1, t * 200, (1 - u) * 6); });
  }
  bell(at, m, g, pan = 0, dur = 2) { const f = hz(m) * TAU; this.add(at, dur, g, pan, (t, u) => Math.sin(f * t + Math.sin(f * 2 * t) * 1.2 * Math.exp(-t * 4)) * Math.exp(-t * 3) * Math.min(1, t * 300, (1 - u) * 8)); }
  kick(at, g) { let p = 0; this.add(at, 0.4, g, 0, t => { p += (45 + 110 * Math.exp(-t * 30)) / RATE; return Math.tanh(Math.sin(p * TAU) * 1.5) * Math.exp(-t * 9); }); }
  tom(at, f, g, pan = 0) { let p = 0, lp = 0; this.add(at, 0.6, g, pan, t => { p += f * (1 + 0.6 * Math.exp(-t * 20)) / RATE; lp += (this.r() * 2 - 1 - lp) * 0.1; return (Math.sin(p * TAU) + lp * 1.5 * Math.exp(-t * 15)) * Math.exp(-t * 7); }); }
  snare(at, g, pan = 0) { let lp = 0; this.add(at, 0.3, g, pan, t => { const x = this.r() * 2 - 1; lp += (x - lp) * 0.3; return ((x - lp) * 0.8 + Math.sin(t * 190 * TAU) * 0.6 * Math.exp(-t * 20)) * Math.exp(-t * 16); }); }
  hat(at, g, pan = 0.3) { let lp = 0; this.add(at, 0.06, g, pan, t => { const x = this.r() * 2 - 1; lp += (x - lp) * 0.6; return (x - lp) * Math.exp(-t * 70); }); }
  clank(at, f, g, pan) { this.add(at, 0.5, g, pan, t => Math.sin(f * TAU * t + Math.sin(f * 2.76 * TAU * t) * 3 * Math.exp(-t * 10)) * Math.exp(-t * 12)); }
  stab(at, dur, m, g, pan) {
    const f = hz(m); let a = 0, b = 0.5, lp = 0;
    this.add(at, dur, g, pan, (t, u) => { a = (a + f / RATE) % 1; b = (b + f * 1.005 / RATE) % 1; lp += (a + b - 1 - lp) * (0.03 + 0.25 * Math.exp(-t * 8)); return Math.tanh(lp * 2) * Math.min(1, t * 80, (1 - u) * 5); });
  }
  reverb(wet = 0.3) {
    for (const [ch, off] of [[this.L, 0], [this.R, 23]]) {
      const out = new Float32Array(this.n);
      for (const len of [1117, 1327, 1559, 1801]) {
        const d = len + off * 3, buf = new Float32Array(d); let i = 0, lp = 0;
        for (let pass = 0; pass < 2; pass++) for (let k = 0; k < this.n; k++) { const y = buf[i]; lp += (y - lp) * 0.35; buf[i] = ch[k] + lp * 0.8; if (pass) out[k] += y; i = (i + 1) % d; }
      }
      for (let k = 0; k < this.n; k++) ch[k] += out[k] * wet * 0.25;
    }
  }
  done(peak = 0.8) {
    let p = 1e-6; for (let i = 0; i < this.n; i++) p = Math.max(p, Math.abs(this.L[i]), Math.abs(this.R[i]));
    for (let i = 0; i < this.n; i++) { this.L[i] *= peak / p; this.R[i] *= peak / p; }
    return [this.L, this.R];
  }
}

const MEL = [[0, 0, 74], [0, 3, 77], [1, 0, 76], [1, 2, 72], [2, 0, 74], [2, 3, 70], [3, 1, 69], [4, 0, 70], [4, 2, 74], [5, 0, 72], [5, 2.5, 70], [6, 0, 69], [6, 2, 73], [7, 0, 76]];

export function render(stem) {
  const beat = 60 / BPM, bar = beat * 4;
  if (stem === 'camp') {
    // Slow 6/8 fingerpicking by the fire.
    const e = 0.36, len = e * 6, M = new Mix(len * BARS, 5);
    const prog = [[50, [0, 7, 12, 15, 19]], [46, [0, 7, 12, 16, 19]], [53, [0, 7, 12, 16, 19]], [48, [0, 7, 12, 16, 19]], [50, [0, 7, 12, 15, 19]], [43, [0, 7, 12, 15, 19]], [46, [0, 7, 12, 16, 23]], [45, [0, 7, 12, 16, 19]]];
    prog.forEach(([r, ch], i) => {
      [0, 2, 3, 4, 3, 2].forEach((c, k) => M.pluck(i * len + k * e + M.r() * 0.015, r + ch[c], k ? 0.35 : 0.55, (c - 2) * 0.2, 2.2));
      M.pad(i * len, len * 1.3, r + 12, 0.12, -0.4, 0.03); M.pad(i * len, len * 1.3, r + ch[3] + 12, 0.08, 0.4, 0.03);
      M.bass(i * len, len * 0.9, r - 12, 0.18, 0.03);
    });
    [[0, 0, 81], [0, 3, 79], [1, 0, 77], [2, 0, 81], [2, 4, 84], [3, 0, 79], [4, 0, 77], [4, 3, 76], [5, 0, 74], [6, 0, 77], [6, 3, 74], [7, 0, 76]].forEach(([b, k, m]) => M.bell(b * len + k * e, m, 0.13, 0.3, 2.5));
    M.reverb(0.5); return M.done(0.7);
  }
  const M = new Mix(bar * BARS, stem === 'base' ? 11 : 12);
  PROG.forEach(([r, ch], i) => {
    const t = i * bar;
    if (stem === 'base') {
      M.pad(t, bar * 1.25, r + 12, 0.3, -0.3, 0.035);
      ch.slice(1).forEach((c, k) => M.pad(t, bar * 1.25, r + 24 + c, 0.13, (k - 1) * 0.6, 0.03));
      M.bass(t, bar, r, 0.3, 0.02);
      for (let k = 0; k < 8; k++) if ((k + i) % 3 !== 1) M.pluck(t + k * beat / 2, r + 24 + ch[[0, 2, 1, 3, 2, 1, 3, 2][k]], 0.16, k % 2 ? 0.5 : -0.5, 1.2);
      M.tom(t, 55, 0.35); if (i % 2) M.tom(t + beat * 2.5, 62, 0.2, 0.3);
      if (i % 4 === 3) M.clank(t + beat * 3, 310, 0.06, -0.6);
    } else {
      for (let k = 0; k < 16; k++) {
        const s = t + k * beat / 4;
        if ([0, 6, 8, 10].includes(k) || (i % 2 && k === 14)) M.kick(s, 0.9);
        if (k === 4 || k === 12) M.snare(s, 0.55);
        if (k % 2 === 0) M.hat(s, k % 4 ? 0.25 : 0.12); else if (i % 2) M.hat(s, 0.1, -0.3);
        if ([0, 3, 6, 8, 10, 11, 14].includes(k)) M.bass(s, beat * 0.45, r + (k === 11 ? 12 : 0), 0.45, 0.12);
      }
      M.stab(t, beat * 1.4, r + 12, 0.3, -0.4); M.stab(t, beat * 1.4, r + 19, 0.25, 0.4);
      M.stab(t + beat * 2.5, beat * 0.9, r + 12 + ch[1], 0.22, 0.3); M.stab(t + beat * 2.5, beat * 0.9, r + 24, 0.18, -0.3);
      M.clank(t + beat * 1.75, 420, 0.1, 0.6); M.clank(t + beat * 3.5, 560, 0.08, -0.6);
      if (i % 4 === 3) for (let k = 0; k < 4; k++) M.tom(t + beat * 3 + k * beat / 4, 110 - k * 15, 0.5, (k - 1.5) * 0.4);
    }
  });
  for (const [b, k, m] of MEL) {
    if (stem === 'base') M.bell(b * bar + k * beat, m, 0.12, 0.2, 2.5);
    else { M.stab(b * bar + k * beat, beat * 1.6, m - 12, 0.2, 0.1); M.pad(b * bar + k * beat, beat * 2, m, 0.12, -0.2, 0.12); }
  }
  M.reverb(stem === 'base' ? 0.6 : 0.25);
  return M.done(stem === 'base' ? 0.6 : 0.8);
}
