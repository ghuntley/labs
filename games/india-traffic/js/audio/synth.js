// A tiny offline software studio. Everything is rendered into Float32Arrays so the
// same code scores the in-game radio and any offline mix.

export const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
let seed = 22222;
export const reseed = (s) => { seed = s; };
export const noise = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
const TAU = Math.PI * 2;
const SIN = new Float32Array(4096);
for (let i = 0; i < 4096; i++) SIN[i] = Math.sin((i / 4096) * TAU);
const fsin = (ph) => SIN[((ph * 4096) | 0) & 4095];

export class Track {
  constructor(sec, sr = 32000) { this.sr = sr; this.n = Math.ceil(sec * sr); this.L = new Float32Array(this.n); this.R = new Float32Array(this.n); this.wrap = true; }
  /** Mix a mono buffer in at time t. Tails wrap to the start so loops are seamless. */
  add(buf, t, gain = 1, pan = 0) {
    const o = Math.round(t * this.sr), gl = gain * Math.cos((pan + 1) * Math.PI / 4) * 1.414, gr = gain * Math.sin((pan + 1) * Math.PI / 4) * 1.414;
    const { L, R, n } = this;
    for (let i = 0; i < buf.length; i++) {
      let j = o + i;
      if (j >= n) { if (!this.wrap) break; j %= n; }
      if (j < 0) continue;
      L[j] += buf[i] * gl; R[j] += buf[i] * gr;
    }
  }
  mix(other, gain = 1) { for (let i = 0; i < this.n; i++) { this.L[i] += other.L[i] * gain; this.R[i] += other.R[i] * gain; } }
}

// ---------------------------------------------------------------- filters
export function biquad(type, f, q, sr) {
  const w = (TAU * Math.min(f, sr * 0.45)) / sr, cs = Math.cos(w), al = Math.sin(w) / q;
  let b0, b1, b2; const a0 = 1 + al, a1 = -2 * cs, a2 = 1 - al;
  if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; }
  else if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; }
  else { b0 = al; b1 = 0; b2 = -al; }
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}
export function filter(buf, type, f, q, sr) {
  const { b0, b1, b2, a1, a2 } = biquad(type, f, q, sr);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < buf.length; i++) { const x = buf[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; buf[i] = y; }
  return buf;
}
const mk = (sec, sr) => new Float32Array(Math.max(1, Math.floor(sec * sr)));

// ---------------------------------------------------------------- percussion
export const drums = {
  kick(sr, { f0 = 150, f1 = 48, dec = 0.32, click = 0.5 } = {}) {
    const b = mk(dec * 1.6, sr); let ph = 0;
    for (let i = 0; i < b.length; i++) { const t = i / sr; ph += (f1 + (f0 - f1) * Math.exp(-t * 32)) / sr; b[i] = Math.tanh(fsin(ph) * 1.8) * Math.exp(-t / (dec * 0.45)) + (t < 0.004 ? noise() * click : 0); }
    return b;
  },
  // dhol bass head: a booming, pitch-bent thump
  dha(sr, { f = 82, dec = 0.38, bend = 1.5 } = {}) {
    const b = mk(dec * 1.8, sr); let ph = 0, ph2 = 0;
    for (let i = 0; i < b.length; i++) {
      const t = i / sr, fr = f * (1 + (bend - 1) * Math.exp(-t * 18)) * (1 + 0.12 * Math.sin(Math.min(1, t / 0.25) * 3.14));
      ph += fr / sr; ph2 += (fr * 1.52) / sr;
      b[i] = (Math.tanh(fsin(ph) * 2.2) * 0.8 + fsin(ph2) * 0.25 * Math.exp(-t * 20)) * Math.exp(-t / (dec * 0.5)) + noise() * 0.35 * Math.exp(-t * 90);
    }
    return b;
  },
  // dhol treble: the crack of the cane
  tak(sr, { f = 420, dec = 0.09 } = {}) {
    const b = mk(dec * 3, sr), nz = mk(dec * 3, sr); let ph = 0;
    for (let i = 0; i < b.length; i++) nz[i] = noise();
    filter(nz, 'bp', 2600, 0.9, sr);
    for (let i = 0; i < b.length; i++) { const t = i / sr; ph += (f * (1 + 0.3 * Math.exp(-t * 60))) / sr; b[i] = (fsin(ph) * 0.7 + fsin(ph * 2.3) * 0.3) * Math.exp(-t / (dec * 0.6)) + nz[i] * 1.6 * Math.exp(-t / (dec * 0.35)); }
    return b;
  },
  // tabla dayan: ringing, harmonic
  na(sr, { f = 330, dec = 0.35, open = 1 } = {}) {
    const b = mk(dec * 2.5, sr);
    const parts = [[1, 1, 1], [2, 0.6, 0.8], [3, 0.45, 0.6], [4, 0.25, 0.4], [5.02, 0.12, 0.3]];
    for (let i = 0; i < b.length; i++) {
      const t = i / sr; let v = 0;
      for (const [m, a, d] of parts) v += fsin(f * m * t) * a * Math.exp(-t / (dec * d * 0.5 * open + 0.01));
      b[i] = v * 0.6 + noise() * 0.3 * Math.exp(-t * 300);
    }
    return b;
  },
  // tabla bayan: the swooping "ghe"
  ghe(sr, { f = 95, dec = 0.4, rise = 0.5 } = {}) {
    const b = mk(dec * 2, sr); let ph = 0;
    for (let i = 0; i < b.length; i++) { const t = i / sr; ph += (f * (1 + rise * (1 - Math.exp(-t * 9)))) / sr; b[i] = (fsin(ph) + 0.2 * fsin(ph * 2)) * Math.exp(-t / (dec * 0.55)) * Math.min(1, t * 400); }
    return b;
  },
  snare(sr, { dec = 0.16, f = 190 } = {}) {
    const b = mk(dec * 3, sr); for (let i = 0; i < b.length; i++) b[i] = noise();
    filter(b, 'hp', 900, 0.7, sr);
    for (let i = 0; i < b.length; i++) { const t = i / sr; b[i] = b[i] * 0.8 * Math.exp(-t / (dec * 0.5)) + fsin(f * t * (1 + 0.02 / (t + 0.02))) * 0.6 * Math.exp(-t * 30); }
    return b;
  },
  clap(sr) {
    const b = mk(0.3, sr); for (let i = 0; i < b.length; i++) b[i] = noise();
    filter(b, 'bp', 1300, 1.1, sr);
    for (let i = 0; i < b.length; i++) { const t = i / sr, k = t < 0.03 ? Math.exp(-((t % 0.01) * 300)) : Math.exp(-(t - 0.03) * 22); b[i] *= k * 2.2; }
    return b;
  },
  hat(sr, { dec = 0.04 } = {}) {
    const b = mk(dec * 4, sr); for (let i = 0; i < b.length; i++) b[i] = noise();
    filter(b, 'hp', 7000, 0.8, sr);
    for (let i = 0; i < b.length; i++) b[i] *= Math.exp(-i / sr / dec);
    return b;
  },
  shaker(sr) {
    const b = mk(0.09, sr); for (let i = 0; i < b.length; i++) b[i] = noise();
    filter(b, 'bp', 5500, 1.5, sr);
    for (let i = 0; i < b.length; i++) { const t = i / b.length; b[i] *= Math.sin(t * Math.PI) ** 2; }
    return b;
  },
  bell(sr, { f = 2400, dec = 0.25 } = {}) { // manjira / ghungroo
    const b = mk(dec * 3, sr);
    for (let i = 0; i < b.length; i++) { const t = i / sr; b[i] = (fsin(f * t) + fsin(f * 1.48 * t) * 0.7 + fsin(f * 2.76 * t) * 0.4) * 0.3 * Math.exp(-t / dec); }
    return b;
  },
  crash(sr, dec = 1.2) {
    const b = mk(dec * 2, sr); for (let i = 0; i < b.length; i++) b[i] = noise();
    filter(b, 'hp', 4000, 0.6, sr);
    for (let i = 0; i < b.length; i++) b[i] *= Math.exp(-i / sr / (dec * 0.5)) * 0.6;
    return b;
  },
};

// ---------------------------------------------------------------- tonal voices
/** Karplus-Strong string. buzz adds the sitar's jawari rasp. */
export function pluck(sr, f, dur, { damp = 0.996, bright = 0.6, buzz = 0, pick = 0.5 } = {}) {
  const b = mk(dur, sr);
  const c = 0.5 - bright * 0.35; // averaging weight, which delays by c samples
  const N = sr / f - c, n = Math.floor(N), frac = N - n;
  const line = new Float32Array(n);
  let lp = 0;
  for (let i = 0; i < n; i++) { lp += (noise() - lp) * (0.25 + bright * 0.75); line[i] = lp; }
  const off = Math.max(1, Math.floor(n * pick * 0.5)), cp = line.slice();
  let mean = 0;
  for (let i = 0; i < n; i++) { line[i] = cp[i] - cp[(i + off) % n] * 0.6; mean += line[i] / n; }
  for (let i = 0; i < n; i++) line[i] = (line[i] - mean) * 1.6;
  const g = damp ** Math.min(2, 330 / f);
  let idx = 0, last = 0, z = 0;
  for (let i = 0; i < b.length; i++) {
    const cur = line[idx];
    const avg = cur * (1 - c) + last * c; last = cur;
    const out = avg * (1 - frac) + z * frac; z = avg; // crude fractional delay
    line[idx] = out * g;
    if (++idx >= n) idx = 0;
    b[i] = buzz ? cur + buzz * 0.4 * Math.tanh(cur * 5 + 0.8) - buzz * 0.4 * Math.tanh(0.8) * 0.9 : cur;
  }
  if (buzz) filter(b, 'hp', 90, 0.7, sr);
  const rel = Math.min(b.length, sr * 0.03) | 0;
  for (let i = 0; i < rel; i++) b[b.length - 1 - i] *= i / rel;
  return b;
}

/**
 * Monophonic-style subtractive/additive voice with glide and vibrato.
 * wave: 'saw' | 'sq' | 'sin' | 'reed' | 'flute' | 'tri' | 'super'
 */
export function voice(sr, f, dur, o = {}) {
  const { wave = 'saw', a = 0.01, d = 0.1, s = 0.7, r = 0.08, cut = 3000, cutEnd = cut, q = 0.8, vib = 0, vibHz = 5.5, vibDelay = 0.15, from = 0, glide = 0.06, detune = 0.006, breath = 0, drive = 1, pw = 0.5, trem = 0 } = o;
  const b = mk(dur + r, sr);
  const nOsc = wave === 'super' ? 3 : 1;
  const ph = [noise() * 0.5 + 0.5, 0.3, 0.7].slice(0, nOsc).map((x) => (wave === 'sin' || wave === 'flute' ? 0 : x));
  let lp = 0, bp = 0;
  const total = b.length, rel = r * sr, hold = dur * sr;
  for (let i = 0; i < total; i++) {
    const t = i / sr;
    let fr = f;
    if (from && t < glide) { const k = t / glide; fr = from + (f - from) * (k * k * (3 - 2 * k)); }
    if (vib) fr *= 1 + vib * Math.min(1, Math.max(0, (t - vibDelay) * 4)) * fsin(t * vibHz);
    let v = 0;
    for (let k = 0; k < nOsc; k++) {
      const dt = (fr * (nOsc > 1 ? 1 + (k - 1) * detune : 1)) / sr;
      let p = (ph[k] += dt); if (p >= 1) p = ph[k] -= 1;
      switch (wave) {
        case 'saw': case 'super': v += (2 * p - 1 - blep(p, dt)) / nOsc; break;
        case 'sq': case 'reed': { const w = wave === 'reed' ? 0.3 : pw; let x = p < w ? 1 : -1; x += blep(p, dt); x -= blep((p - w + 1) % 1, dt); v += x * 0.7; break; }
        case 'tri': v += 1 - 4 * Math.abs(p - 0.5); break;
        case 'flute': v += fsin(p) + 0.25 * fsin(p * 2) + 0.08 * fsin(p * 3); break;
        default: v += fsin(p);
      }
    }
    if (breath) v += noise() * breath;
    let env = t < a ? t / a : t < a + d ? 1 - (1 - s) * ((t - a) / d) : s;
    if (i > hold) env *= Math.max(0, 1 - (i - hold) / rel);
    if (trem) env *= 1 - trem * (0.5 + 0.5 * fsin(t * 11));
    if (wave !== 'sin') {
      const fc = cut === cutEnd ? cut : cutEnd + (cut - cutEnd) * Math.exp(-t * 12);
      const F = Math.min(1.2, 2 * Math.sin((Math.PI * Math.min(fc, sr / 6.5)) / sr));
      lp += F * bp; const hp = v - lp - bp / q; bp += F * hp;
      v = lp;
    }
    b[i] = (drive > 1 ? Math.tanh(v * drive) : v) * env;
  }
  return b;
}
function blep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}

/** Electric piano / bell via 2-op FM. */
export function fm(sr, f, dur, { ratio = 2, index = 2, dec = 0.6, idec = 0.2 } = {}) {
  const b = mk(dur, sr);
  for (let i = 0; i < b.length; i++) {
    const t = i / sr, m = fsin(f * ratio * t) * index * Math.exp(-t / idec) * 0.16;
    b[i] = fsin(f * t + m + 10) * Math.exp(-t / dec) * Math.min(1, t * 500) * Math.min(1, (b.length - i) / (sr * 0.02));
  }
  return b;
}

// ---------------------------------------------------------------- effects
export function reverb(tr, { size = 0.8, damp = 0.35, wet = 0.25 } = {}) {
  const sr = tr.sr, n = tr.n;
  const combs = [1116, 1188, 1277, 1356, 1422, 1491].map((x) => Math.floor((x * sr) / 44100));
  const aps = [556, 441, 341].map((x) => Math.floor((x * sr) / 44100));
  const out = [new Float32Array(n), new Float32Array(n)];
  const passes = tr.wrap ? 2 : 1;
  for (let ch = 0; ch < 2; ch++) {
    const src = ch ? tr.R : tr.L, dst = out[ch];
    const cb = combs.map((l) => ({ b: new Float32Array(l + ch * 23), i: 0, f: 0 }));
    const ab = aps.map((l) => ({ b: new Float32Array(l + ch * 23), i: 0 }));
    const fb = 0.7 + size * 0.28;
    for (let p = 0; p < passes; p++) {
      const start = passes === 2 && p === 0 ? Math.max(0, n - sr * 3) : 0;
      for (let i = start; i < n; i++) {
        const x = src[i] * 0.03; let y = 0;
        for (let c = 0; c < cb.length; c++) { const C = cb[c], o = C.b[C.i]; C.f = o * (1 - damp) + C.f * damp; C.b[C.i] = x + C.f * fb; if (++C.i >= C.b.length) C.i = 0; y += o; }
        for (let c = 0; c < ab.length; c++) { const A = ab[c], o = A.b[A.i]; A.b[A.i] = y + o * 0.5; y = o - y; if (++A.i >= A.b.length) A.i = 0; }
        if (p === passes - 1) dst[i] = y;
      }
    }
  }
  for (let i = 0; i < n; i++) { tr.L[i] += out[0][i] * wet; tr.R[i] += out[1][i] * wet; }
  return tr;
}
export function echo(tr, time, fb = 0.35, wet = 0.3) {
  const d = Math.floor(time * tr.sr), n = tr.n;
  const L = new Float32Array(n), R = new Float32Array(n);
  for (let pass = 0; pass < (tr.wrap ? 2 : 1); pass++)
    for (let i = 0; i < n; i++) {
      const j = i - d >= 0 ? i - d : tr.wrap ? i - d + n : -1;
      if (j < 0) continue;
      L[i] = (tr.L[j] + tr.R[j]) * 0.5 * fb * 1.4 + R[j] * fb; R[i] = L[j] * fb * 1.6;
    }
  for (let i = 0; i < n; i++) { tr.L[i] += L[i] * wet * 2; tr.R[i] += R[i] * wet * 2; }
  return tr;
}
/** Gentle bus glue and a soft ceiling. */
export function master(tr, gain = 1, target = 0.89) {
  let peak = 0;
  for (let i = 0; i < tr.n; i++) peak = Math.max(peak, Math.abs(tr.L[i]), Math.abs(tr.R[i]));
  // normalise on RMS-ish loudness then soft clip
  let sum = 0; for (let i = 0; i < tr.n; i += 7) sum += tr.L[i] * tr.L[i] + tr.R[i] * tr.R[i];
  const rms = Math.sqrt(sum / ((tr.n / 7) * 2)) || 1;
  const g = Math.min((0.16 * gain) / rms, 4 / (peak || 1));
  for (let i = 0; i < tr.n; i++) { tr.L[i] = Math.tanh(tr.L[i] * g * 1.1) * target; tr.R[i] = Math.tanh(tr.R[i] * g * 1.1) * target; }
  return tr;
}
/** Sidechain-style ducking of a track on each beat time. */
export function duck(tr, times, depth = 0.5, rel = 0.18) {
  const len = Math.floor(rel * tr.sr);
  for (const t of times) { const o = Math.floor(t * tr.sr); for (let i = 0; i < len; i++) { const j = (o + i) % tr.n, k = 1 - depth * (1 - i / len) ** 2; tr.L[j] *= k; tr.R[j] *= k; } }
}
