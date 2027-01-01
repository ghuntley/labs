// Offline synthesis for every sound and score in the game. Pure; runs in a worker.
export const SR = 32000;
const TAU = Math.PI * 2;
let seed = 1;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const noise = () => rnd() * 2 - 1;
const buf = s => new Float32Array(Math.ceil(s * SR));
const mtof = m => 440 * 2 ** ((m - 69) / 12);

// Chamberlin state-variable filter
class SVF {
  constructor() { this.l = 0; this.b = 0; }
  run(x, f, q = 0.7) { const F = Math.min(1.2, 2 * Math.sin(Math.PI * Math.min(f, SR / 6.5) / SR)); this.l += F * this.b; const h = x - this.l - q * this.b; this.b += F * h; this.h = h; return this; }
}
function mixIn(dst, src, at = 0, g = 1, wrap = false) {
  const o = Math.round(at * SR), n = dst.length;
  for (let i = 0; i < src.length; i++) { let j = o + i; if (j >= n) { if (!wrap) break; j %= n; } if (j >= 0) dst[j] += src[i] * g; }
  return dst;
}
function norm(b, peak = 0.9) { let m = 1e-6; for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i])); const k = peak / m; for (let i = 0; i < b.length; i++) b[i] *= k; return b; }
function fadeOut(b, s = 0.01) { const n = Math.min(b.length, s * SR | 0); for (let i = 0; i < n; i++) b[b.length - 1 - i] *= i / n; return b; }

// ---- voices
function tone(dur, f0, f1 = f0, { type = 'sin', a = 0.002, dec = 5, curve = 1, vib = 0, vibF = 6 } = {}) {
  const b = buf(dur); let ph = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR, u = t / dur, f = f0 * (f1 / f0) ** (u ** curve) * (1 + vib * Math.sin(t * vibF * TAU));
    ph += f / SR; const p = ph % 1;
    const v = type === 'sin' ? Math.sin(p * TAU) : type === 'tri' ? 1 - 4 * Math.abs(p - 0.5) : type === 'saw' ? 2 * p - 1 : p < 0.5 ? 0.7 : -0.7;
    b[i] = v * Math.min(1, t / a) * Math.exp(-dec * t) * Math.min(1, (dur - t) / 0.01);
  }
  return b;
}
function hiss(dur, f0, f1 = f0, { mode = 'b', q = 0.8, a = 0.002, dec = 8, shape = null } = {}) {
  const b = buf(dur), F = new SVF();
  for (let i = 0; i < b.length; i++) {
    const t = i / SR, u = t / dur; F.run(noise(), f0 * (f1 / f0) ** u, q);
    const e = shape ? shape(u) : Math.min(1, t / a) * Math.exp(-dec * t);
    b[i] = (mode === 'l' ? F.l : mode === 'h' ? F.h : F.b) * e;
  }
  return fadeOut(b);
}
function bell(f, dur = 1.5, bright = 1) {
  const b = buf(dur);
  for (const [r, g, d] of [[1, 1, 3], [2.01, 0.5, 4.5], [2.76, 0.35 * bright, 6], [5.4, 0.18 * bright, 9], [8.93, 0.08 * bright, 14]]) mixIn(b, tone(dur, f * r, f * r, { dec: d * (1.5 / dur) ** 0.5 }), 0, g);
  return b;
}
function pluck(f, dur = 1.2, damp = 0.996, bright = 0.5) { // Karplus-Strong
  const b = buf(dur), n = Math.max(2, Math.round(SR / f)), d = new Float32Array(n); let lp = 0;
  for (let i = 0; i < n; i++) { lp += (noise() - lp) * bright; d[i] = lp; }
  for (let i = 0; i < b.length; i++) { const j = i % n, v = d[j]; d[j] = (v + d[(j + 1) % n]) * 0.5 * damp; b[i] = v; }
  return fadeOut(b, 0.05);
}
function piano(f, dur = 2.5, vel = 1) {
  const b = buf(dur);
  for (let h = 1; h <= 7; h++) {
    const fh = f * h * (1 + 0.0004 * h * h); if (fh > 9000) break;
    const g = (1 / h ** 1.4) * (h > 2 ? vel : 1), d = (1.2 + h * 0.7) * (f / 260) ** 0.4, w = fh / SR * TAU;
    for (let i = 0; i < b.length; i++) { const t = i / SR; b[i] += Math.sin(w * i) * g * Math.exp(-d * t) * Math.min(1, t / 0.004); }
  }
  return fadeOut(b, 0.08);
}
// ensemble of detuned saws through a moving lowpass: strings, brass, pads
function saws(f, dur, { n = 5, det = 0.008, a = 0.3, r = 0.5, c0 = 800, c1 = 1600, cT = 0.5, q = 0.9, vib = 0.003, drive = 0, sub = 0 } = {}) {
  const b = buf(dur + r), F = new SVF(), F2 = new SVF(), ph = Array.from({ length: n }, rnd), inc = ph.map((_, i) => f * (1 + det * ((i / Math.max(1, n - 1)) * 2 - 1)) / SR);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR, vm = 1 + vib * Math.sin(t * 31 + f);
    let v = 0; for (let k = 0; k < n; k++) { ph[k] += inc[k] * vm; v += (ph[k] % 1) * 2 - 1; }
    v /= n;
    if (sub) v += Math.sin(t * f * 0.5 * TAU) * sub;
    const env = Math.min(1, t / a) * (t > dur ? Math.max(0, 1 - (t - dur) / r) : 1);
    const c = c0 + (c1 - c0) * Math.min(1, t / cT);
    let o = F2.run(F.run(v, c, q).l, c * 1.3, 1).l;
    if (drive) o = Math.tanh(o * drive) / Math.tanh(drive);
    b[i] = o * env;
  }
  return b;
}
export function braam(f = 55, dur = 3.5) {
  const b = buf(dur + 1);
  for (const [m, g] of [[1, 1], [1.5, 0.5], [2, 0.7], [0.5, 0.6], [3, 0.2]]) {
    const v = saws(f * m, dur, { n: 6, det: 0.012, a: 0.06, r: 1, c0: 2600, c1: 260, cT: dur * 0.8, q: 0.6, drive: 3 });
    for (let i = 0; i < v.length; i++) v[i] *= Math.exp(-i / SR * (1.6 / dur));
    mixIn(b, v, 0, g);
  }
  mixIn(b, tone(dur, f * 2, f, { dec: 2.5, curve: 0.2 }), 0, 0.9);
  mixIn(b, hiss(1.2, 900, 120, { mode: 'l', dec: 4 }), 0, 0.5);
  return b;
}
function drum(f = 60, dur = 0.8, punch = 1) {
  const b = tone(dur, f * 3, f, { dec: 5 / dur * 0.8, curve: 0.15 });
  mixIn(b, hiss(0.25, 1800, 200, { mode: 'l', dec: 22 }), 0, 0.7 * punch);
  mixIn(b, hiss(dur, 300, 90, { mode: 'l', dec: 7 }), 0, 0.5);
  for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * 1.6);
  return b;
}
function reverb(b, wet = 0.3, size = 1, wrap = false) {
  const out = new Float32Array(b.length), n = b.length;
  const combs = [1116, 1277, 1422, 1557, 1617].map(d => ({ d: new Float32Array(Math.round(d * 0.72 * size)), i: 0, f: 0 }));
  const aps = [556, 341].map(d => ({ d: new Float32Array(Math.round(d * 0.72)), i: 0 }));
  for (let pass = wrap ? 0 : 1; pass < 2; pass++) for (let i = 0; i < n; i++) {
    const x = b[i] * 0.2; let y = 0;
    for (const c of combs) { const o = c.d[c.i]; c.f = o * 0.7 + c.f * 0.3; c.d[c.i] = x + c.f * 0.86; c.i = (c.i + 1) % c.d.length; y += o; }
    for (const a of aps) { const o = a.d[a.i]; a.d[a.i] = y + o * 0.5; y = o - y * 0.5; a.i = (a.i + 1) % a.d.length; }
    if (pass) out[i] = b[i] + y * wet;
  }
  return out;
}
const cat = (dur, ...parts) => { const b = buf(dur); for (const [s, at = 0, g = 1] of parts) mixIn(b, s, at, g); return b; };
const verb = (b, w = 0.3, tail = 1) => reverb(mixIn(buf(b.length / SR + tail), b), w);

// ---- effects. Tuned around A minor to sit inside the score.
const N = m => mtof(m);
export const SFX = {
  step: () => norm(cat(0.12, [hiss(0.1, 900, 300, { dec: 45 })], [tone(0.08, 140, 80, { dec: 50 }), 0, 0.6]), 0.5),
  stepSnow: () => norm(hiss(0.16, 2500, 1200, { a: 0.03, dec: 22, q: 1.2 }), 0.45),
  jump: () => norm(cat(0.25, [hiss(0.22, 500, 1600, { a: 0.04, dec: 14 })], [tone(0.1, 160, 240, { dec: 30 }), 0, 0.3]), 0.4),
  airjump: () => norm(cat(0.5, [hiss(0.3, 800, 3000, { a: 0.03, dec: 10 })], [tone(0.45, N(81), N(88), { dec: 8, a: 0.01 }), 0, 0.25]), 0.45),
  land: () => norm(cat(0.25, [tone(0.2, 120, 50, { dec: 22 })], [hiss(0.15, 700, 200, { mode: 'l', dec: 30 }), 0, 0.8]), 0.6),
  swing0: () => norm(hiss(0.16, 700, 2600, { shape: u => Math.sin(u * Math.PI) ** 2, q: 0.5 }), 0.45),
  swing1: () => norm(hiss(0.18, 2400, 800, { shape: u => Math.sin(u * Math.PI) ** 2, q: 0.5 }), 0.45),
  swing2: () => norm(cat(0.3, [hiss(0.28, 400, 2200, { shape: u => Math.sin(u * Math.PI) ** 1.5, q: 0.5 })], [tone(0.25, 110, 70, { dec: 12 }), 0, 0.3]), 0.6),
  hit0: () => norm(cat(0.2, [tone(0.18, 190, 60, { dec: 24, curve: 0.4 })], [hiss(0.08, 3000, 900, { dec: 50 }), 0, 0.9], [hiss(0.12, 1200, 500, { dec: 35, mode: 'l' }), 0, 0.8]), 0.8),
  hit1: () => norm(cat(0.22, [tone(0.2, 170, 55, { dec: 22, curve: 0.4 })], [hiss(0.09, 2400, 700, { dec: 45 }), 0, 0.9], [hiss(0.12, 1000, 400, { dec: 35, mode: 'l' }), 0, 0.8]), 0.8),
  hit2: () => norm(cat(0.5, [drum(55, 0.45)], [hiss(0.15, 3500, 600, { dec: 28 }), 0, 0.8], [tone(0.3, 240, 50, { dec: 14, type: 'tri' }), 0, 0.5]), 0.95),
  kill: () => norm(verb(cat(0.7, [drum(70, 0.4)], [hiss(0.6, 5000, 600, { dec: 7, q: 0.4 }), 0, 0.5], ...[0, 1, 2, 3, 4].map(i => [tone(0.25, N(88 + [0, 3, 7, 10, 12][i]), N(88 + [0, 3, 7, 10, 12][i]), { dec: 18 }), 0.03 + i * 0.035, 0.12])), 0.25, 0.5), 0.8),
  block: () => norm(cat(0.5, [bell(1240, 0.5, 2)], [bell(1873, 0.4, 2), 0, 0.6], [hiss(0.05, 4000, 3000, { dec: 60 })]), 0.6),
  dash: () => norm(cat(0.35, [hiss(0.32, 300, 3500, { shape: u => Math.sin(u * Math.PI) ** 2, q: 0.4 })], [tone(0.3, 300, 900, { dec: 10, a: 0.05 }), 0, 0.12]), 0.55),
  perfect: () => norm(verb(cat(1, [bell(N(93), 1)], [bell(N(100), 0.9), 0.06, 0.6], [tone(0.8, 400, 60, { dec: 4 }), 0, 0.6]), 0.4, 0.8), 0.7),
  hurt: () => norm(cat(0.4, [drum(80, 0.35)], [tone(0.25, 220, 110, { type: 'saw', dec: 14 }), 0, 0.25], [hiss(0.2, 1500, 400, { dec: 20 }), 0, 0.7]), 0.85),
  down: () => norm(verb(cat(2.2, [braam(55, 1.6)], [tone(1.8, 600, 40, { dec: 1.5, type: 'tri' }), 0, 0.3]), 0.4, 1), 0.9),
  deny: () => norm(cat(0.16, [tone(0.07, 180, 170, { type: 'sq', dec: 30 })], [tone(0.07, 150, 140, { type: 'sq', dec: 30 }), 0.08]), 0.22),
  ui: () => norm(cat(0.08, [tone(0.06, 1300, 1100, { dec: 60 })], [hiss(0.02, 4000, 4000, { dec: 150 }), 0, 0.3]), 0.3),
  confirm: () => norm(verb(cat(0.6, [piano(N(69), 0.6)], [piano(N(76), 0.55), 0.05, 0.7]), 0.3, 0.4), 0.45),
  totem: () => { // a spinning top singing on a table
    const b = buf(2.2); let ph = 0;
    for (let i = 0; i < b.length; i++) { const t = i / SR; ph += (1180 + 30 * Math.sin(t * 50)) / SR; const am = 0.6 + 0.4 * Math.sin(t * TAU * (22 - t * 6)); b[i] = (Math.sin(ph * TAU) + 0.4 * Math.sin(ph * TAU * 2.76) + 0.2 * Math.sin(ph * TAU * 5.4)) * am * Math.exp(-t * 1.6) * Math.min(1, t / 0.01); }
    mixIn(b, hiss(0.05, 5000, 3000, { dec: 80 }), 0, 1.5); mixIn(b, tone(1.5, 220, 220, { dec: 2.5, a: 0.1 }), 0, 0.5);
    return norm(verb(fadeOut(b, 0.2), 0.35, 0.8), 0.55);
  },
  fold: () => norm(verb(cat(1.6, [hiss(1.3, 200, 500, { mode: 'l', shape: u => Math.sin(u * Math.PI) }), 0, 1.2], [drum(45, 1), 0.75, 0.9], ...[0, 1, 2, 3, 4, 5].map(i => [cat(0.12, [tone(0.1, 300 + i * 40, 150, { dec: 40 })], [hiss(0.08, 1500, 800, { dec: 50 })]), i * 0.12, 0.5])), 0.3, 0.8), 0.85),
  grand: () => norm(verb(cat(4.5, [braam(N(33), 3.5)], [hiss(3.5, 150, 600, { mode: 'l', shape: u => Math.sin(u * Math.PI) }), 0, 1.5], [drum(40, 1.5), 2.2, 1]), 0.4, 1.5), 0.95),
  whisper: () => norm(verb(cat(2, ...[69, 72, 76, 81, 83].map((m, i) => [bell(N(m + 12), 1.4, 0.6), i * 0.07, 0.5]), [hiss(1.2, 3000, 6000, { shape: u => Math.sin(u * Math.PI), q: 0.3 }), 0, 0.25], [piano(N(57), 1.8), 0, 0.8]), 0.45, 1.2), 0.7),
  pickup: () => norm(verb(cat(0.8, [bell(N(88), 0.7, 0.5)], [bell(N(95), 0.7, 0.5), 0.07, 0.7]), 0.3, 0.5), 0.5),
  tick: () => norm(tone(0.05, 1800, 1700, { dec: 90 }), 0.25),
  use: () => norm(cat(0.3, [tone(0.25, N(69), N(76), { dec: 12, type: 'tri' })], [hiss(0.05, 3000, 2000, { dec: 60 }), 0, 0.4]), 0.35),
  reveal: () => norm(verb(cat(1.5, [hiss(1.2, 6000, 500, { shape: u => Math.sin(u * Math.PI) ** 2, q: 0.3 })], ...[0, 1, 2, 3, 4, 5, 6].map(i => [tone(0.4, N(96 - i * 2), N(96 - i * 2), { dec: 10 }), i * 0.06, 0.2])), 0.4, 0.8), 0.6),
  call: () => norm(verb(cat(0.7, [tone(0.12, N(81), N(81), { dec: 20, type: 'tri' })], [tone(0.3, N(88), N(88), { dec: 10, type: 'tri' }), 0.1], [hiss(0.6, 300, 3000, { shape: u => u * u, q: 0.4 }), 0, 0.5]), 0.3, 0.4), 0.5),
  roll: () => norm(verb(cat(2.2, [hiss(1.6, 150, 1200, { shape: u => Math.sin(u * Math.PI), q: 0.5, mode: 'l' }), 0, 1.4], [tone(1.6, 50, 110, { dec: 1.2, a: 0.3, type: 'tri' }), 0, 0.6], [drum(42, 1), 0.55, 1], [saws(N(45), 0.8, { a: 0.4, r: 0.6, c0: 200, c1: 1200 }), 0, 0.5]), 0.35, 1), 0.9),
  quake: () => norm(verb(cat(3, [drum(38, 1.6)], [hiss(2.8, 400, 80, { mode: 'l', dec: 1.3, a: 0.02 }), 0, 1.6], [hiss(1, 2500, 300, { dec: 5 }), 0, 0.4], [drum(50, 1), 0.3, 0.6]), 0.3, 1), 0.95),
  shatter: () => norm(verb(cat(1.2, [hiss(1, 6000, 2000, { dec: 5, mode: 'h' })], ...Array.from({ length: 14 }, () => [tone(0.2, 2000 + rnd() * 4000, 2500 + rnd() * 3000, { dec: 25 }), rnd() * 0.5, 0.25]), [drum(60, 0.5), 0, 0.8]), 0.3, 0.6), 0.8),
  warn: () => norm(cat(0.35, [tone(0.3, 520, 780, { type: 'tri', a: 0.08, dec: 6 })], [hiss(0.3, 2000, 3500, { a: 0.1, dec: 8 }), 0, 0.4]), 0.35),
  aim: () => norm(cat(0.6, [tone(0.6, 900, 1800, { a: 0.3, dec: 2 })], [tone(0.03, 3000, 3000, { dec: 80 }), 0, 1]), 0.25),
  shot: () => norm(verb(cat(0.4, [hiss(0.3, 4000, 400, { dec: 18, mode: 'l' })], [tone(0.2, 200, 50, { dec: 20 }), 0, 0.8]), 0.35, 0.6), 0.7),
  lock: () => norm(verb(cat(1.4, [tone(1.2, 1200, 150, { dec: 2.5, curve: 0.5 })], [bell(N(76), 1.2), 0, 0.6], [hiss(0.8, 4000, 300, { dec: 4 }), 0, 0.4]), 0.4, 0.8), 0.7),
  conjure: () => norm(verb(cat(0.8, ...[76, 79, 83, 88].map((m, i) => [tone(0.5, N(m), N(m), { dec: 8, type: 'tri' }), i * 0.04, 0.5]), [drum(90, 0.3), 0.1, 0.5]), 0.35, 0.6), 0.55),
  guise: () => norm(verb(cat(1, [hiss(0.9, 3000, 600, { shape: u => Math.sin(u * Math.PI), q: 0.2 })], [tone(0.9, N(84), N(72), { dec: 3, vib: 0.02, vibF: 9 }), 0, 0.4]), 0.4, 0.6), 0.55),
  breach: () => norm(verb(cat(1.4, [drum(45, 1.2, 1.5)], [hiss(1.2, 3000, 100, { dec: 4, mode: 'l' }), 0, 1.2]), 0.3, 0.8), 0.95),
  descend: () => norm(verb(cat(2.4, [tone(2.2, 500, 35, { dec: 1, a: 0.2, curve: 0.7 })], [hiss(2, 3000, 100, { shape: u => Math.sin(u * Math.PI), mode: 'l' }), 0, 0.8], [braam(N(33), 1.5), 0.5, 0.6]), 0.4, 1), 0.85),
  alarm: () => norm(verb(cat(1.6, [saws(N(45), 1, { a: 0.05, c0: 2000, c1: 400, drive: 2 })], [saws(N(46), 1, { a: 0.05, c0: 2000, c1: 400, drive: 2 }), 0, 0.7]), 0.3, 0.6), 0.6),
  rumble: () => norm(cat(2, [hiss(2, 120, 250, { mode: 'l', shape: u => Math.sin(u * Math.PI) })], [tone(2, 40, 48, { a: 0.8, dec: 1 }), 0, 0.5]), 0.7),
  crash: () => norm(cat(0.8, [drum(60, 0.6)], [hiss(0.7, 2000, 200, { dec: 7, mode: 'l' })]), 0.7),
  boss: () => norm(verb(cat(3.5, [braam(N(33), 2.8)], [saws(N(81), 2, { a: 1, r: 1, c0: 3000, c1: 3000, vib: 0.01 }), 0.2, 0.12], [saws(N(82), 2, { a: 1, r: 1, c0: 3000, c1: 3000, vib: 0.01 }), 0.2, 0.12]), 0.4, 1.2), 0.95),
  steady: () => norm(verb(cat(1.6, ...[57, 64, 69, 73].map((m, i) => [saws(N(m), 0.8, { a: 0.2, r: 0.7, c0: 600, c1: 2000 }), i * 0.05, 0.4])), 0.4, 0.8), 0.55),
  heartbeat: () => norm(cat(0.6, [tone(0.2, 70, 40, { dec: 18 })], [tone(0.2, 65, 38, { dec: 18 }), 0.22, 0.8]), 0.8),
  kickHit: () => norm(verb(cat(4, [braam(N(33), 3)], [drum(36, 2, 1.5), 0, 1.2], [hiss(2.5, 6000, 100, { dec: 2, mode: 'l' }), 0, 0.8]), 0.45, 1.5), 1),
  riser: () => norm(cat(3.2, [hiss(3.2, 200, 5000, { shape: u => u * u * u, q: 0.4 })], [tone(3.2, 55, 440, { type: 'saw', a: 3, dec: 0 }), 0, 0.15], [tone(3.2, 110, 880, { a: 3, dec: 0 }), 0, 0.3]), 0.6),
  planted: () => norm(verb(cat(4, ...[45, 57, 64, 69, 72, 76].map((m, i) => [piano(N(m), 3.5), i * 0.09, 0.6]), [saws(N(57), 2.5, { a: 1, r: 1.2, c0: 400, c1: 1800 }), 0, 0.4], [saws(N(64), 2.5, { a: 1, r: 1.2, c0: 400, c1: 1800 }), 0, 0.3]), 0.45, 1.5), 0.85),
  thunder: () => norm(cat(4, [hiss(4, 500, 60, { mode: 'l', dec: 1.1, a: 0.15 })], [hiss(1, 1500, 200, { mode: 'l', dec: 5 }), 0.05, 0.5]), 0.7),
};

// ---- score
// One four-chord ground runs under the whole game: Am – F – C/E – E (with a lift to G).
const GROUND = [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [40, 56, 59, 64]];
const GROUND2 = [[45, 57, 60, 64], [43, 55, 59, 62], [41, 57, 60, 65], [40, 56, 59, 64]];
// the crew's cue: an original slow waltz-like air
export const CUE = [[76, 1], [74, 0.5], [72, 0.5], [69, 2], [72, 1], [71, 0.5], [69, 0.5], [68, 2], [71, 1], [72, 0.5], [74, 0.5], [77, 1.5], [76, 0.5], [76, 4]];

const cacheV = new Map();
const memo = (k, f) => { if (!cacheV.has(k)) cacheV.set(k, f()); return cacheV.get(k); };

function accordion(f, dur) { // reedy musette for the cue
  const b = buf(dur + 0.15); const F = new SVF(); let p1 = 0, p2 = 0, p3 = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR, v = 1 + 0.004 * Math.sin(t * 34);
    p1 += f * v / SR; p2 += f * 1.006 * v / SR; p3 += f * 0.5 / SR;
    const s = ((p1 % 1) < 0.3 ? 1 : -0.4) + ((p2 % 1) < 0.4 ? 0.8 : -0.5) + ((p3 % 1) * 2 - 1) * 0.4;
    b[i] = F.run(s, 2200, 0.8).l * Math.min(1, t / 0.05) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.15) : 1);
  }
  return b;
}

export function renderSong(name) {
  seed = 7; cacheV.clear();
  const S = SONGS[name]; const beat = 60 / S.bpm, bars = S.bars, len = bars * 4 * beat;
  const base = buf(len), drive = S.drive ? buf(len) : null;
  const put = (dst, v, b, g = 1) => mixIn(dst, v, b * beat, g, true);
  S.play({ put: (v, b, g) => put(base, v, b, g), hit: (v, b, g) => put(drive, v, b, g), beat, bars });
  cacheV.clear();
  const out = { base: master(reverb(base, S.wet ?? 0.35, 1.3, true)) };
  if (drive) out.drive = master(reverb(drive, 0.22, 1.1, true));
  return out;
}
// trim sub rumble, then level by loudness with a soft ceiling
function master(b) {
  let lp = 0, e = 0; const k = 1 - Math.exp(-TAU * 45 / SR);
  for (let i = b.length - 2000; i < b.length; i++) lp += (b[i] - lp) * k;
  for (let i = 0; i < b.length; i++) { lp += (b[i] - lp) * k; b[i] -= lp; e += b[i] * b[i]; }
  const g = 0.14 / Math.sqrt(e / b.length + 1e-12);
  for (let i = 0; i < b.length; i++) { const v = b[i] * g; b[i] = Math.abs(v) < 0.6 ? v : Math.sign(v) * (0.6 + 0.35 * Math.tanh((Math.abs(v) - 0.6) / 0.35)); }
  return b;
}
const pad = (m, d, c = 900, a = 1.2) => memo(`p${m}${d}${c}`, () => saws(N(m), d, { n: 5, det: 0.007, a, r: 1.5, c0: c * 0.6, c1: c, cT: d * 0.6 }));
const stab = (m, d = 0.16, c = 2200) => memo(`s${m}${d}${c}`, () => saws(N(m), d, { n: 4, det: 0.01, a: 0.008, r: 0.12, c0: c, c1: c * 0.3, cT: d }));
const pno = (m, d = 2.5) => memo(`n${m}${d}`, () => piano(N(m), d, 0.8));
const taiko = (f = 55, d = 0.9) => memo(`t${f}${d}`, () => drum(f, d));
const tickV = () => memo('tick', () => cat(0.05, [hiss(0.04, 5000, 4000, { dec: 120, mode: 'h' })], [tone(0.03, 2400, 2300, { dec: 150 }), 0, 0.5]));
const hat = () => memo('hat', () => hiss(0.08, 7000, 6000, { dec: 60, mode: 'h' }));
const snare = () => memo('snare', () => cat(0.4, [hiss(0.35, 2200, 1200, { dec: 14 })], [tone(0.15, 220, 160, { dec: 25 }), 0, 0.6]));

function ostinato(hit, ch, b0, g = 0.3, pat = [0, 2, 1, 2, 0, 2, 1, 3], div = 2, c = 2200) {
  const notes = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[3] + 12];
  for (let i = 0; i < 4 * div; i++) hit(stab(notes[pat[i % pat.length]], 0.14, c), b0 + i / div, g * 1.8 * (i % div === 0 ? 1.3 : 0.8));
}
function drums(hit, b0, heavy = 1, fill = false) {
  for (const [t, g] of [[0, 1], [1.5, 0.6], [2, 0.8], [3.5, 0.5]]) hit(taiko(62, 0.6), b0 + t, g * heavy * 0.6);
  hit(snare(), b0 + 1, 0.5 * heavy); hit(snare(), b0 + 3, 0.55 * heavy);
  for (let i = 0; i < 8; i++) hit(hat(), b0 + i / 2, i % 2 ? 0.18 : 0.1);
  if (fill) for (let i = 0; i < 4; i++) hit(taiko(70 + i * 8, 0.5), b0 + 3 + i / 4, 0.5 * heavy);
}

const SONGS = {
  title: { bpm: 60, bars: 8, wet: 0.5, play({ put, beat }) {
    for (let i = 0; i < 8; i++) {
      const ch = GROUND2[(i >> 1) % 4], b = i * 4;
      if (i % 2 === 0) { for (const m of ch.slice(1)) put(pad(m, beat * 8, 700, 2.5), b, 0.22); put(pad(ch[0] - 12, beat * 8, 300, 2), b, 0.18); put(pno(ch[0], 4), b, 0.3); }
      [ch[1] + 12, ch[3] + 12, ch[2] + 12, ch[3] + 12].forEach((m, k) => put(pno(m), b + k, 0.22 - k * 0.02));
      if (i % 2) put(pno(ch[2] + 24, 3), b + 2.5, 0.1);
    }
    put(memo('br', () => braam(N(33), 4)), 0, 0.15);
  } },
  city: { bpm: 84, bars: 16, drive: true, play({ put, hit, beat }) {
    for (let i = 0; i < 16; i++) {
      const ch = GROUND[(i >> 1) % 4], b = i * 4;
      if (i % 2 === 0) { for (const m of ch.slice(1)) put(pad(m, beat * 8, 1100), b, 0.2); put(pad(ch[0] - 12, beat * 8, 260, 0.8), b, 0.18); }
      for (let k = 0; k < 8; k++) put(tickV(), b + k / 2, k % 2 ? 0.05 : 0.1);
      // sparse guitar figure
      const fig = i % 2 ? [0, 1.5, 2.5] : [0, 0.75, 1.5, 3];
      fig.forEach((t, k) => put(memo(`g${ch[1 + (k % 3)] + 12}`, () => pluck(N(ch[1 + (k % 3)] + 12), 1.6, 0.997, 0.6)), b + t, 0.3));
      if (i >= 8 && i % 2 === 0) put(pno(ch[3] + 12, 3), b + 2, 0.2);
      put(taiko(60, 0.7), b, 0.12);
      ostinato(hit, ch, b, 0.22); drums(hit, b, 0.8, i % 4 === 3);
      if (i % 4 === 0) hit(memo('b' + ch[0], () => saws(N(ch[0]), beat * 3, { n: 6, a: 0.04, r: 0.8, c0: 1800, c1: 300, cT: 1.5, drive: 2.5 })), b, 0.3);
    }
  } },
  hotel: { bpm: 96, bars: 16, drive: true, play({ put, hit, beat }) {
    const G = [[45, 57, 60, 64, 71], [41, 57, 60, 64, 67], [38, 57, 60, 65, 64], [40, 56, 59, 62, 65]];
    for (let i = 0; i < 16; i++) {
      const ch = G[(i >> 1) % 4], b = i * 4;
      if (i % 2 === 0) for (const m of ch.slice(1, 4)) put(pad(m, beat * 8, 600, 1.5), b, 0.15);
      // lounge-noir: walking bass and brushed comping
      [0, 7, 12, 10].forEach((iv, k) => put(memo(`wb${ch[0] + iv}`, () => pluck(N(ch[0] + iv), 0.8, 0.994, 0.35)), b + k, 0.5));
      for (const t of i % 2 ? [1.5, 3] : [0.5, 2.5]) for (const m of ch.slice(2)) put(pno(m + 12, 1.2), b + t, 0.16);
      for (let k = 0; k < 4; k++) { put(hat(), b + k, 0.12); put(hat(), b + k + 0.66, 0.07); }
      if (i % 4 === 2) [0, 1, 2].forEach(k => put(memo(`bl${ch[4 - k]}`, () => bell(N(ch[4 - k] + 12), 1.5, 0.3)), b + k * 0.75, 0.08));
      ostinato(hit, ch, b, 0.2, [0, 3, 2, 3, 1, 3, 2, 3], 4, 2600); drums(hit, b, 0.75, i % 4 === 3);
    }
  } },
  citadel: { bpm: 104, bars: 16, drive: true, wet: 0.4, play({ put, hit, beat }) {
    for (let i = 0; i < 16; i++) {
      const ch = GROUND2[(i >> 1) % 4], b = i * 4;
      if (i % 2 === 0) { for (const m of ch.slice(1)) put(pad(m + 12, beat * 8, 1400, 1.5), b, 0.1); put(pad(ch[0] - 12, beat * 8, 300, 0.5), b, 0.20); put(pad(ch[1], beat * 8, 700), b, 0.16); }
      for (let k = 0; k < 8; k++) put(stab(ch[0] + 12, 0.12, 1400), b + k / 2, k % 2 ? 0.14 : 0.22);
      if (i % 2 === 0) put(memo('gl' + ch[3], () => bell(N(ch[3] + 24), 2.5, 0.4)), b, 0.1);
      if (i >= 8) put(pno(ch[1 + (i % 3)] + 12, 2), b + 1, 0.18);
      put(taiko(58, 0.8), b, 0.2); put(taiko(58, 0.8), b + 2.5, 0.12);
      ostinato(hit, ch, b, 0.2, [0, 1, 2, 3, 2, 1, 2, 3], 4); drums(hit, b, 0.9, i % 2 === 1);
      for (const m of ch.slice(1)) hit(memo(`br${m}`, () => saws(N(m), beat * 1.5, { n: 5, a: 0.03, r: 0.4, c0: 2400, c1: 500, cT: 0.8, drive: 2 })), b + (i % 2 ? 2.5 : 0), 0.16);
    }
  } },
  boss: { bpm: 132, bars: 16, drive: true, wet: 0.3, play({ put, hit, beat }) {
    for (let i = 0; i < 16; i++) {
      const ch = GROUND2[(i >> 1) % 4], b = i * 4;
      ostinato(put, ch, b, 0.2, [0, 0, 2, 0, 3, 0, 2, 1], 4, 1800); drums(put, b, 0.8, i % 4 === 3);
      if (i % 2 === 0) { put(memo('bb' + ch[0], () => braam(N(ch[0] < 42 ? ch[0] : ch[0] - 12), 2.2)), b, 0.25); for (const m of ch.slice(1)) put(pad(m + 12, beat * 8, 2500, 0.3), b, 0.1); }
      const mel = [ch[3] + 12, ch[2] + 12, ch[3] + 12, ch[1] + 24];
      hit(memo('ld' + mel[i % 4], () => saws(N(mel[i % 4]), beat * 3.5, { a: 0.1, r: 0.4, c0: 1500, c1: 3500, vib: 0.006 })), b, 0.25);
      for (let k = 0; k < 4; k++) hit(taiko(80, 0.4), b + k + 0.5, 0.35);
    }
  } },
  escape: { bpm: 120, bars: 8, wet: 0.35, play({ put, beat }) {
    // the cue, huge and unhurried over racing strings
    let t = 0;
    for (let rep = 0; rep < 2; rep++) for (const [m, d] of CUE) { put(memo(`c${m}${d}`, () => saws(N(m - 12), d * beat * 0.95, { n: 6, a: 0.05, r: 0.3, c0: 2500, c1: 1500, drive: 1.5, vib: 0.005 })), t, 0.4); put(accordion(N(m), d * beat * 0.9), t, 0.08); t += d; }
    for (let i = 0; i < 8; i++) { const ch = [[45, 57, 60, 64], [40, 56, 59, 64], [38, 57, 62, 65], [40, 56, 59, 64]][i % 4], b = i * 4; ostinato(put, ch, b, 0.16, [0, 2, 3, 2], 4); drums(put, b, 0.8, true); put(pad(ch[0] - 12, beat * 4, 300, 0.1), b, 0.18); }
  } },
  cue: { bpm: 100, bars: 4, wet: 0.4, play({ put, beat }) {
    let t = 0; for (const [m, d] of CUE) { put(accordion(N(m), d * beat * 0.92), t, 0.3); t += d; }
    [[45, 60, 64], [40, 59, 62], [38, 57, 65], [40, 59, 64]].forEach((c, i) => { put(pluck(N(c[0]), 1, 0.995, 0.3), i * 4, 0.6); for (const k of [1, 2, 3]) for (const m of c.slice(1)) put(pluck(N(m), 0.5, 0.99, 0.5), i * 4 + k, 0.2); });
  } },
  limbo: { bpm: 50, bars: 4, wet: 0.6, play({ put, beat }) {
    put(pad(45, beat * 16, 400, 3), 0, 0.3); put(pad(52, beat * 16, 500, 3), 0, 0.2); put(pad(71, beat * 8, 1200, 3), 4, 0.06);
    [[76, 1], [74, 3], [72, 4.5], [69, 8], [68, 12]].forEach(([m, t]) => put(pno(m, 4), t, 0.25));
    put(hiss(beat * 16, 400, 500, { mode: 'l', shape: u => 0.5 + 0.5 * Math.sin(u * TAU * 2) }), 0, 0.25);
  } },
  won: { bpm: 66, bars: 8, wet: 0.5, play({ put, beat }) {
    const G = [[45, 57, 60, 64], [40, 55, 59, 64], [41, 57, 60, 65], [43, 55, 59, 62]];
    for (let i = 0; i < 8; i++) {
      const ch = G[i % 4], b = i * 4, sw = 0.5 + 0.5 * Math.sin((i / 8) * Math.PI);
      for (const m of ch.slice(1)) put(pad(m, beat * 4, 1600, 0.5), b, 0.16 * sw + 0.05);
      put(pad(ch[3] + 12, beat * 4, 2000, 0.6), b, 0.08 * sw); put(pad(ch[0] - 12, beat * 4, 300, 0.4), b, 0.16);
      for (let k = 0; k < 8; k++) put(pno([ch[1], ch[2], ch[3], ch[2] + 12][k % 4] + 12, 1.5), b + k / 2, 0.13);
    }
  } },
};
export const SONG_NAMES = Object.keys(SONGS);

// looping beds
export const BEDS = {
  rain: () => { const b = buf(6), F = new SVF(), G = new SVF(); for (let i = 0; i < b.length; i++) { const n = noise(); b[i] = F.run(n, 3500, 1).b * 0.5 + G.run(n, 500, 1).l * 0.5; if (rnd() < 0.004) b[i] += noise() * 2; } return loop(norm(b, 0.5)); },
  wind: () => { const b = buf(8), F = new SVF(); for (let i = 0; i < b.length; i++) { const t = i / b.length; b[i] = F.run(noise(), 400 + 250 * Math.sin(t * TAU * 2) + 100 * Math.sin(t * TAU * 5), 0.3).b * (0.6 + 0.4 * Math.sin(t * TAU * 3)); } return loop(norm(b, 0.5)); },
  room: () => { const b = buf(6), F = new SVF(); for (let i = 0; i < b.length; i++) b[i] = F.run(noise(), 180, 1).l + Math.sin(i / SR * TAU * 60) * 0.02; return loop(norm(b, 0.4)); },
  surf: () => { const b = buf(8), F = new SVF(); for (let i = 0; i < b.length; i++) { const t = i / b.length, w = Math.sin(t * Math.PI * 2) ** 2; b[i] = F.run(noise(), 300 + w * 1500, 1).l * (0.25 + w); } return loop(norm(b, 0.5)); },
};
function loop(b) { const n = SR * 0.5 | 0, o = b.slice(0, b.length - n); for (let i = 0; i < n; i++) { const k = i / n; o[i] = b[i] * k + b[b.length - n + i] * (1 - k); } return o; }
export { mtof, mixIn, reverb, saws, piano, drum, bell, pluck, tone, hiss, accordion, norm, buf };
