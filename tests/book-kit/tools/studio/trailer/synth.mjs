// Built-in trailer accents, for games whose own effects have none. Use as "synth:impact".
import { SR, silence, rng, biquad, filter, lp, hp, fade, gain, peak, withReverb, reverse } from './dsp.mjs';

const noise = (sec, seed = 1) => { const x = silence(sec), r = rng(seed); for (let i = 0; i < x.length; i++) x[i] = r() * 2 - 1; return x; };
const each = (x, f) => { for (let i = 0; i < x.length / 2; i++) { const v = f(i / SR, i); x[2 * i] = x[2 * i + 1] = v; } return x; };
const shape = (x, f) => { for (let i = 0; i < x.length / 2; i++) { const g = f(i / SR); x[2 * i] *= g; x[2 * i + 1] *= g; } return x; };
const add = (a, b, g = 1) => { for (let i = 0; i < Math.min(a.length, b.length); i++) a[i] += b[i] * g; return a; };
const norm = (x, p = 0.8) => gain(x, p / (peak(x) || 1));
const sweep = (sec, f0, f1, k = 6) => { let ph = 0; return each(silence(sec), t => { ph += (2 * Math.PI * (f1 + (f0 - f1) * Math.exp(-t * k))) / SR; return Math.sin(ph); }); };
// Noise through a moving band-pass.
function swept(sec, fAt, q = 1.2, seed = 3) {
  const x = noise(sec, seed), B = 256;
  const st = [[0, 0], [0, 0]];
  for (let i = 0; i < x.length / 2; i += B) {
    const [b0, b1, b2, a1, a2] = biquad('bp', fAt(i / SR / sec), q);
    for (let ch = 0; ch < 2; ch++) { let [z1, z2] = st[ch]; for (let j = i; j < Math.min(x.length / 2, i + B); j++) { const v = x[2 * j + ch], y = b0 * v + z1; z1 = b1 * v - a1 * y + z2; z2 = b2 * v - a2 * y; x[2 * j + ch] = y; } st[ch] = [z1, z2]; }
  }
  return x;
}
const sat = (x, k) => { for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k); return x; };

export const SYNTHS = {
  // Deep cinematic hit.
  impact: (d = 3) => {
    const x = shape(sweep(d, 140, 38, 9), t => Math.exp(-t * 1.8));
    add(x, shape(lp(noise(d, 5), 2500), t => Math.exp(-t * 14)), 0.7);
    add(x, shape(lp(noise(d, 6), 300, 2), t => Math.exp(-t * 2.5)), 2.5);
    return fade(norm(withReverb(sat(norm(x), 1.8), 0.35, { size: 0.9, tail: 1.5 })), 0.002, 0.8);
  },
  // Short punchy hit for cuts.
  hit: (d = 1.2) => {
    const x = shape(sweep(d, 180, 50, 18), t => Math.exp(-t * 5));
    add(x, shape(hp(lp(noise(d, 8), 6000), 400), t => Math.exp(-t * 30)), 0.6);
    return fade(norm(withReverb(sat(norm(x), 1.5), 0.25, { size: 0.7, tail: 0.8 })), 0.001, 0.4);
  },
  // Sub drop.
  boom: (d = 3) => fade(norm(sat(shape(sweep(d, 90, 30, 3), t => Math.min(1, t * 80) * Math.exp(-t * 1.4)), 1.6)), 0.003, 0.6),
  // Rising tension that ends exactly at `d`.
  riser: (d = 2) => {
    const x = shape(swept(d, u => 200 * 30 ** u, 1.5), t => (t / d) ** 2.2);
    let ph = 0, ph2 = 0;
    add(x, each(silence(d), t => { const u = t / d, f = 110 * 4 ** (u * u); ph += (2 * Math.PI * f) / SR; ph2 += (2 * Math.PI * f * 1.503) / SR; return (Math.sin(ph) + 0.5 * Math.sin(ph2)) * u ** 2.5; }), 0.12);
    return fade(norm(x), 0.05, 0.01);
  },
  // Air moving past, peaking in the middle.
  whoosh: (d = 0.7) => {
    const x = shape(swept(d, u => 300 + 2500 * Math.sin(Math.PI * u) ** 2, 1.1, 9), t => Math.sin((Math.PI * t) / d) ** 2.5);
    for (let i = 0; i < x.length / 2; i++) { const u = i / (x.length / 2); x[2 * i] *= 1.2 - 0.8 * u; x[2 * i + 1] *= 0.4 + 0.8 * u; }
    return norm(x, 0.7);
  },
  // Reversed swell into a cut; ends at `d`.
  swell: (d = 1.5) => { const x = reverse(SYNTHS.impact(d)).subarray(Math.max(0, Math.round((d + 1.5 - d) * SR)) * 2); return fade(norm(hp(Float32Array.from(x), 150)), d * 0.4, 0.01); },
  // Low brass-like blast.
  braam: (d = 3.5) => {
    const x = silence(d), r = rng(4);
    for (const [f, g] of [[55, 1], [55.4, 0.8], [82.4, 0.6], [110.3, 0.5], [41.2, 0.6]]) { let ph = r(); for (let i = 0; i < x.length / 2; i++) { ph = (ph + f / SR) % 1; const v = (ph * 2 - 1) * g; x[2 * i] += v; x[2 * i + 1] += v * 0.95; } }
    sat(gain(x, 0.5), 2); lp(x, 700, 2); shape(x, t => Math.min(1, t / 0.06) * Math.exp(-t * 0.9));
    return fade(norm(withReverb(x, 0.4, { size: 0.95, tail: 1.5 })), 0.005, 1);
  },
  tick: (d = 0.08) => norm(shape(filter(noise(d, 2), biquad('bp', 3000, 3)), t => Math.exp(-t * 90)), 0.6),
  // Sustained low bed.
  drone: (d = 8) => {
    const x = each(silence(d), t => Math.sin(2 * Math.PI * 55 * t) * 0.6 + Math.sin(2 * Math.PI * 82.6 * t) * 0.3 * (0.6 + 0.4 * Math.sin(t * 0.7)) + Math.sin(2 * Math.PI * 110.4 * t) * 0.2);
    add(x, lp(noise(d, 12), 400, 2), 1.2);
    return fade(norm(x, 0.6), Math.min(1, d / 4), Math.min(1.5, d / 3));
  },
  heartbeat: (d = 1) => { const x = silence(d); for (const [o, g] of [[0, 1], [0.24, 0.7]]) { const b = shape(sweep(0.3, 90, 45, 20), t => Math.exp(-t * 14)); const at = Math.round(o * SR) * 2; for (let i = 0; i < b.length && at + i < x.length; i++) x[at + i] += b[i] * g; } return norm(x); },
};
// Accents whose end, rather than start, belongs on the beat.
export const ENDS_ON = new Set(['riser', 'swell']);
export const CENTRED = new Set(['whoosh']);

export function synth(name, dur) {
  const f = SYNTHS[name];
  if (!f) throw new Error(`unknown synth "${name}" (${Object.keys(SYNTHS).join(', ')})`);
  return dur ? f(dur) : f();
}
