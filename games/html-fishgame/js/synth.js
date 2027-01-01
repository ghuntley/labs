// Every sound in the game, synthesised sample by sample. No DOM, no Web Audio:
// the same code feeds the live mixer, the tests and offline renders.
import { rng, clamp, TAU } from './util.js';

export const SR = 32000;
const buf = s => new Float32Array(Math.ceil(s * SR));
let R = rng(1234);
const nz = () => R() * 2 - 1;

// ---- building blocks, mixed into a buffer at time t0
function tone(b, t0, dur, f0, f1 = f0, o = {}) {
  const { a = 0.5, type = 'sin', att = 0.002, dec = 4, curve = 1, vib = 0, vr = 6, hold = 0 } = o;
  const i0 = Math.floor(t0 * SR), n = Math.floor(dur * SR); let ph = o.ph || 0;
  for (let i = 0; i < n && i0 + i < b.length; i++) {
    const u = i / n, t = i / SR; let f = f0 * Math.pow(f1 / f0, Math.pow(u, curve)); if (vib) f *= 1 + Math.sin(t * vr * TAU) * vib;
    ph += f / SR; const p = ph - Math.floor(ph);
    let s = type === 'sin' ? Math.sin(p * TAU) : type === 'tri' ? 1 - 4 * Math.abs(p - 0.5) : type === 'saw' ? (p * 2 - 1) * 0.7 : type === 'sq' ? (p < 0.5 ? 0.6 : -0.6) : Math.sin(p * TAU + Math.sin(p * TAU * (o.fm || 2)) * (o.fmi || 1) * (1 - u));
    const e = Math.min(1, t / att) * (t < hold ? 1 : Math.exp(-(t - hold) * dec / dur * 1.0)) * Math.min(1, (n - i) / 64);
    if (i0 + i >= 0) b[i0 + i] += s * a * e;
  }
}
// state-variable filtered noise with a sweeping cutoff
function noise(b, t0, dur, o = {}) {
  const { a = 0.5, f0 = 1000, f1 = f0, q = 1, mode = 'bp', att = 0.002, dec = 5, hold = 0, shape } = o;
  const i0 = Math.floor(t0 * SR), n = Math.floor(dur * SR); let lp = 0, bp = 0; const d = 1 / q;
  for (let i = 0; i < n && i0 + i < b.length; i++) {
    const u = i / n, t = i / SR, f = Math.min(f0 * Math.pow(f1 / f0, u), SR / 6.5), F = 2 * Math.sin((Math.PI * f) / SR);
    const x = nz();
    for (let k = 0; k < 2; k++) { lp += F * bp * 0.5 * 1.0; const hp = x - lp - d * bp; bp += F * hp * 0.5; }
    const hp = x - lp - d * bp;
    const s = mode === 'lp' ? lp : mode === 'hp' ? hp : bp;
    const e = shape ? shape(u) : Math.min(1, t / att) * (t < hold ? 1 : Math.exp(-((t - hold) / dur) * dec));
    if (i0 + i >= 0) b[i0 + i] += s * a * e * Math.min(1, (n - i) / 64);
  }
}
const white = (b, t0, dur, a, dec = 8) => { const i0 = Math.floor(t0 * SR), n = Math.floor(dur * SR); let prev = 0; for (let i = 0; i < n && i0 + i < b.length; i++) { const x = nz(); b[i0 + i] += (x - prev) * 0.5 * a * Math.exp((-i / n) * dec); prev = x; } };
function norm(b, peak = 0.9, drive = 0) {
  let m = 1e-6; for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i]));
  const g = 1 / m;
  for (let i = 0; i < b.length; i++) { let s = b[i] * g; if (drive) s = Math.tanh(s * drive) / Math.tanh(drive); b[i] = s * peak; }
  const f = Math.min(200, b.length >> 2); for (let i = 0; i < f; i++) b[b.length - 1 - i] *= i / f;
  return b;
}
function echo(b, time, fb, mix = 0.4) { const d = Math.floor(time * SR), o = new Float32Array(b.length); let lp = 0; for (let i = 0; i < b.length; i++) { const x = i >= d ? o[i - d] : 0; lp += (x - lp) * 0.35; o[i] = b[i] + lp * fb; } for (let i = d; i < b.length; i++) b[i] += o[i - d] * mix; return b; }
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// ---- instruments
export function marimba(b, t, m, a = 0.4, dur = 0.5) { const f = mtof(m); tone(b, t, dur, f, f, { a, dec: 6 }); tone(b, t, dur * 0.3, f * 4, f * 4, { a: a * 0.25, dec: 8 }); tone(b, t, 0.02, f * 9.2, f * 9, { a: a * 0.08, dec: 5 }); }
export function steel(b, t, m, a = 0.3, dur = 0.7) { const f = mtof(m); tone(b, t, dur, f, f, { a, dec: 5, att: 0.004 }); tone(b, t, dur * 0.8, f * 2, f * 2, { a: a * 0.5, dec: 5, att: 0.01 }); tone(b, t, dur * 0.5, f * 3.01, f * 3, { a: a * 0.22, dec: 7, att: 0.012 }); tone(b, t, dur * 0.4, f * 4.2, f * 4.2, { a: a * 0.08, dec: 8 }); }
export function bell(b, t, m, a = 0.25, dur = 1) { const f = mtof(m); tone(b, t, dur, f, f, { a, dec: 5, type: 'fm', fm: 3.5, fmi: 1.6 }); tone(b, t, dur, f * 2, f * 2, { a: a * 0.3, dec: 6 }); }
export function pluck(b, t, m, a = 0.3, dur = 0.6, bright = 0.5) {
  const f = mtof(m), N = Math.max(2, Math.round(SR / f)), d = new Float32Array(N); let lp = 0;
  for (let i = 0; i < N; i++) { lp += (nz() - lp) * (0.2 + bright * 0.8); d[i] = lp; }
  const i0 = Math.floor(t * SR), n = Math.floor(dur * SR); let j = 0;
  for (let i = 0; i < n && i0 + i < b.length; i++) { const nx = (j + 1) % N, v = d[j]; d[j] = (v + d[nx]) * 0.498; j = nx; b[i0 + i] += v * a * Math.min(1, (n - i) / 300); }
}
export function bass(b, t, m, a = 0.4, dur = 0.3, dirty = 0) {
  const f = mtof(m), i0 = Math.floor(t * SR), n = Math.floor(dur * SR); let ph = 0, lp = 0;
  for (let i = 0; i < n && i0 + i < b.length; i++) { const u = i / n; ph += f / SR; const p = ph % 1; let s = Math.sin(p * TAU) * 0.8 + (p * 2 - 1) * (0.25 + dirty * 0.6); lp += (s - lp) * (0.08 + 0.3 * Math.exp(-u * 8) * (0.4 + dirty)); s = dirty ? Math.tanh(lp * (1 + dirty * 3)) : lp; b[i0 + i] += s * a * Math.min(1, i / 80) * Math.min(1, (n - i) / 400) * (1 - u * 0.5); }
}
export function brass(b, t, m, a = 0.2, dur = 0.4, o = {}) {
  const f = mtof(m), i0 = Math.floor(t * SR), n = Math.floor(dur * SR); let p1 = 0, p2 = 0.3, p3 = 0.6, lp = 0, lp2 = 0; const att = o.att || 0.03;
  for (let i = 0; i < n && i0 + i < b.length; i++) {
    const tt = i / SR, u = i / n, e = Math.min(1, tt / att) * Math.min(1, (n - i) / (SR * (o.rel || 0.08))) * (o.sus ? 1 : 1 - u * 0.4);
    const vib = 1 + Math.sin(tt * 34) * 0.003 * Math.min(1, tt * 3), ff = (f * vib) / SR;
    p1 = (p1 + ff) % 1; p2 = (p2 + ff * 1.006) % 1; p3 = (p3 + ff * 0.995) % 1;
    const s = (p1 + p2 + p3) * 0.66 - 1, c = clamp((f / SR) * (4 + 22 * e * (o.bright || 1) * (0.5 + 0.5 * Math.exp(-tt * 6))), 0.01, 0.9);
    lp += (s - lp) * c; lp2 += (lp - lp2) * c; b[i0 + i] += lp2 * a * e;
  }
}
export function pad(b, t, m, a, dur) { brass(b, t, m, a, dur, { att: dur * 0.3, rel: dur * 0.35, sus: true, bright: 0.25 }); }
export function kick(b, t, a = 0.8) { tone(b, t, 0.32, 150, 42, { a, dec: 5, curve: 0.35 }); noise(b, t, 0.012, { a: a * 0.3, f0: 3000, mode: 'bp' }); }
export function snare(b, t, a = 0.4) { noise(b, t, 0.2, { a, f0: 1900, f1: 1200, q: 0.7, dec: 6 }); white(b, t, 0.15, a * 0.5, 7); tone(b, t, 0.1, 230, 170, { a: a * 0.6, dec: 6 }); }
export function hat(b, t, a = 0.12, dur = 0.04) { white(b, t, dur, a, 6); }
export function shaker(b, t, a = 0.08) { const i0 = Math.floor(t * SR), n = Math.floor(0.07 * SR); let p = 0; for (let i = 0; i < n && i0 + i < b.length; i++) { const x = nz(); b[i0 + i] += (x - p) * a * Math.sin((i / n) * Math.PI) ** 2; p = x; } }
export function tom(b, t, f = 110, a = 0.5) { tone(b, t, 0.35, f * 1.5, f, { a, dec: 5, curve: 0.4 }); noise(b, t, 0.05, { a: a * 0.2, f0: 800 }); }
export function crash(b, t, a = 0.2, dur = 1.6) { white(b, t, dur, a, 4); noise(b, t, dur, { a: a * 0.8, f0: 4500, q: 0.6, dec: 5 }); }
function conga(b, t, f, a = 0.25) { tone(b, t, 0.18, f * 1.15, f, { a, dec: 6 }); noise(b, t, 0.02, { a: a * 0.4, f0: 1500 }); }

// ---- creature voices: a buzzy source through two formants
function voice(b, t0, dur, f0, f1, o = {}) {
  const { a = 0.5, F1 = 600, F2 = 1200, rough = 0.3, wob = 0, att = 0.03, shape } = o;
  const i0 = Math.floor(t0 * SR), n = Math.floor(dur * SR); let ph = 0, l1 = 0, b1 = 0, l2 = 0, b2 = 0, jit = 0;
  for (let i = 0; i < n && i0 + i < b.length; i++) {
    const u = i / n, t = i / SR; if (i % 200 === 0) jit = nz();
    const c = shape ? shape(u) : u, f = f0 * Math.pow(f1 / f0, c) * (1 + Math.sin(t * 40) * wob + jit * rough * 0.08);
    ph = (ph + f / SR) % 1; const src = (ph * 2 - 1) + nz() * rough + (Math.sin(t * 190) * rough * 0.5);
    const k1 = 2 * Math.sin((Math.PI * F1 * (1 + 0.3 * Math.sin(u * 3))) / SR), k2 = 2 * Math.sin((Math.PI * Math.min(F2, 4500)) / SR);
    l1 += k1 * b1; b1 += k1 * (src - l1 - 0.25 * b1); l2 += k2 * b2; b2 += k2 * (src - l2 - 0.3 * b2);
    b[i0 + i] += (b1 + b2 * 0.6 + src * 0.15) * a * Math.min(1, t / att) * Math.min(1, (1 - u) * 4);
  }
}
function bubbles(b, t0, span, n, lo = 300, hi = 1200, a = 0.2) { for (let i = 0; i < n; i++) { const f = lo * Math.pow(hi / lo, R()), d = 0.02 + R() * 0.05; tone(b, t0 + R() * span, d, f, f * (1.5 + R()), { a: a * (0.4 + R() * 0.6), dec: 4, att: 0.003 }); } }
function splashS(size) { const d = 0.4 + size * 0.5, b = buf(d + 0.2); noise(b, 0, d, { a: 0.8, f0: 2500 / Math.sqrt(size), f1: 500, q: 0.6, dec: 5, att: 0.005 }); noise(b, 0, d * 0.5, { a: 0.6 * size, f0: 400, f1: 120, mode: 'lp', dec: 5 }); tone(b, 0, 0.12, 180, 500, { a: 0.4, dec: 5 }); white(b, 0.01, d * 0.7, 0.12, 5); bubbles(b, 0.03, d * 0.7, 8 + size * 10, 300, 1600, 0.12); return norm(b, 0.8); }
function gunshot(o) {
  const b = buf(o.len);
  white(b, 0, 0.03, 1.0, 5); noise(b, 0, 0.05, { a: 1.2, f0: o.crack || 3500, f1: 1500, q: 0.7, dec: 5, att: 0.0005 });
  noise(b, 0, o.body, { a: 1.4, f0: o.f || 1800, f1: 180, mode: 'lp', q: 0.8, dec: 6, att: 0.001 });
  tone(b, 0, o.thump || 0.16, o.p0 || 170, o.p1 || 45, { a: o.sub || 1.0, dec: 5, curve: 0.5, att: 0.001 });
  noise(b, 0.01, o.len - 0.02, { a: 0.35 * (o.tail || 1), f0: 900, f1: 200, mode: 'lp', dec: 5, att: 0.02 });
  if (o.mech) { tone(b, 0.03, 0.03, 2400, 1800, { a: 0.12, type: 'sq', dec: 6 }); noise(b, 0.045, 0.03, { a: 0.3, f0: 3000, q: 3 }); }
  return norm(b, 0.95, o.drive || 2.5);
}
const click = (b, t, f = 2500, a = 0.5) => { noise(b, t, 0.025, { a, f0: f, q: 4, dec: 6, att: 0.0005 }); tone(b, t, 0.03, f * 0.5, f * 0.4, { a: a * 0.4, dec: 8, type: 'tri' }); };
const arp = (notes, gap, inst = marimba, a = 0.4, tail = 0.8, dur) => { const b = buf(notes.length * gap + tail); notes.forEach((m, i) => m != null && inst(b, i * gap, m, a, dur)); return b; };

// ---- the catalogue. Each entry renders mono PCM.
const S = {
  // guns
  pistol: () => gunshot({ len: 0.5, body: 0.22, f: 2600, p0: 190, p1: 55, thump: 0.14, mech: 1 }),
  smg: () => gunshot({ len: 0.28, body: 0.13, f: 3000, p0: 210, p1: 70, thump: 0.09, sub: 0.7, tail: 0.6, mech: 1 }),
  ak47: () => gunshot({ len: 0.6, body: 0.3, f: 2200, crack: 4200, p0: 160, p1: 42, thump: 0.2, sub: 1.3, tail: 1.2, drive: 3.5 }),
  mg45: () => gunshot({ len: 0.36, body: 0.2, f: 2400, crack: 4000, p0: 150, p1: 48, thump: 0.14, sub: 1.2, tail: 0.8, drive: 3.5, mech: 1 }),
  minigun: () => gunshot({ len: 0.16, body: 0.11, f: 2000, p0: 140, p1: 60, thump: 0.08, sub: 1.1, tail: 0.4, drive: 3 }),
  spinup: () => { const b = buf(0.6); tone(b, 0, 0.6, 80, 420, { a: 0.3, type: 'saw', att: 0.1, hold: 0.45, dec: 20 }); tone(b, 0, 0.6, 160, 840, { a: 0.15, type: 'sq', att: 0.1, hold: 0.45, dec: 20 }); for (let i = 0; i < 18; i++) click(b, 0.55 * Math.sqrt(i / 18), 1800, 0.3); return norm(b, 0.5); },
  empty: () => { const b = buf(0.08); click(b, 0, 3200, 0.8); click(b, 0.03, 2000, 0.4); return norm(b, 0.5); },
  magout: () => { const b = buf(0.25); click(b, 0, 2200, 0.7); noise(b, 0.03, 0.12, { a: 0.4, f0: 1500, f1: 3000, q: 2, att: 0.03 }); tone(b, 0.02, 0.08, 400, 300, { a: 0.3, type: 'tri' }); return norm(b, 0.55); },
  magin: () => { const b = buf(0.25); noise(b, 0, 0.06, { a: 0.4, f0: 1200, f1: 2500, q: 2, att: 0.03 }); tone(b, 0.06, 0.08, 220, 120, { a: 0.8, dec: 6 }); click(b, 0.06, 2600, 1); click(b, 0.09, 3400, 0.5); return norm(b, 0.65); },
  bolt: () => { const b = buf(0.3); noise(b, 0, 0.07, { a: 0.5, f0: 2000, f1: 3500, q: 3, att: 0.02 }); click(b, 0.07, 2400, 0.8); noise(b, 0.13, 0.04, { a: 0.5, f0: 3500, f1: 2000, q: 3 }); click(b, 0.17, 1800, 1.2); tone(b, 0.17, 0.1, 900, 880, { a: 0.2, type: 'fm', fm: 2.76, fmi: 2 }); return norm(b, 0.65); },
  swap: () => { const b = buf(0.25); noise(b, 0, 0.15, { a: 0.5, f0: 600, f1: 1800, q: 1, att: 0.05 }); click(b, 0.12, 2000, 0.6); return norm(b, 0.4); },
  shell: () => { const b = buf(0.3); for (let i = 0; i < 3; i++) { const t = i * 0.07 + R() * 0.02, f = 4200 + R() * 1500; tone(b, t, 0.08, f, f, { a: 0.4 / (i + 1), dec: 7 }); tone(b, t, 0.06, f * 1.48, f * 1.48, { a: 0.2 / (i + 1), dec: 8 }); } return norm(b, 0.25); },
  // fishing
  charge: () => { const b = buf(0.5); noise(b, 0, 0.4, { a: 0.3, f0: 300, f1: 900, q: 2, shape: u => u * u * (1 - u) * 6 }); for (let i = 0; i < 6; i++) tone(b, i * 0.06, 0.04, 140 + i * 15, 120 + i * 15, { a: 0.2, type: 'saw' }); return norm(b, 0.25); },
  charged: () => norm(arp([88, 93], 0.05, bell, 0.3, 0.4, 0.35), 0.3),
  cast: () => { const b = buf(0.7); noise(b, 0, 0.35, { a: 1, f0: 500, f1: 2800, q: 1.5, shape: u => Math.sin(u * Math.PI) ** 2 }); for (let i = 0; i < 40; i++) click(b, 0.1 + i * 0.013 + i * i * 0.0002, 4000, 0.12 * (1 - i / 40)); tone(b, 0.1, 0.55, 3000, 2200, { a: 0.03, dec: 3 }); return norm(b, 0.6); },
  plop: () => { const b = buf(0.5); tone(b, 0, 0.09, 250, 900, { a: 0.8, dec: 4, curve: 0.6 }); noise(b, 0, 0.25, { a: 0.4, f0: 2000, f1: 700, dec: 6 }); bubbles(b, 0.05, 0.25, 6, 500, 1400, 0.2); return norm(b, 0.6); },
  nibble: () => { const b = buf(0.25); tone(b, 0, 0.06, 400, 800, { a: 0.6, dec: 5 }); tone(b, 0.09, 0.05, 500, 900, { a: 0.35, dec: 5 }); return norm(b, 0.35); },
  bite: () => { const b = splashS(0.8), c = buf(0.9); c.set(b.subarray(0, Math.min(b.length, c.length))); bell(c, 0, 84, 0.5, 0.6); bell(c, 0.07, 91, 0.5, 0.7); return norm(c, 0.85); },
  hook: () => { const b = buf(0.5); tone(b, 0, 0.15, 200, 700, { a: 0.5, type: 'tri', dec: 4 }); noise(b, 0, 0.2, { a: 0.6, f0: 800, f1: 3000, q: 2 }); pluck(b, 0.02, 64, 0.6, 0.4, 0.9); return norm(b, 0.7); },
  perfect: () => { const b = arp([79, 84, 88, 91], 0.045, steel, 0.4, 0.7, 0.6); bell(b, 0.13, 96, 0.2, 0.6); return norm(b, 0.6); },
  reel: () => { const b = buf(0.05); click(b, 0, 3000 + R() * 500, 0.8); tone(b, 0, 0.02, 1200, 900, { a: 0.3, type: 'sq' }); return norm(b, 0.3); },
  strain: () => { const b = buf(0.5); for (let i = 0; i < 14; i++) tone(b, i * 0.033 + R() * 0.01, 0.03, 300 + R() * 80, 260, { a: 0.4, type: 'saw', dec: 5 }); tone(b, 0, 0.48, 620, 700, { a: 0.15, type: 'tri', att: 0.1, hold: 0.3, dec: 10, vib: 0.02, vr: 30 }); return norm(b, 0.35); },
  surge: () => { const b = splashS(1); const c = buf(1); c.set(b.subarray(0, Math.min(b.length, c.length)).map(v => v * 0.6)); for (let i = 0; i < 45; i++) click(c, i * 0.016, 3600, 0.35); return norm(c, 0.7); },
  warn: () => { const b = buf(0.4); tone(b, 0, 0.12, 520, 520, { a: 0.4, type: 'tri', dec: 3 }); tone(b, 0.15, 0.16, 660, 660, { a: 0.4, type: 'tri', dec: 3 }); return norm(b, 0.4); },
  snap: () => { const b = buf(0.7); white(b, 0, 0.05, 1, 5); tone(b, 0, 0.5, 900, 90, { a: 0.6, type: 'saw', dec: 5, curve: 0.5 }); pluck(b, 0, 76, 0.8, 0.2, 1); [67, 63, 60].forEach((m, i) => marimba(b, 0.2 + i * 0.1, m, 0.4, 0.3)); return norm(b, 0.7); },
  splashS: () => splashS(0.6), splash: () => splashS(1.2), splashBig: () => splashS(2.6),
  yank: () => { const b = buf(0.6); noise(b, 0, 0.45, { a: 1, f0: 400, f1: 2500, q: 1.2, shape: u => Math.sin(u * Math.PI) }); tone(b, 0, 0.4, 300, 1100, { a: 0.25, att: 0.05, dec: 3 }); return norm(b, 0.6); },
  thud: () => { const b = buf(0.35); tone(b, 0, 0.18, 130, 50, { a: 1, dec: 5 }); noise(b, 0, 0.12, { a: 0.8, f0: 1200, f1: 300, dec: 6 }); noise(b, 0.01, 0.08, { a: 0.5, f0: 2500, q: 2 }); return norm(b, 0.7); },
  flop: () => { const b = buf(0.15); noise(b, 0, 0.07, { a: 1, f0: 1400 + R() * 800, f1: 500, q: 1.5, dec: 6 }); tone(b, 0, 0.06, 220, 120, { a: 0.5 }); return norm(b, 0.4); },
  // reward
  coin: () => { const b = buf(0.4); bell(b, 0, 93, 0.4, 0.12); bell(b, 0.05, 98, 0.5, 0.33); return norm(b, 0.35); },
  catch1: () => norm(arp([72, 76, 79, 84], 0.07, marimba, 0.5, 0.6, 0.5), 0.6),
  catch2: () => { const b = arp([72, 76, 79, 84, 88], 0.07, steel, 0.4, 1, 0.8); [72, 76, 79].forEach(m => bell(b, 0.35, m + 12, 0.15, 0.9)); return norm(b, 0.65); },
  catch3: () => { const b = buf(2.4); [67, 72, 76, 79].forEach((m, i) => brass(b, i * 0.1, m, 0.25, 0.14)); [72, 76, 79, 84].forEach(m => brass(b, 0.42, m, 0.2, 1.3)); [84, 88, 91, 96, 100].forEach((m, i) => bell(b, 0.42 + i * 0.06, m, 0.12, 1)); crash(b, 0.42, 0.12); kick(b, 0.42, 0.6); return norm(echo(b, 0.19, 0.3, 0.3), 0.8); },
  junk: () => { const b = buf(0.8); brass(b, 0, 55, 0.3, 0.25); brass(b, 0.25, 54, 0.3, 0.5); return norm(b, 0.5); },
  squeak: () => { const b = buf(0.4); voice(b, 0, 0.13, 900, 1400, { F1: 1800, F2: 3000, rough: 0.05 }); voice(b, 0.17, 0.16, 1300, 800, { F1: 1800, F2: 3000, rough: 0.05 }); return norm(b, 0.5); },
  buy: () => { const b = buf(1); click(b, 0, 2000, 0.8); noise(b, 0.02, 0.1, { a: 0.4, f0: 3000, q: 1 }); bell(b, 0.08, 96, 0.5, 0.8); bell(b, 0.08, 100, 0.4, 0.8); bell(b, 0.16, 103, 0.3, 0.7); for (let i = 0; i < 6; i++) tone(b, 0.1 + R() * 0.2, 0.1, 5000 + R() * 2000, 6000, { a: 0.08 }); return norm(b, 0.6); },
  quest: () => { const b = buf(1.4); [[72, 0], [76, 0.1], [79, 0.2]].forEach(([m, t]) => brass(b, t, m, 0.25, 0.12)); [76, 79, 84].forEach(m => brass(b, 0.32, m, 0.2, 0.8)); bell(b, 0.32, 96, 0.2, 0.9); return norm(b, 0.65); },
  heal: () => { const b = buf(0.7); bubbles(b, 0, 0.25, 7, 300, 700, 0.5); [76, 81, 88].forEach((m, i) => tone(b, 0.15 + i * 0.07, 0.4, mtof(m), mtof(m), { a: 0.25, att: 0.02 })); return norm(b, 0.5); },
  // ui
  uiMove: () => { const b = buf(0.06); tone(b, 0, 0.05, 900, 1100, { a: 0.5, dec: 6 }); return norm(b, 0.18); },
  uiOk: () => norm(arp([79, 86], 0.05, marimba, 0.5, 0.25, 0.2), 0.4),
  uiBack: () => norm(arp([81, 74], 0.05, marimba, 0.5, 0.25, 0.2), 0.35),
  refuse: () => { const b = buf(0.25); tone(b, 0, 0.09, 150, 140, { a: 0.5, type: 'sq', dec: 2 }); tone(b, 0.11, 0.12, 140, 120, { a: 0.5, type: 'sq', dec: 3 }); return norm(b, 0.3); },
  // combat
  hit: () => { const b = buf(0.16); noise(b, 0, 0.08, { a: 1, f0: 1600, f1: 400, q: 1.2, dec: 6 }); tone(b, 0, 0.08, 260, 110, { a: 0.7, dec: 6 }); tone(b, 0.005, 0.05, 500, 1100, { a: 0.25 }); return norm(b, 0.55); },
  crit: () => { const b = buf(0.35); tone(b, 0, 0.3, 1760, 1760, { a: 0.5, dec: 6 }); tone(b, 0, 0.2, 2637, 2637, { a: 0.35, dec: 7 }); tone(b, 0, 0.1, 3520, 3500, { a: 0.2, dec: 8 }); white(b, 0, 0.02, 0.5); return norm(b, 0.45); },
  armor: () => { const b = buf(0.35); tone(b, 0, 0.3, 1250, 1230, { a: 0.5, type: 'fm', fm: 2.76, fmi: 3, dec: 7 }); tone(b, 0, 0.2, 3170, 3100, { a: 0.3, dec: 8 }); white(b, 0, 0.02, 0.6); return norm(b, 0.4); },
  kill: () => { const b = buf(0.7); tone(b, 0, 0.25, 180, 40, { a: 1, dec: 5 }); noise(b, 0, 0.3, { a: 1, f0: 2500, f1: 200, q: 0.8, dec: 5 }); tone(b, 0.02, 0.12, 300, 1400, { a: 0.5, dec: 3 }); bubbles(b, 0.05, 0.3, 10, 400, 1500, 0.25); bell(b, 0.06, 91, 0.25, 0.5); return norm(b, 0.8, 1.5); },
  hurt: () => { const b = buf(0.4); tone(b, 0, 0.25, 140, 45, { a: 1, dec: 5 }); noise(b, 0, 0.15, { a: 0.8, f0: 900, f1: 200, mode: 'lp' }); voice(b, 0.02, 0.2, 190, 130, { a: 0.35, F1: 650, F2: 1100 }); return norm(b, 0.8, 2); },
  down: () => { const b = buf(1.8); tone(b, 0, 0.5, 160, 35, { a: 1, dec: 4 }); [67, 66, 65].forEach((m, i) => brass(b, 0.3 + i * 0.28, m - 12, 0.3, 0.26)); voice(b, 1.14, 0.6, mtof(52), mtof(51), { a: 0.12, F1: 500, F2: 900, wob: 0.03, rough: 0.05 }); return norm(b, 0.75); },
  dash: () => { const b = buf(0.35); noise(b, 0, 0.32, { a: 1, f0: 400, f1: 2200, q: 1.2, shape: u => Math.sin(u * Math.PI) ** 1.5 }); return norm(b, 0.45); },
  dodge: () => { const b = buf(0.9); tone(b, 0, 0.7, 1200, 150, { a: 0.4, dec: 3, curve: 0.5 }); noise(b, 0, 0.6, { a: 0.5, f0: 3000, f1: 300, q: 2 }); bell(b, 0, 96, 0.3, 0.8); return norm(b, 0.55); },
  jump: () => { const b = buf(0.15); noise(b, 0, 0.12, { a: 1, f0: 500, f1: 1200, att: 0.03 }); return norm(b, 0.2); },
  stepSand: () => { const b = buf(0.14); noise(b, 0, 0.12, { a: 1, f0: 900 + R() * 500, f1: 500, q: 0.8, att: 0.015, dec: 5 }); white(b, 0.01, 0.08, 0.15, 5); return norm(b, 0.22); },
  stepWood: () => { const b = buf(0.14); tone(b, 0, 0.1, 150 + R() * 40, 100, { a: 1, dec: 7 }); noise(b, 0, 0.05, { a: 0.6, f0: 700, q: 3 }); return norm(b, 0.3); },
  stepGrass: () => { const b = buf(0.14); noise(b, 0, 0.12, { a: 1, f0: 2500 + R() * 800, q: 0.8, att: 0.02, dec: 5 }); return norm(b, 0.14); },
  stepWater: () => { const b = buf(0.3); noise(b, 0, 0.25, { a: 1, f0: 1500, f1: 600, att: 0.02 }); bubbles(b, 0, 0.15, 4, 400, 1000, 0.3); return norm(b, 0.28); },
  glass: () => { const b = buf(0.6); white(b, 0, 0.2, 0.8, 6); for (let i = 0; i < 14; i++) { const f = 2500 + R() * 4500; tone(b, R() * 0.25, 0.15, f, f, { a: 0.25, dec: 7 }); } return norm(b, 0.5); },
  boom: () => { const b = buf(1.8); white(b, 0, 0.1, 1, 4); noise(b, 0, 1.6, { a: 1.5, f0: 2500, f1: 60, mode: 'lp', dec: 4 }); tone(b, 0, 0.9, 110, 28, { a: 1.3, dec: 4, curve: 0.5 }); bubbles(b, 0.1, 0.5, 14, 200, 900, 0.2); return norm(b, 0.95, 3); },
  zap: () => { const b = buf(0.7); for (let i = 0; i < 16; i++) tone(b, i * 0.035, 0.05, 100 + R() * 1800, 60 + R() * 300, { a: 0.4, type: 'saw', dec: 2 }); tone(b, 0, 0.6, 60, 58, { a: 0.5, type: 'sq', dec: 3 }); white(b, 0, 0.5, 0.5, 4); return norm(b, 0.65, 2); },
  slam: () => { const b = buf(1.1); tone(b, 0, 0.7, 90, 28, { a: 1.4, dec: 4, curve: 0.5 }); noise(b, 0, 1, { a: 1.2, f0: 1200, f1: 80, mode: 'lp', dec: 4 }); white(b, 0, 0.05, 0.5); return norm(b, 0.9, 2.5); },
  spit: () => { const b = buf(0.25); noise(b, 0, 0.12, { a: 1, f0: 1000, f1: 2500, q: 2 }); tone(b, 0, 0.15, 700, 200, { a: 0.6, dec: 4 }); return norm(b, 0.45); },
  splat: () => { const b = buf(0.2); noise(b, 0, 0.15, { a: 1, f0: 1800, f1: 300, q: 1.5 }); return norm(b, 0.35); },
  whoosh: () => { const b = buf(0.3); noise(b, 0, 0.28, { a: 1, f0: 300, f1: 1400, q: 1.5, shape: u => Math.sin(u * Math.PI) ** 2 }); return norm(b, 0.5); },
  bonk: () => { const b = buf(0.6); tone(b, 0, 0.15, 400, 180, { a: 1, dec: 6 }); tone(b, 0, 0.1, 820, 700, { a: 0.4 }); for (let i = 0; i < 4; i++) tone(b, 0.18 + i * 0.09, 0.07, 2200, 2800, { a: 0.15 }); return norm(b, 0.6); },
  // telegraphs, one voice per attack shape
  wMelee: () => { const b = buf(0.4); voice(b, 0, 0.35, 160, 260, { F1: 500, F2: 1300, rough: 0.4 }); return norm(b, 0.5); },
  wCharge: () => { const b = buf(0.8); voice(b, 0, 0.75, 90, 240, { F1: 450, F2: 1000, rough: 0.6, att: 0.2 }); noise(b, 0, 0.7, { a: 0.3, f0: 300, f1: 2000, q: 2, shape: u => u }); return norm(b, 0.55); },
  wRing: () => { const b = buf(0.9); tone(b, 0, 0.85, 200, 1200, { a: 0.4, type: 'tri', att: 0.3, hold: 0.7, dec: 20, vib: 0.05, vr: 18 }); for (let i = 0; i < 8; i++) tone(b, 0.9 * (1 - Math.pow(0.8, i + 1)) * 1.15, 0.04, 1500, 1500, { a: 0.2, type: 'sq' }); return norm(b, 0.45); },
  wSpit: () => { const b = buf(0.6); bubbles(b, 0, 0.5, 16, 150, 500, 0.5); voice(b, 0, 0.5, 120, 200, { a: 0.2, F1: 400, F2: 800, wob: 0.2 }); return norm(b, 0.45); },
  wLeap: () => { const b = buf(0.6); tone(b, 0, 0.5, 150, 600, { a: 0.5, type: 'tri', att: 0.1, hold: 0.35, dec: 10, vib: 0.08, vr: 14 }); return norm(b, 0.4); },
  // creatures
  twitch: () => { const b = buf(0.8); for (let i = 0; i < 6; i++) { noise(b, i * 0.12, 0.05, { a: 0.8, f0: 900 + i * 200, q: 3 }); tone(b, i * 0.12, 0.05, 200 + i * 60, 150 + i * 50, { a: 0.5, type: 'sq' }); } tone(b, 0, 0.78, 70, 140, { a: 0.5, type: 'saw', att: 0.4, hold: 0.7, dec: 30 }); return norm(b, 0.55); },
  rise: () => { const b = buf(1.1); tone(b, 0, 0.12, 200, 900, { a: 0.6, dec: 3 }); voice(b, 0.1, 0.6, 220, 150, { a: 0.5, F1: 700, F2: 1500, rough: 0.5, wob: 0.06, shape: u => (u < 0.3 ? -u * 2 : (u - 0.3) * 2 - 0.6) }); [48, 51, 54].forEach(m => brass(b, 0.05, m, 0.25, 0.7, { bright: 1.4 })); kick(b, 0.05, 0.8); crash(b, 0.05, 0.1, 0.8); return norm(b, 0.8, 1.5); },
  grunt: () => { const b = buf(0.3); voice(b, 0, 0.22, 200 + R() * 80, 140, { F1: 600 + R() * 300, F2: 1400, rough: 0.4, wob: 0.05 }); return norm(b, 0.4); },
  yelp: () => { const b = buf(0.5); voice(b, 0, 0.42, 500 + R() * 150, 130, { F1: 900, F2: 2200, rough: 0.2, wob: 0.08 }); return norm(b, 0.45); },
  roar: () => { const b = buf(2.4); voice(b, 0, 2.1, 75, 48, { a: 0.8, F1: 420, F2: 950, rough: 0.9, wob: 0.05, att: 0.25, shape: u => (u < 0.25 ? -u * 2 : (u - 0.25) * 1.6 - 0.5) }); voice(b, 0.05, 1.9, 113, 70, { a: 0.4, F1: 600, F2: 1300, rough: 0.8, att: 0.3 }); noise(b, 0, 2, { a: 0.5, f0: 700, f1: 200, mode: 'lp', shape: u => Math.sin(u * Math.PI) }); tone(b, 0, 1.8, 55, 35, { a: 0.5, att: 0.2, dec: 2 }); return norm(echo(b, 0.23, 0.4, 0.4), 0.95, 2.5); },
  frenzy: () => { const b = buf(1.4); noise(b, 0, 0.5, { a: 0.6, f0: 300, f1: 4000, q: 1.5, shape: u => u * u }); [60, 64, 67, 72, 76, 79].forEach((m, i) => brass(b, i * 0.06, m, 0.2, 0.2)); [72, 79, 84, 88].forEach(m => brass(b, 0.4, m, 0.2, 0.9, { bright: 1.5 })); kick(b, 0.4, 1); crash(b, 0.4, 0.2, 1); return norm(b, 0.8, 1.5); },
  ready: () => norm(arp([84, 88, 91, 96], 0.05, bell, 0.3, 0.6, 0.5), 0.45),
  horn: () => { const b = buf(2.6); for (const [t, d] of [[0, 0.9], [1.1, 1.3]]) { brass(b, t, 41, 0.4, d, { att: 0.12, rel: 0.3, sus: true }); brass(b, t, 48, 0.3, d, { att: 0.12, rel: 0.3, sus: true }); brass(b, t, 53, 0.15, d, { att: 0.15, rel: 0.3, sus: true }); } return norm(echo(b, 0.31, 0.4, 0.4), 0.8); },
  thunder: () => { const b = buf(3.5); white(b, 0, 0.4, 0.5, 5); for (let i = 0; i < 6; i++) noise(b, i * 0.35 + R() * 0.2, 1.8, { a: 1 - i * 0.12, f0: 500 - i * 50, f1: 60, mode: 'lp', att: 0.05 + i * 0.05, dec: 3 }); return norm(b, 0.8, 2); },
  // shopkeeper babble and wildlife
  talk: () => { const b = buf(0.11), f = 210 + R() * 90; voice(b, 0, 0.1, f, f * (0.85 + R() * 0.4), { F1: 400 + R() * 500, F2: 1100 + R() * 1200, rough: 0.08, att: 0.01 }); return norm(b, 0.3); },
  gull: () => { const b = buf(1.3); const n = 2 + Math.floor(R() * 3); for (let i = 0; i < n; i++) voice(b, i * 0.27, 0.24, 1100, 800, { F1: 1800, F2: 3200, rough: 0.15, shape: u => (u < 0.2 ? -1 + u * 5 : (u - 0.2) * 1.2), a: 0.4 }); return norm(echo(b, 0.13, 0.3, 0.3), 0.3); },
};
export const SFX = Object.keys(S);
export const VARIANTS = { pistol: 3, smg: 3, ak47: 3, mg45: 3, minigun: 3, hit: 3, reel: 3, stepSand: 3, stepWood: 3, stepGrass: 3, stepWater: 2, flop: 3, grunt: 3, yelp: 3, talk: 6, gull: 3, shell: 3, splashS: 2 };
export function renderSfx(name, v = 0) {
  let h = 7; for (const c of name) h = (h * 31 + c.charCodeAt(0)) | 0;
  R = rng(h + v * 101);
  return S[name]();
}

// Seamless ambience loop: surf breathing in and out.
export function renderSurf(sec = 12) {
  R = rng(555); const n = sec * SR, out = [new Float32Array(n), new Float32Array(n)];
  for (let c = 0; c < 2; c++) {
    const b = out[c]; let lp = 0, lp2 = 0, br = 0;
    const ext = new Float32Array(n + SR);
    for (let i = 0; i < ext.length; i++) {
      const t = i / SR, w = 0.5 + 0.5 * Math.sin((t / sec) * TAU * 2 + c * 0.8), w2 = 0.5 + 0.5 * Math.sin((t / sec) * TAU * 3 + 1 + c);
      const x = nz(); br = (br + x * 0.02) * 0.998; const k = 0.02 + 0.1 * w * w; lp += (x - lp) * k; lp2 += (lp - lp2) * 0.3;
      ext[i] = (lp2 * (0.25 + w * w * 1.1) * 1.6 + br * (1.5 + w2));
    }
    for (let i = 0; i < n; i++) { const f = i < SR ? i / SR : 1; b[i] = (ext[i] * f + (i < SR ? ext[n + i] * (1 - f) : 0)) * 0.5; }
  }
  return out;
}

// ---------------------------------------------------------------- music
// Three stems of equal length share one tempo so they can crossfade on the bar.
export const BPM = 112, BARS = 16;
const CH = { C: [48, 60, 64, 67], Am: [45, 60, 64, 69], F: [41, 60, 65, 69], G: [43, 59, 62, 67], Dm: [50, 62, 65, 69], E: [40, 59, 64, 68], Em: [40, 59, 64, 67] };
const PROG = ['C', 'Am', 'F', 'G', 'C', 'Am', 'Dm', 'G', 'F', 'G', 'Em', 'Am', 'Dm', 'G', 'C', 'G'];
// melody in eighths: [bar, eighth, midi, len]
const MEL = [
  [0, 0, 76, 2], [0, 2, 79, 1], [0, 3, 76, 2], [0, 5, 72, 1], [0, 6, 74, 2], [1, 0, 76, 3], [1, 3, 72, 2], [1, 6, 69, 2],
  [2, 0, 72, 2], [2, 2, 77, 1], [2, 3, 76, 2], [2, 5, 72, 1], [2, 6, 69, 2], [3, 0, 71, 2], [3, 2, 74, 2], [3, 4, 79, 3],
  [4, 0, 76, 2], [4, 2, 79, 1], [4, 3, 84, 2], [4, 5, 83, 1], [4, 6, 79, 2], [5, 0, 81, 3], [5, 3, 76, 2], [5, 6, 72, 2],
  [6, 0, 74, 2], [6, 2, 77, 1], [6, 3, 81, 2], [6, 5, 79, 1], [6, 6, 77, 2], [7, 0, 74, 3], [7, 3, 71, 1], [7, 4, 67, 2],
  [8, 0, 81, 3], [8, 3, 79, 1], [8, 4, 77, 2], [8, 6, 72, 2], [9, 0, 74, 3], [9, 3, 79, 3], [9, 6, 83, 2],
  [10, 0, 83, 2], [10, 2, 79, 2], [10, 4, 76, 3], [11, 0, 76, 1], [11, 1, 79, 1], [11, 2, 81, 4], [11, 6, 84, 2],
  [12, 0, 86, 3], [12, 3, 84, 1], [12, 4, 81, 2], [12, 6, 77, 2], [13, 0, 79, 3], [13, 3, 77, 1], [13, 4, 74, 2], [13, 6, 71, 2],
  [14, 0, 72, 2], [14, 2, 76, 2], [14, 4, 79, 2], [14, 6, 76, 2], [15, 0, 74, 4],
];
export const MELODY = MEL, CHORDS = CH, PROGRESSION = PROG;

function stereo(sec) { return [buf(sec), buf(sec)]; }
function mixIn(dst, src, pan = 0, g = 1) { const l = g * Math.cos((pan + 1) * Math.PI / 4) * 1.414, r = g * Math.sin((pan + 1) * Math.PI / 4) * 1.414; for (let i = 0; i < src.length; i++) { dst[0][i] += src[i] * l; dst[1][i] += src[i] * r; } }
// fold the tail over the head so the loop is seamless
function loopify(st, n, peak) {
  const out = st.map(c => { const o = c.slice(0, n); for (let i = n; i < c.length; i++) o[(i - n) % n] += c[i]; return o; });
  let m = 1e-6; for (const c of out) for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(c[i]));
  for (const c of out) for (let i = 0; i < n; i++) c[i] = Math.tanh((c[i] / m) * 1.3) / Math.tanh(1.3) * peak;
  return out;
}
export function reverb(b, mix = 0.2, size = 1) {
  const out = new Float32Array(b.length);
  for (const d0 of [1116, 1188, 1277, 1356, 1422, 1491]) { const d = Math.floor(d0 * 0.72 * size), line = new Float32Array(d); let j = 0, lp = 0; for (let i = 0; i < b.length; i++) { const y = line[j]; lp += (y - lp) * 0.3; line[j] = b[i] + lp * 0.8; out[i] += y * 0.16; j = (j + 1) % d; } }
  for (const d0 of [556, 441, 225]) { const d = Math.floor(d0 * 0.72), line = new Float32Array(d); let j = 0; for (let i = 0; i < b.length; i++) { const y = line[j], x = out[i]; line[j] = x + y * 0.5; out[i] = y - x * 0.5; j = (j + 1) % d; } }
  for (let i = 0; i < b.length; i++) b[i] += out[i] * mix;
  return b;
}

export function renderStem(kind) {
  R = rng(kind.length * 99);
  const beat = 60 / BPM, bar = beat * 4, e8 = beat / 2, len = bar * BARS, n = Math.round(len * SR), tot = len + 3;
  const st = stereo(tot), A = buf(tot), B = buf(tot), C = buf(tot), D = buf(tot);
  const sw = k => (k % 2 ? 0.018 : 0); // a little lilt
  if (kind === 'calm') {
    for (let i = 0; i < BARS; i++) {
      const ch = CH[PROG[i]], t = i * bar, root = ch[0] < 43 ? ch[0] + 12 : ch[0];
      // calypso bass
      bass(A, t, root, 0.5, beat * 1.3); bass(A, t + e8 * 3, root, 0.35, beat * 0.45); bass(A, t + e8 * 4, root + 7, 0.42, beat * 0.9); bass(A, t + e8 * 7, root + (i % 2 ? 5 : 4) - (PROG[i].includes('m') && i % 2 === 0 ? 1 : 0), 0.3, beat * 0.4);
      // off-beat ukulele skank
      for (const k of [1, 3, 4, 6, 7]) if (k !== 4 || i % 2) for (let s = 0; s < 3; s++) pluck(B, t + k * e8 + sw(k) + s * 0.012, ch[1 + ((s + k) % 3)], k % 2 ? 0.22 : 0.14, 0.3, 0.6);
      // marimba ostinato in the second half
      if (i >= 4) for (let k = 0; k < 8; k++) if ([0, 3, 6].includes(k) || (i >= 8 && k === 4)) marimba(B, t + k * e8, ch[1 + (k % 3)] + 12, 0.1, 0.3);
      for (let k = 0; k < 8; k++) shaker(D, t + k * e8 + sw(k), k % 2 ? 0.07 : 0.04);
      kick(D, t, 0.4); kick(D, t + e8 * 3, 0.22); kick(D, t + beat * 2, 0.32);
      conga(D, t + e8 * 3, 220, 0.16); conga(D, t + e8 * 5, 300, 0.12); conga(D, t + e8 * 6, 220, 0.16); conga(D, t + e8 * 7 + e8 / 2, 300, 0.1);
      if (i % 4 === 3) for (let k = 0; k < 4; k++) conga(D, t + beat * 3 + (k * beat) / 4, 320 - k * 40, 0.14);
      if (i >= 8) for (let s = 1; s < 4; s++) pad(C, t, ch[s], 0.035, bar);
    }
    for (const [b, k, m, l] of MEL) { steel(C, b * bar + k * e8 + sw(k), m, 0.2, Math.max(0.4, l * e8 * 1.6)); if (b >= 8) marimba(C, b * bar + k * e8 + sw(k), m - 12, 0.12, 0.4); }
    echo(C, beat * 0.75, 0.3, 0.25); reverb(C, 0.5); reverb(B, 0.3);
    mixIn(st, A, 0, 0.9); mixIn(st, B, -0.45, 1); mixIn(st, C, 0.3, 1); mixIn(st, D, 0.1, 0.9);
    return loopify(st, n, 0.7);
  }
  if (kind === 'fight') {
    // same changes, played like a bar brawl: surf guitar, galloping bass, brass stabs
    for (let i = 0; i < BARS; i++) {
      const ch = CH[PROG[i]], t = i * bar, root = ch[0] < 43 ? ch[0] + 12 : ch[0];
      for (let k = 0; k < 8; k++) bass(A, t + k * e8, root + (k === 3 || k === 7 ? 12 : 0) - 12 + (root < 46 ? 12 : 0), 0.4, e8 * 0.9, 0.6);
      for (let k = 0; k < 16; k++) { const m = ch[1 + [0, 1, 2, 1][k % 4]] + (k >= 8 && i % 2 ? 12 : 0); pluck(B, t + (k * e8) / 2, m, 0.2, 0.16, 1); }
      for (const k of i % 2 ? [0, 3, 6] : [0, 3]) for (let s = 1; s < 4; s++) brass(C, t + k * e8, ch[s], 0.11, e8 * 1.3, { bright: 1.5, att: 0.01 });
      for (let k = 0; k < 4; k++) kick(D, t + k * beat, 0.75);
      kick(D, t + e8 * 7, 0.4); snare(D, t + beat, 0.5); snare(D, t + beat * 3, 0.5);
      for (let k = 0; k < 8; k++) hat(D, t + k * e8, k % 2 ? 0.16 : 0.08, k % 2 ? 0.09 : 0.03);
      if (i % 4 === 3) for (let k = 0; k < 6; k++) tom(D, t + beat * 2.5 + (k * beat) / 4, 180 - k * 20, 0.45);
      if (i % 4 === 0) crash(D, t, 0.14, 1.2);
    }
    for (const [b, k, m, l] of MEL) if (b >= 4) { for (let r = 0; r < l * 2; r++) pluck(C, b * bar + k * e8 + (r * e8) / 2, m, 0.16, 0.2, 1); if (b >= 8) brass(C, b * bar + k * e8, m - 12, 0.1, l * e8 * 0.95, { bright: 1.3 }); }
    for (let i = 0; i < B.length; i++) B[i] = Math.tanh(B[i] * 3) * 0.4;
    reverb(B, 0.5); reverb(C, 0.3);
    mixIn(st, A, 0, 0.9); mixIn(st, B, -0.5, 0.8); mixIn(st, C, 0.4, 1); mixIn(st, D, 0, 1);
    return loopify(st, n, 0.8);
  }
  // boss: A minor dread with taiko and low brass
  const BP = ['Am', 'Am', 'F', 'E', 'Am', 'Am', 'Dm', 'E', 'F', 'G', 'Am', 'Am', 'F', 'Dm', 'E', 'E'];
  for (let i = 0; i < BARS; i++) {
    const ch = CH[BP[i]], t = i * bar, r = ch[0] > 47 ? ch[0] - 12 : ch[0];
    for (let k = 0; k < 8; k++) bass(A, t + k * e8, r + (k % 4 === 3 ? 1 : 0) * (BP[i] === 'E' ? 1 : 12), 0.45, e8 * 0.85, 1);
    for (let k = 0; k < 16; k++) pluck(B, t + (k * e8) / 2, ch[1 + [0, 2, 1, 2][k % 4]] + 12, 0.13, 0.14, 0.8);
    brass(C, t, r + 12, 0.2, bar * 0.95, { att: 0.08, rel: 0.3, sus: true }); brass(C, t, r + 19, 0.13, bar * 0.95, { att: 0.1, rel: 0.3, sus: true });
    for (let s = 1; s < 4; s++) pad(C, t, ch[s] + 12, 0.05, bar);
    if (i % 2 === 0) [0, 3, 6].forEach(k => brass(C, t + k * e8, ch[3] + 12, 0.1, e8 * 1.5, { bright: 1.6 }));
    else brass(C, t + e8 * 2, ch[2] + 12, 0.1, e8 * 5, { bright: 1.2, sus: true, rel: 0.2 });
    [0, 1.5, 2, 3.5].forEach(k => { tom(D, t + k * beat, 62, 0.9); kick(D, t + k * beat, 0.5); });
    snare(D, t + beat, 0.45); snare(D, t + beat * 3, 0.55); tom(D, t + beat * 2.75, 95, 0.4);
    for (let k = 0; k < 16; k++) hat(D, t + (k * e8) / 2, k % 4 === 2 ? 0.12 : 0.05);
    if (i % 4 === 3) for (let k = 0; k < 8; k++) tom(D, t + beat * 2 + (k * beat) / 4, 140 - k * 10, 0.5);
    if (i % 4 === 0) crash(D, t, 0.18, 1.8);
  }
  reverb(B, 0.5, 1.3); reverb(C, 0.6, 1.4); reverb(D, 0.35, 1.3);
  mixIn(st, A, 0, 0.9); mixIn(st, B, 0.5, 0.8); mixIn(st, C, -0.3, 1); mixIn(st, D, 0, 1);
  return loopify(st, n, 0.85);
}
export { tone, noise, white, norm, echo, mtof, buf, mixIn, voice, bubbles };
export const seed = s => { R = rng(s); };
