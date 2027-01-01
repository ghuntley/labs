// A sparse score in D minor: low strings, one bowed voice, a far bugle.
// Layers share a length so they can be faded against each other.
import { SR, rand, filt, Biquad, reverb, mix, norm, noise, env, tone } from './synth.js';

const hz = m => 440 * Math.pow(2, (m - 69) / 12);
export const BAR = 4; // seconds; 60 bpm in 4/4
export const LOOP = BAR * 8;

// Bowed string section: detuned saws with delayed vibrato through a body filter.
export function strings(m, len, { att = 1.2, rel = 1.8, voices = 4, bright = 900, vib = 0.004, seed = 1, swell = 0 } = {}) {
  const r = rand(seed + m * 13), n = Math.round((len + rel) * SR), out = new Float32Array(n), f = hz(m);
  for (let v = 0; v < voices; v++) {
    const det = 1 + (v - (voices - 1) / 2) * 0.0035 + (r() - 0.5) * 0.002, vr = 4.6 + r() * 1.2, vp = r() * 6;
    let p = r(); const g = 1 / voices;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const fr = f * det * (1 + vib * Math.min(1, t / 1.5) * Math.sin(t * vr * 6.283 + vp));
      const dp = fr / SR; p += dp; if (p >= 1) p -= 1;
      // PolyBLEP saw
      let s = 2 * p - 1;
      if (p < dp) { const x = p / dp; s -= x + x - x * x - 1; } else if (p > 1 - dp) { const x = (p - 1) / dp; s -= x * x + x + x + 1; }
      out[i] += s * g;
    }
  }
  const lp = new Biquad('lp', bright, 0.6), lp2 = new Biquad('lp', bright * 1.6, 0.5);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let e = Math.min(1, t / att); e = e * e * (3 - 2 * e);
    if (t > len) e *= Math.max(0, 1 - (t - len) / rel) ** 2;
    if (swell) e *= 1 - swell + swell * Math.sin(Math.PI * Math.min(1, t / len));
    if ((i & 63) === 0) lp.set(bright * (0.6 + 0.6 * e));
    out[i] = lp2.run(lp.run(out[i])) * e;
  }
  filt(out, 'pk', 280, 1.2, 4); filt(out, 'pk', 1100, 1.5, 2);
  return out;
}
// Muted brass a long way off.
export function horn(m, len, { att = 0.12, rel = 0.5, bright = 1100 } = {}) {
  const n = Math.round((len + rel) * SR), out = new Float32Array(n), f = hz(m); let p = 0, p2 = 0.3;
  const lp = new Biquad('lp', 400, 1.1);
  for (let i = 0; i < n; i++) {
    const t = i / SR; let e = Math.min(1, t / att); if (t > len) e *= Math.max(0, 1 - (t - len) / rel);
    const fr = f * (1 - 0.012 * Math.exp(-t * 18)) * (1 + 0.003 * Math.sin(t * 31) * Math.min(1, t));
    p = (p + fr / SR) % 1; p2 = (p2 + fr * 1.003 / SR) % 1;
    if ((i & 31) === 0) lp.set(250 + bright * e * (0.8 + 0.2 * Math.exp(-t * 3)));
    out[i] = lp.run((p + p2 - 1)) * e;
  }
  return out;
}
// Felt piano: a few stretched partials.
export function piano(m, len = 4, vel = 1) {
  const n = Math.round(len * SR), out = new Float32Array(n), f = hz(m);
  for (let h = 1; h <= 7; h++) {
    const fr = f * h * Math.sqrt(1 + 0.0004 * h * h); if (fr > 9000) break;
    const w = 2 * Math.PI * fr / SR, k = Math.exp(-1 / ((2.6 / (1 + h * 0.6)) * (f < 200 ? 1.6 : 1) * SR)), cw = Math.cos(w), sw = Math.sin(w);
    let c = 1, s = 0, e = vel / (h * h * 0.7 + 0.3);
    for (let i = 0; i < n; i++) { out[i] += s * e; const nc = c * cw - s * sw; s = s * cw + c * sw; c = nc; e *= k; }
  }
  return env(out, (t, k) => Math.min(1, t / 0.006) * Math.min(1, (1 - k) * 8));
}
export function drum(seed = 1, f = 55, d = 0.5) {
  const r = rand(seed), b = env(tone(d * 5, t => f * (1 + 0.6 * Math.exp(-t * 25))), t => Math.min(1, t / 0.004) * Math.exp(-t / d));
  mix(b, env(filt(noise(0.4, r, 'p'), 'lp', 500), t => Math.exp(-t / 0.06)), 0, 1.2);
  return b;
}

function wrapLoop(b, len) { // fold the tail back over the head
  const n = Math.round(len * SR), out = b.slice(0, n);
  for (let i = n; i < b.length; i++) out[i % n] += b[i];
  return out;
}
const canvas = () => new Float32Array(Math.round((LOOP + 8) * SR));
function finish(b, wet = 0.5, peak = 0.7) {
  const wetd = reverb(b, { size: 1.9, decay: 0.9, wet, damp: 0.5, tail: 3, pre: 0.03 });
  return norm(wrapLoop(wetd, LOOP), peak);
}

// Dm – B♭ – Gm – A, two bars each.
const PROG = [[38, 50, 53, 57], [34, 50, 53, 58], [31, 50, 55, 58], [33, 49, 52, 57]];
// The lament. [beat, midi, beats]
export const LAMENT = [[0, 69, 3], [3, 67, 1], [4, 65, 2], [6, 62, 2], [8, 65, 3], [11, 64, 1], [12, 62, 4], [16, 67, 3], [19, 65, 1], [20, 62, 2], [22, 58, 2], [24, 61, 3], [27, 64, 1], [28, 57, 4]];

export const LAYERS = {
  // Always there under the rain: an open fifth breathing.
  dread() {
    const b = canvas();
    for (let i = 0; i < 4; i++) {
      mix(b, strings(38 - (i === 2 ? 3 : 0) + (i === 3 ? -5 : 0) + 12, 7, { att: 3, rel: 3, bright: 380, seed: i }), i * 8, 0.9);
      mix(b, strings(26 + 12, 7.5, { att: 3, rel: 3, bright: 220, seed: i + 9, voices: 3 }), i * 8, 0.8);
    }
    mix(b, strings(81, 6, { att: 3, rel: 3, bright: 2500, voices: 3, swell: 0.6 }), 5, 0.07);
    mix(b, strings(82, 5, { att: 3, rel: 3, bright: 2500, voices: 3, swell: 0.6 }), 19, 0.06);
    for (const [t, m] of [[2, 62], [3.5, 65], [13, 64], [22, 62], [23.5, 57]]) mix(b, piano(m, 5, 0.5), t, 0.22);
    return finish(b, 0.7, 0.6);
  },
  // Grief: the solo line, for the voice in the dark and its aftermath.
  lament() {
    const b = canvas();
    PROG.forEach((c, i) => c.slice(1).forEach((m, j) => mix(b, strings(m, 7.5, { att: 2.5, rel: 2.5, bright: 700, seed: i * 4 + j }), i * 8, 0.35)));
    for (const [t, m, d] of LAMENT) mix(b, strings(m - 12, d * 0.95, { att: 0.35, rel: 0.9, bright: 1300, voices: 2, vib: 0.007, swell: 0.4, seed: t }), t, 0.8);
    return finish(b, 0.6, 0.6);
  },
  // Attack: low ostinato and muffled drums.
  pulse() {
    const b = canvas();
    const pat = [38, 38, 41, 38, 38, 39, 38, 37];
    for (let i = 0; i < 64; i++) {
      const bar = i >> 3, m = pat[i & 7] + (bar >= 4 && bar < 6 ? 1 : 0) - (bar >= 6 ? 2 : 0);
      if (i % 8 === 7 && bar % 2 === 0) continue;
      mix(b, strings(m + 12, 0.22, { att: 0.02, rel: 0.2, bright: 900, voices: 3, seed: i }), i * 0.5, i % 2 ? 0.5 : 0.8);
    }
    for (let i = 0; i < 32; i++) { if (i % 4 === 0 || i % 8 === 3 || (i % 8 === 6)) mix(b, drum(i, 50, 0.35), i, i % 4 === 0 ? 1 : 0.6); if (i % 16 === 15) { mix(b, drum(i + 50, 70, 0.2), i + 0.5, 0.5); mix(b, drum(i + 80, 70, 0.2), i + 0.75, 0.6); } }
    for (let i = 0; i < 4; i++) { mix(b, strings(62 + (i % 2), 7, { att: 3, rel: 1.5, bright: 1800, voices: 4 }), i * 8, 0.12); mix(b, strings(63 - (i % 2) + 5, 7, { att: 3, rel: 1.5, bright: 1800 }), i * 8, 0.08); }
    return finish(b, 0.35, 0.7);
  },
  // First light: the same line opened into D major, carried by a far bugle.
  dawn() {
    const b = canvas();
    const P = [[38, 50, 54, 57], [35, 50, 54, 59], [31, 50, 55, 59], [33, 52, 57, 61]];
    P.forEach((c, i) => c.forEach((m, j) => mix(b, strings(m + (j ? 12 : 0), 7.6, { att: 2.5, rel: 3, bright: 1100, seed: i * 5 + j }), i * 8, j ? 0.25 : 0.5)));
    const call = [[1, 62, 0.7], [1.75, 62, 0.25], [2, 66, 1], [3, 69, 3], [8, 66, 1], [9, 69, 1], [10, 74, 4], [17, 71, 1.5], [18.5, 69, 0.5], [19, 67, 1], [20, 66, 3], [25, 64, 1], [26, 69, 4]];
    for (const [t, m, d] of call) mix(b, horn(m, d * 0.92), t, 0.4);
    return finish(b, 0.8, 0.6);
  },
};
export const renderLayer = name => LAYERS[name]();
