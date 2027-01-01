// Offline DSP: every sound effect and music stem is rendered here into
// Float32Arrays. No Web Audio dependency, so it runs in a worker or in Node.

export const SR = 32000;
const TAU = Math.PI * 2;
export const hz = n => 440 * 2 ** ((n - 69) / 12);

export function rng(seed = 1) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// State-variable filter (Chamberlin, double sampled for stability).
class SVF {
  constructor() { this.l = 0; this.b = 0; this.set(1000, 0.7); }
  set(f, q = 0.7) { this.f = 2 * Math.sin(Math.PI * Math.min(f, SR / 6.5) / (SR * 2)); this.q = 1 / q; return this; }
  run(x) {
    for (let i = 0; i < 2; i++) { this.l += this.f * this.b; this.h = x - this.l - this.q * this.b; this.b += this.f * this.h; }
    return this;
  }
  lp(x) { return this.run(x).l; }
  bp(x) { return this.run(x).b; }
  hp(x) { return this.run(x).h; }
}

const buf = sec => new Float32Array(Math.ceil(sec * SR));
function norm(b, peak = 0.9) {
  let m = 1e-6; for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i]));
  const k = peak / m; for (let i = 0; i < b.length; i++) b[i] *= k;
  return b;
}
function fadeOut(b, sec = 0.02) { const n = Math.min(b.length, Math.floor(sec * SR)); for (let i = 0; i < n; i++) b[b.length - 1 - i] *= i / n; return b; }
// Make a seamless loop by crossfading an extra tail into the head.
function loopify(b, n) {
  const out = b.slice(0, n), x = b.length - n;
  for (let i = 0; i < x; i++) { const t = i / x; out[i] = b[i] * Math.sqrt(t) + b[n + i] * Math.sqrt(1 - t); }
  return out;
}
const blep = (t, dt) => {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
};
class Osc {
  constructor(ph = 0) { this.p = ph; }
  step(f) { this.dt = f / SR; this.p += this.dt; if (this.p >= 1) this.p -= 1; return this.p; }
  saw(f) { const p = this.step(f); return 2 * p - 1 - blep(p, this.dt); }
  sq(f, w = 0.5) { const p = this.step(f); let v = p < w ? 1 : -1; v += blep(p, this.dt); v -= blep((p + 1 - w) % 1, this.dt); return v; }
  sin(f) { return Math.sin(this.step(f) * TAU); }
  tri(f) { const p = this.step(f); return 1 - 4 * Math.abs(p - 0.5); }
}

// ------------------------------------------------------------------ effects
function noiseHit(sec, { f0 = 4000, f1 = 200, curve = 3, decay = 4, attack = 0.002, q = 0.8, mode = 'lp', seed = 1, crackle = 0 }) {
  const b = buf(sec), r = rng(seed), F = new SVF();
  let cr = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR, u = i / b.length;
    if ((i & 15) === 0) F.set(f1 + (f0 - f1) * Math.exp(-u * curve * 2), q);
    let n = r() * 2 - 1;
    if (crackle) { if (r() < crackle * 0.002 * (1 - u)) cr = 1; cr *= 0.995; n *= 1 + cr * 3; }
    const env = Math.min(1, t / attack) * Math.exp(-u * decay) * (1 - u);
    b[i] = F[mode](n) * env;
  }
  return b;
}
function tone(sec, f0, f1, { decay = 5, wave = 'sin', attack = 0.002, sweep = 6, shape = 0 } = {}) {
  const b = buf(sec), o = new Osc();
  for (let i = 0; i < b.length; i++) {
    const t = i / SR, u = i / b.length, f = f1 + (f0 - f1) * Math.exp(-u * sweep);
    let v = o[wave](f);
    if (shape) v = Math.tanh(v * shape);
    b[i] = v * Math.min(1, t / attack) * Math.exp(-u * decay);
  }
  return fadeOut(b);
}
function mixIn(dst, src, at = 0, g = 1) { const o = Math.floor(at * SR); for (let i = 0; i < src.length && o + i < dst.length; i++) dst[o + i] += src[i] * g; return dst; }
const drive = (b, k) => { for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * k); return b; };

function boom(sec, size, seed) {
  const b = buf(sec), r = rng(seed);
  const F1 = new SVF(), F2 = new SVF(), F3 = new SVF().set(1800, 0.7);
  let brown = 0, rumble = 0, rt = 0, cr = 0, ph = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR, u = t / sec;
    const n = r() * 2 - 1;
    brown = (brown + n * 0.06) * 0.985;
    if ((i & 15) === 0) {
      F1.set(120 + 3200 * Math.exp(-t * (7 / size)), 0.9);
      F2.set(500 + 1500 * Math.exp(-t * 3), 0.6);
      if (r() < 0.02) rt = r();
    }
    rumble += (rt - rumble) * 0.002;
    if (r() < 0.004 * Math.exp(-t * 2.5)) cr = r();
    cr *= 0.993;
    ph += (32 + 90 * Math.exp(-t * 18)) / SR;
    const sub = Math.sin(ph * TAU) * Math.exp(-t * (5 / size));
    const body = F1.lp(n) * Math.exp(-t * (3.2 / size));
    const tail = F2.lp(brown * 3) * Math.exp(-t * (1.8 / size)) * (0.5 + rumble);
    const crack = F3.hp(n) * (Math.exp(-t * 40) * 0.8 + cr * 0.5 * Math.exp(-t * 1.5));
    b[i] = Math.tanh((sub * 1.3 + body * 1.6 + tail * 1.6 + crack * 0.6) * 1.4) * Math.min(1, t / 0.003) * Math.min(1, (1 - u) * 6);
  }
  return norm(b, 0.95);
}

function gunshot(seed) {
  const b = buf(0.16), r = rng(seed), F = new SVF().set(1400 + r() * 500, 1.1), L = new SVF().set(300, 1);
  let ph = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR, n = r() * 2 - 1;
    ph += (70 + 160 * Math.exp(-t * 60)) / SR;
    b[i] = Math.tanh((F.bp(n) * Math.exp(-t * 38) * 1.6 + L.lp(n) * Math.exp(-t * 25) * 2.5 + Math.sin(ph * TAU) * Math.exp(-t * 30) * 1.2 + n * Math.exp(-t * 300) * 0.5) * 1.5);
  }
  return norm(fadeOut(b), 0.8);
}

function whoosh(sec, f0, f1, f2, seed, q = 1.2, peak = 0.4) {
  const b = buf(sec), r = rng(seed), F = new SVF(), G = new SVF();
  for (let i = 0; i < b.length; i++) {
    const u = i / b.length;
    if ((i & 15) === 0) { const f = u < peak ? f0 + (f1 - f0) * (u / peak) : f1 + (f2 - f1) * ((u - peak) / (1 - peak)); F.set(f, q); G.set(f * 0.4, 0.8); }
    const env = u < peak ? (u / peak) ** 1.5 : (1 - (u - peak) / (1 - peak)) ** 2;
    const n = r() * 2 - 1;
    b[i] = (F.bp(n) + G.lp(n) * 0.8) * env;
  }
  return norm(b, 0.8);
}

function rocket(seed) {
  const sec = 1.3, b = buf(sec), r = rng(seed), F = new SVF(), G = new SVF().set(250, 0.8);
  for (let i = 0; i < b.length; i++) {
    const t = i / SR, u = t / sec;
    if ((i & 15) === 0) F.set(700 + 2600 * Math.exp(-t * 3) * Math.min(1, t * 12), 0.9);
    const n = r() * 2 - 1, flut = 0.8 + 0.2 * Math.sin(t * 190);
    const env = Math.min(1, t / 0.03) * Math.exp(-t * 2.6) * (1 - u);
    b[i] = (F.bp(n) * 1.2 + G.lp(n) * 2.2) * env * flut + n * Math.exp(-t * 60) * 0.6;
  }
  return norm(drive(b, 1.5), 0.8);
}

function beeps(notes, { wave = 'sq', len = 0.07, gap = 0.07, decay = 4, lp = 5000, g = 0.5 } = {}) {
  const b = buf(gap * notes.length + len + 0.05), F = new SVF().set(lp, 0.7);
  notes.forEach((n, i) => { if (n) mixIn(b, tone(len, hz(n), hz(n), { wave, decay }), i * gap, 0.5); });
  for (let i = 0; i < b.length; i++) b[i] = F.lp(b[i]);
  return norm(fadeOut(b), g);
}
function chime(notes, gap = 0.06, len = 0.5) {
  const b = buf(gap * notes.length + len);
  notes.forEach((n, i) => {
    const f = hz(n), s = buf(len);
    for (let k = 0; k < s.length; k++) { const t = k / SR; s[k] = (Math.sin(TAU * f * t) + 0.4 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 12) + 0.2 * Math.sin(TAU * f * 3.01 * t) * Math.exp(-t * 20)) * Math.exp(-t * 7) * Math.min(1, t / 0.003); }
    mixIn(b, fadeOut(s), i * gap, 0.4);
  });
  return norm(b, 0.6);
}

function engineLoop() {
  const sec = 4, n = sec * SR, b = buf(sec + 0.5), r = rng(77);
  const A = new SVF().set(160, 0.8), B = new SVF().set(700, 0.6), C = new SVF().set(2600, 1.5);
  let brown = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR, w = r() * 2 - 1;
    brown = (brown + w * 0.05) * 0.99;
    // turbine whine on frequencies that complete whole cycles in the loop
    const whine = Math.sin(TAU * 1180 * t) * 0.012 + Math.sin(TAU * 1771 * t) * 0.008 + Math.sin(TAU * 2362.5 * t) * 0.005;
    const hum = (Math.sin(TAU * 55 * t) + 0.5 * Math.sin(TAU * 110.25 * t) + 0.3 * Math.sin(TAU * 82.5 * t)) * 0.12;
    b[i] = A.lp(brown * 4) * 1.6 + B.bp(w) * 0.35 + C.bp(w) * 0.06 + whine * (0.8 + 0.2 * Math.sin(TAU * 0.5 * t)) + hum;
  }
  return norm(loopify(b, n), 0.8);
}
function burnerLoop() {
  const sec = 3, n = sec * SR, b = buf(sec + 0.5), r = rng(91);
  const A = new SVF().set(420, 0.7), B = new SVF().set(1500, 0.5);
  let am = 0.5, tg = 0.5, cr = 0;
  for (let i = 0; i < b.length; i++) {
    const w = r() * 2 - 1;
    if (i % 400 === 0) tg = 0.4 + r() * 0.6;
    am += (tg - am) * 0.004;
    if (r() < 0.003) cr = 1; cr *= 0.99;
    b[i] = Math.tanh((A.lp(w) * 3 * am + B.bp(w) * (0.5 + cr)) * 1.5);
  }
  return norm(loopify(b, n), 0.8);
}

function thunder() {
  const sec = 4, b = buf(sec), r = rng(5), F = new SVF().set(220, 0.7), G = new SVF().set(1200, 0.7);
  let e = 0, tg = 1;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR, w = r() * 2 - 1;
    if (i % 2400 === 0) tg = r() * 1.2;
    e += (tg - e) * 0.0006;
    b[i] = (F.lp(w) * 4 * (0.3 + e) * Math.exp(-t * 0.9) + G.bp(w) * Math.exp(-t * 6) * 0.8) * Math.min(1, t / 0.02);
  }
  return norm(fadeOut(drive(b, 1.2), 0.5), 0.8);
}

export const SFX = {
  engine: engineLoop,
  burner: burnerLoop,
  gun0: () => gunshot(1), gun1: () => gunshot(2), gun2: () => gunshot(3),
  boom0: () => boom(2.2, 1, 11), boom1: () => boom(2.2, 1.1, 12), boom2: () => boom(2.0, 0.9, 13),
  bigboom: () => { const b = boom(4.5, 2.4, 21); mixIn(b, boom(2.5, 1.3, 22), 0.35, 0.6); mixIn(b, boom(2.5, 1.2, 23), 0.8, 0.5); return norm(drive(b, 1.3)); },
  pop: () => boom(0.8, 0.4, 31),
  flak: () => boom(1.1, 0.55, 32),
  launch0: () => rocket(41), launch1: () => rocket(42),
  lock: () => beeps([93], { len: 0.06, wave: 'sq', lp: 4500, g: 0.35 }),
  lockFull: () => beeps([93, 100], { len: 0.06, gap: 0.06, g: 0.35 }),
  hit: () => norm(mixIn(noiseHit(0.06, { f0: 5000, f1: 2500, mode: 'bp', q: 2, decay: 6 }), tone(0.05, 2400, 1800, { decay: 6 }), 0, 0.3), 0.4),
  warn: () => beeps([88, 83, 88, 83], { len: 0.09, gap: 0.11, decay: 1, g: 0.4 }),
  alarm: () => beeps([76, 0, 76, 0, 76], { len: 0.12, gap: 0.09, wave: 'saw', decay: 1, lp: 2500, g: 0.4 }),
  windup: () => norm(tone(0.5, 500, 1400, { wave: 'tri', decay: 0.5, sweep: 3, attack: 0.2 }), 0.3),
  enemyGun: () => { const b = buf(0.7); for (let i = 0; i < 5; i++) mixIn(b, tone(0.12, 900, 200, { wave: 'saw', decay: 5, sweep: 5 }), i * 0.09, 0.5); const F = new SVF().set(2000); for (let i = 0; i < b.length; i++) b[i] = F.lp(b[i]); return norm(b, 0.5); },
  hurt: () => { const b = buf(0.7); mixIn(b, boom(0.7, 0.4, 51), 0, 1); mixIn(b, tone(0.4, 1250, 1180, { wave: 'sq', decay: 7 }), 0, 0.12); mixIn(b, tone(0.5, 1730, 1700, { decay: 8 }), 0, 0.2); mixIn(b, tone(0.3, 310, 90, { wave: 'saw', decay: 5 }), 0, 0.4); return norm(drive(b, 1.5)); },
  roll: () => whoosh(0.7, 300, 1800, 300, 61, 1.4, 0.35),
  flyby: () => { const b = whoosh(1.6, 300, 2400, 200, 62, 1.0, 0.45); const s = buf(1.6), o = new Osc(), F = new SVF().set(1500); for (let i = 0; i < s.length; i++) { const u = i / s.length; s[i] = F.lp(o.saw(u < 0.45 ? 190 : 190 - 80 * Math.min(1, (u - 0.45) * 6))) * Math.exp(-(((u - 0.45) * 5) ** 2)); } return norm(mixIn(b, s, 0, 0.35), 0.8); },
  boost: () => { const b = whoosh(1.6, 150, 1400, 400, 63, 0.8, 0.15); mixIn(b, tone(1.2, 110, 40, { decay: 4, shape: 2 }), 0.05, 0.9); return norm(drive(b, 1.4), 0.85); },
  flares: () => { const b = buf(0.8); for (let i = 0; i < 6; i++) mixIn(b, noiseHit(0.15, { f0: 3000, f1: 800, mode: 'bp', seed: 70 + i, decay: 5 }), i * 0.07, 0.8); return norm(b, 0.5); },
  dodge: () => chime([81, 88], 0.05, 0.35),
  perfect: () => chime([81, 85, 88, 93], 0.045, 0.7),
  near: () => whoosh(0.35, 1500, 4000, 1200, 64, 2, 0.4),
  pickup: () => chime([76, 80, 83, 88], 0.05, 0.4),
  repair: () => chime([72, 79, 84, 91], 0.06, 0.5),
  refuse: () => beeps([45, 45], { len: 0.05, gap: 0.07, wave: 'sq', lp: 1200, g: 0.3, decay: 2 }),
  multi: () => chime([84, 91, 96], 0.04, 0.4),
  save: () => chime([79, 83, 86, 91, 95], 0.06, 0.7),
  extend: () => chime([72, 76, 79, 84, 88, 91, 96], 0.07, 0.8),
  overdrive: () => { const b = buf(1.8); mixIn(b, chime([69, 76, 81, 85, 88, 93], 0.05, 1.2), 0.1, 0.8); mixIn(b, whoosh(1.5, 200, 4000, 2000, 65, 1, 0.3), 0, 0.5); mixIn(b, tone(1.5, 55, 110, { wave: 'saw', decay: 3, sweep: 2 }), 0, 0.25); return norm(b, 0.8); },
  uiMove: () => beeps([84], { len: 0.03, wave: 'tri', g: 0.25 }),
  uiOk: () => beeps([81, 88], { len: 0.08, gap: 0.05, wave: 'tri', g: 0.35 }),
  uiBack: () => beeps([84, 77], { len: 0.07, gap: 0.05, wave: 'tri', g: 0.3 }),
  thunder,
  boss: () => { // horn
    const b = buf(3.2), F = new SVF();
    const os = [33, 40, 45, 45.1, 52].map((n, i) => [new Osc(i * 0.2), hz(n)]);
    for (let i = 0; i < b.length; i++) {
      const t = i / SR; let v = 0; for (const [o, f] of os) v += o.saw(f);
      if ((i & 15) === 0) F.set(200 + 1400 * Math.sin(Math.min(1, t / 2.6) * Math.PI), 1.2);
      b[i] = Math.tanh(F.lp(v * 0.4) * 2) * Math.min(1, t / 0.3) * Math.min(1, (3.2 - t) / 1.2);
    }
    return norm(b, 0.8);
  },
  clear: () => fanfare([[0, 69, 0.12], [0.12, 73, 0.12], [0.24, 76, 0.12], [0.36, 81, 0.9], [0.36, 76, 0.9], [0.36, 73, 0.9]]),
  radio: () => { const b = noiseHit(0.12, { f0: 2500, f1: 2000, mode: 'bp', q: 3, decay: 2, seed: 8 }); mixIn(b, tone(0.04, 1800, 1800), 0, 0.2); return norm(b, 0.25); },
};

function fanfare(notes) {
  const end = Math.max(...notes.map(n => n[0] + n[2])) + 0.4, b = buf(end);
  for (const [t, n, d] of notes) brass(b, t, hz(n), d, 0.3);
  return norm(reverb(b, 0.25, false), 0.7);
}

// ------------------------------------------------------------------ music
function brass(b, at, f, dur, g, wrap = false) {
  const o1 = new Osc(0.1), o2 = new Osc(0.6), o3 = new Osc(0.3), F = new SVF();
  const n = Math.floor((dur + 0.15) * SR), s0 = Math.floor(at * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.015) * (t < dur ? 1 - 0.3 * Math.min(1, t / 0.3) : 0.7 * Math.max(0, 1 - (t - dur) / 0.15));
    if ((i & 15) === 0) F.set(Math.min(4500, f * 2 + 3500 * Math.exp(-t * 6) * Math.min(1, t / 0.03) + 600), 1);
    const v = F.lp(o1.saw(f) + o2.saw(f * 1.006) + o3.saw(f * 0.5) * 0.5) * env * g;
    put(b, s0 + i, v, wrap);
  }
}
function put(b, i, v, wrap) { if (i < b.length) b[i] += v; else if (wrap) b[i % b.length] += v; }
function add(b, src, at, g = 1) { const o = Math.floor(at * SR) % b.length; for (let i = 0; i < src.length; i++) b[(o + i) % b.length] += src[i] * g; }

function reverb(b, wet, wrap = true, size = 1) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491].map(d => ({ d: new Float32Array(Math.floor(d * 0.725 * size)), i: 0, f: 0 }));
  const aps = [556, 441, 341].map(d => ({ d: new Float32Array(Math.floor(d * 0.725)), i: 0 }));
  const out = new Float32Array(b.length);
  const passes = wrap ? 2 : 1;
  for (let p = 0; p < passes; p++) {
    const start = wrap && p === 0 ? Math.max(0, b.length - SR * 2) : 0;
    for (let i = start; i < b.length; i++) {
      const x = b[i] * 0.1; let y = 0;
      for (const c of combs) { const o = c.d[c.i]; c.f = o * 0.7 + c.f * 0.3; c.d[c.i] = x + c.f * 0.82; c.i = (c.i + 1) % c.d.length; y += o; }
      for (const a of aps) { const o = a.d[a.i]; a.d[a.i] = y + o * 0.5; y = o - y; a.i = (a.i + 1) % a.d.length; }
      out[i] = y;
    }
  }
  for (let i = 0; i < b.length; i++) b[i] += out[i] * wet * 2;
  return b;
}
function delay(b, sec, fb, wet) {
  const d = Math.floor(sec * SR), line = new Float32Array(b.length);
  for (let p = 0; p < 2; p++) for (let i = 0; i < b.length; i++) { const j = (i - d + b.length) % b.length; line[i] = (b[j] + line[j] * fb); }
  for (let i = 0; i < b.length; i++) b[i] += line[i] * wet;
  return b;
}

let KIT;
function kit() {
  if (KIT) return KIT;
  const r = rng(3);
  const kick = buf(0.4); { let ph = 0; for (let i = 0; i < kick.length; i++) { const t = i / SR; ph += (48 + 130 * Math.exp(-t * 35)) / SR; kick[i] = Math.tanh(Math.sin(ph * TAU) * Math.exp(-t * 9) * 2.2) + (r() - 0.5) * Math.exp(-t * 400) * 0.6; } fadeOut(kick); }
  const snare = buf(0.35); { const F = new SVF().set(2200, 0.6), H = new SVF().set(400); for (let i = 0; i < snare.length; i++) { const t = i / SR, n = r() * 2 - 1; snare[i] = Math.tanh((H.hp(F.lp(n) + n * 0.3) * Math.exp(-t * 16) * 1.3 + Math.sin(TAU * (185 + 60 * Math.exp(-t * 50)) * t) * Math.exp(-t * 22) * 0.9) * 1.5); } fadeOut(snare); }
  const metal = (sec, dec, f) => { const b = buf(sec), F = new SVF().set(f, 0.8); const fr = [317, 465, 541, 683, 811, 1047]; for (let i = 0; i < b.length; i++) { const t = i / SR; let v = 0; for (const q of fr) v += ((t * q * 2.7) % 1 < 0.5 ? 1 : -1); b[i] = F.hp(v * 0.12 + (r() * 2 - 1) * 0.7) * Math.exp(-t * dec); } return fadeOut(b); };
  const tom = f => { const b = tone(0.4, f * 1.6, f, { decay: 6, sweep: 8, shape: 1.5 }); return mixIn(b, noiseHit(0.1, { f0: 2000, f1: 500, seed: f }), 0, 0.5); };
  return KIT = { kick, snare, hat: metal(0.06, 70, 4500), open: metal(0.3, 12, 4500), crash: metal(1.8, 2.6, 3200), t1: tom(180), t2: tom(130), t3: tom(95) };
}

// Distorted power chord. Rendered clean then driven through an amp sim.
function guitar(clean, at, f, dur, g, mute) {
  const os = [new Osc(0), new Osc(0.37), new Osc(0.71)], fs = [f, f * 1.4983, f * 2.003];
  const n = Math.floor((dur + 0.03) * SR), s0 = Math.floor(at * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let env = Math.min(1, t / 0.004) * Math.exp(-t * (mute ? 16 : 1.6));
    if (t > dur) env *= Math.max(0, 1 - (t - dur) / 0.03);
    const v = os[0].saw(fs[0]) + os[1].saw(fs[1]) * 0.8 + os[2].saw(fs[2]) * (mute ? 0.2 : 0.5);
    put(clean, s0 + i, v * env * g, true);
  }
}
function amp(b, gainAmt = 6) {
  const pre = new SVF().set(110, 0.7), mid = new SVF().set(800, 0.8), cab = new SVF().set(3400, 0.9), cab2 = new SVF().set(4200, 0.7);
  for (let i = 0; i < b.length; i++) {
    let v = pre.hp(b[i]);
    v = v + mid.bp(v) * 0.8;
    v = Math.tanh(v * gainAmt); v = Math.tanh(v * 1.8 + 0.1) - 0.1;
    b[i] = cab2.lp(cab.lp(v));
  }
  return b;
}
function bass(b, at, f, dur, g) {
  const o = new Osc(), s = new Osc(), F = new SVF();
  const n = Math.floor((dur + 0.02) * SR), s0 = Math.floor(at * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    if ((i & 15) === 0) F.set(180 + 900 * Math.exp(-t * 18), 1.1);
    const env = Math.min(1, t / 0.004) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.02) : 1) * (0.6 + 0.4 * Math.exp(-t * 8));
    put(b, s0 + i, Math.tanh((F.lp(o.saw(f)) * 1.2 + s.sin(f) * 0.8) * 1.3) * env * g, true);
  }
}
// Singing lead: a mono line with glide and vibrato. notes: [t, midi, dur]
function lead(b, notes, g, { wave = 'saw', cutoff = 3200, vib = 0.012, dist = 2.5, oct = 0 } = {}) {
  const o1 = new Osc(), o2 = new Osc(0.5), o3 = new Osc(0.2), F = new SVF();
  let f = hz(notes[0][1]);
  for (const [at, m, dur] of notes) {
    const target = hz(m), n = Math.floor((dur + 0.06) * SR), s0 = Math.floor(at * SR);
    if (Math.abs(Math.log2(target / f)) > 0.6) f = target * 0.97;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      f += (target - f) * 0.004;
      const ff = f * (1 + vib * Math.sin(t * 36) * Math.min(1, Math.max(0, (t - 0.12) * 4)));
      if ((i & 15) === 0) F.set(Math.min(4800, cutoff * (0.6 + 0.6 * Math.exp(-t * 5))), 1.3);
      let v = wave === 'saw' ? o1.saw(ff) + o2.saw(ff * 1.007) * 0.7 : o1.sq(ff, 0.35) + o2.saw(ff * 1.005) * 0.5;
      if (oct) v += o3.saw(ff * 2) * oct;
      v = F.lp(Math.tanh(v * dist));
      const env = Math.min(1, t / 0.008) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.06) : 1) * (0.75 + 0.25 * Math.exp(-t * 4));
      put(b, s0 + i, v * env * g, true);
    }
  }
}
function pad(b, at, notes, dur, g, cutoff = 1400) {
  const n = Math.floor((dur + 0.4) * SR), s0 = Math.floor(at * SR), F = new SVF().set(cutoff, 0.7);
  const os = notes.flatMap((m, i) => [[new Osc(i * 0.13), hz(m) * 0.996], [new Osc(i * 0.29 + 0.5), hz(m) * 1.004]]);
  for (let i = 0; i < n; i++) {
    const t = i / SR; let v = 0;
    for (let k = 0; k < os.length; k++) v += os[k][0].saw(os[k][1]);
    const env = Math.min(1, t / 0.25) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.4) : 1);
    put(b, s0 + i, F.lp(v) * env * g, true);
  }
}
function pluck(b, at, f, g, dec = 14) {
  const o = new Osc(), F = new SVF(), n = Math.floor(0.3 * SR), s0 = Math.floor(at * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    if ((i & 15) === 0) F.set(400 + 3500 * Math.exp(-t * 20), 1.5);
    put(b, s0 + i, F.lp(o.sq(f, 0.3)) * Math.exp(-t * dec) * Math.min(1, t / 0.002) * g, true);
  }
}

// Songs. Chords are [semitone offset from key, minor?]. Melody rows are per
// bar: [step(16ths), semitone from key+36, length in 16ths].
export const SONGS = {
  // Title / menu: spacious and expectant.
  menu: { bpm: 112, key: 45, melBase: 12, calm: true, prog: [[0, 1], [8, 0], [3, 0], [10, 0], [0, 1], [8, 0], [5, 1], [7, 0]],
    mel: [[[0, 12, 6], [6, 7, 2], [8, 10, 8]], [[0, 8, 6], [6, 7, 2], [8, 3, 8]], [[0, 7, 6], [6, 10, 2], [8, 15, 8]], [[0, 14, 12], [12, 10, 4]],
      [[0, 12, 6], [6, 7, 2], [8, 12, 4], [12, 14, 4]], [[0, 15, 8], [8, 12, 8]], [[0, 8, 6], [6, 12, 2], [8, 17, 8]], [[0, 14, 8], [8, 11, 8]]] },
  // Main theme: bright, galloping hard rock.
  sortie: { bpm: 156, key: 40, melBase: 24, prog: [[0, 1], [0, 1], [8, 0], [10, 0], [0, 1], [0, 1], [8, 0], [10, 0], [5, 1], [10, 0], [3, 0], [8, 0], [5, 1], [7, 1], [8, 0], [10, 0]],
    riff: 'o.x.xxx.x.xxx.o.', riffB: 'o.....o...o.x.x.',
    mel: [
      [[0, 7, 3], [3, 12, 3], [6, 14, 2], [8, 15, 6], [14, 14, 2]], [[0, 12, 3], [3, 7, 3], [6, 10, 2], [8, 12, 8]],
      [[0, 8, 3], [3, 12, 3], [6, 15, 2], [8, 20, 6], [14, 19, 2]], [[0, 17, 6], [6, 14, 2], [8, 10, 4], [12, 14, 4]],
      [[0, 7, 3], [3, 12, 3], [6, 14, 2], [8, 15, 6], [14, 17, 2]], [[0, 19, 6], [6, 17, 2], [8, 15, 4], [12, 14, 4]],
      [[0, 15, 3], [3, 12, 3], [6, 15, 2], [8, 20, 8]], [[0, 22, 6], [6, 20, 2], [8, 19, 4], [12, 17, 4]],
      [[0, 17, 8], [8, 15, 4], [12, 12, 4]], [[0, 14, 8], [8, 17, 4], [12, 22, 4]], [[0, 19, 10], [10, 17, 2], [12, 15, 4]], [[0, 12, 12], [12, 10, 2], [14, 12, 2]],
      [[0, 12, 4], [4, 17, 4], [8, 20, 8]], [[0, 19, 4], [4, 14, 4], [8, 19, 4], [12, 22, 4]], [[0, 24, 12], [12, 22, 2], [14, 20, 2]], [[0, 22, 8], [8, 19, 2], [10, 17, 2], [12, 14, 2], [14, 10, 2]],
    ] },
  // Second theme: syncopated, darker drive.
  canyon: { bpm: 148, key: 38, melBase: 24, prog: [[0, 1], [3, 0], [5, 0], [0, 1], [0, 1], [3, 0], [8, 0], [7, 0], [8, 0], [10, 0], [0, 1], [0, 1], [8, 0], [10, 0], [5, 1], [7, 0]],
    riff: 'o..x..x.x.x.o.x.', riffB: 'o..o..o...x.o...',
    mel: [
      [[0, 12, 2], [2, 12, 1], [3, 15, 3], [6, 12, 2], [8, 17, 3], [11, 15, 3], [14, 12, 2]], [[0, 10, 3], [3, 15, 3], [6, 19, 4], [10, 17, 2], [12, 15, 4]],
      [[0, 17, 3], [3, 21, 3], [6, 17, 2], [8, 12, 6], [14, 14, 2]], [[0, 12, 10], [12, 7, 2], [14, 10, 2]],
      [[0, 12, 2], [2, 12, 1], [3, 15, 3], [6, 12, 2], [8, 17, 3], [11, 18, 1], [12, 19, 4]], [[0, 22, 3], [3, 19, 3], [6, 15, 4], [10, 19, 2], [12, 22, 4]],
      [[0, 24, 6], [6, 20, 2], [8, 15, 8]], [[0, 14, 4], [4, 19, 4], [8, 23, 8]],
      [[0, 20, 6], [6, 19, 2], [8, 15, 8]], [[0, 17, 6], [6, 19, 2], [8, 22, 8]], [[0, 24, 6], [6, 22, 2], [8, 19, 4], [12, 15, 4]], [[0, 19, 16]],
      [[0, 15, 4], [4, 20, 4], [8, 24, 8]], [[0, 22, 4], [4, 17, 4], [8, 26, 8]], [[0, 24, 6], [6, 20, 2], [8, 17, 8]], [[0, 19, 4], [4, 23, 4], [8, 26, 4], [12, 23, 4]],
    ] },
  // Boss: double-kick menace in harmonic minor.
  boss: { bpm: 168, key: 37, melBase: 24, heavy: true, prog: [[0, 1], [0, 1], [1, 0], [0, 1], [0, 1], [0, 1], [8, 0], [7, 0], [5, 1], [8, 0], [1, 0], [7, 0], [5, 1], [8, 0], [10, 0], [7, 0]],
    riff: 'xxxxx.xxxxxxo.o.', riffB: 'o..x.xo..x.xo.o.',
    mel: [
      [[0, 12, 2], [2, 13, 2], [4, 12, 2], [6, 19, 6], [12, 18, 2], [14, 19, 2]], [[0, 20, 4], [4, 19, 4], [8, 15, 4], [12, 12, 4]],
      [[0, 13, 2], [2, 17, 2], [4, 20, 4], [8, 25, 8]], [[0, 24, 12], [12, 19, 4]],
      [[0, 12, 2], [2, 13, 2], [4, 12, 2], [6, 19, 6], [12, 18, 2], [14, 19, 2]], [[0, 24, 4], [4, 22, 2], [6, 20, 2], [8, 19, 8]],
      [[0, 20, 6], [6, 24, 2], [8, 27, 8]], [[0, 26, 4], [4, 23, 4], [8, 19, 4], [12, 23, 4]],
      [[0, 17, 8], [8, 20, 8]], [[0, 24, 8], [8, 20, 8]], [[0, 25, 8], [8, 20, 4], [12, 17, 4]], [[0, 23, 16]],
      [[0, 24, 2], [2, 20, 2], [4, 17, 2], [6, 20, 2], [8, 24, 8]], [[0, 27, 2], [2, 24, 2], [4, 20, 2], [6, 24, 2], [8, 27, 8]], [[0, 26, 8], [8, 22, 8]], [[0, 23, 4], [4, 26, 4], [8, 29, 8]],
    ] },
};

// Returns { rate, bpm, bars, stems: { base, drive, lead } } as mono loops.
export function renderSong(name, { transpose = 0 } = {}) {
  const S = SONGS[name], K = kit();
  const step = 60 / S.bpm / 4, bar = step * 16, bars = S.prog.length;
  const N = Math.round(bars * bar * SR);
  const mk = () => new Float32Array(N);
  const drums = mk(), low = mk(), gtr = mk(), syn = mk(), mel = mk();
  const key = S.key + transpose;
  const fold = (n, lo) => { while (n < lo) n += 12; while (n >= lo + 12) n -= 12; return n; };

  S.prog.forEach(([c, minor], bi) => {
    const t0 = bi * bar, B = bi >= 8, third = minor ? 3 : 4;
    const root = fold(key + c, 38);
    const triad = [0, third, 7].map(i => fold(key + c, 52) + i);
    if (S.calm) {
      pad(syn, t0, [...triad, triad[1] + 12], bar, 0.05, 1100);
      for (let i = 0; i < 8; i++) bass(low, t0 + i * step * 2, hz(fold(root, 33)), step * 1.6, i % 2 ? 0.16 : 0.24);
      const arp = [0, 7, 12, third + 12, 19, third + 12, 12, 7];
      for (let i = 0; i < 16; i++) pluck(syn, t0 + i * step, hz(fold(key + c, 57) + arp[i % 8]), 0.07);
      for (let i = 0; i < 16; i++) {
        if (i === 0 || i === 10 || (bi % 2 && i === 7)) add(drums, K.kick, t0 + i * step, 0.6);
        if ((i === 4 || i === 12) && bi >= 4) add(drums, K.snare, t0 + i * step, 0.4);
        if (i % 2 === 0) add(drums, K.hat, t0 + i * step, i % 4 === 2 ? 0.22 : 0.1);
      }
      return;
    }
    // drums
    const fill = bi % 4 === 3, bigFill = bi % 8 === 7;
    for (let i = 0; i < 16; i++) {
      const t = t0 + i * step;
      if (fill && i >= (bigFill ? 8 : 12)) {
        const seq = bigFill ? [K.snare, K.snare, K.t1, K.t1, K.t2, K.t2, K.t3, K.t3] : [K.snare, K.t1, K.t2, K.t3];
        add(drums, seq[i - (bigFill ? 8 : 12)], t, 0.55);
        if (i % 4 === 0) add(drums, K.kick, t, 0.7);
        continue;
      }
      const kick = S.heavy ? (B ? [0, 3, 6, 8, 10, 11, 14].includes(i) : i % 2 === 0 || i === 7 || i === 15) : B ? [0, 6, 8, 10].includes(i) || (i === 14 && bi % 2) : (bi % 2 ? [0, 3, 6, 8, 10, 11] : [0, 6, 8, 10, 11]).includes(i);
      if (kick) add(drums, K.kick, t, S.heavy && !B ? 0.6 : 0.85);
      if (i === 4 || i === 12) add(drums, K.snare, t, 0.75);
      if (i === 7 && bi % 2 && !B) add(drums, K.snare, t, 0.18);
      if (i % 2 === 0) add(drums, i % 4 === 2 && B ? K.open : K.hat, t, i % 4 === 2 ? 0.2 : 0.26);
      else if (!B) add(drums, K.hat, t, 0.08);
    }
    if (bi % 4 === 0 || (B && bi % 2 === 0)) add(drums, K.crash, t0, 0.4);

    // rhythm section
    const pat = B ? S.riffB : S.riff;
    for (let i = 0; i < 16; i++) {
      const ch = pat[i];
      if (ch === '.') continue;
      let len = 1; while (i + len < 16 && pat[i + len] === '.') len++;
      const t = t0 + i * step, f = hz(root);
      if (ch === 'o') guitar(gtr, t, f, len * step * 0.95, 0.5, false);
      else guitar(gtr, t, f, Math.min(len, 2) * step * 0.8, 0.45, true);
      const bf = hz(fold(root, 28));
      if (ch === 'o') for (let k = 0; k < len; k += 2) bass(low, t + k * step, bf, step * 1.7, 0.5);
      else bass(low, t, bf, step * Math.min(len, 2) * 0.85, 0.5);
    }
    // synth bed
    pad(syn, t0, triad.map(n => n + 12), bar, B ? 0.045 : 0.03, B ? 2200 : 1300);
    const arp = [0, 7, 12, 7, third + 12, 7, 12, 19];
    for (let i = 0; i < 16; i++) if (B || i % 2 === 0 || S.heavy) pluck(syn, t0 + i * step, hz(fold(key + c, 60) + arp[i % 8]), B ? 0.05 : 0.045);
    if (B) for (const s of [0, 6, 12]) if (bi % 2 === 0 || s === 0) for (const n of triad) brass(syn, t0 + s * step, hz(n + 12), step * (s ? 1.5 : 3), 0.035, true);
  });

  const base = key + S.melBase;
  const notes = [];
  S.mel.forEach((row, bi) => row.forEach(([s, n, l]) => notes.push([(bi * 16 + s) * step, base + n, l * step * 0.92])));
  if (S.calm) { lead(mel, notes, 0.08, { wave: 'sq', cutoff: 1800, dist: 1, vib: 0.006 }); delay(mel, step * 3, 0.4, 0.4); reverb(mel, 0.5); reverb(syn, 0.4); }
  else {
    amp(gtr, S.heavy ? 9 : 6);
    lead(mel, notes, 0.13, { wave: name === 'canyon' ? 'sq' : 'saw', cutoff: 3400, dist: 3, oct: 0.25 });
    lead(mel, notes.filter(n => n[0] >= 8 * bar - 0.01).map(([t, n, d]) => [t, n - 12, d]), 0.06, { cutoff: 2400, dist: 3 });
    delay(mel, step * 3, 0.3, 0.22); reverb(mel, 0.3); reverb(syn, 0.3); reverb(drums, 0.12, true, 0.7);
  }
  // stems: base = drums-light + bass + synth; drive = full drums + guitar; lead
  const out = { base: mk(), drive: mk(), lead: mel };
  for (let i = 0; i < N; i++) {
    if (S.calm) { out.base[i] = drums[i] * 0.8 + low[i] + syn[i] * 1.2; }
    else { out.base[i] = low[i] * 0.55 + syn[i] * 1.3 + drums[i] * 0.45; out.drive[i] = drums[i] * 0.4 + gtr[i] * 0.24; }
  }
  // common gain so stems sum below clipping
  let pk = 1e-6;
  for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(out.base[i] + out.drive[i] + out.lead[i]));
  const g = 1.25 / pk;
  for (const k in out) { const s = out[k]; for (let i = 0; i < N; i++) s[i] = Math.tanh(s[i] * g); }
  return { rate: SR, bpm: S.bpm, bars, stems: out };
}
