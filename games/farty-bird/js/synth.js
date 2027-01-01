// Sample-level synthesis for every noise in the game. No Web Audio here, so
// the same code renders in a worker, in tests and for offline capture.
import { rng } from './course.js';

export const RATE = 32000;
const TAU = Math.PI * 2;

// State-variable filter (Chamberlin), stable well below RATE/6.
class SVF {
  constructor() { this.l = 0; this.b = 0; }
  run(x, f, q = 1) {
    const F = 2 * Math.sin(Math.PI * Math.min(f, RATE / 6.5) / RATE);
    this.l += F * this.b;
    const h = x - this.l - this.b / q;
    this.b += F * h;
    this.h = h;
    return this.b;
  }
}

function finish(buf, peak = 0.9, drive = 1.5) {
  let m = 1e-6;
  // DC block
  let px = 0, py = 0;
  for (let i = 0; i < buf.length; i++) { const x = buf[i]; py = 0.995 * (py + x - px); px = x; buf[i] = py; m = Math.max(m, Math.abs(py)); }
  const norm = Math.tanh(drive);
  for (let i = 0; i < buf.length; i++) buf[i] = (Math.tanh((buf[i] / m) * drive) / norm) * peak;
  const f = Math.min(buf.length >> 2, 200);
  for (let i = 0; i < f; i++) buf[buf.length - 1 - i] *= i / f;
  return buf;
}

/**
 * The raspberry model. A valve flaps open once per cycle and lets a slug of
 * air through. Pitch wanders, cycles drop out (sputter), and the result is
 * coloured by a fleshy resonator plus a little room.
 *   f0→f1   pitch glide in Hz          jit   cycle-to-cycle pitch chaos
 *   flut    slow flutter depth         duty  how long the valve stays open
 *   res     body resonance Hz          wet   bubbly noise 0..1
 *   sput    chance a cycle chokes      gaps  rhythmic gating [rate, depth]
 */
export function raspberry({ dur = 0.3, f0 = 110, f1 = 80, curve = 1, jit = 0.08, flut = 0.1, flutHz = 9, duty = 0.4, res = 500, q = 1.6,
  wet = 0.3, sput = 0.05, att = 0.008, rel = 0.08, gate = null, wob = 0, seed = 1, bright = 0.5, peak = 0.9, vib = 0, vibHz = 6, hold = false }) {
  const r = rng(seed), n = Math.floor(dur * RATE), out = new Float32Array(n);
  const body = new SVF(), body2 = new SVF(), air = new SVF(), lip = new SVF();
  let ph = 0, cyc = 1, amp = 1, target = 1, wander = 0, choke = 0, bub = 0, bubF = 800, env = 0;
  const bubbles = [];
  let lp = 0, prevV = 0;
  const body3 = new SVF();
  for (let i = 0; i < n; i++) {
    const t = i / RATE, u = i / n;
    wander += ((r() - 0.5) * 0.6 - wander * 0.002);
    wander *= 0.9995;
    let f = f0 + (f1 - f0) * u ** curve;
    f *= 1 + flut * Math.sin(TAU * flutHz * t + Math.sin(t * 3.1) * 2) + vib * Math.sin(TAU * vibHz * t) + wob * wander * 0.02;
    ph += (f * cyc) / RATE;
    if (ph >= 1) {
      ph -= 1;
      cyc = 1 + (r() - 0.5) * 2 * jit;
      if (choke > 0) choke--;
      else if (r() < sput) choke = 1 + ((r() * 4) | 0);
      target = choke > 0 ? 0.08 : 0.65 + r() * 0.35;
      if (r() < wet * 0.35 && bubbles.length < 6) bubbles.push({ t: 0, f: 300 + r() * 900, a: 0.3 + r() * 0.5, d: 60 + r() * 120 });
    }
    amp += (target - amp) * 0.02;
    const d = duty * 0.6;
    // Fast slap open, ringing close: rich in the harmonics small speakers play.
    let v = ph < d ? (ph < d * 0.25 ? ph / (d * 0.25) : (1 - (ph - d * 0.25) / (d * 0.75)) ** 1.5) : 0;
    const noise = r() * 2 - 1;
    const slap = v - prevV; prevV = v;
    const src = (v * 0.9 + slap * 3) * amp + noise * (0.15 + v) * (0.04 + wet * 0.3) * amp * (ph < d * 1.5 ? 1 : 0.2);

    // amplitude envelope
    let e = Math.min(1, t / att) * Math.min(1, (dur - t) / rel);
    if (!hold) e *= 1 - 0.35 * u;
    if (gate) { const g = Math.sin(TAU * gate[0] * t + (gate[2] ?? 0)); e *= g > -0.2 ? 1 : 1 - gate[1]; }
    env += (e - env) * 0.01;

    const fr = res * (1 + 0.25 * Math.sin(t * 5 + seed)) * (0.8 + 0.4 * (f / f0 - 1) + 0.2);
    let s = (body.run(src, fr, q + 0.6) * 1.0) / (q + 0.6) * 1.6 + body2.run(src, fr * 2.4, 3) * (0.25 + 0.3 * bright) + body3.run(src, 1500 + fr, 3) * 0.08 * (0.5 + bright);
    lip.run(src, 1400 + bright * 1400, 0.8);
    s += lip.l * 0.4;
    s += air.run(noise, 2200, 1.2) * 0.012 * (0.4 + wet) * (0.3 + v);

    bub = 0;
    for (let k = bubbles.length - 1; k >= 0; k--) {
      const b = bubbles[k];
      b.t += 1 / RATE;
      bubF = b.f * (1 + b.t * 30);
      bub += Math.sin(TAU * bubF * b.t) * b.a * Math.exp(-b.t * b.d);
      if (b.t > 0.06) bubbles.splice(k, 1);
    }
    s = (s + bub * wet * 0.5) * env;
    lp += (s - lp) * 0.6;
    out[i] = lp;
  }
  return finish(out, peak, 2.4);
}

// Seamless loop of one endless rip.
function ripLoop(seed, f) {
  const dur = 2.4, x = raspberry({ dur, f0: f, f1: f, jit: 0.1, flut: 0.12, flutHz: 7, duty: 0.42, res: 420, wet: 0.55, sput: 0.035, att: 0.001, rel: 0.001, hold: true, seed, wob: 1.5, bright: 0.7 });
  const fade = Math.floor(0.3 * RATE), n = Math.floor(2.0 * RATE), out = new Float32Array(n);
  const o = Math.floor(0.05 * RATE);
  for (let i = 0; i < n; i++) {
    out[i] = x[o + i];
    if (i < fade) { const k = i / fade; out[i] = x[o + i] * Math.sqrt(k) + x[o + n + i] * Math.sqrt(1 - k); }
  }
  let m = 0;
  for (const v of out) m = Math.max(m, Math.abs(v));
  if (m > 0.95) for (let i = 0; i < n; i++) out[i] *= 0.95 / m;
  return out;
}

export const TOOTS = [
  // classic parp
  { dur: 0.26, f0: 120, f1: 92, jit: 0.07, res: 480, wet: 0.25, duty: 0.38 },
  // squeaky riser
  { dur: 0.22, f0: 210, f1: 330, curve: 0.7, jit: 0.04, res: 900, wet: 0.1, duty: 0.3, flut: 0.05, bright: 0.8 },
  // flappy brap
  { dur: 0.32, f0: 78, f1: 60, jit: 0.14, res: 360, wet: 0.5, duty: 0.5, sput: 0.08 },
  // two-step
  { dur: 0.3, f0: 150, f1: 105, jit: 0.06, res: 620, wet: 0.2, gate: [9, 0.85, 1] },
  // trumpet
  { dur: 0.28, f0: 165, f1: 150, jit: 0.025, res: 750, q: 3, wet: 0.08, duty: 0.28, vib: 0.04, vibHz: 11, bright: 1 },
  // wet one
  { dur: 0.3, f0: 95, f1: 70, jit: 0.2, res: 420, wet: 1, sput: 0.16, duty: 0.5 },
  // question mark
  { dur: 0.24, f0: 100, f1: 190, curve: 2.2, jit: 0.05, res: 560, wet: 0.25 },
  // machine gun
  { dur: 0.3, f0: 58, f1: 50, jit: 0.1, res: 520, q: 2.5, wet: 0.3, duty: 0.3, bright: 0.9 },
  // kazoo
  { dur: 0.25, f0: 260, f1: 200, jit: 0.05, res: 1100, q: 3, wet: 0.1, duty: 0.25, flut: 0.12, flutHz: 23, bright: 1 },
  // tuba
  { dur: 0.34, f0: 68, f1: 62, jit: 0.04, res: 300, q: 2, wet: 0.2, duty: 0.45, vib: 0.03 },
];

// ---------- general helpers ----------
const buf = d => new Float32Array(Math.floor(d * RATE));
function tone(out, { at = 0, dur = 0.2, f0 = 440, f1 = f0, a = 0.5, type = 'sine', att = 0.004, dec = 0, curve = 1, vib = 0, vibHz = 6, fm = 0, fmR = 2 }) {
  const s0 = Math.floor(at * RATE), n = Math.floor(dur * RATE);
  let ph = 0;
  for (let i = 0; i < n && s0 + i < out.length; i++) {
    const t = i / RATE, u = i / n;
    const f = (f0 + (f1 - f0) * u ** curve) * (1 + vib * Math.sin(TAU * vibHz * t));
    ph += f / RATE;
    const p = ph * TAU, m = fm ? Math.sin(p * fmR) * fm * (1 - u) : 0;
    let v;
    if (type === 'sine') v = Math.sin(p + m);
    else if (type === 'tri') v = (2 / Math.PI) * Math.asin(Math.sin(p + m));
    else if (type === 'sq') v = Math.tanh(4 * Math.sin(p + m));
    else { v = 0; const K = Math.min(10, Math.floor(9000 / f)); for (let k = 1; k <= K; k++) v += Math.sin(p * k + m) / k; v *= 0.6; }
    const e = Math.min(1, t / att) * (dec ? Math.exp(-t * dec) : 1 - u) * Math.min(1, (dur - t) / 0.01);
    out[s0 + i] += v * e * a;
  }
  return out;
}
function hiss(out, { at = 0, dur = 0.2, f0 = 1000, f1 = f0, q = 1, a = 0.5, att = 0.003, dec = 8, mode = 'b', seed = 3 }) {
  const r = rng(seed), fl = new SVF(), s0 = Math.floor(at * RATE), n = Math.floor(dur * RATE);
  for (let i = 0; i < n && s0 + i < out.length; i++) {
    const t = i / RATE, u = i / n;
    fl.run(r() * 2 - 1, f0 + (f1 - f0) * u, q);
    const v = mode === 'l' ? fl.l : mode === 'h' ? fl.h : fl.b;
    out[s0 + i] += v * a * Math.min(1, t / att) * Math.exp(-t * dec) * Math.min(1, (dur - t) / 0.01);
  }
  return out;
}
function mixIn(out, src, at = 0, a = 1) {
  const s0 = Math.floor(at * RATE);
  for (let i = 0; i < src.length && s0 + i < out.length; i++) out[s0 + i] += src[i] * a;
  return out;
}
const hz = m => 440 * 2 ** ((m - 69) / 12);

// A cartoon voice: glottal saw through two moving formants.
const VOWELS = { a: [800, 1200], e: [500, 1800], i: [320, 2300], o: [520, 850], u: [350, 700] };
function voice(out, { at = 0, dur = 0.3, f0 = 200, f1 = f0, v0 = 'a', v1 = v0, a = 0.5, vib = 0.02, breath = 0.1, seed = 1, shape = null }) {
  const r = rng(seed), F1 = new SVF(), F2 = new SVF(), F3 = new SVF();
  const s0 = Math.floor(at * RATE), n = Math.floor(dur * RATE), A = VOWELS[v0], B = VOWELS[v1];
  let ph = 0;
  for (let i = 0; i < n && s0 + i < out.length; i++) {
    const t = i / RATE, u = i / n;
    const f = (shape ? shape(u) : f0 + (f1 - f0) * u) * (1 + vib * Math.sin(TAU * 6.5 * t));
    ph = (ph + f / RATE) % 1;
    const src = (ph < 0.6 ? Math.sin((ph / 0.6) * Math.PI) : 0) - 0.38 + (r() - 0.5) * breath;
    const k = Math.min(1, u * 1.5);
    const s = F1.run(src, A[0] + (B[0] - A[0]) * k, 5) + F2.run(src, A[1] + (B[1] - A[1]) * k, 7) * 0.7 + F3.run(src, 2700, 6) * 0.25;
    out[s0 + i] += s * a * Math.min(1, t / 0.02) * Math.min(1, (dur - t) / 0.06);
  }
  return out;
}

function brass(out, at, dur, m, a = 0.3, o = {}) {
  const s0 = Math.floor(at * RATE), n = Math.floor(dur * RATE), f = hz(m), fl = new SVF();
  let ph = 0;
  for (let i = 0; i < n && s0 + i < out.length; i++) {
    const t = i / RATE;
    const ff = f * (1 + (o.vib ?? 0.006) * Math.sin(TAU * 5.5 * t) * Math.min(1, t * 4)) * (o.bend ? 1 + o.bend * (t / dur) : 1) * (1 - 0.03 * Math.exp(-t * 40));
    ph = (ph + ff / RATE) % 1;
    const saw = ph * 2 - 1;
    const e = Math.min(1, t / (o.att ?? 0.025)) * Math.min(1, (dur - t) / 0.05);
    const bright = (o.bright ?? 5) * (0.35 + 0.65 * Math.exp(-t * (o.dec ?? 6))) ;
    fl.run(saw, ff * (1.2 + bright), 1.1);
    out[s0 + i] += fl.l * e * a;
  }
  return out;
}

// ---------- the sound bank ----------
// Each entry renders on demand so the first toot never waits for the rest.
export const BANK = {
  toots: TOOTS.map((p, i) => () => raspberry({ seed: 100 + i * 7, rel: 0.06, ...p })),
  rips: [() => ripLoop(5, 82), () => ripLoop(17, 104), () => ripLoop(29, 66)],
  ripStart: () => { return raspberry({ dur: 0.4, f0: 150, f1: 80, curve: 0.5, jit: 0.1, res: 500, wet: 0.6, seed: 8, bright: 0.9, rel: 0.15 }); },
  ripEnds: [
    () => raspberry({ dur: 0.35, f0: 90, f1: 300, curve: 2.5, jit: 0.06, res: 800, wet: 0.2, seed: 41 }),
    () => raspberry({ dur: 0.4, f0: 80, f1: 40, jit: 0.2, res: 400, wet: 0.7, sput: 0.3, seed: 42 }),
    () => raspberry({ dur: 0.22, f0: 300, f1: 420, jit: 0.05, res: 1200, wet: 0.1, seed: 43, rel: 0.03 }),
  ],
  squeak: () => { return raspberry({ dur: 0.16, f0: 520, f1: 700, jit: 0.03, res: 1500, wet: 0, duty: 0.3, seed: 4, peak: 0.5 }); },
  lastToot: () => { return raspberry({ dur: 0.75, f0: 130, f1: 55, curve: 0.8, jit: 0.12, res: 600, wet: 0.3, sput: 0.12, gate: [7, 0.6], seed: 77, rel: 0.3, peak: 0.7 }); },
  bigToot: () => { return raspberry({ dur: 1.3, f0: 95, f1: 48, curve: 1.4, jit: 0.12, flut: 0.15, flutHz: 6, res: 420, wet: 0.7, sput: 0.07, seed: 1234, rel: 0.4, wob: 2, bright: 0.8 }); },
  // munch: two crunchy blips
  bean: () => { let o; o = buf(0.12); tone(o, { dur: 0.1, f0: 500, f1: 900, a: 0.6, dec: 30, curve: 0.5 }); hiss(o, { dur: 0.04, f0: 2500, a: 0.5, dec: 80 }); return finish(o, 0.6, 1); },
  feast: () => { let o; o = buf(0.4); for (let i = 0; i < 3; i++) hiss(o, { at: i * 0.07, dur: 0.07, f0: 1800 + i * 500, q: 1.5, a: 0.8, dec: 40, seed: i + 1 });
  tone(o, { at: 0.2, dur: 0.18, f0: 200, f1: 700, a: 0.7, dec: 12 }); return finish(o, 0.7); },
  gate: () => { let o; o = buf(0.3); tone(o, { dur: 0.28, f0: hz(84), a: 0.5, dec: 14, fm: 1.2, fmR: 3.5 }); tone(o, { dur: 0.2, f0: hz(91), a: 0.25, dec: 18 }); return finish(o, 0.5, 1); },
  perfect: () => { let o; o = buf(0.5); [79, 84, 88].forEach((m, i) => tone(o, { at: i * 0.05, dur: 0.35, f0: hz(m), a: 0.4, dec: 10, fm: 0.8, fmR: 2 })); return finish(o, 0.55, 1); },
  shave: () => { let o; o = buf(0.4); hiss(o, { dur: 0.3, f0: 600, f1: 4000, q: 2, a: 0.9, att: 0.08, dec: 7 }); tone(o, { at: 0.05, dur: 0.2, f0: 900, f1: 1800, a: 0.25, dec: 10 }); return finish(o, 0.6); },
  mult: () => { let o; o = buf(0.6); [72, 76, 79, 84].forEach((m, i) => brass(o, i * 0.06, i === 3 ? 0.4 : 0.1, m, 0.3)); return finish(o, 0.6); },
  multLost: () => { let o; o = buf(0.4); brass(o, 0, 0.35, 60, 0.4, { bend: -0.25 }); return finish(o, 0.45); },
  // crash: hollow bonk + squawk
  bonk: () => { let o; o = buf(0.5); tone(o, { dur: 0.25, f0: 320, f1: 90, a: 1, dec: 16, curve: 0.4 }); tone(o, { dur: 0.12, f0: 820, f1: 600, a: 0.4, dec: 40, type: 'tri' });
  hiss(o, { dur: 0.15, f0: 1500, a: 1, dec: 30 }); return finish(o, 0.95, 2.5); },
  squawks: [0, 1, 2].map(n => () => (i => finish(voice(buf(0.4), { dur: 0.36, shape: u => (620 + i * 90) * (1 + 0.5 * Math.sin(u * 3)) * (1 - u * 0.5), v0: 'a', v1: 'o', vib: 0.06, breath: 0.5, seed: i }), 0.7, 2))(n)),
  thud: () => { let o; o = buf(0.3); tone(o, { dur: 0.25, f0: 140, f1: 45, a: 1, dec: 14 }); hiss(o, { dur: 0.2, f0: 500, mode: 'l', a: 0.8, dec: 20 }); return finish(o, 0.8, 2); },
  nudge: () => { let o; o = buf(0.15); tone(o, { dur: 0.12, f0: 400, f1: 700, a: 0.6, dec: 30 }); return finish(o, 0.4, 1); },
  // smash: crunchy debris
  smash: () => { let o; o = buf(0.8); { const r = rng(5); tone(o, { dur: 0.3, f0: 160, f1: 40, a: 1, dec: 10 }); hiss(o, { dur: 0.5, f0: 3000, f1: 500, a: 1, dec: 9, q: 0.7 });
    for (let i = 0; i < 16; i++) hiss(o, { at: r() * 0.5, dur: 0.05, f0: 1200 + r() * 3000, q: 3, a: 0.7 * (1 - i / 20), dec: 70, seed: i + 20 }); }
  return finish(o, 0.95, 2.5); },
  boom: () => { let o; o = buf(1.6); tone(o, { dur: 1.2, f0: 110, f1: 28, a: 1.2, dec: 3.5, curve: 0.4 }); hiss(o, { dur: 1.6, f0: 2400, f1: 120, mode: 'l', a: 1.6, dec: 3 }); hiss(o, { dur: 0.3, f0: 3000, a: 0.6, dec: 14, seed: 9 });
  return finish(o, 1, 3); },
  inferno: () => { let o; o = buf(1.0); hiss(o, { dur: 1, f0: 300, f1: 2500, q: 0.8, a: 1, att: 0.15, dec: 2.5 }); tone(o, { dur: 0.8, f0: 80, f1: 200, a: 0.4, type: 'saw', dec: 3 });
  [60, 64, 67, 72].forEach((m, i) => brass(o, 0.1 + i * 0.07, 0.5, m + 12, 0.18, { bright: 8 })); return finish(o, 0.9, 2); },
  fizz: () => { let o; o = buf(0.5); for (let i = 0; i < 7; i++) tone(o, { at: i * 0.05, dur: 0.06, f0: 500 + i * 130, f1: 1200 + i * 200, a: 0.5, dec: 40 }); hiss(o, { dur: 0.5, f0: 4500, mode: 'h', a: 0.3, dec: 5 }); return finish(o, 0.6, 1); },
  pop: () => { let o; o = buf(0.4); tone(o, { dur: 0.08, f0: 900, f1: 200, a: 1, dec: 30 }); hiss(o, { dur: 0.3, f0: 3500, a: 0.5, dec: 14 }); tone(o, { at: 0.05, dur: 0.3, f0: 200, f1: 500, a: 0.4, dec: 8, vib: 0.1, vibHz: 25 }); return finish(o, 0.8); },
  swat: () => { let o; o = buf(0.6); hiss(o, { dur: 0.35, f0: 4000, f1: 2500, q: 1.5, a: 0.7, dec: 6 }); tone(o, { at: 0.02, dur: 0.5, f0: 1400, f1: 200, a: 0.35, dec: 4, type: 'tri' }); tone(o, { dur: 0.2, f0: 1200, a: 0.4, dec: 25, fm: 3, fmR: 1.41 }); return finish(o, 0.7); },
  gold: () => { let o; o = buf(0.9); [76, 79, 84, 88, 91, 96].forEach((m, i) => tone(o, { at: i * 0.055, dur: 0.5, f0: hz(m), a: 0.3, dec: 7, fm: 1, fmR: 3 })); return finish(o, 0.7, 1); },
  // heckler reactions
  gasps: [
    () => finish(voice(buf(0.5), { dur: 0.45, shape: u => 300 + 250 * Math.sin(u * 2.6), v0: 'o', v1: 'a', breath: 0.5 }), 0.6),
    () => finish(voice(buf(0.55), { dur: 0.5, shape: u => 520 - 260 * u, v0: 'i', v1: 'o', vib: 0.05, breath: 0.3 }), 0.6),
    () => finish(voice(voice(buf(0.5), { dur: 0.16, f0: 180, f1: 240, v0: 'a', v1: 'i', breath: 0.3 }), { at: 0.18, dur: 0.3, f0: 260, f1: 150, v0: 'e', v1: 'u', breath: 0.3 }), 0.6),
    () => finish(voice(buf(0.6), { dur: 0.55, shape: u => 400 + 200 * u - 300 * u * u, v0: 'u', v1: 'a', vib: 0.07, breath: 0.4 }), 0.6),
  ],
  cough: () => { let o; o = buf(0.6); for (let i = 0; i < 3; i++) { hiss(o, { at: i * 0.17, dur: 0.13, f0: 900, f1: 500, q: 1.5, a: 1, dec: 18, seed: i + 4, att: 0.01 }); voice(o, { at: i * 0.17, dur: 0.1, f0: 170, f1: 120, v0: 'o', a: 0.25, breath: 1.5 }); }
  return finish(o, 0.7, 2); },
  // ui + stingers
  click: () => { let o; o = buf(0.08); tone(o, { dur: 0.07, f0: 600, f1: 1000, a: 0.6, dec: 40 }); return finish(o, 0.4, 1); },
  count: () => { let o; o = buf(0.25); brass(o, 0, 0.2, 67, 0.5); return finish(o, 0.5); },
  go: () => { let o; o = buf(0.7); [67, 72, 76, 79].forEach(m => brass(o, 0, 0.6, m, 0.25, { dec: 3 })); return finish(o, 0.7); },
  fanfare: () => { let o; o = buf(1.8); [[0, 60, 0.14], [0.15, 60, 0.14], [0.3, 60, 0.14], [0.45, 65, 0.5], [0.8, 64, 0.14], [0.95, 65, 0.14], [1.1, 69, 0.65]].forEach(([t, m, d]) => { brass(o, t, d, m + 7, 0.3); brass(o, t, d, m, 0.2); });
  return finish(o, 0.75); },
  // sad trombone, naturally
  sad: () => { let o; o = buf(2.0); [[0, 58, 0.36], [0.38, 57, 0.36], [0.76, 56, 0.36]].forEach(([t, m, d]) => brass(o, t, d, m, 0.4, { bright: 4, dec: 4 }));
  brass(o, 1.14, 0.85, 55, 0.4, { vib: 0.025, bright: 4, dec: 2, bend: -0.03 }); return finish(o, 0.6); },
  respawn: () => { let o; o = buf(0.5); tone(o, { dur: 0.45, f0: 300, f1: 1200, a: 0.4, dec: 5, vib: 0.05, vibHz: 18 }); return finish(o, 0.45, 1); },
  applause: () => { let o; o = buf(1.2); { const r = rng(2); for (let i = 0; i < 60; i++) hiss(o, { at: r() * 1.0, dur: 0.03, f0: 1000 + r() * 2000, q: 1, a: 0.5 * Math.sin((i / 60) * 3 + 0.3) + 0.3, dec: 90, seed: i }); } return finish(o, 0.5, 1); },
};
export function makeBank() {
  return Object.fromEntries(Object.entries(BANK).map(([k, v]) => [k, Array.isArray(v) ? v.map(f => f()) : v()]));
}
export { tone, hiss, brass, voice, SVF, hz, mixIn, finish };
