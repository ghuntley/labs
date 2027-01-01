// Offline synthesis for every effect and music layer. Pure DSP into
// Float32Arrays, so it runs in a worker, in Node and for offline mixing.

export const SR = 32000;
export const BPM = 120;
const TAU = Math.PI * 2;
export const hz = n => 440 * Math.pow(2, (n - 69) / 12);

export function rand(seed = 1) {
  let s = (seed * 2654435761) >>> 0 || 7;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 2147483648 - 1; };
}

// Zero-delay-feedback state variable filter.
class Filt {
  constructor(f = 1000, q = 0.707) { this.a = 0; this.b = 0; this.set(f, q); }
  set(f, q = this.q) {
    this.q = q;
    const g = Math.tan(Math.PI * Math.min(Math.max(f, 10), SR * 0.45) / SR);
    this.k = 1 / q; this.a1 = 1 / (1 + g * (g + this.k)); this.a2 = g * this.a1; this.a3 = g * this.a2;
    return this;
  }
  run(x) {
    const v3 = x - this.b, v1 = this.a1 * this.a + this.a2 * v3, v2 = this.b + this.a2 * this.a + this.a3 * v3;
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b;
    this.L = v2; this.B = v1; this.H = x - this.k * v1 - v2;
    return this;
  }
  lp(x) { return this.run(x).L; }
  bp(x) { return this.run(x).B; }
  hp(x) { return this.run(x).H; }
}

function blep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
class Osc {
  constructor(p = 0) { this.p = p; }
  adv(f) { const d = this.d = f / SR; this.p += d; if (this.p >= 1) this.p -= Math.floor(this.p); return this.p; }
  saw(f) { const p = this.adv(f); return 2 * p - 1 - blep(p, this.d); }
  sq(f, w = 0.5) { const p = this.adv(f); let q = p - w; if (q < 0) q += 1; return (p < w ? 1 : -1) + blep(p, this.d) - blep(q, this.d); }
  sin(f) { return Math.sin(this.adv(f) * TAU); }
  tri(f) { return 1 - 4 * Math.abs(this.adv(f) - 0.5); }
}

const buf = sec => new Float32Array(Math.max(1, Math.round(sec * SR)));
const sat = x => x > 3 ? 1 : x < -3 ? -1 : x * (27 + x * x) / (27 + 9 * x * x); // cheap tanh
function norm(b, peak = 0.9) {
  let m = 1e-6; for (let i = 0; i < b.length; i++) { const a = Math.abs(b[i]); if (a > m) m = a; }
  const k = peak / m; for (let i = 0; i < b.length; i++) b[i] *= k;
  return b;
}
function tail(b, sec = 0.02) { const n = Math.min(b.length, Math.round(sec * SR)); for (let i = 0; i < n; i++) b[b.length - 1 - i] *= i / n; return b; }
function loop(b, sec) {
  const n = Math.round(sec * SR), x = b.length - n, o = b.slice(0, n);
  for (let i = 0; i < x; i++) { const t = i / x; o[i] = b[i] * Math.sqrt(t) + b[n + i] * Math.sqrt(1 - t); }
  return o;
}
function mix(dst, src, at = 0, g = 1) { const o = Math.round(at * SR); for (let i = 0; i < src.length && o + i < dst.length; i++) dst[o + i] += src[i] * g; return dst; }
function wrap(dst, src, at, g = 1) { const n = dst.length; let o = ((Math.round(at * SR) % n) + n) % n; for (let i = 0; i < src.length; i++) { dst[o] += src[i] * g; if (++o === n) o = 0; } return dst; }
const gen = (sec, fn) => { const b = buf(sec); for (let i = 0; i < b.length; i++) b[i] = fn(i / SR, i / b.length, i); return b; };

// Schroeder reverb. With wrap, the tail folds back into the loop.
function reverb(b, wet, { size = 1, damp = 0.4, looped = false, spread = 0 } = {}) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491].map(n => ({ d: new Float32Array(Math.round((n + spread) * SR / 44100 * size)), i: 0, f: 0 }));
  const aps = [556, 441, 341].map(n => ({ d: new Float32Array(Math.round((n + spread) * SR / 44100)), i: 0 }));
  const out = new Float32Array(b.length), fb = 0.84;
  const passes = looped ? 2 : 1;
  for (let pass = 0; pass < passes; pass++) {
    const start = looped && pass === 0 ? Math.max(0, b.length - SR * 3) : 0;
    for (let i = start; i < b.length; i++) {
      const x = b[i] * 0.15; let y = 0;
      for (let c = 0; c < 6; c++) { const C = combs[c], o = C.d[C.i]; C.f = o * (1 - damp) + C.f * damp; C.d[C.i] = x + C.f * fb; if (++C.i === C.d.length) C.i = 0; y += o; }
      for (let c = 0; c < 3; c++) { const A = aps[c], o = A.d[A.i]; A.d[A.i] = y + o * 0.5; y = o - y; if (++A.i === A.d.length) A.i = 0; }
      out[i] = y;
    }
  }
  for (let i = 0; i < b.length; i++) b[i] += out[i] * wet;
  return b;
}
function echo(b, sec, fb, wet, looped = true) {
  const n = Math.round(sec * SR), d = new Float32Array(n), L = b.length; let j = 0, f = 0;
  const src = b.slice();
  for (let pass = looped ? 0 : 1; pass < 2; pass++) for (let i = pass ? 0 : Math.max(0, L - SR * 4); i < L; i++) {
    const o = d[j]; f += (o - f) * 0.35; d[j] = src[i] + f * fb; if (++j === n) j = 0;
    if (pass) b[i] = src[i] + o * wet;
  }
  return b;
}

// ================================================================= effects
function noise(sec, { f0 = 3000, f1 = 300, q = 0.8, mode = 'lp', att = 0.002, dec = 5, sweep = 5, seed = 1, shape = null }) {
  const r = rand(seed), F = new Filt(f0, q);
  return tail(gen(sec, (t, u, i) => {
    if ((i & 15) === 0) F.set(f1 + (f0 - f1) * Math.exp(-u * sweep), q);
    const e = shape ? shape(u) : Math.min(1, t / att) * Math.exp(-u * dec);
    return F[mode](r()) * e;
  }));
}
function tone(sec, f0, f1 = f0, { wave = 'sin', att = 0.002, dec = 5, sweep = 5, drive = 0, vib = 0, vibHz = 6, shape = null, lin = false } = {}) {
  const o = new Osc();
  return tail(gen(sec, (t, u) => {
    let f = lin ? f0 * Math.pow(f1 / f0, u) : f1 + (f0 - f1) * Math.exp(-u * sweep);
    if (vib) f *= 1 + vib * Math.sin(t * vibHz * TAU);
    let v = o[wave](f); if (drive) v = sat(v * drive);
    return v * (shape ? shape(u) : Math.min(1, t / att) * Math.exp(-u * dec));
  }));
}
function whoosh(sec, lo, hi, seed, peak = 0.45, q = 1.4) {
  const r = rand(seed), F = new Filt(lo, q);
  return tail(gen(sec, (t, u, i) => {
    const e = u < peak ? (u / peak) ** 2 : ((1 - u) / (1 - peak)) ** 2;
    if ((i & 15) === 0) F.set(lo + (hi - lo) * e, q);
    return F.bp(r()) * e;
  }));
}
// FM bell, tuned to the score's key
function bell(f, sec = 0.6, ratio = 3.5, idx = 2) {
  let a = 0, b = 0;
  return tail(gen(sec, (t, u) => { a += f / SR * TAU; b += f * ratio / SR * TAU; return Math.sin(a + Math.sin(b) * idx * Math.exp(-t * 12)) * Math.min(1, t / 0.002) * Math.exp(-t * (5 / sec)); }));
}
function arp(notes, gap, sec = 0.5, fn = bell) { const b = buf(gap * notes.length + sec); notes.forEach((n, i) => mix(b, fn(hz(n), sec), i * gap, 0.6)); return b; }
function stab(notes, sec, { cut = 3000, dec = 4, att = 0.005, drive = 1.5 } = {}) {
  const os = notes.flatMap((n, i) => [[new Osc(i * 0.13), hz(n) * 1.004], [new Osc(i * 0.31), hz(n) * 0.996]]), F = new Filt(cut, 1);
  return tail(gen(sec, (t, u, i) => {
    if ((i & 15) === 0) F.set(200 + cut * Math.exp(-u * 4), 1.2);
    let v = 0; for (const [o, f] of os) v += o.saw(f);
    return F.lp(sat(v / os.length * drive * 2)) * Math.min(1, t / att) * Math.exp(-u * dec);
  }));
}
function verb(b, wet = 0.5, extra = 0.6) { const o = new Float32Array(b.length + Math.round(extra * SR)); o.set(b); return tail(reverb(o, wet), 0.2); }

function crunch(sec, seed, weight = 1) {
  const b = buf(sec), r = rand(seed + 40);
  mix(b, tone(sec, 130, 38, { dec: 6, sweep: 8, drive: 3 }), 0, 0.9 * weight);
  mix(b, noise(sec, { f0: 6000, f1: 300, dec: 5, seed }), 0, 0.9);
  // metal partials and debris
  for (let k = 0; k < 7; k++) { const f = 300 + (r() + 1) * 900; mix(b, tone(0.3 + (r() + 1) * 0.2, f, f * 0.93, { wave: 'sq', dec: 7, sweep: 3 }), (r() + 1) * 0.06 * sec, 0.05); }
  for (let k = 0; k < 14; k++) mix(b, noise(0.05, { f0: 5000, f1: 1500, mode: 'bp', q: 2, dec: 6, seed: seed * 31 + k }), (r() + 1) * 0.35 * sec, 0.5 * (r() + 1.2));
  for (let i = 0; i < b.length; i++) b[i] = sat(b[i] * 1.1) * Math.exp(-i / SR * 2.5);
  return tail(b, 0.1);
}
function boom(sec, seed) {
  const b = buf(sec), r = rand(seed), F = new Filt(2000, 0.7), G = new Filt(2500, 1);
  let br = 0, cr = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR, u = i / b.length;
    if ((i & 15) === 0) F.set(120 + 3500 * Math.exp(-t * 5), 0.8);
    const n = r(); br = br * 0.97 + n * 0.12;
    if (r() > 0.9992 - 0.002 * (1 - u)) cr = 1; cr *= 0.996;
    b[i] = sat((F.lp(n) * 1.4 * Math.exp(-t * 3.2) + br * 2.2 * Math.exp(-t * 1.8 / sec * 1.5) + G.bp(n) * cr * 0.6) * 1.5) * Math.min(1, t / 0.003);
  }
  mix(b, tone(sec, 90, 30, { dec: 5, sweep: 6, drive: 2 }), 0, 0.8);
  mix(b, crunch(0.7, seed + 3, 0.6), 0, 0.5);
  return tail(b, 0.3);
}

// A flat-twelve at a steady 3600 rpm: 360 firing pulses a second would be
// too buzzy, so voice the half-order growl and its harmonics.
function engine() {
  const sec = 2, f = 60, r = rand(5), F = new Filt(900, 1.1), G = new Filt(2400, 2);
  const o1 = new Osc(), o2 = new Osc(0.3), o3 = new Osc(0.6), o4 = new Osc();
  const b = gen(sec + 0.2, (t) => {
    const pulse = Math.sin(t * TAU * 15) * 0.5 + Math.sin(t * TAU * 30 + 1) * 0.3;
    let v = o1.saw(f) * 0.6 + o2.saw(f * 2) * 0.5 + o3.sq(f * 1.5, 0.3) * 0.25 + o4.saw(f * 3) * 0.25;
    v = sat(v * (1.6 + pulse * 0.8));
    return F.lp(v) * 0.8 + G.bp(v + r() * 0.4) * 0.12 * (1 + pulse);
  });
  return norm(loop(b, sec), 0.8);
}
function wind() {
  const r = rand(8), F = new Filt(700, 0.6), G = new Filt(250, 0.7);
  return norm(loop(gen(3.3, (t, u, i) => { if ((i & 31) === 0) F.set(650 + 200 * Math.sin(t * 2.1), 0.7); const n = r(); return F.bp(n) + G.lp(n) * 0.8; }), 3), 0.7);
}
function siren() {
  // two-second wail, seamless
  const o = new Osc(), p = new Osc(), F = new Filt(1800, 1.2), sec = 4;
  const b = gen(sec, (t) => {
    const u = (t % 4) / 4, s = u < 0.4 ? Math.sin(u / 0.4 * Math.PI / 2) : Math.cos((u - 0.4) / 0.6 * Math.PI / 2);
    const f = 620 + 760 * s;
    return F.bp(o.sq(f, 0.4) * 0.6 + p.tri(f * 2) * 0.4);
  });
  return norm(b, 0.4);
}
function rushLoop() {
  const r = rand(12), F = new Filt(1200, 3), os = [0, 1, 2, 3].map(i => new Osc(i / 4)), G = new Filt(500, 1);
  return norm(loop(gen(2.3, (t, u, i) => {
    if ((i & 31) === 0) F.set(1400 + 700 * Math.sin(t * TAU), 2.5);
    let v = 0; os.forEach((o, k) => { v += o.saw(hz(48) * (1 + (k - 1.5) * 0.012) * (k === 3 ? 2 : 1)); });
    return F.bp(r()) * 1.2 + G.lp(sat(v)) * 0.5;
  }), 2), 0.7);
}
function skid() {
  const r = rand(21), F = new Filt(1100, 6), G = new Filt(1700, 8), o = new Osc();
  let w = 0;
  return norm(loop(gen(1.7, (t, u, i) => {
    w = w * 0.999 + r() * 0.02;
    if ((i & 31) === 0) { F.set(1050 + w * 300, 7); G.set(1650 + w * 400, 9); }
    const n = r(); return F.bp(n) + G.bp(n) * 0.6 + o.tri(1000 + w * 200) * 0.05;
  }), 1.5), 0.6);
}
function rotor() {
  const r = rand(31), F = new Filt(400, 1), o = new Osc();
  return norm(gen(2, (t) => { const ph = (t * 11) % 1, e = Math.exp(-ph * 7); return F.lp(r()) * e * 2 + o.sin(55) * e * 0.5 + Math.sin(t * TAU * 880) * 0.01; }), 0.7);
}
function grind() {
  const r = rand(41), F = new Filt(3200, 3), G = new Filt(900, 2);
  let m = 0;
  return norm(loop(gen(1.2, (t, u, i) => { if ((i & 255) === 0) m = 0.5 + 0.5 * r(); const n = r(); return (F.bp(n) + G.bp(n)) * m; }), 1), 0.6);
}

const C5 = 72;
export const SFX = {
  uiMove: () => norm(tone(0.05, 900, 1200, { wave: 'tri', dec: 5 }), 0.35),
  uiOk: () => norm(verb(arp([C5, C5 + 7], 0.05, 0.18, (f, s) => tone(s, f, f, { wave: 'tri', dec: 6 })), 0.3, 0.2), 0.5),
  uiBack: () => norm(arp([C5, C5 - 5], 0.05, 0.12, (f, s) => tone(s, f, f, { wave: 'tri', dec: 6 })), 0.4),
  pass1: () => norm(whoosh(0.45, 250, 1800, 1, 0.4), 0.7),
  pass2: () => norm(whoosh(0.5, 200, 1400, 2, 0.35), 0.7),
  pass3: () => norm(whoosh(0.4, 300, 2200, 3, 0.45), 0.7),
  close: () => norm(mix(whoosh(0.5, 400, 4000, 4, 0.3, 2), bell(hz(84), 0.4, 2, 1.5), 0.1, 0.25), 0.8),
  wisp: () => norm(mix(bell(hz(C5), 0.35, 2, 1.2), tone(0.2, hz(C5 + 12), hz(C5 + 12), { dec: 8 }), 0, 0.3), 0.5),
  charged: () => norm(arp([79, 84], 0.06, 0.25, (f, s) => bell(f, s, 2, 1)), 0.4),
  refuse: () => norm(mix(tone(0.09, 140, 120, { wave: 'sq', dec: 3 }), tone(0.1, 110, 100, { wave: 'sq', dec: 4 }), 0, 0.5), 0.3),
  surge: () => {
    const b = buf(1.4);
    mix(b, tone(1.0, 160, 40, { dec: 4, sweep: 5, drive: 4 }), 0, 0.9);
    mix(b, noise(1.3, { f0: 400, f1: 5000, mode: 'bp', q: 1.5, sweep: 4, att: 0.01, dec: 3.5, seed: 9 }), 0, 0.9);
    mix(b, tone(0.9, 110, 880, { wave: 'saw', lin: true, shape: u => Math.sin(u * Math.PI) * 0.5, drive: 2 }), 0, 0.25);
    mix(b, stab([48, 55, 60, 63], 1.2, { cut: 4000, dec: 3.5, drive: 3 }), 0, 0.6);
    return norm(verb(b, 0.4, 0.5), 0.95);
  },
  surgeEnd: () => norm(mix(noise(0.7, { f0: 3500, f1: 200, mode: 'bp', q: 1.2, dec: 4, seed: 10 }), tone(0.6, 400, 70, { wave: 'tri', dec: 4, sweep: 3 }), 0, 0.3), 0.5),
  vanish: () => {
    const b = buf(0.9);
    mix(b, tone(0.7, 1800, 180, { dec: 4, sweep: 4, vib: 0.08, vibHz: 22 }), 0, 0.5);
    mix(b, tone(0.7, 900, 2400, { lin: true, shape: u => Math.sin(u * Math.PI), vib: 0.05, vibHz: 13 }), 0, 0.25);
    mix(b, noise(0.8, { f0: 7000, f1: 800, mode: 'bp', q: 3, dec: 4, seed: 11 }), 0, 0.8);
    mix(b, tone(0.4, 120, 45, { dec: 5 }), 0, 0.6);
    return norm(verb(b, 0.8, 0.7), 0.8);
  },
  appear: () => norm(verb(mix(tone(0.35, 200, 900, { lin: true, shape: u => u * u * (1 - u) * 6 }), noise(0.35, { f0: 600, f1: 5000, mode: 'bp', q: 2, shape: u => u * u * (1 - u) * 6, seed: 13 }), 0, 0.8), 0.5, 0.4), 0.55),
  phase: () => norm(mix(whoosh(0.4, 600, 5000, 14, 0.3, 3), tone(0.4, 600, 1500, { lin: true, dec: 5, vib: 0.1, vibHz: 30 }), 0, 0.3), 0.6),
  perfect: () => {
    const b = buf(1.6);
    mix(b, tone(1.4, 110, 32, { dec: 3.5, sweep: 4, drive: 2 }), 0, 0.9);
    mix(b, arp([84, 87, 91, 96], 0.045, 1.0), 0, 0.5);
    mix(b, noise(1.2, { f0: 8000, f1: 2000, mode: 'hp', dec: 4, seed: 15 }), 0, 0.15);
    return norm(verb(b, 0.8, 0.8), 0.9);
  },
  crash: () => norm(crunch(0.9, 1, 1.2), 0.6),
  crash2: () => norm(crunch(0.9, 2, 1.2), 0.6),
  smash: () => norm(crunch(0.6, 3, 0.8), 0.8),
  smash2: () => norm(crunch(0.6, 4, 0.8), 0.8),
  bump: () => norm(mix(tone(0.2, 140, 60, { dec: 6, drive: 2 }), noise(0.15, { f0: 2500, f1: 500, dec: 6, seed: 5 }), 0, 0.6), 0.6),
  clip: () => norm(noise(0.25, { f0: 5000, f1: 2500, mode: 'bp', q: 3, dec: 5, seed: 6 }), 0.5),
  boom: () => norm(boom(1.8, 1), 0.95),
  boom2: () => norm(boom(1.8, 2), 0.95),
  thud: () => norm(mix(tone(0.35, 100, 40, { dec: 6, drive: 2 }), noise(0.3, { f0: 1500, f1: 200, dec: 6, seed: 7 }), 0, 0.7), 0.7),
  // warnings: each threat has its own voice
  warnSide: () => { const b = buf(0.7); for (let i = 0; i < 3; i++) mix(b, tone(0.16, 700, 1300, { wave: 'sq', lin: true, shape: u => Math.sin(u * Math.PI) }), i * 0.2, 0.5); return norm(lowpass(b, 3000), 0.3); },
  warnRam: () => { const b = buf(0.85); for (let i = 0; i < 6; i++) mix(b, tone(0.1, 500 + i * 90, 700 + i * 120, { wave: 'saw', lin: true, shape: u => Math.sin(u * Math.PI) }), i * 0.13, 0.5); return norm(lowpass(b, 2800), 0.4); },
  warnCheck: () => { const b = buf(0.8); for (let i = 0; i < 2; i++) { mix(b, tone(0.3, 415, 415, { wave: 'sq', shape: u => Math.min(1, u * 20) * (1 - u * 0.5) }), i * 0.38, 0.4); mix(b, tone(0.3, 523, 523, { wave: 'sq', shape: u => Math.min(1, u * 20) * (1 - u * 0.5) }), i * 0.38, 0.4); } return norm(lowpass(b, 2200), 0.35); },
  warnDrop: () => { const b = buf(0.8); for (let i = 0; i < 3; i++) mix(b, tone(0.18, 220, 180, { wave: 'saw', dec: 3, drive: 3 }), i * 0.25, 0.6); return norm(lowpass(b, 1500), 0.5); },
  warnFlare: () => norm(mix(tone(1.0, 2400, 500, { lin: true, shape: u => 0.3 + u * 0.7 }), noise(1.0, { f0: 6000, f1: 3000, mode: 'bp', q: 2, shape: u => u, seed: 16 }), 0, 0.4), 0.3),
  zap: () => norm(mix(mix(noise(0.6, { f0: 8000, f1: 400, dec: 5, seed: 17 }), tone(0.5, 1200, 60, { wave: 'saw', dec: 5, drive: 3 }), 0, 0.5), tone(0.5, 90, 40, { dec: 5 }), 0, 0.8), 0.8),
  strike: () => norm(mix(whoosh(0.4, 300, 1500, 18, 0.3), tone(0.4, 90, 160, { wave: 'saw', lin: true, dec: 3, drive: 3 }), 0, 0.4), 0.6),
  alarm: () => { const b = buf(0.9); for (let i = 0; i < 2; i++) { mix(b, stab([67, 73], 0.3, { cut: 2500, dec: 3 }), i * 0.32, 0.8); } return norm(verb(b, 0.3, 0.3), 0.6); },
  feintReady: () => norm(verb(arp([67, 72], 0.09, 0.4, (f, s) => bell(f, s, 1.5, 1.5)), 0.4, 0.3), 0.55),
  feint: () => {
    const b = buf(1.3);
    mix(b, skid().slice(0, SR * 0.5).map((v, i) => v * (1 - i / (SR * 0.5))), 0, 0.6);
    mix(b, tone(1.0, 60, 240, { wave: 'saw', lin: true, shape: u => Math.sin(u * Math.PI), drive: 4 }), 0, 0.4);
    mix(b, stab([56, 60, 63, 68], 1.1, { cut: 5000, dec: 3, drive: 3 }), 0.05, 0.7);
    mix(b, tone(0.8, 150, 40, { dec: 4, drive: 3 }), 0, 0.8);
    return norm(verb(lowpass(b, 6000), 0.4, 0.4), 0.95);
  },
  possess: () => {
    const b = buf(2.6);
    mix(b, tone(2.4, 80, 28, { dec: 3, sweep: 3, drive: 4 }), 0, 1);
    mix(b, stab([36, 48, 51, 55, 60, 62], 2.4, { cut: 5000, dec: 2.5, drive: 4 }), 0, 0.9);
    mix(b, noise(2.2, { f0: 6000, f1: 200, dec: 3.5, seed: 19 }), 0, 0.6);
    mix(b, tone(2.0, 1300, 500, { lin: true, shape: u => Math.sin(u * Math.PI), vib: 0.02 }), 0.1, 0.15);
    return norm(verb(b, 0.6, 0.8), 1);
  },
  possessWarn: () => norm(arp([84, 84, 84], 0.16, 0.12, (f, s) => tone(s, f, f, { wave: 'tri', dec: 4 })), 0.4),
  rift: () => {
    const b = buf(1.8);
    mix(b, noise(1.6, { f0: 300, f1: 6000, mode: 'bp', q: 4, sweep: 3, att: 0.05, dec: 2.5, seed: 20 }), 0, 1);
    [60, 66, 72, 78].forEach((n, i) => mix(b, tone(1.5, hz(n), hz(n + 12), { lin: true, shape: u => Math.sin(u * Math.PI), vib: 0.03, vibHz: 7 + i }), 0, 0.2));
    mix(b, tone(1.2, 100, 30, { dec: 3, drive: 2 }), 0, 0.8);
    return norm(verb(b, 0.9, 0.8), 0.9);
  },
  riftExit: () => norm(verb(mix(mix(noise(1.2, { f0: 6000, f1: 200, dec: 4, seed: 22 }), tone(1.0, 140, 35, { dec: 4, drive: 3 }), 0, 0.9), stab([48, 55, 63], 1.1, { dec: 3 }), 0, 0.6), 0.6, 0.6), 0.9),
  riftNear: () => norm(verb(tone(1.4, 300, 600, { lin: true, shape: u => Math.sin(u * Math.PI), vib: 0.06, vibHz: 5 }), 0.9, 0.6), 0.4),
  mult: () => norm(verb(arp([72, 75, 79, 84], 0.05, 0.35, (f, s) => bell(f, s, 2, 1.5)), 0.4, 0.3), 0.55),
  chainEnd: () => norm(arp([79, 72], 0.08, 0.2, (f, s) => tone(s, f, f * 0.98, { wave: 'tri', dec: 5 })), 0.3),
  dodge: () => norm(mix(whoosh(0.35, 500, 3000, 23, 0.3, 2), bell(hz(79), 0.3, 2, 1), 0.08, 0.3), 0.6),
  relic: () => norm(verb(arp([72, 79, 84, 87, 91], 0.05, 0.7), 0.6, 0.5), 0.7),
  cover: () => norm(verb(arp([67, 74, 79], 0.08, 0.6, (f, s) => bell(f, s, 2, 1)), 0.6, 0.5), 0.6),
  clear: () => { const b = buf(2.2); [[0, [56, 60, 63]], [0.25, [58, 62, 65]], [0.5, [60, 63, 67, 72]]].forEach(([t, n], i) => mix(b, stab(n, i === 2 ? 1.6 : 0.3, { cut: 3500, dec: 3 }), t, 0.8)); mix(b, arp([84, 87, 91, 96], 0.07, 0.8), 0.5, 0.3); return norm(verb(b, 0.6, 0.6), 0.85); },
  busted: () => { const b = buf(2.6); mix(b, boom(2.2, 9), 0, 0.8); mix(b, tone(2.4, 440, 40, { wave: 'saw', lin: true, dec: 2.5, drive: 2 }), 0, 0.25); return norm(verb(lowpass(b, 5000), 0.5, 0.5), 1); },
  escape: () => { const b = buf(3.5); mix(b, tone(3, 90, 30, { dec: 3, drive: 2 }), 0, 0.8); mix(b, stab([48, 55, 60, 63, 67, 74], 3.4, { cut: 4000, dec: 2.2, att: 0.02 }), 0, 0.9); mix(b, arp([72, 79, 84, 86, 87, 91, 96], 0.09, 1.4), 0.1, 0.35); return norm(verb(b, 0.8, 1), 1); },
  thunder: () => { const r = rand(77), F = new Filt(300, 0.7); let m = 0.5, br = 0; return norm(tail(gen(3.5, (t, u, i) => { if ((i & 1023) === 0) m = 0.4 + Math.abs(r()); br = br * 0.98 + r() * 0.1; return (F.lp(r()) + br) * m * Math.min(1, t / 0.08) * Math.exp(-t * 1.3); }), 0.5), 0.8); },
  tick: () => norm(tone(0.15, hz(72), hz(72), { wave: 'sq', dec: 5 }), 0.3),
  go: () => norm(verb(stab([60, 67, 72, 75], 0.9, { cut: 5000, dec: 3.5, drive: 2.5 }), 0.5, 0.4), 0.7),
  heart: () => norm(mix(mix(buf(0.6), tone(0.18, 70, 45, { dec: 5, drive: 2 }), 0, 1), tone(0.18, 65, 42, { dec: 5, drive: 2 }), 0.22, 0.7), 0.8),
  hit: () => norm(verb(mix(mix(tone(1.6, 120, 30, { dec: 3.5, drive: 4 }), noise(1.6, { f0: 5000, f1: 150, dec: 4, seed: 50 }), 0, 0.7), stab([36, 48, 55], 1.5, { cut: 3000, dec: 3, drive: 4 }), 0, 0.7), 0.6, 0.8), 1),
  riser: () => norm(mix(noise(2, { f0: 300, f1: 7000, mode: 'bp', q: 2, sweep: 2, shape: u => u * u, seed: 51 }), tone(2, 130, 1040, { wave: 'saw', lin: true, shape: u => u * u * 0.3 }), 0, 0.5), 0.7),
  engine, wind, siren, rush: rushLoop, skid, rotor, grind,
};
export const LOOPS = ['engine', 'wind', 'siren', 'rush', 'skid', 'rotor', 'grind'];
function lowpass(b, f) { const F = new Filt(f, 0.7); for (let i = 0; i < b.length; i++) b[i] = F.lp(b[i]); return b; }

// =================================================================== score
// 120 BPM, C minor. An original French-electro night drive: pulsing
// open-fifth arpeggios, a gliding theremin line, sustained distorted bass
// pumping under a four-on-the-floor kick, and a wailing lead.

const BEAT = 60 / BPM, BAR = BEAT * 4, S16 = BEAT / 4;
export const BARS = 16;
export const STEMS = ['base', 'drums', 'bass', 'lead', 'rush'];

// [root midi, chord tones]
const CH = { Cm: [36, [0, 3, 7, 10]], Ab: [32, [0, 4, 7, 11]], Fm: [29, [0, 3, 7, 10]], Bb: [34, [0, 4, 7, 9]], Eb: [39, [0, 4, 7, 11]], Gm: [31, [0, 3, 7, 10]], G: [31, [0, 4, 7, 10]] };
export const SONGS = {
  // Malibu / Point Mugu
  coast: { prog: ['Cm', 'Cm', 'Ab', 'Ab', 'Eb', 'Eb', 'Bb', 'Bb', 'Cm', 'Cm', 'Ab', 'Ab', 'Fm', 'Fm', 'G', 'G'], arp: [0, 2, 4, 2, 1, 2, 4, 5], seed: 1,
    lead: [[0, 79, 3], [3, 75, 1], [4, 74, 2], [6, 75, 2], [8, 72, 6], [14, 75, 2], [16, 79, 3], [19, 82, 1], [20, 79, 4], [24, 77, 6], [30, 74, 2],
      [32, 79, 3], [35, 84, 1], [36, 82, 2], [38, 79, 2], [40, 80, 4], [44, 79, 2], [46, 75, 2], [48, 77, 4], [52, 80, 4], [56, 79, 6], [62, 74, 2]] },
  // Big Sur / Cypress Fog
  cliffs: { prog: ['Ab', 'Ab', 'Bb', 'Bb', 'Cm', 'Cm', 'Gm', 'Gm', 'Ab', 'Ab', 'Bb', 'Bb', 'Fm', 'Fm', 'G', 'G'], arp: [0, 4, 2, 4, 1, 4, 2, 5], seed: 2,
    lead: [[0, 75, 4], [4, 72, 2], [6, 75, 2], [8, 77, 6], [14, 74, 2], [16, 79, 4], [20, 75, 2], [22, 79, 2], [24, 82, 6], [30, 79, 2],
      [32, 84, 4], [36, 82, 2], [38, 80, 2], [40, 77, 4], [44, 82, 4], [48, 80, 4], [52, 77, 4], [56, 74, 4], [60, 71, 4]] },
  // The Last Fence
  fence: { prog: ['Cm', 'Cm', 'Cm', 'Ab', 'Cm', 'Cm', 'Bb', 'G', 'Fm', 'Fm', 'Cm', 'Cm', 'Ab', 'Bb', 'G', 'G'], arp: [0, 0, 4, 0, 2, 0, 4, 3], seed: 3, hard: true,
    lead: [[0, 72, 2], [2, 72, 1], [3, 75, 1], [4, 79, 4], [8, 78, 1], [9, 79, 3], [12, 80, 4], [16, 79, 2], [18, 79, 1], [19, 82, 1], [20, 84, 4], [24, 82, 4], [28, 83, 4],
      [32, 84, 6], [38, 80, 2], [40, 79, 6], [46, 75, 2], [48, 80, 4], [52, 82, 4], [56, 83, 6], [62, 79, 2]] },
};

function drumsKit() {
  const kick = gen(0.42, (() => { let p = 0; const r = rand(3); return (t) => { const f = 46 + 130 * Math.exp(-t * 32); p += f / SR * TAU; return sat(Math.sin(p) * 2.2 * Math.exp(-t * 7)) * Math.min(1, t / 0.001) + r() * 0.25 * Math.exp(-t * 400); }; })());
  tail(kick, 0.05);
  // gated snare: body, noise and a hard-cut room
  const snare = buf(0.32);
  mix(snare, tone(0.2, 240, 170, { dec: 6, wave: 'tri' }), 0, 0.7);
  mix(snare, noise(0.32, { f0: 7000, f1: 2500, mode: 'bp', q: 0.6, shape: u => Math.exp(-u * 3) * (u < 0.7 ? 1 : Math.max(0, 1 - (u - 0.7) * 8)) + Math.exp(-u * 30), seed: 4 }), 0, 0.8);
  for (const d of [0, 0.011, 0.022]) mix(snare, noise(0.08, { f0: 1800, f1: 1200, mode: 'bp', q: 1.5, dec: 6, seed: 60 + d * 1000 }), d, 0.7);
  const hat = noise(0.05, { f0: 9000, f1: 8000, mode: 'hp', dec: 6, seed: 5 });
  const open = noise(0.22, { f0: 8000, f1: 7000, mode: 'hp', dec: 4, seed: 6 });
  const crash = noise(1.8, { f0: 7000, f1: 4000, mode: 'hp', dec: 4, seed: 7 });
  const tom = f => tone(0.3, f * 1.6, f, { dec: 5, sweep: 6, drive: 2 });
  return { kick: norm(kick, 1), snare: norm(snare, 1), hat: norm(hat, 1), open: norm(open, 1), crash: norm(crash, 1), toms: [tom(160), tom(120), tom(90)] };
}

// sidechain envelope from the kick grid
function pump(b, depth = 0.7, rel = 0.28) {
  const n = Math.round(BEAT * SR);
  const env = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / SR, u = Math.min(1, t / rel); env[i] = 1 - depth * (1 - u * u * (3 - 2 * u)); }
  for (let i = 0; i < b.length; i++) b[i] *= env[i % n];
  return b;
}

function pluckNote(f, cut, len = 0.3, bright = 1) {
  const a = new Osc(0.1), b = new Osc(0.6), F = new Filt(cut, 1.6);
  return tail(gen(len, (t, u, i) => {
    if ((i & 15) === 0) F.set(180 + cut * Math.exp(-t * 16) * bright, 1.8);
    const v = a.saw(f) * 0.6 + b.sq(f * 1.006, 0.35) * 0.4;
    return F.lp(v) * Math.min(1, t / 0.003) * Math.exp(-t * 9);
  }));
}
function chordTones(name, base = 60) {
  const [root, iv] = CH[name]; let r = root; while (r < base - 5) r += 12; while (r > base + 6) r -= 12;
  return [r, r + iv[1], r + iv[2], r + iv[3], r + 12, r + 12 + iv[1], r + 12 + iv[2]];
}

function padChord(L, R, at, notes, dur, g, cut) {
  const n = Math.round((dur + 0.6) * SR), o = Math.round(at * SR), len = L.length;
  notes.forEach((m, k) => {
    const f = hz(m);
    for (let v = 0; v < 2; v++) {
      const osc = new Osc((k * 0.37 + v * 0.5) % 1), F = new Filt(cut, 0.8), dst = v ? R : L, ff = f * (v ? 1.006 : 0.994);
      for (let i = 0; i < n; i++) {
        const t = i / SR, e = Math.min(1, t / 0.5) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.6) : 1);
        dst[(o + i) % len] += F.lp(osc.saw(ff)) * e * g;
      }
    }
  });
}

// monophonic gliding voice
function glide(notes, total, { g = 0.3, port = 0.08, vib = 0.008, wave = 'sin', cut = 3000, drive = 0, att = 0.03, rel = 0.15, detune = 0 }) {
  const b = new Float32Array(total), o = new Osc(), o2 = new Osc(0.5), F = new Filt(cut, 1);
  let f = hz(notes[0][1]);
  const k = 1 - Math.exp(-1 / (port * SR));
  notes.forEach(([beat, m, len], idx) => {
    const s0 = Math.round(beat * BEAT * SR), n = Math.round((len * BEAT + rel) * SR), hold = len * BEAT, target = hz(m);
    const legato = idx > 0 && Math.abs(notes[idx - 1][0] + notes[idx - 1][2] - beat) < 0.01;
    const next = notes[idx + 1], into = next && Math.abs(beat + len - next[0]) < 0.01;
    if (!legato) f = target * 0.94;
    const N = into ? Math.round(hold * SR) : n;
    for (let i = 0; i < N; i++) {
      const t = i / SR; f += (target - f) * k;
      const ff = f * (1 + vib * Math.min(1, t / 0.4) * Math.sin(t * TAU * 5.5));
      let v = o[wave](ff); if (detune) v = v * 0.6 + o2[wave](ff * (1 + detune)) * 0.6;
      if (drive) v = sat(v * drive);
      if (wave !== 'sin') v = F.lp(v);
      const e = (legato ? 1 : Math.min(1, t / att)) * (t > hold ? Math.max(0, 1 - (t - hold) / rel) : 1);
      b[(s0 + i) % total] += v * e * g;
    }
  });
  return b;
}

function bassNote(f, dur, { cut = 900, drive = 4, g = 1 } = {}) {
  const a = new Osc(), b = new Osc(0.3), c = new Osc(), F = new Filt(cut, 1.3);
  return tail(gen(dur, (t, u, i) => {
    if ((i & 15) === 0) F.set(140 + cut * (0.35 + 0.65 * Math.exp(-t * 5)), 1.4);
    const v = sat((a.saw(f) + b.saw(f * 1.008)) * 0.5 * drive);
    return (F.lp(v) * 0.7 + c.sin(f) * 0.6) * Math.min(1, t / 0.004) * g;
  }), 0.03);
}

export function renderStem(name, stem) {
  const S = SONGS[name] || SONGS.coast, N = Math.round(BARS * BAR * SR);
  const r = rand(S.seed * 17);
  if (stem === 'base') {
    const L = new Float32Array(N), R = new Float32Array(N), A = new Float32Array(N), cache = new Map();
    for (let bar = 0; bar < BARS; bar++) {
      const tones = chordTones(S.prog[bar], 60);
      const open = Math.round((0.5 + 0.5 * Math.sin(bar / BARS * TAU - 1.5)) * 4);
      for (let i = 0; i < 8; i++) {
        const m = tones[S.arp[i]], key = m * 10 + open;
        if (!cache.has(key)) cache.set(key, pluckNote(hz(m), 1400 + open * 500, 0.32));
        wrap(A, cache.get(key), bar * BAR + i * BEAT / 2, i % 2 ? 0.2 : 0.27);
      }
      if (bar === 0 || S.prog[bar] !== S.prog[bar - 1]) {
        let len = 1; while (bar + len < BARS && S.prog[bar + len] === S.prog[bar]) len++;
        padChord(L, R, bar * BAR, [tones[0] - 12, tones[1], tones[2], tones[3]], len * BAR, 0.05, 1100);
      }
    }
    // ping-pong dotted eighths
    const d = Math.round(BEAT * 0.75 * SR), eL = new Float32Array(N), eR = new Float32Array(N);
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < N; i++) { const j = (i - d + N) % N; eL[i] = A[j] * 0.45 + eR[j] * 0.4; eR[i] = eL[j] * 0.7; }
    // slow theremin drift over the top
    const drift = []; for (let bar = 0; bar < BARS; bar += 2) { const t = chordTones(S.prog[bar], 72); drift.push([bar * 4, t[(bar / 2) % 2 ? 2 : 1] + 12, 8]); }
    const W = glide(drift, N, { g: 0.035, port: 0.5, vib: 0.01, att: 1.5, rel: 1 });
    for (let i = 0; i < N; i++) { L[i] += A[i] + eL[i] * 0.6 + W[i]; R[i] += A[i] + eR[i] * 0.6 + W[i]; }
    reverb(L, 0.5, { looped: true, size: 1.3 }); reverb(R, 0.5, { looped: true, size: 1.3, spread: 23 });
    return [L, R];
  }
  if (stem === 'drums') {
    const K = drumsKit(), b = new Float32Array(N);
    for (let bar = 0; bar < BARS; bar++) {
      const t0 = bar * BAR, fill = bar % 8 === 7;
      for (let q = 0; q < 4; q++) {
        wrap(b, K.kick, t0 + q * BEAT, 0.85);
        if (q % 2) wrap(b, K.snare, t0 + q * BEAT, 0.5);
        wrap(b, K.open, t0 + q * BEAT + BEAT / 2, 0.1);
        for (let s = 0; s < 4; s++) if (s % 2 || S.hard) wrap(b, K.hat, t0 + q * BEAT + s * S16, 0.07 + (s === 2 ? 0.05 : 0) + r() * 0.015);
      }
      if (bar % 2 === 1 && !fill) wrap(b, K.kick, t0 + 3.5 * BEAT, 0.5);
      if (bar % 8 === 0) wrap(b, K.crash, t0, 0.16);
      if (fill) for (let s = 0; s < 6; s++) wrap(b, s < 3 ? K.snare : K.toms[s - 3], t0 + (10 + s) * S16, 0.3 + s * 0.04);
    }
    for (let i = 0; i < N; i++) b[i] = sat(b[i] * 1.1);
    return [b];
  }
  if (stem === 'bass') {
    const b = new Float32Array(N), cache = new Map();
    const note = (m, dur, cut) => { const k = `${m}:${dur}:${cut}`; if (!cache.has(k)) cache.set(k, bassNote(hz(m), dur, { cut, drive: S.hard ? 7 : 4.5 })); return cache.get(k); };
    for (let bar = 0; bar < BARS; bar++) {
      let m = CH[S.prog[bar]][0]; if (m < 31) m += 12;
      const t0 = bar * BAR;
      if (S.hard) for (let i = 0; i < 8; i++) wrap(b, note(m + (i === 3 || i === 7 ? 12 : 0), BEAT / 2, 1300), t0 + i * BEAT / 2, 0.5);
      else if (bar % 2 === 0) wrap(b, note(m, BAR, 800), t0, 0.5);
      else { // gallop into the next chord
        wrap(b, note(m, BEAT * 2, 800), t0, 0.5);
        [0, 0, 12, 0, 0, 12, 7, 12].forEach((iv, i) => { if (i % 4 !== 0 || i === 4) wrap(b, note(m + iv, S16 * 0.95, 1200), t0 + BEAT * 2 + i * S16, 0.45); });
      }
    }
    pump(b, 0.85, 0.3);
    return [b];
  }
  if (stem === 'lead') {
    const b = glide(S.lead, N, { g: 0.16, port: 0.05, vib: 0.007, wave: 'saw', cut: S.hard ? 3600 : 2800, drive: S.hard ? 3 : 2, detune: 0.008, att: 0.02, rel: 0.2 });
    const sub = glide(S.lead.map(([t, m, l]) => [t, m - 12, l]), N, { g: 0.06, port: 0.05, wave: 'sq', cut: 1500 });
    for (let i = 0; i < N; i++) b[i] += sub[i];
    // a distant siren answers every eight bars
    const wail = gen(BAR * 2, (t, u) => { const s = Math.sin(u * Math.PI); return Math.sin(TAU * (700 * t + 500 * BAR * 2 * (u / 2 - Math.sin(u * TAU) / (2 * TAU)))) * s * s; });
    wrap(b, wail, 6 * BAR, 0.025); wrap(b, wail, 14 * BAR, 0.025);
    echo(b, BEAT * 0.75, 0.35, 0.35);
    reverb(b, 0.5, { looped: true, size: 1.2 });
    return [b];
  }
  // rush: rolling sixteenths and a noise lift for supernatural speed
  const b = new Float32Array(N), cache = new Map(), K = drumsKit();
  const pat = [0, 4, 2, 4, 5, 4, 2, 6, 0, 4, 2, 4, 6, 5, 4, 2];
  for (let bar = 0; bar < BARS; bar++) {
    const tones = chordTones(S.prog[bar], 72);
    for (let i = 0; i < 16; i++) {
      const m = tones[pat[i]];
      if (!cache.has(m)) cache.set(m, pluckNote(hz(m), 5000, 0.14));
      wrap(b, cache.get(m), bar * BAR + i * S16, i % 4 === 0 ? 0.2 : 0.14);
      if (i % 4) wrap(b, K.hat, bar * BAR + i * S16, 0.08);
    }
    if (bar % 4 === 3) wrap(b, noise(BAR, { f0: 500, f1: 8000, mode: 'bp', q: 1.5, sweep: 2, shape: u => u * u, seed: bar }), bar * BAR, 0.12);
    wrap(b, stab(tones.slice(0, 3).map(n => n - 12), 0.4, { cut: 3000, dec: 5 }), bar * BAR + BEAT * 1.5, 0.18);
    wrap(b, stab(tones.slice(0, 3).map(n => n - 12), 0.4, { cut: 3000, dec: 5 }), bar * BAR + BEAT * 3.5, 0.14);
  }
  echo(b, S16 * 3, 0.3, 0.3);
  pump(b, 0.5, 0.25);
  return [b];
}

// Fixed stem gains keep the balance identical in game and offline.
export const STEM_GAIN = { base: 0.75, drums: 0.45, bass: 0.5, lead: 0.42, rush: 1.1 };
