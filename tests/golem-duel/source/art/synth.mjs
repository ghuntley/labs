// A small offline synthesizer: oscillators, filters, drums, strings, brass, choir, reverb.
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
export const SR = 44100;
const { sin, cos, exp, tanh, PI, abs, min, max, floor, pow, tan, random } = Math;
export const TAU = PI * 2;
let seed = 12345;
export const reseed = (s) => { seed = s; };
export const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const nz = () => rnd() * 2 - 1;
export const buf = (s) => new Float32Array(Math.ceil(s * SR));
export const mtof = (m) => 440 * pow(2, (m - 69) / 12);

/** State variable filter. */
export class SVF {
  constructor() { this.a = 0; this.b = 0; }
  run(x, f, q = 0.7) {
    const g = tan(PI * min(max(f, 10), SR * 0.45) / SR), k = 1 / q, a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2;
    const v3 = x - this.b, v1 = a1 * this.a + a2 * v3, v2 = this.b + a2 * this.a + a3 * v3;
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b;
    this.lp = v2; this.bp = v1; this.hp = x - k * v1 - v2; return this;
  }
}
export const fn = (v) => typeof v === 'function' ? v : () => v;
export function gen(len, f) { const o = buf(len); for (let i = 0; i < o.length; i++) o[i] = f(i / SR, i); return o; }
export function filt(x, type, f, q = 0.7) { const s = new SVF(), F = fn(f); for (let i = 0; i < x.length; i++) x[i] = s.run(x[i], F(i / SR), q)[type]; return x; }
export function env(x, f) { for (let i = 0; i < x.length; i++) x[i] *= f(i / SR); return x; }
export function gain(x, g) { for (let i = 0; i < x.length; i++) x[i] *= g; return x; }
export function drive(x, d) { for (let i = 0; i < x.length; i++) x[i] = tanh(x[i] * d); return x; }
export function mixIn(dst, src, at = 0, g = 1) { const o = Math.round(at * SR); for (let i = 0; i < src.length; i++) { const j = o + i; if (j >= 0 && j < dst.length) dst[j] += src[i] * g; } return dst; }
export const ad = (a, d) => (t) => t < a ? t / a : exp(-(t - a) / d);
export const noise = (len) => gen(len, nz);
export function sweep(len, f0, f1, curve = 8, shape = sin) { let ph = 0; return gen(len, (t) => { ph += TAU * (f1 + (f0 - f1) * exp(-t * curve)) / SR; return shape(ph); }); }
export function glide(len, F, shape = sin) { let ph = 0; return gen(len, (t) => { ph += TAU * F(t) / SR; return shape(ph); }); }
const blep = (t, dt) => { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; };
export function saw(len, F, ph = rnd()) { F = fn(F); return gen(len, (t) => { const dt = F(t) / SR; ph += dt; if (ph >= 1) ph -= 1; return 2 * ph - 1 - blep(ph, dt); }); }
/** Inharmonic ringing partials. */
export function bell(len, f, parts, decay = 1) {
  const o = buf(len);
  parts.forEach(([r, a, d = 1], k) => { const w = TAU * f * r / SR, dd = decay * d; if (f * r > SR * 0.45) return; const n = min(o.length, SR * dd * 7); for (let i = 0; i < n; i++) o[i] += sin(w * i + k) * a * exp(-i / SR / dd); });
  return o;
}
export function pluck(len, f, damp = 0.996, bright = 0.5) {
  const n = Math.round(SR / f), line = Float32Array.from({ length: n }, nz); let p = 0, last = 0;
  for (let i = 0; i < n; i++) { last += (line[i] - last) * bright; line[i] = last; }
  return gen(len, () => { const a = line[p], b = line[(p + 1) % n]; line[p] = (a + b) * 0.5 * damp; p = (p + 1) % n; return a; });
}

// ---- reverb (Freeverb-like)
export function reverb(x, { room = 0.84, damp = 0.3, spread = 0 } = {}) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map((n) => ({ b: new Float32Array(n + spread), i: 0, s: 0 }));
  const aps = [556, 441, 341, 225].map((n) => ({ b: new Float32Array(n + spread), i: 0 }));
  const o = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const inp = x[i] * 0.015; let s = 0;
    for (const c of combs) { const y = c.b[c.i]; c.s = y * (1 - damp) + c.s * damp; c.b[c.i] = inp + c.s * room; if (++c.i >= c.b.length) c.i = 0; s += y; }
    for (const a of aps) { const y = a.b[a.i]; a.b[a.i] = s + y * 0.5; if (++a.i >= a.b.length) a.i = 0; s = y - s; }
    o[i] = s;
  }
  return o;
}
export function peak(x) { let p = 0; for (const v of x) p = max(p, abs(v)); return p; }
export function norm(x, to = 0.8) { const p = peak(x); return p > 0 ? gain(x, to / p) : x; }
export function fades(x, a = 0.002, b = 0.02) { const A = a * SR, B = b * SR; for (let i = 0; i < A && i < x.length; i++) x[i] *= i / A; for (let i = 0; i < B && i < x.length; i++) x[x.length - 1 - i] *= i / B; return x; }

export function wav(file, chans) {
  const n = chans[0].length, c = chans.length, b = Buffer.alloc(44 + n * c * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * c * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(c, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * c * 2, 28); b.writeUInt16LE(c * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * c * 2, 40);
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) b.writeInt16LE(Math.round(max(-1, min(1, chans[k][i])) * 32767), 44 + (i * c + k) * 2);
  fs.writeFileSync(file, b);
}
export function mp3(file, chans, q = '128k') {
  const tmp = `${tmpdir()}/syn-${process.pid}.wav`; wav(tmp, chans);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-c:a', 'libmp3lame', '-b:a', q, file]); fs.unlinkSync(tmp);
}

// ---- instruments
export function taiko(v = 1, f = 70, len = 1.2) {
  const o = buf(len);
  mixIn(o, env(sweep(len, f * 2.2, f, 30), ad(0.002, 0.28)), 0, 1);
  mixIn(o, env(sweep(len, f * 3.4, f * 1.52, 25), ad(0.002, 0.12)), 0, 0.4);
  mixIn(o, env(filt(noise(0.3), 'bp', 900, 0.8), ad(0.001, 0.03)), 0, 0.9 * v);
  mixIn(o, env(filt(noise(0.6), 'lp', 400), ad(0.003, 0.12)), 0, 1.2);
  return gain(drive(o, 1.6), v);
}
export function frame(v = 1, f = 180) { const o = buf(0.4); mixIn(o, env(sweep(0.4, f * 1.6, f, 40), ad(0.001, 0.07))); mixIn(o, env(filt(noise(0.2), 'bp', 2200, 1), ad(0.001, 0.025)), 0, 0.8); return gain(o, v); }
export function snare(v = 1) { const o = buf(0.5); mixIn(o, env(filt(noise(0.5), 'bp', 3000, 0.6), ad(0.001, 0.09)), 0, 1); mixIn(o, env(sweep(0.3, 320, 190, 40), ad(0.001, 0.05)), 0, 0.7); return gain(o, v); }
export function shaker(v = 1) { return gain(env(filt(noise(0.12), 'hp', 6000), ad(0.01, 0.025)), v); }
export function anvil(v = 1, f = 820) { return gain(mixIn(bell(1.2, f, [[1, 1], [2.76, 0.6, 0.6], [5.4, 0.4, 0.3], [1.51, 0.4, 0.8]], 0.25), env(filt(noise(0.05), 'hp', 3000), ad(0.001, 0.008))), v); }
export function cymbal(len = 2.5, v = 1) { const o = env(filt(noise(len), 'hp', 4500), ad(0.003, len / 4)); for (let i = 0; i < 6; i++) mixIn(o, bell(len, 3000 + rnd() * 4000, [[1, 0.05], [1.41, 0.05]], len / 5)); return gain(o, v); }
export function boom(v = 1, len = 3) { const o = env(sweep(len, 110, 32, 6), ad(0.003, 0.8)); mixIn(o, env(filt(noise(len), 'lp', (t) => 200 + 3000 * exp(-t * 8)), ad(0.002, 0.5)), 0, 1.2); return gain(drive(o, 1.8), v); }

const adsr = (len, a, r) => (t) => min(1, t / a) * min(1, max(0, (len - t) / r));
export function strings(m, len, { a = 0.08, r = 0.25, cut = 2400, voices = 5, vib = 0.004, bright = 1 } = {}) {
  const f = mtof(m), L = len + r, o = buf(L);
  for (let i = 0; i < voices; i++) { const det = 1 + (i - (voices - 1) / 2) * 0.0035, vr = 5 + rnd(), vp = rnd() * 6; mixIn(o, saw(L, (t) => f * det * (1 + vib * sin(t * vr * TAU + vp))), 0, 1 / voices); }
  filt(o, 'lp', min(cut * bright, 12000), 0.6); filt(o, 'hp', f * 0.7);
  return env(o, adsr(L, a, r));
}
export function stacc(m, len = 0.16, cut = 3000) {
  const f = mtof(m), L = len + 0.12, o = buf(L);
  for (let i = 0; i < 3; i++) mixIn(o, saw(L, f * (1 + (i - 1) * 0.004)), 0, 0.4);
  filt(o, 'lp', (t) => 300 + cut * exp(-t * 14), 0.9);
  return env(o, (t) => min(1, t / 0.008) * exp(-t / (len * 0.7)));
}
export function brass(m, len, { a = 0.06, r = 0.2, cut = 2200, v = 1 } = {}) {
  const f = mtof(m), L = len + r, o = buf(L);
  for (let i = 0; i < 3; i++) mixIn(o, saw(L, (t) => f * (1 + (i - 1) * 0.003) * (1 - 0.02 * exp(-t * 30)) * (1 + 0.003 * sin(t * 33) * min(1, t * 2))), 0, 0.4);
  filt(o, 'lp', (t) => 180 + f + cut * v * min(1, t / (a * 1.5)) * (0.55 + 0.45 * exp(-t * 3)), 1.1);
  drive(o, 1.5);
  return env(o, (t) => adsr(L, a, r)(t) * (0.8 + 0.2 * exp(-t * 4)));
}
export function choir(m, len, { a = 0.4, r = 0.6, vowel = 0 } = {}) {
  const f = mtof(m), L = len + r, src = buf(L);
  for (let i = 0; i < 4; i++) { const vr = 4.5 + rnd() * 1.5, vp = rnd() * 6; mixIn(src, saw(L, (t) => f * (1 + (i - 1.5) * 0.005) * (1 + 0.006 * sin(t * vr * TAU + vp))), 0, 0.3); }
  mixIn(src, noise(L), 0, 0.05);
  const F = vowel ? [[400, 1], [800, 0.5], [2600, 0.15]] : [[730, 1], [1090, 0.6], [2440, 0.25]];
  const o = buf(L);
  for (const [ff, g] of F) mixIn(o, filt(Float32Array.from(src), 'bp', ff, 5), 0, g * 2.5);
  mixIn(o, filt(Float32Array.from(src), 'lp', 500), 0, 0.3);
  return env(o, adsr(L, a, r));
}
export function sub(m, len, a = 0.01) { const f = mtof(m); return env(drive(gen(len + 0.1, (t) => sin(TAU * f * t) + 0.3 * sin(TAU * f * 2 * t)), 1.3), adsr(len + 0.1, a, 0.1)); }
export function chime(m, len = 2.5) { return bell(len, mtof(m), [[1, 1], [2, 0.4, 0.6], [3.01, 0.25, 0.4], [4.2, 0.15, 0.25], [5.43, 0.1, 0.15]], len / 4); }
export function flute(m, len) { const f = mtof(m), L = len + 0.2; const o = glide(L, (t) => f * (1 + 0.006 * sin(t * 31) * min(1, t * 3)), (p) => sin(p) + 0.25 * sin(2 * p) + 0.1 * sin(3 * p)); mixIn(o, filt(noise(L), 'bp', f * 2, 2), 0, 0.25); return env(o, adsr(L, 0.07, 0.2)); }

/** A stereo mix bus with a reverb send. */
export class Mix {
  constructor(len) { this.len = len; this.L = buf(len); this.R = buf(len); this.S = buf(len); }
  add(x, at, g = 1, pan = 0, send = 0.2) {
    const l = g * cos((pan + 1) * PI / 4) * 1.414, r = g * sin((pan + 1) * PI / 4) * 1.414;
    mixIn(this.L, x, at, l); mixIn(this.R, x, at, r); if (send) mixIn(this.S, x, at, g * send);
  }
  /** wrap: fold the tail back onto the start for a seamless loop. */
  done({ room = 0.86, wet = 1, wrap = 0, level = 0.89, squash = 1.4 } = {}) {
    filt(this.S, 'hp', 180);
    mixIn(this.L, reverb(this.S, { room }), 0, wet); mixIn(this.R, reverb(this.S, { room, spread: 23 }), 0, wet);
    let ch = [this.L, this.R];
    if (wrap) { const n = Math.round(wrap * SR); ch = ch.map((c) => { const o = c.slice(0, n); for (let i = n; i < c.length; i++) o[i % n] += c[i]; return o; }); }
    for (const c of ch) filt(c, 'hp', 28);
    const p = max(peak(ch[0]), peak(ch[1])) || 1;
    for (const c of ch) for (let i = 0; i < c.length; i++) c[i] = tanh(c[i] / p * squash) / tanh(squash) * level;
    return ch;
  }
}
