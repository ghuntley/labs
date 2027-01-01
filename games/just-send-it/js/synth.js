// Tiny offline DSP kit and the sound-effect bank. Pure functions returning
// mono Float32Arrays, so the same code runs in a worker, in tests and for
// trailer mixes.
export const SR = 32000;
const TAU = Math.PI * 2;
export const mtof = m => 440 * 2 ** ((m - 69) / 12);

let seed = 22222;
export const reseed = s => { seed = s >>> 0 || 1; };
export const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return ((seed >>> 0) / 4294967296); };
const noise = () => rnd() * 2 - 1;

export const buf = sec => new Float32Array(Math.max(1, Math.ceil(sec * SR)));

// Oscillators. phase in cycles.
const sine = p => Math.sin(p * TAU);
const tri = p => { p -= Math.floor(p); return 1 - 4 * Math.abs(p - 0.5); };
const saw = p => 2 * (p - Math.floor(p)) - 1;
const sq = (p, w = 0.5) => ((p - Math.floor(p)) < w ? 1 : -1);
export const OSC = { sine, tri, saw, sq, pulse: p => sq(p, 0.25) };

// Chamberlin state-variable filter.
export function svf() {
  let lp = 0, bp = 0;
  return (x, fc, q = 1) => {
    const f = 2 * Math.sin(Math.PI * Math.min(fc, SR / 6.5) / SR);
    lp += f * bp; const hp = x - lp - bp / q; bp += f * hp;
    svf.lp = lp; svf.bp = bp; svf.hp = hp;
    return svf;
  };
}

/**
 * Add a voice into `out` at time t0.
 * o: {f, f1, dur, vol, wave, a, curve, rel, decay, vib, vibF, lp, lp1, q, detune, wrap}
 */
export function tone(out, t0, o) {
  const { f = 440, f1 = f, dur = 0.2, vol = 0.3, wave = 'sine', a = 0.004, curve = 2, vib = 0, vibF = 6, lp = 0, lp1 = lp, q = 0.8, detune = 0, glide = 1, rel = 0 } = o;
  const osc = OSC[wave], n = Math.floor(dur * SR), s0 = Math.floor(t0 * SR), flt = lp ? svf() : null;
  let p = rnd(), p2 = rnd();
  const ratio = f1 / f;
  for (let i = 0; i < n; i++) {
    const j = s0 + i; if (j >= out.length && !o.wrap) break;
    const t = i / SR, u = i / n;
    let fr = ratio === 1 ? f : f * ratio ** Math.min(1, u / glide);
    if (vib) fr *= 1 + vib * Math.sin(t * vibF * TAU);
    p += fr / SR;
    let x = osc(p);
    if (detune) { p2 += (fr * (1 + detune)) / SR; x = (x + osc(p2)) * 0.6; }
    if (flt) x = flt(x, lp === lp1 ? lp : lp * (lp1 / lp) ** u, q).lp;
    let e = t < a ? t / a : 1;
    e *= rel ? Math.min(1, (dur - t) / rel) * (o.decay ? Math.exp(-t * o.decay) : 1) : (1 - u) ** curve;
    const k = o.wrap ? j % out.length : j;
    if (k >= 0) out[k] += x * e * vol;
  }
  return out;
}

export function hiss(out, t0, o) {
  const { dur = 0.2, vol = 0.3, f = 1000, f1 = f, q = 1, mode = 'bp', a = 0.003, curve = 2, shape } = o;
  const n = Math.floor(dur * SR), s0 = Math.floor(t0 * SR), flt = svf();
  for (let i = 0; i < n; i++) {
    const j = o.wrap ? (s0 + i) % out.length : s0 + i; if (j >= out.length) break;
    const t = i / SR, u = i / n;
    const x = flt(noise(), f === f1 ? f : f * (f1 / f) ** u, q)[mode];
    const e = shape ? shape(u) : (t < a ? t / a : 1) * (1 - u) ** curve;
    out[j] += x * e * vol;
  }
  return out;
}
const bell = u => Math.sin(Math.PI * u) ** 1.5;

export function mixInto(out, src, t0, vol = 1, wrap = false) {
  const s0 = Math.floor(t0 * SR);
  for (let i = 0; i < src.length; i++) { let j = s0 + i; if (j >= out.length) { if (!wrap) break; j %= out.length; } out[j] += src[i] * vol; }
  return out;
}
// Bring the loudest 100 ms to a common level, then soft-limit the peaks.
function norm(b, peak = 0.8) {
  const win = Math.min(b.length, SR / 10); let acc = 0, loud = 0, m = 0;
  for (let i = 0; i < b.length; i++) { acc += b[i] * b[i]; if (i >= win) acc -= b[i - win] * b[i - win]; if (acc > loud) loud = acc; m = Math.max(m, Math.abs(b[i])); }
  if (m > 0) {
    const k = Math.min((peak * 0.36) / Math.sqrt(loud / win), (peak * 2.2) / m);
    for (let i = 0; i < b.length; i++) { const x = (b[i] * k) / peak; b[i] = (Math.abs(x) < 0.6 ? x : Math.sign(x) * (0.6 + 0.4 * Math.tanh((Math.abs(x) - 0.6) / 0.4))) * peak; }
  }
  const fade = Math.min(200, b.length >> 2); for (let i = 0; i < fade; i++) b[b.length - 1 - i] *= i / fade;
  return b;
}
const drive = (b, k = 2) => { for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * k); return b; };

// ---------------------------------------------------------------- instruments
export const I = {
  kick(out, t, v = 1, wrap) { tone(out, t, { f: 150, f1: 42, dur: 0.28, vol: v, curve: 1.6, glide: 0.45, a: 0.001, wrap }); hiss(out, t, { f: 3000, dur: 0.012, vol: v * 0.25, wrap }); },
  snare(out, t, v = 1, wrap) { hiss(out, t, { f: 1900, q: 0.7, dur: 0.18, vol: v * 0.7, curve: 2.5, wrap }); tone(out, t, { f: 230, f1: 170, dur: 0.1, vol: v * 0.5, wave: 'tri', wrap }); },
  clap(out, t, v = 1, wrap) { for (let i = 0; i < 3; i++) hiss(out, t + i * 0.011, { f: 1300, q: 1.2, dur: i < 2 ? 0.02 : 0.16, vol: v * 0.8, wrap }); },
  hat(out, t, v = 1, open, wrap) { hiss(out, t, { f: 7000, mode: 'hp', dur: open ? 0.22 : 0.045, vol: v * 0.35, curve: 2, wrap }); },
  crash(out, t, v = 1, wrap) { hiss(out, t, { f: 5000, f1: 3500, mode: 'hp', dur: 1.4, vol: v * 0.3, curve: 2.5, wrap }); },
  tom(out, t, f, v = 1, wrap) { tone(out, t, { f: f * 1.5, f1: f, dur: 0.25, vol: v * 0.8, glide: 0.3, wrap }); },
  pluck(out, t, m, dur = 0.3, v = 0.3, wrap, bright = 3000) { tone(out, t, { f: mtof(m), dur, vol: v, wave: 'saw', lp: bright, lp1: 300, curve: 2.2, detune: 0.006, wrap }); },
  marimba(out, t, m, v = 0.3, wrap) { const f = mtof(m); tone(out, t, { f, dur: 0.35, vol: v, curve: 3, wrap }); tone(out, t, { f: f * 4, dur: 0.06, vol: v * 0.3, wrap }); },
  bell(out, t, m, v = 0.2, dur = 0.8, wrap) { const f = mtof(m); tone(out, t, { f, dur, vol: v, curve: 3, wrap }); tone(out, t, { f: f * 2.76, dur: dur * 0.5, vol: v * 0.35, curve: 3, wrap }); tone(out, t, { f: f * 5.4, dur: dur * 0.2, vol: v * 0.15, wrap }); },
  brass(out, t, m, dur = 0.25, v = 0.2, wrap) { tone(out, t, { f: mtof(m), dur, vol: v, wave: 'saw', detune: 0.008, lp: 3200, lp1: 900, a: 0.015, rel: Math.min(0.06, dur / 3), decay: 2.5, wrap }); },
  bass(out, t, m, dur = 0.2, v = 0.4, wrap) { const f = mtof(m); tone(out, t, { f, dur, vol: v, wave: 'saw', lp: 900, lp1: 180, a: 0.004, rel: 0.03, decay: 3, wrap }); tone(out, t, { f, dur, vol: v * 0.8, a: 0.004, rel: 0.03, wrap }); },
  // Karplus-Strong string: surf guitar and ukulele.
  string(out, t, m, dur = 0.5, v = 0.3, wrap, damp = 0.496, bright = 1) {
    const N = Math.max(2, Math.round(SR / mtof(m))), ring = new Float32Array(N);
    let last = 0; for (let i = 0; i < N; i++) { last += (noise() - last) * bright; ring[i] = last; }
    const n = Math.floor(dur * SR), s0 = Math.floor(t * SR);
    for (let i = 0; i < n; i++) {
      let j = s0 + i; if (j >= out.length) { if (!wrap) break; j %= out.length; }
      const k = i % N, x = ring[k]; ring[k] = (x + ring[(k + 1) % N]) * damp;
      out[j] += x * v * Math.min(1, (n - i) / 300);
    }
  },
};

// A cartoon voice: pulse source through two vowel formants.
const VOWELS = { a: [800, 1200], e: [500, 1900], i: [320, 2300], o: [520, 850], u: [350, 700] };
export function voice(out, t0, { f = 300, f1 = f, dur = 0.15, from = 'a', to = from, vol = 0.4, vib = 0.02, shape }) {
  const n = Math.floor(dur * SR), s0 = Math.floor(t0 * SR), A = svf(), B = svf(), C = svf();
  let p = 0;
  for (let i = 0; i < n && s0 + i < out.length; i++) {
    const u = i / n, t = i / SR;
    const fr = (shape ? f * shape(u) : f * (f1 / f) ** u) * (1 + vib * Math.sin(t * 34));
    p += fr / SR;
    const src = saw(p) * 0.8 + noise() * 0.05;
    const F1 = VOWELS[from][0] + (VOWELS[to][0] - VOWELS[from][0]) * u, F2 = VOWELS[from][1] + (VOWELS[to][1] - VOWELS[from][1]) * u;
    const x = A(src, F1 * 1.25, 5).bp + B(src, Math.min(F2 * 1.2, 4200), 6).bp * 0.7 + C(src, 3200, 4).bp * 0.15;
    out[s0 + i] += x * vol * Math.min(1, t / 0.015) * Math.min(1, (dur - t) / 0.05);
  }
  return out;
}

// ---------------------------------------------------------------- effects
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
export const penta = i => PENTA[Math.max(0, Math.min(PENTA.length - 1, i))];
const arp = (b, t, notes, gap, fn) => notes.forEach((m, i) => fn(b, t + i * gap, m, i));

const SFX = {
  hop: [3, v => { const b = buf(0.22); tone(b, 0, { f: 260 + v * 30, f1: 620 + v * 40, dur: 0.16, vol: 0.5, wave: 'tri', curve: 1.5 }); hiss(b, 0, { f: 800, f1: 2400, dur: 0.12, vol: 0.15 }); return norm(b, 0.5); }],
  land: [3, v => { const b = buf(0.16); tone(b, 0, { f: 130 + v * 12, f1: 60, dur: 0.12, vol: 0.7 }); hiss(b, 0, { f: 500, mode: 'lp', dur: 0.08, vol: 0.5 }); return norm(b, 0.45); }],
  step: [4, v => { const b = buf(0.06); hiss(b, 0, { f: 700 + v * 160, q: 1.5, dur: 0.05, vol: 0.5, curve: 3 }); return norm(b, 0.16); }],
  spark: [1, () => { const b = buf(0.4); I.bell(b, 0, 84, 0.4, 0.35); I.marimba(b, 0, 96, 0.2); tone(b, 0, { f: 2093, f1: 3136, dur: 0.06, vol: 0.15 }); return norm(b, 0.42); }],
  call: [1, () => { const b = buf(0.25); tone(b, 0, { f: 880, dur: 0.07, vol: 0.3, wave: 'pulse', lp: 3000 }); tone(b, 0.07, { f: 1320, dur: 0.14, vol: 0.3, wave: 'pulse', lp: 3000 }); return norm(b, 0.32); }],
  send: [3, v => { const b = buf(0.7); hiss(b, 0, { f: 400, f1: 3500, q: 1.4, dur: 0.5, vol: 0.7, shape: bell }); tone(b, 0, { f: 180, f1: 720, dur: 0.25, vol: 0.35, wave: 'saw', lp: 2000, curve: 1.5 });
    voice(b, 0.02, [{ f: 330, f1: 560, from: 'u', to: 'i', dur: 0.32 }, { f: 380, f1: 600, from: 'e', to: 'a', dur: 0.3 }, { f: 300, f1: 520, from: 'o', to: 'a', dur: 0.34 }][v]); return norm(b, 0.75); }],
  fearless: [2, v => { const b = buf(1.0); hiss(b, 0, { f: 300, f1: 4500, q: 1.2, dur: 0.6, vol: 0.7, shape: bell }); I.kick(b, 0, 0.8);
    voice(b, 0.02, { f: 360 + v * 40, dur: 0.55, from: 'u', to: 'u', vol: 0.5, shape: u => 1 + 0.9 * Math.sin(Math.min(1, u * 1.6) * 1.57) + (u > 0.6 ? 0.25 : 0) });
    arp(b, 0.03, [72, 76, 79, 84], 0.045, (o, t, m) => I.brass(o, t, m, 0.3, 0.16)); I.bell(b, 0.2, 96, 0.15, 0.6); return norm(b, 0.85); }],
  weak: [1, () => { const b = buf(0.5); voice(b, 0, { f: 300, f1: 220, dur: 0.3, from: 'e', to: 'u', vol: 0.5 }); hiss(b, 0, { f: 500, f1: 1200, dur: 0.3, vol: 0.3, shape: bell }); return norm(b, 0.5); }],
  launch: [2, v => { const b = buf(0.6); tone(b, 0, { f: 160 + v * 20, f1: 900, dur: 0.35, vol: 0.5, vib: 0.08, vibF: 28, curve: 1.2 }); hiss(b, 0, { f: 600, f1: 3000, dur: 0.5, vol: 0.5, shape: bell }); I.kick(b, 0, 0.6); return norm(b, 0.7); }],
  chain: [1, () => { const b = buf(0.7); tone(b, 0, { f: 200, f1: 700, dur: 0.22, vol: 0.5, vib: 0.1, vibF: 30, curve: 1.3 }); arp(b, 0.02, [79, 84, 88], 0.05, (o, t, m) => I.marimba(o, t, m, 0.4)); I.bell(b, 0.12, 91, 0.2, 0.5); hiss(b, 0, { f: 2000, f1: 6000, dur: 0.25, vol: 0.2 }); return norm(b, 0.75); }],
  perfect: [1, () => { const b = buf(0.9); arp(b, 0, [84, 88, 91, 96, 100], 0.04, (o, t, m) => I.bell(o, t, m, 0.25, 0.6)); return norm(b, 0.5); }],
  miss: [1, () => { const b = buf(0.25); tone(b, 0, { f: 400, f1: 250, dur: 0.18, vol: 0.4, wave: 'tri' }); return norm(b, 0.3); }],
  swish: [3, v => norm(hiss(buf(0.25), 0, { f: 1200 + v * 300, f1: 3500, q: 2, dur: 0.22, vol: 0.5, shape: bell }), 0.3)],
  bigland: [1, () => { const b = buf(0.6); I.kick(b, 0, 1); hiss(b, 0, { f: 1200, f1: 200, mode: 'lp', dur: 0.4, vol: 0.8 }); return norm(drive(b, 1.5), 0.8); }],
  smash: [3, v => { const b = buf(0.9); I.kick(b, 0, 1); hiss(b, 0, { f: 2500, f1: 300, mode: 'lp', dur: 0.6, vol: 1, curve: 3 });
    for (let i = 0; i < 9; i++) { const t = rnd() * 0.35; hiss(b, t, { f: 600 + rnd() * 2500, q: 3, dur: 0.05 + rnd() * 0.06, vol: 0.7 }); tone(b, t, { f: 150 + rnd() * 300 + v * 20, f1: 90, dur: 0.07, vol: 0.3, wave: 'sq', lp: 1500 }); }
    return norm(drive(b, 2), 0.9); }],
  strike: [2, v => { const b = buf(1.0); I.kick(b, 0, 0.7); for (let i = 0; i < 10; i++) { const t = i * 0.035 + rnd() * 0.05, f = 500 + rnd() * 700; tone(b, t, { f, f1: f * 0.8, dur: 0.09, vol: 0.4, wave: 'tri', curve: 3 }); hiss(b, t, { f: 2500, q: 2, dur: 0.04, vol: 0.5 }); }
    for (let i = 0; i < 3; i++) voice(b, 0.05 + i * 0.07, { f: 500 + i * 130 + v * 50, f1: 900 + i * 100, dur: 0.25, from: 'o', to: 'a', vol: 0.18 }); return norm(b, 0.8); }],
  door: [1, () => { const b = buf(0.9); I.kick(b, 0, 0.6); hiss(b, 0, { f: 900, dur: 0.1, vol: 0.6 }); arp(b, 0.05, [72, 76, 79, 84, 88], 0.06, (o, t, m) => { I.marimba(o, t, m, 0.4); I.pluck(o, t, m, 0.3, 0.15); }); I.bell(b, 0.35, 96, 0.2); return norm(b, 0.75); }],
  crowd: [2, v => { const b = buf(1.8); hiss(b, 0, { f: 1100, q: 0.6, dur: 1.8, vol: 0.5, shape: u => Math.min(1, u * 6) * (1 - u) ** 1.5 }); hiss(b, 0, { f: 2600, q: 0.8, dur: 1.6, vol: 0.25, shape: u => Math.min(1, u * 5) * (1 - u) ** 2 });
    for (let i = 0; i < 9; i++) voice(b, rnd() * 0.3, { f: 250 + rnd() * 350 + v * 30, dur: 0.6 + rnd() * 0.6, from: 'i', to: 'e', vol: 0.08, vib: 0.04, shape: u => 1 + 0.3 * Math.sin(u * 3) }); return norm(b, 0.5); }],
  hit: [3, v => { const b = buf(0.6); I.kick(b, 0, 1); tone(b, 0, { f: 320 + v * 40, f1: 110, dur: 0.25, vol: 0.5, wave: 'sq', lp: 1800 }); hiss(b, 0, { f: 1500, dur: 0.15, vol: 0.7 }); voice(b, 0.06, { f: 520, f1: 300, dur: 0.25, from: 'o', to: 'u', vol: 0.4 });
    for (let i = 0; i < 3; i++) tone(b, 0.25 + i * 0.09, { f: 1800 + i * 300, f1: 2600, dur: 0.07, vol: 0.1 }); return norm(drive(b, 1.5), 0.85); }],
  bump: [1, () => { const b = buf(0.35); tone(b, 0, { f: 200, f1: 120, dur: 0.15, vol: 0.6 }); for (let i = 0; i < 5; i++) hiss(b, i * 0.04, { f: 3000, q: 1, dur: 0.06, vol: 0.4 }); return norm(b, 0.55); }],
  trap: [1, () => { const b = buf(0.9); [67, 66, 65].forEach((m, i) => tone(b, i * 0.16, { f: mtof(m - 12), f1: mtof(m - 12.5), dur: i < 2 ? 0.16 : 0.5, vol: 0.4, wave: 'saw', lp: 1200, lp1: 400, vib: i < 2 ? 0 : 0.02, vibF: 7, curve: 1 })); return norm(b, 0.55); }],
  warn: [1, () => { const b = buf(0.9); tone(b, 0, { f: 1800, f1: 500, dur: 0.85, vol: 0.25, a: 0.2, curve: 0.6 }); tone(b, 0, { f: 660, dur: 0.08, vol: 0.3, wave: 'sq', lp: 2500 }); tone(b, 0.12, { f: 660, dur: 0.08, vol: 0.3, wave: 'sq', lp: 2500 }); return norm(b, 0.35); }],
  stamp: [1, () => { const b = buf(0.5); I.kick(b, 0, 1); tone(b, 0, { f: 90, f1: 40, dur: 0.4, vol: 0.8 }); hiss(b, 0, { f: 900, mode: 'lp', dur: 0.2, vol: 1 }); hiss(b, 0, { f: 3000, dur: 0.03, vol: 0.6 }); return norm(drive(b, 2.5), 0.8); }],
  near: [2, v => { const b = buf(0.35); hiss(b, 0, { f: 3000, f1: 700, q: 2.5, dur: 0.3, vol: 0.6, shape: bell }); tone(b, 0.05, { f: 1200 + v * 200, f1: 1800 + v * 200, dur: 0.1, vol: 0.15 }); return norm(b, 0.4); }],
  skid: [1, () => { const b = buf(0.5); hiss(b, 0, { f: 2200, f1: 1500, q: 6, dur: 0.4, vol: 0.8, curve: 1 }); tone(b, 0, { f: 1100, f1: 800, dur: 0.35, vol: 0.12, wave: 'saw', vib: 0.05, vibF: 40, lp: 3000 }); return norm(b, 0.45); }],
  think: [3, v => { const b = buf(1.0); const n = 5 + v; for (let i = 0; i < n; i++) voice(b, i * 0.11, { f: 150 + rnd() * 70, f1: 140 + rnd() * 90, dur: 0.1, from: i % 2 ? 'u' : 'o', to: ['a', 'e', 'o'][i % 3], vol: 0.5 }); return norm(b, 0.4); }],
  tick: [1, () => { const b = buf(0.08); tone(b, 0, { f: 1500, dur: 0.03, vol: 0.5, wave: 'tri' }); hiss(b, 0, { f: 4000, dur: 0.02, vol: 0.4 }); return norm(b, 0.3); }],
  iffy: [4, v => { const b = buf(0.7); const base = [210, 260, 180, 320][v]; for (let i = 0; i < 4; i++) { const f = base * (1 + (rnd() - 0.3) * 0.5); voice(b, i * 0.1 + (i > 1 ? 0.04 : 0), { f, f1: f * (v === 3 ? 1.5 : i === 3 ? 1.25 : 0.9), dur: i === 3 ? 0.2 : 0.09, from: ['o', 'a', 'e', 'u'][(i + v) % 4], to: ['e', 'o', 'a', 'i'][(i * 3 + v) % 4], vol: 0.5, vib: 0.05 }); } return norm(b, 0.4); }],
  fumble: [1, () => { const b = buf(1.3); tone(b, 0, { f: 900, f1: 150, dur: 0.9, vol: 0.3, vib: 0.03, vibF: 9, curve: 0.7 }); [0, 1, 2, 3].forEach(i => tone(b, 0.1 + i * 0.22, { f: mtof(55 - i), f1: mtof(55 - i - (i === 3 ? 1 : 0)), dur: i === 3 ? 0.5 : 0.2, vol: 0.3, wave: 'saw', lp: 900, vib: i === 3 ? 0.03 : 0, curve: 1 })); return norm(b, 0.55); }],
  button: [1, () => { const b = buf(1.6); tone(b, 0, { f: 200, f1: 100, dur: 0.08, vol: 0.6, wave: 'sq', lp: 2000 }); for (let i = 0; i < 3; i++) [60, 64, 67, 72].forEach(m => I.brass(b, 0.08 + i * 0.13, m + 12, i < 2 ? 0.1 : 0.7, 0.14));
    for (let i = 0; i < 12; i++) I.bell(b, 0.3 + i * 0.06, 84 + penta(i % 8), 0.08, 0.4); hiss(b, 0.05, { f: 3000, f1: 800, dur: 0.5, vol: 0.4 }); return norm(b, 0.85); }],
  gold: [1, () => { const b = buf(1.3); arp(b, 0, [76, 79, 84, 88, 91, 96], 0.055, (o, t, m) => { I.bell(o, t, m, 0.25, 0.8); tone(o, t, { f: mtof(m), dur: 0.12, vol: 0.12, wave: 'pulse', lp: 4000 }); }); return norm(b, 0.7); }],
  perk: [1, () => { const b = buf(0.8); tone(b, 0, { f: 300, f1: 1200, dur: 0.3, vol: 0.3, wave: 'tri', curve: 1 }); arp(b, 0.15, [72, 79, 84], 0.07, (o, t, m) => I.pluck(o, t, m, 0.4, 0.3)); I.bell(b, 0.3, 91, 0.2, 0.5); return norm(b, 0.65); }],
  boost: [1, () => norm(hiss(tone(buf(0.7), 0, { f: 200, f1: 1000, dur: 0.4, vol: 0.3, wave: 'saw', lp: 800, lp1: 4000, curve: 1.2 }), 0, { f: 500, f1: 4000, dur: 0.6, vol: 0.5, shape: bell }), 0.55)],
  ride: [1, () => { const b = buf(1.0); tone(b, 0, { f: 70, f1: 220, dur: 0.8, vol: 0.5, wave: 'saw', lp: 600, lp1: 2500, curve: 0.8, detune: 0.02 }); [0, 0.16].forEach(t => { tone(b, t, { f: 440, dur: 0.12, vol: 0.25, wave: 'sq', lp: 2500, curve: 0.5 }); tone(b, t, { f: 554, dur: 0.12, vol: 0.25, wave: 'sq', lp: 2500, curve: 0.5 }); }); return norm(b, 0.65); }],
  combo: [1, () => { const b = buf(0.5); arp(b, 0, [79, 83, 86, 91], 0.05, (o, t, m) => tone(o, t, { f: mtof(m), dur: 0.15, vol: 0.3, wave: 'pulse', lp: 5000 })); return norm(b, 0.45); }],
  full: [1, () => { const b = buf(2.0); hiss(b, 0, { f: 300, f1: 6000, dur: 0.5, vol: 0.5, curve: 0.3, shape: u => u * u }); I.kick(b, 0.45, 1); I.crash(b, 0.45, 1.5);
    arp(b, 0, [60, 64, 67, 72, 76, 79, 84], 0.06, (o, t, m) => I.pluck(o, t, m, 0.3, 0.3, false, 5000)); [60, 67, 72, 76, 79].forEach(m => I.brass(b, 0.45, m, 1.2, 0.16)); voice(b, 0.45, { f: 400, dur: 0.8, from: 'i', to: 'a', vol: 0.35, shape: u => 1 + u * 0.6 }); return norm(b, 0.9); }],
  fullEnd: [1, () => norm(tone(buf(0.5), 0, { f: 900, f1: 200, dur: 0.45, vol: 0.3, wave: 'tri', curve: 1 }), 0.35)],
  count: [1, () => { const b = buf(0.35); tone(b, 0, { f: 440, dur: 0.3, vol: 0.4, wave: 'sq', lp: 2500, curve: 1 }); tone(b, 0, { f: 880, dur: 0.2, vol: 0.15 }); return norm(b, 0.55); }],
  go: [1, () => { const b = buf(1.2); [69, 76, 81].forEach(m => { tone(b, 0, { f: mtof(m), dur: 0.8, vol: 0.25, wave: 'sq', lp: 4000, curve: 1.5 }); I.brass(b, 0, m, 0.7, 0.2); }); I.crash(b, 0, 1); I.kick(b, 0, 0.8); return norm(b, 0.8); }],
  mega: [1, () => { const b = buf(2.2); I.kick(b, 0, 1); tone(b, 0, { f: 80, f1: 30, dur: 1.2, vol: 0.8 }); hiss(b, 0, { f: 200, f1: 5000, q: 1, dur: 1.6, vol: 0.6, shape: u => Math.sin(Math.PI * Math.sqrt(u)) }); I.crash(b, 0, 1.4);
    [[0, 60], [0.12, 64], [0.24, 67], [0.36, 72]].forEach(([t, m], i) => [0, 4, 7].forEach(d => I.brass(b, t, m + d, i < 3 ? 0.12 : 1.1, 0.12))); return norm(b, 0.9); }],
  thunder: [1, () => { const b = buf(1.8); hiss(b, 0, { f: 3000, f1: 200, mode: 'lp', dur: 0.4, vol: 0.8 }); hiss(b, 0.05, { f: 300, f1: 80, mode: 'lp', dur: 1.7, vol: 1.5, shape: u => (1 - u) ** 2 * (0.6 + 0.4 * Math.sin(u * 30)) }); return norm(drive(b, 2), 0.7); }],
  bossHit: [1, () => { const b = buf(0.5); tone(b, 0, { f: 1200, f1: 150, dur: 0.2, vol: 0.4, wave: 'saw', lp: 4000 }); voice(b, 0.1, { f: 200, f1: 130, dur: 0.3, from: 'o', to: 'u', vol: 0.6 }); I.kick(b, 0.08, 0.6); return norm(b, 0.6); }],
  bossDown: [1, () => { const b = buf(2.4); voice(b, 0, { f: 400, f1: 90, dur: 1.0, from: 'a', to: 'u', vol: 0.6, vib: 0.08 }); tone(b, 0.9, { f: 100, f1: 1500, dur: 0.12, vol: 0.6 }); hiss(b, 1.0, { f: 4000, f1: 300, mode: 'lp', dur: 1.0, vol: 1 }); I.kick(b, 1.0, 1); arp(b, 1.1, [72, 76, 79, 84, 88, 91, 96], 0.07, (o, t, m) => I.bell(o, t, m, 0.2, 0.8)); return norm(b, 0.9); }],
  finish: [1, () => { const b = buf(3.2); const seq = [[0, 67, 0.14], [0.15, 72, 0.14], [0.3, 76, 0.14], [0.45, 79, 0.4], [0.9, 76, 0.14], [1.05, 79, 1.6]];
    for (const [t, m, d] of seq) { I.brass(b, t, m, d + 0.05, 0.3); I.brass(b, t, m - 12, d + 0.05, 0.2); tone(b, t, { f: mtof(m + 12), dur: d, vol: 0.08, wave: 'pulse', lp: 5000, curve: 1 }); }
    [48, 55, 60, 64].forEach(m => I.brass(b, 1.05, m, 1.7, 0.14)); I.kick(b, 0.45, 0.8); I.kick(b, 1.05, 1); I.crash(b, 1.05, 1.5); for (let i = 0; i < 6; i++) I.snare(b, 0.6 + i * 0.07, 0.3 + i * 0.08);
    arp(b, 1.1, [84, 88, 91, 96, 100, 103], 0.08, (o, t, m) => I.bell(o, t, m, 0.1, 1)); return norm(b, 0.9); }],
  lose: [1, () => { const b = buf(1.8); [[0, 67], [0.3, 66], [0.6, 65], [0.9, 64]].forEach(([t, m], i) => tone(b, t, { f: mtof(m - 12), f1: mtof(m - 12 - (i === 3 ? 1.5 : 0.3)), dur: i === 3 ? 0.85 : 0.28, vol: 0.4, wave: 'saw', lp: 1400, lp1: 500, vib: i === 3 ? 0.025 : 0.005, vibF: 6, a: 0.03, curve: 0.8 })); return norm(b, 0.6); }],
  click: [1, () => norm(tone(buf(0.08), 0, { f: 600, f1: 900, dur: 0.06, vol: 0.4, wave: 'tri' }), 0.35)],
  back: [1, () => norm(tone(buf(0.1), 0, { f: 700, f1: 400, dur: 0.08, vol: 0.4, wave: 'tri' }), 0.3)],
  refuse: [1, () => { const b = buf(0.2); tone(b, 0, { f: 160, dur: 0.07, vol: 0.4, wave: 'sq', lp: 900 }); tone(b, 0.09, { f: 140, dur: 0.09, vol: 0.4, wave: 'sq', lp: 900 }); return norm(b, 0.3); }],
  tally: [1, () => norm(tone(buf(0.05), 0, { f: 1400, dur: 0.04, vol: 0.3, wave: 'pulse', lp: 4000 }), 0.2)],
  medal: [1, () => { const b = buf(1.2); [72, 76, 79].forEach(m => I.brass(b, 0, m, 0.12, 0.2)); [77, 81, 84].forEach(m => I.brass(b, 0.14, m, 0.7, 0.2)); I.bell(b, 0.14, 96, 0.2, 1); return norm(b, 0.65); }],
  cheer: [4, v => { const b = buf(0.7); const S = [[300, 'e', 'i', u => 1 + u * 0.8], [380, 'u', 'u', u => 1 + 0.5 * Math.sin(u * 3.14) + (u > 0.5 ? 0.4 : 0)], [280, 'a', 'i', u => 1.3 - u * 0.3 + (u > 0.5 ? 0.5 : 0)], [340, 'o', 'e', u => 1 + Math.floor(u * 3) * 0.25]][v]; voice(b, 0, { f: S[0], dur: 0.55, from: S[1], to: S[2], shape: S[3], vol: 0.5 }); return norm(b, 0.55); }],
  team: [1, () => { const b = buf(0.6); I.clap(b, 0, 1); I.clap(b, 0.1, 1); arp(b, 0.05, [76, 81, 88], 0.06, (o, t, m) => I.marimba(o, t, m, 0.4)); return norm(b, 0.55); }],
  shield: [1, () => { const b = buf(0.4); tone(b, 0, { f: 300, f1: 1400, dur: 0.08, vol: 0.6 }); hiss(b, 0, { f: 3000, dur: 0.1, vol: 0.5 }); I.bell(b, 0.03, 88, 0.2, 0.35); return norm(b, 0.55); }],
};
export const SOUNDS = Object.keys(SFX);
export const variants = name => SFX[name][0];
export function render(name, v = 0) {
  let h = 7; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  reseed(h + v * 1013);
  return SFX[name][1](v);
}
