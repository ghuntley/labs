// Every sound and note is computed here as raw PCM. No DOM, no Web Audio.
import { rng } from '../core/util.js';

export const SR = 32000;
const TAU = Math.PI * 2;
const buf = s => new Float32Array(Math.ceil(s * SR));
let R = rng(1234);
const nz = () => R() * 2 - 1;

// state-variable filter, returns a per-sample function
function svf() {
  let lp = 0, bp = 0;
  return (x, f, q = 1, mode = 0) => {
    const F = Math.min(q < 1 ? 0.7 : 0.95, 2 * Math.sin(Math.PI * Math.min(f, SR / 6.5) / SR));
    lp += F * bp; const hp = x - lp - bp / q; bp += F * hp;
    return mode === 0 ? lp : mode === 1 ? bp : hp;
  };
}
function norm(b, peak = 0.9, looped = false) {
  let m = 1e-6; for (let i = 0; i < b.length; i++) { const a = Math.abs(b[i]); if (a > m) m = a; }
  const k = peak / m, fade = looped ? 0 : Math.min(200, b.length >> 2);
  for (let i = 0; i < b.length; i++) b[i] *= k;
  for (let i = 0; i < fade; i++) b[b.length - 1 - i] *= i / fade;
  return b;
}
// layers -------------------------------------------------------------
function noise(b, { at = 0, dur, f0 = 1000, f1 = f0, q = 1, mode = 1, amp = 1, att = 0.002, curve = 2, hold = 0 }) {
  const F = svf(), o = (at * SR) | 0, n = Math.min(b.length - o, (dur * SR) | 0);
  for (let i = 0; i < n; i++) {
    const t = i / SR, u = i / n, e = t < att ? t / att : t < att + hold ? 1 : Math.pow(Math.max(0, 1 - (t - att - hold) / (dur - att - hold)), curve);
    b[o + i] += F(nz(), f0 * Math.pow(f1 / f0, u), q, mode) * e * amp;
  }
  return b;
}
function tone(b, { at = 0, dur, f0, f1 = f0, amp = 1, att = 0.002, curve = 2, type = 0, sweep = 1, vib = 0, vibHz = 6 }) {
  const o = (at * SR) | 0, n = Math.min(b.length - o, (dur * SR) | 0); let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, u = i / n, f = f0 * Math.pow(f1 / f0, Math.min(1, u / sweep)) * (1 + vib * Math.sin(t * vibHz * TAU));
    ph += f / SR; const p = ph % 1;
    const s = type === 0 ? Math.sin(p * TAU) : type === 1 ? p * 2 - 1 : type === 2 ? 1 - 4 * Math.abs(p - 0.5) : p < 0.5 ? 0.7 : -0.7;
    b[o + i] += s * amp * (t < att ? t / att : Math.pow(1 - u, curve));
  }
  return b;
}
// inharmonic struck metal
function metal(b, f, dur, amp = 1, at = 0, parts = [1, 2.76, 5.4, 8.93, 1.51]) {
  parts.forEach((p, i) => { if (f * p < SR / 2.2) tone(b, { at, dur: dur / (1 + i * 0.45), f0: f * p * (1 + nz() * 0.004), amp: amp / (1 + i * 0.6), curve: 3, att: 0.001 }); });
  return b;
}
function pluck(b, f, { at = 0, dur = 1, amp = 1, bright = 0.5, damp = 0.996 } = {}) {
  const N = Math.max(2, Math.round(SR / f)), d = new Float32Array(N); let last = 0;
  for (let i = 0; i < N; i++) { last += (nz() - last) * bright; d[i] = last; }
  const o = (at * SR) | 0, n = Math.min(b.length - o, (dur * SR) | 0);
  for (let i = 0, k = 0; i < n; i++) { const nx = (k + 1) % N, v = d[k]; d[k] = (v + d[nx]) * 0.5 * damp; k = nx; b[o + i] += v * amp * (i > n - 300 ? (n - i) / 300 : 1); }
  return b;
}
function drive(b, k = 2) { for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * k); return b; }
function lowpass(b, f) { const F = svf(); for (let i = 0; i < b.length; i++) b[i] = F(b[i], f, 0.8, 0); return b; }
// brass-like voice: detuned saws through an opening filter
function brass(b, f, { at = 0, dur = 1, amp = 1, att = 0.06, rel = 0.2, bright = 5, vib = 0.004, bend = 1 }) {
  const o = (at * SR) | 0, n = Math.min(b.length - o, ((dur + rel) * SR) | 0), F = svf(); const ph = [R(), R(), R()], det = [1, 1.006, 0.995];
  for (let i = 0; i < n; i++) {
    const t = i / SR, e = Math.min(1, t / att) * (t > dur ? Math.max(0, 1 - (t - dur) / rel) : 1);
    const ff = f * (bend + (1 - bend) * Math.min(1, t / 0.08)) * (1 + vib * Math.sin(t * 33) * Math.min(1, t * 3));
    let s = 0; for (let k = 0; k < 3; k++) { ph[k] = (ph[k] + ff * det[k] / SR) % 1; s += ph[k] * 2 - 1; }
    b[o + i] += F(s * 0.4, Math.min(4500, f * (1.2 + bright * e * (0.7 + 0.3 * Math.exp(-t * 4)))), 1.1, 0) * e * amp;
  }
  return b;
}
// shouted vowel through formants, for battle cries and grunts
function voice(b, f0, f1, { at = 0, dur = 0.4, amp = 1, fm = [700, 1150, 2600], rough = 0.3, att = 0.03 }) {
  const o = (at * SR) | 0, n = Math.min(b.length - o, (dur * SR) | 0), A = svf(), B = svf(), C = svf(); let ph = 0, jit = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, u = i / n; jit += (nz() - jit) * 0.01;
    ph = (ph + (f0 + (f1 - f0) * u) * (1 + jit * rough) / SR) % 1;
    const s = (ph < 0.4 ? Math.sin(ph / 0.4 * Math.PI) : 0) * 2 - 0.5 + nz() * rough;
    const e = Math.min(1, t / att) * Math.pow(1 - u, 1.2);
    b[o + i] += (A(s, fm[0], 5, 1) + B(s, fm[1], 6, 1) * 0.7 + C(s, fm[2], 6, 1) * 0.25) * e * amp;
  }
  return b;
}
function crackle(b, { at = 0, dur, n = 30, amp = 0.5, f = 2500 }) { for (let i = 0; i < n; i++) { const t = at + Math.pow(R(), 1.5) * dur; noise(b, { at: t, dur: 0.01 + R() * 0.03, f0: f * (0.5 + R()), q: 2, amp: amp * (0.3 + R()) * (1 - (t - at) / dur * 0.7) }); } return b; }
function verb(b, mix = 0.25, size = 1) {
  const out = new Float32Array(b.length), ds = [1117, 1427, 1699, 1993].map(d => Math.round(d * size * 0.7));
  for (const d of ds) { const line = new Float32Array(d); let k = 0, lp = 0; for (let i = 0; i < b.length; i++) { const v = line[k]; lp += (v - lp) * 0.35; line[k] = b[i] + lp * 0.78; out[i] += v * 0.25; k = (k + 1) % d; } }
  for (let i = 0; i < b.length; i++) b[i] += out[i] * mix;
  return b;
}
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

const S = (seed, fn, peak = 0.9, looped = false) => () => { R = rng(seed); return norm(fn(), peak, looped); };
const swing = (seed, f, dur) => S(seed, () => { const b = buf(dur); noise(b, { dur, f0: f * 0.5, f1: f * 1.6, q: 1.6, att: dur * 0.4, curve: 2 }); noise(b, { dur: dur * 0.8, at: dur * 0.1, f0: f * 2, f1: f, q: 3, att: dur * 0.3, amp: 0.3 }); return b; }, 0.6);
const thud = (seed, f = 110) => S(seed, () => { const b = buf(0.3); tone(b, { dur: 0.22, f0: f * 1.8, f1: f * 0.5, sweep: 0.4, curve: 2.5 }); noise(b, { dur: 0.12, f0: 1800, f1: 400, mode: 0, amp: 0.9 }); noise(b, { dur: 0.05, f0: 3000, q: 1, amp: 0.5 }); return drive(b, 1.8); });
const clang = seed => S(seed, () => { const b = buf(0.7), f = 520 + (seed % 5) * 47; metal(b, f, 0.65, 0.6); metal(b, f * 1.34, 0.4, 0.4); noise(b, { dur: 0.06, f0: 4000, mode: 2, amp: 0.8 }); tone(b, { dur: 0.1, f0: 200, f1: 90, amp: 0.6 }); return b; }, 0.7);
const step = (seed, f, amp) => S(seed, () => { const b = buf(0.14); noise(b, { dur: 0.12, f0: f, f1: f * 0.5, mode: 0, att: 0.008 }); noise(b, { dur: 0.06, at: 0.02, f0: 2200, q: 0.8, amp: 0.15 }); tone(b, { dur: 0.07, f0: 90, f1: 55, amp: 0.5 }); return b; }, amp);
const boom = (seed, dur, f) => S(seed, () => {
  const b = buf(dur);
  tone(b, { dur: dur * 0.6, f0: f * 2.2, f1: f * 0.45, sweep: 0.5, curve: 2, amp: 1.4 });
  noise(b, { dur, f0: 2600, f1: 90, mode: 0, q: 0.8, curve: 3, amp: 1.6 });
  noise(b, { dur: 0.15, f0: 3500, f1: 800, mode: 1, q: 0.7, amp: 1.2 });
  noise(b, { at: 0.05, dur: dur * 0.9, f0: 300, f1: 60, mode: 0, att: 0.1, curve: 2, amp: 1.5 });
  crackle(b, { at: 0.1, dur: dur * 0.7, n: 40, amp: 0.35, f: 1800 });
  return verb(drive(b, 2.2), 0.3, 1.6);
}, 0.95);
const crunch = (seed, f, dur, n) => S(seed, () => {
  const b = buf(dur);
  for (let i = 0; i < n; i++) { const t = Math.pow(R(), 1.8) * dur * 0.7, a = 1 - t / dur; noise(b, { at: t, dur: 0.04 + R() * 0.12, f0: f * (0.5 + R() * 1.5), f1: f * 0.4, q: 1.5, amp: a * (0.4 + R()) }); if (i % 3 === 0) tone(b, { at: t, dur: 0.12, f0: f * 0.3 * (0.7 + R() * 0.6), f1: f * 0.15, amp: a * 0.8 }); }
  noise(b, { dur: dur * 0.9, f0: 500, f1: 80, mode: 0, att: 0.02, amp: 0.9 });
  return drive(b, 1.5);
}, 0.85);
const horn = (seed, notes, dur = 1.6) => S(seed, () => { const b = buf(dur + 1); for (const [m, at, d, a = 1] of notes) { brass(b, mtof(m), { at, dur: d, amp: a, att: 0.07, rel: 0.35, bright: 4, bend: 0.94 }); brass(b, mtof(m - 12), { at, dur: d, amp: a * 0.5, att: 0.09, rel: 0.35, bright: 3 }); } return verb(b, 0.45, 1.8); }, 0.8);

export const SFX = {
  swing0: swing(1, 900, 0.24), swing1: swing(2, 1100, 0.22), swing2: swing(3, 750, 0.28), heave: swing(4, 480, 0.38),
  hit0: thud(5, 120), hit1: thud(6, 100), hit2: thud(7, 140),
  slay: S(8, () => { const b = buf(0.6); tone(b, { dur: 0.4, f0: 160, f1: 40, sweep: 0.5, amp: 1.3 }); noise(b, { dur: 0.2, f0: 2500, f1: 300, mode: 0 }); metal(b, 1320, 0.5, 0.25, 0.01, [1, 1.5, 2.01]); return drive(b, 1.6); }),
  clang0: clang(10), clang1: clang(12), clang2: clang(13),
  parry: S(14, () => { const b = buf(1.2); metal(b, 880, 1.1, 0.7); metal(b, 1318, 0.9, 0.5, 0.005); noise(b, { dur: 0.08, f0: 5000, mode: 2 }); tone(b, { dur: 0.15, f0: 180, f1: 70 }); return verb(b, 0.3); }, 0.8),
  block: S(15, () => { const b = buf(0.3); tone(b, { dur: 0.2, f0: 190, f1: 110 }); noise(b, { dur: 0.1, f0: 900, q: 2 }); metal(b, 300, 0.2, 0.3); return b; }, 0.8),
  tick: S(16, () => { const b = buf(0.06); tone(b, { dur: 0.05, f0: 2400, f1: 1800, curve: 3 }); noise(b, { dur: 0.015, f0: 5000, mode: 2, amp: 0.5 }); return b; }, 0.5),
  headshot: S(17, () => { const b = buf(0.5); metal(b, 1760, 0.45, 0.6, 0, [1, 2.4, 3.9]); tone(b, { dur: 0.08, f0: 300, f1: 120, amp: 0.8 }); return b; }, 0.6),
  killmark: S(18, () => { const b = buf(0.5); tone(b, { dur: 0.12, f0: 140, f1: 60, amp: 1 }); metal(b, 587, 0.45, 0.5, 0.0, [1, 2, 3.01]); metal(b, 880, 0.4, 0.4, 0.06, [1, 2, 3.01]); return b; }, 0.7),
  bow: S(20, () => { const b = buf(0.45); pluck(b, 98, { dur: 0.4, bright: 0.7, damp: 0.985, amp: 1.5 }); tone(b, { dur: 0.12, f0: 160, f1: 80 }); noise(b, { at: 0.01, dur: 0.3, f0: 1500, f1: 3500, q: 2, att: 0.05, amp: 0.35 }); return b; }, 0.8),
  draw: S(21, () => { const b = buf(0.7); for (let i = 0; i < 26; i++) noise(b, { at: i * 0.024 + R() * 0.01, dur: 0.02, f0: 500 + i * 25, q: 6, amp: 0.4 + i / 40 }); noise(b, { dur: 0.65, f0: 300, f1: 700, q: 4, att: 0.3, amp: 0.3 }); return b; }, 0.35),
  xbow: S(22, () => { const b = buf(0.4); pluck(b, 130, { dur: 0.3, bright: 0.9, damp: 0.97, amp: 1.5 }); tone(b, { dur: 0.15, f0: 220, f1: 70, amp: 1.2 }); noise(b, { dur: 0.04, f0: 2500, q: 1.5, amp: 1 }); noise(b, { at: 0.02, dur: 0.2, f0: 2500, f1: 1200, q: 2, amp: 0.3 }); return drive(b, 1.5); }, 0.85),
  repeater: S(23, () => { const b = buf(0.2); pluck(b, 196, { dur: 0.15, bright: 0.9, damp: 0.96 }); tone(b, { dur: 0.08, f0: 260, f1: 110 }); noise(b, { dur: 0.03, f0: 1800, q: 2, amp: 0.9 }); noise(b, { at: 0.07, dur: 0.03, f0: 1200, q: 3, amp: 0.5 }); return b; }, 0.7),
  toss: swing(24, 1300, 0.25),
  reload: S(25, () => { const b = buf(0.9); for (let i = 0; i < 7; i++) { noise(b, { at: 0.1 + i * 0.08, dur: 0.03, f0: 1600 + i * 80, q: 4 }); tone(b, { at: 0.1 + i * 0.08, dur: 0.03, f0: 400, f1: 300, amp: 0.4 }); } noise(b, { at: 0.75, dur: 0.06, f0: 900, q: 2, amp: 1.5 }); metal(b, 700, 0.12, 0.4, 0.75); return b; }, 0.45),
  loaded: S(26, () => { const b = buf(0.15); noise(b, { dur: 0.04, f0: 2200, q: 3 }); tone(b, { dur: 0.08, f0: 300, f1: 180 }); metal(b, 1100, 0.1, 0.3, 0.03); return b; }, 0.5),
  cannon: boom(27, 1.1, 70),
  boom0: boom(28, 2.2, 55), boom1: boom(29, 2.4, 48),
  quake: S(30, () => { const b = buf(2.4); tone(b, { dur: 1.2, f0: 90, f1: 28, sweep: 0.5, amp: 1.5 }); noise(b, { dur: 2.2, f0: 900, f1: 60, mode: 0, curve: 2.5, amp: 1.6 }); noise(b, { dur: 0.2, f0: 1500, f1: 300, amp: 1 }); crackle(b, { at: 0.15, dur: 1.8, n: 60, amp: 0.5, f: 900 }); return verb(drive(b, 2), 0.3, 1.6); }, 0.95),
  farboom: S(31, () => { const b = buf(1.8); noise(b, { dur: 1.7, f0: 260, f1: 50, mode: 0, att: 0.03, curve: 2.5 }); tone(b, { dur: 0.8, f0: 70, f1: 35 }); return verb(b, 0.5, 2); }, 0.7),
  wood: crunch(32, 900, 0.7, 16), stone: crunch(33, 500, 1.1, 22), collapse: crunch(34, 420, 2.4, 70),
  knock: S(35, () => { const b = buf(0.2); tone(b, { dur: 0.12, f0: 240, f1: 160 }); noise(b, { dur: 0.06, f0: 1100, q: 2 }); return b; }, 0.7),
  chip: S(36, () => { const b = buf(0.2); noise(b, { dur: 0.12, f0: 2600, f1: 1200, q: 1.5 }); tone(b, { dur: 0.06, f0: 500, f1: 300, amp: 0.5 }); return b; }, 0.6),
  thunk: S(37, () => { const b = buf(0.15); tone(b, { dur: 0.1, f0: 210, f1: 120 }); noise(b, { dur: 0.03, f0: 1500, q: 2, amp: 0.6 }); return b; }, 0.55),
  whizz: S(38, () => noise(buf(0.3), { dur: 0.3, f0: 3200, f1: 1200, q: 5, att: 0.12 }), 0.4),
  step0: step(40, 700, 0.3), step1: step(41, 820, 0.3), step2: step(42, 620, 0.3),
  splash: S(43, () => { const b = buf(0.35); noise(b, { dur: 0.3, f0: 900, f1: 2200, q: 1, att: 0.03 }); for (let i = 0; i < 5; i++) tone(b, { at: R() * 0.2, dur: 0.05, f0: 500 + R() * 500, f1: 1200 + R() * 500, amp: 0.3 }); return b; }, 0.35),
  jump: S(44, () => { const b = buf(0.2); noise(b, { dur: 0.18, f0: 600, f1: 1400, att: 0.04 }); metal(b, 2400, 0.08, 0.08, 0.02); return b; }, 0.3),
  land: S(45, () => { const b = buf(0.25); tone(b, { dur: 0.15, f0: 110, f1: 50 }); noise(b, { dur: 0.15, f0: 900, f1: 300, mode: 0 }); for (let i = 0; i < 4; i++) metal(b, 2000 + R() * 1500, 0.08, 0.08, R() * 0.08); return b; }, 0.5),
  swap: S(46, () => { const b = buf(0.3); noise(b, { dur: 0.22, f0: 2500, f1: 5000, q: 4, att: 0.05, amp: 0.5 }); metal(b, 1500, 0.2, 0.3, 0.12); noise(b, { dur: 0.1, f0: 700, amp: 0.5 }); return b; }, 0.4),
  refuse: S(47, () => { const b = buf(0.14); tone(b, { dur: 0.06, f0: 180, type: 2 }); tone(b, { at: 0.07, dur: 0.06, f0: 150, type: 2 }); return b; }, 0.3),
  hurt0: S(48, () => { const b = buf(0.35); tone(b, { dur: 0.2, f0: 130, f1: 55, amp: 1.2 }); noise(b, { dur: 0.1, f0: 1200, f1: 300, mode: 0 }); voice(b, 150, 105, { dur: 0.25, at: 0.02, amp: 0.5, fm: [600, 1000, 2400] }); return b; }, 0.8),
  hurt1: S(49, () => { const b = buf(0.35); tone(b, { dur: 0.2, f0: 120, f1: 50, amp: 1.2 }); noise(b, { dur: 0.1, f0: 1000, f1: 300, mode: 0 }); voice(b, 130, 95, { dur: 0.28, at: 0.02, amp: 0.5, fm: [500, 900, 2400] }); return b; }, 0.8),
  warn: S(50, () => { const b = buf(0.4); voice(b, 140, 190, { dur: 0.35, fm: [750, 1200, 2500], att: 0.08, rough: 0.5 }); noise(b, { dur: 0.3, f0: 2000, f1: 4000, q: 3, att: 0.2, amp: 0.15 }); return b; }, 0.5),
  cry0: S(51, () => voice(buf(0.5), 190, 110, { dur: 0.45, fm: [800, 1250, 2600], rough: 0.5 }), 0.5),
  cry1: S(52, () => voice(buf(0.5), 160, 90, { dur: 0.4, fm: [550, 950, 2500], rough: 0.5 }), 0.5),
  cry2: S(53, () => voice(buf(0.6), 230, 120, { dur: 0.55, fm: [700, 1700, 2600], rough: 0.4 }), 0.45),
  charge: S(54, () => { const b = buf(0.7); voice(b, 150, 210, { dur: 0.55, fm: [750, 1150, 2500], rough: 0.6, att: 0.05 }); noise(b, { dur: 0.5, f0: 300, f1: 1200, att: 0.15, amp: 0.8 }); return drive(b, 1.5); }, 0.7),
  heal: S(55, () => { const b = buf(0.9); [74, 78, 81, 86].forEach((m, i) => { tone(b, { at: i * 0.07, dur: 0.6, f0: mtof(m), amp: 0.5, att: 0.01, curve: 3 }); tone(b, { at: i * 0.07, dur: 0.3, f0: mtof(m) * 2, amp: 0.15 }); }); return verb(b, 0.4); }, 0.45),
  bandage: S(56, () => { const b = buf(0.8); for (let i = 0; i < 3; i++) noise(b, { at: i * 0.25, dur: 0.2, f0: 2500, f1: 1500, q: 0.8, att: 0.05 }); return b; }, 0.3),
  place: S(57, () => { const b = buf(0.4); tone(b, { dur: 0.2, f0: 150, f1: 70 }); noise(b, { dur: 0.15, f0: 800, f1: 300, mode: 0 }); tone(b, { at: 0.12, dur: 0.12, f0: 260, f1: 200, amp: 0.5 }); return b; }, 0.7),
  fuse: S(58, () => crackle(noise(buf(1.5), { dur: 1.5, f0: 4500, q: 1, att: 0.05, hold: 1, amp: 0.4 }), { dur: 1.4, n: 60, f: 4000 }), 0.35),
  smoke: S(59, () => { const b = buf(1.6); tone(b, { dur: 0.1, f0: 200, f1: 80 }); noise(b, { dur: 1.5, f0: 3000, f1: 1200, q: 0.7, att: 0.05, curve: 1.5, amp: 0.7 }); return b; }, 0.5),
  fire: S(60, () => { const b = buf(1.4); noise(b, { dur: 1.3, f0: 300, f1: 900, mode: 0, att: 0.08, amp: 1 }); crackle(b, { dur: 1.3, n: 40, f: 3000, amp: 0.5 }); return b; }, 0.6),
  gallop: S(61, () => { const b = buf(0.42); [0, 0.09, 0.17].forEach((t, i) => { tone(b, { at: t, dur: 0.1, f0: 150 - i * 15, f1: 70, amp: 1 - i * 0.15 }); noise(b, { at: t, dur: 0.06, f0: 900, q: 1.2, amp: 0.6 }); }); return b; }, 0.6),
  neigh: S(62, () => { const b = buf(1.1); let ph = 0; const A = svf(), B = svf(); for (let i = 0; i < b.length; i++) { const t = i / SR, u = t / 1.1, f = (u < 0.15 ? 500 + u * 2500 : 870 - (u - 0.15) * 550) * (1 + 0.07 * Math.sin(t * 75)); ph = (ph + f / SR) % 1; const s = ph * 2 - 1 + nz() * 0.3; b[i] = (A(s, 1300, 3, 1) + B(s, 2600, 4, 1) * 0.6) * Math.min(1, t * 20) * (1 - u) * (0.7 + 0.3 * Math.sin(t * 75)); } return b; }, 0.5),
  creak: S(63, () => { const b = buf(0.6); noise(b, { dur: 0.6, f0: 160, f1: 120, mode: 0, att: 0.1, hold: 0.3 }); for (let i = 0; i < 14; i++) noise(b, { at: 0.1 + i * 0.025, dur: 0.02, f0: 420 + Math.sin(i * 0.5) * 80, q: 8, amp: 0.5 }); return b; }, 0.5),
  ballista: S(64, () => { const b = buf(0.9); pluck(b, 55, { dur: 0.7, bright: 0.8, damp: 0.99, amp: 2 }); tone(b, { dur: 0.4, f0: 140, f1: 40, amp: 1.5 }); noise(b, { dur: 0.08, f0: 1200, q: 1, amp: 1.2 }); noise(b, { at: 0.03, dur: 0.6, f0: 600, f1: 2000, q: 1.5, att: 0.1, amp: 0.5 }); return drive(b, 1.8); }, 0.9),
  catapult: S(65, () => { const b = buf(1.2); for (let i = 0; i < 8; i++) noise(b, { at: i * 0.02, dur: 0.03, f0: 300 + i * 40, q: 6 }); noise(b, { dur: 0.5, f0: 200, f1: 900, att: 0.2, amp: 0.8 }); tone(b, { at: 0.18, dur: 0.5, f0: 120, f1: 40, amp: 2 }); noise(b, { at: 0.18, dur: 0.3, f0: 700, f1: 200, mode: 0, amp: 1.5 }); return verb(drive(b, 1.6), 0.3); }, 0.9),
  flap: S(66, () => { const b = buf(0.5); noise(b, { dur: 0.45, f0: 250, f1: 600, mode: 0, att: 0.15 }); noise(b, { at: 0.1, dur: 0.2, f0: 1200, att: 0.05, amp: 0.2 }); return b; }, 0.5),
  incoming: S(67, () => { const b = buf(1.2); tone(b, { dur: 1.2, f0: 1400, f1: 400, att: 0.9, curve: 0.3, amp: 0.3 }); noise(b, { dur: 1.2, f0: 1800, f1: 500, q: 4, att: 0.9, curve: 0.3 }); return b; }, 0.4),
  horn: horn(70, [[50, 0, 0.35], [57, 0.4, 1.1]]),
  hornfoe: horn(71, [[57, 0, 0.3], [53, 0.35, 0.3], [50, 0.7, 1.0]], 1.8),
  scout: horn(72, [[62, 0, 0.18, 0.8], [62, 0.22, 0.18, 0.8], [69, 0.44, 0.7]], 1.2),
  order: S(73, () => { const b = buf(0.5); brass(b, mtof(62), { dur: 0.1, att: 0.02, rel: 0.08 }); brass(b, mtof(69), { at: 0.12, dur: 0.2, att: 0.02, rel: 0.15 }); return verb(b, 0.3); }, 0.5),
  spot: S(74, () => { const b = buf(0.3); tone(b, { dur: 0.12, f0: 1320, type: 2 }); tone(b, { at: 0.08, dur: 0.2, f0: 1760, type: 2 }); return b; }, 0.35),
  coin: S(75, () => { const b = buf(0.25); metal(b, 2093, 0.22, 0.5, 0, [1, 2.0, 3.0]); return b; }, 0.25),
  ready: S(76, () => { const b = buf(1.2); [62, 66, 69, 74].forEach((m, i) => brass(b, mtof(m), { at: i * 0.08, dur: i === 3 ? 0.5 : 0.1, att: 0.02, rel: 0.2, amp: 0.7 })); return verb(b, 0.4); }, 0.55),
  warcry: S(77, () => { const b = buf(2.6); for (let i = 0; i < 18; i++) voice(b, 130 + R() * 120, 150 + R() * 120, { at: R() * 0.4, dur: 1.2 + R(), amp: 0.3, fm: [600 + R() * 250, 1000 + R() * 300, 2500], rough: 0.8, att: 0.25 }); noise(b, { dur: 2.4, f0: 900, q: 0.7, att: 0.4, amp: 0.25 }); return verb(b, 0.5, 1.8); }, 0.7),
  victory: horn(78, [[50, 0, 0.2], [50, 0.25, 0.2], [57, 0.5, 0.4], [62, 0.95, 1.6], [66, 0.95, 1.6, 0.6], [69, 0.95, 1.6, 0.5]], 2.8),
  defeat: horn(79, [[57, 0, 0.5], [55, 0.55, 0.5], [53, 1.1, 0.5], [50, 1.65, 1.6], [53, 1.65, 1.6, 0.4]], 3.4),
  click: S(80, () => { const b = buf(0.08); tone(b, { dur: 0.06, f0: 700, f1: 500, type: 2 }); noise(b, { dur: 0.02, f0: 2000, q: 2, amp: 0.4 }); return b; }, 0.35),
  heart: S(81, () => { const b = buf(0.6); tone(b, { dur: 0.15, f0: 70, f1: 40 }); tone(b, { at: 0.22, dur: 0.15, f0: 60, f1: 38, amp: 0.7 }); return b; }, 0.7),
  // beds
  wind: S(90, () => { const n = 6, b = buf(n), F = svf(), G = svf(); for (let i = 0; i < b.length; i++) { const t = i / SR, m = 0.5 + 0.5 * Math.sin(t / n * TAU * 2); b[i] = F(nz(), 300 + m * 300, 1.5, 1) * (0.5 + m * 0.5) + G(nz(), 120, 1, 0) * 0.5; } return loop(b); }, 0.5, true),
  battle: S(91, () => { const b = buf(7); for (let i = 0; i < 40; i++) voice(b, 110 + R() * 130, 100 + R() * 150, { at: R() * 6, dur: 0.4 + R() * 0.8, amp: 0.25, fm: [500 + R() * 300, 1000 + R() * 400, 2400], rough: 0.8, att: 0.1 }); for (let i = 0; i < 26; i++) metal(b, 500 + R() * 900, 0.3, 0.12, R() * 6.5); for (let i = 0; i < 20; i++) tone(b, { at: R() * 6.5, dur: 0.15, f0: 120, f1: 60, amp: 0.4 }); noise(b, { dur: 7, f0: 500, q: 0.6, att: 0.01, hold: 6.9, amp: 0.12 }); return loop(lowpass(verb(b, 0.6, 1.5), 2200)); }, 0.6, true),
};
function loop(b) { // crossfade the tail over the head
  const x = (0.5 * SR) | 0, n = b.length - x, o = b.slice(0, n);
  for (let i = 0; i < x; i++) { const k = i / x; o[i] = b[i] * k + b[n + i] * (1 - k); }
  return o;
}

// ------------------------------------------------------------------ score
// D dorian war music in two stems of equal length: a calm bed and a driving layer.
function drum(b, at, f = 70, amp = 1, dur = 0.6) { tone(b, { at, dur, f0: f * 2.1, f1: f, sweep: 0.15, curve: 3, amp }); noise(b, { at, dur: 0.12, f0: 900, f1: 200, mode: 0, amp: amp * 0.5 }); noise(b, { at, dur: dur * 0.7, f0: f * 2, f1: f, mode: 0, amp: amp * 0.6 }); }
function snare(b, at, amp = 0.4) { noise(b, { at, dur: 0.16, f0: 2400, f1: 1400, q: 0.8, amp, curve: 3 }); tone(b, { at, dur: 0.08, f0: 240, f1: 170, amp: amp * 0.7 }); }
function strings(b, f, at, dur, amp, att = 0.4) {
  const o = (at * SR) | 0, n = Math.min(b.length - o, ((dur + 0.5) * SR) | 0), F = svf(), ph = [R(), R(), R(), R()], det = [1, 1.004, 0.996, 1.009];
  for (let i = 0; i < n; i++) {
    const t = i / SR, e = Math.min(1, t / att) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.5) : 1); let s = 0;
    for (let k = 0; k < 4; k++) { ph[k] += f * det[k] / SR; s += (ph[k] % 1) * 2 - 1; }
    b[o + i] += F(s * 0.3, Math.min(3000, f * 4), 0.7, 0) * e * amp;
  }
}
function choir(b, f, at, dur, amp) {
  const o = (at * SR) | 0, n = Math.min(b.length - o, ((dur + 0.6) * SR) | 0), A = svf(), B = svf(), ph = [R(), R(), R()];
  for (let i = 0; i < n; i++) {
    const t = i / SR, e = Math.min(1, t / 0.5) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.6) : 1); let s = 0;
    for (let k = 0; k < 3; k++) { ph[k] += f * (1 + (k - 1) * 0.006 + 0.004 * Math.sin(t * 5 + k)) / SR; s += (ph[k] % 1) * 2 - 1; }
    b[o + i] += (A(s, 650, 4, 1) + B(s, 1080, 5, 1) * 0.6) * e * amp;
  }
}
function flute(b, f, at, dur, amp) {
  const o = (at * SR) | 0, n = Math.min(b.length - o, ((dur + 0.1) * SR) | 0); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / SR, e = Math.min(1, t / 0.05) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.1) : 1); ph += f * (1 + 0.006 * Math.sin(t * 32) * Math.min(1, t * 2)) / SR; b[o + i] += (Math.sin(ph * TAU) + 0.25 * Math.sin(ph * TAU * 2) + 0.08 * Math.sin(ph * TAU * 3) + nz() * 0.03) * e * amp; }
}
export const INSTR = { drum, snare, strings, choir, flute, brass, pluck, metal, noise, tone, verb, voice, mtof, buf, norm, lowpass, drive, seed: s => { R = rng(s); } };

// i - VII - i - IV ... in D
const PROG = [[50, 53, 57], [48, 52, 55], [46, 50, 53], [48, 52, 55], [50, 53, 57], [53, 57, 60], [55, 59, 62], [45, 49, 52]];
const THEME = [[62, 0, 1.5], [69, 1.5, 0.5], [69, 2, 1], [67, 3, 0.5], [65, 3.5, 0.5], [64, 4, 1.5], [60, 5.5, 0.5], [64, 6, 1], [67, 7, 1], [65, 8, 1.5], [62, 9.5, 0.5], [65, 10, 1], [70, 11, 1], [69, 12, 2], [67, 14, 2],
  [74, 16, 1.5], [72, 17.5, 0.5], [69, 18, 2], [72, 20, 1.5], [69, 21.5, 0.5], [65, 22, 2], [67, 24, 1], [71, 25, 1], [74, 26, 1.5], [71, 27.5, 0.5], [73, 28, 2], [69, 30, 1], [64, 31, 1]];
export const SONGS = { war: { bpm: 100, bars: 16 }, camp: { bpm: 76, bars: 8 } };

export function renderSong(name) {
  const { bpm, bars } = SONGS[name], q = 60 / bpm, len = bars * 4 * q, tail = 3;
  R = rng(name === 'war' ? 501 : 502);
  const base = buf(len + tail), drv = name === 'war' ? buf(len + tail) : null;
  for (let bar = 0; bar < bars; bar++) {
    const ch = PROG[bar % 8], t = bar * 4 * q;
    strings(base, mtof(ch[0] - 12), t, 4 * q, 0.5, 0.3);
    for (const m of ch) strings(base, mtof(m), t, 4 * q, 0.16, 0.6);
    // lute arpeggio
    const arp = [0, 1, 2, 1, 0, 2, 1, 2];
    for (let i = 0; i < 8; i++) pluck(base, mtof(ch[arp[i]] + (i === 5 ? 12 : 0) + 12), { at: t + i * q / 2, dur: 0.9, amp: name === 'war' ? 0.22 : 0.4, bright: 0.45 });
    if (name === 'war') {
      drum(base, t, 55, 0.5, 0.9); drum(base, t + 2.5 * q, 55, 0.3, 0.7);
      if (bar >= 8) choir(base, mtof(ch[1] + 12), t, 4 * q, 0.25);
      // drive: taiko pattern, ostinato, brass
      for (const [s, a, f] of [[0, 1, 62], [0.75, 0.5, 80], [1.5, 0.7, 70], [2, 0.9, 62], [2.5, 0.5, 85], [3, 0.7, 70], [3.5, 0.6, 90], [3.75, 0.5, 90]]) drum(drv, t + s * q, f, a * 0.8, 0.45);
      snare(drv, t + q, 0.35); snare(drv, t + 3 * q, 0.4); if (bar % 4 === 3) for (let i = 0; i < 4; i++) snare(drv, t + (3 + i / 4) * q, 0.2 + i * 0.07);
      for (let i = 0; i < 8; i++) brass(drv, mtof(ch[i % 4 === 3 ? 2 : 0] - (i % 2 ? 0 : 12)), { at: t + i * q / 2, dur: q * 0.3, amp: 0.22, att: 0.015, rel: 0.06, bright: 5 });
      for (const m of ch) strings(drv, mtof(m + 12), t, 4 * q, 0.1, 0.1);
    } else { drum(base, t, 60, 0.25, 0.8); if (bar % 2) drum(base, t + 3 * q, 70, 0.15, 0.5); }
  }
  if (name === 'war') {
    for (const [m, s, d] of THEME) { brass(drv, mtof(m - 12), { at: s * q + 32 * q, dur: d * q * 0.92, amp: 0.42, att: 0.04, rel: 0.15, bright: 5 }); brass(drv, mtof(m), { at: s * q + 32 * q, dur: d * q * 0.92, amp: 0.16, att: 0.05, rel: 0.15, bright: 3 }); }
    for (const [m, s, d] of THEME) if (s < 16) flute(base, mtof(m + 12), s * q + 16 * q, d * q * 0.9, 0.1);
    for (let i = 0; i < 4; i++) brass(drv, mtof(PROG[i * 2][0]), { at: i * 8 * q, dur: 3 * q, amp: 0.3, att: 0.1, rel: 0.4, bright: 3 });
  } else for (const [m, s, d] of THEME) flute(base, mtof(m + 12), s * q, d * q * 0.9, 0.16);
  const fold = (b, peak) => { verb(b, 0.35, 1.7); const n = Math.round(len * SR), o = b.slice(0, n); for (let i = n; i < b.length; i++) o[i - n] += b[i]; let m = 1e-6; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(o[i])); for (let i = 0; i < n; i++) o[i] *= peak / m; return o; };
  return { base: fold(base, 0.7), drive: drv ? fold(drv, 0.8) : null, bpm };
}
