// Every sound effect, synthesised into mono buffers.
import { Tape, noiseGen } from './synth.js';

export const SFX_RATE = 32000;
const TAU = Math.PI * 2;
// Pentatonic ladder in A for rising chains.
export const LADDER = [69, 71, 73, 76, 78, 81, 83, 85, 88, 90, 93];

function mono(dur, fn, seed = 1) {
  const n = Math.floor(dur * SFX_RATE), out = new Float32Array(n), r = noiseGen(seed);
  for (let i = 0; i < n; i++) out[i] = fn(i / SFX_RATE, r, i / n);
  // de-click the tail
  const f = Math.min(n, 200); for (let i = 0; i < f; i++) out[n - 1 - i] *= i / f;
  return out;
}
function svf() { // state-variable bandpass
  let lp = 0, bp = 0;
  return (x, f, q = 1) => { const k = Math.min(1.2, 2 * Math.sin((Math.PI * Math.min(f, 7000)) / SFX_RATE)); lp += k * bp; const hp = x - lp - bp / q; bp += k * hp; return bp; };
}
const fromTape = (dur, fn, gain = 1) => { const tp = new Tape(dur, SFX_RATE); fn(tp); tp.master(gain); return tp.L.map((v, i) => (v + tp.R[i]) * 0.5); };

function whoosh(dur, f0, f1, f2, seed, g = 1) {
  const bp = svf(), bp2 = svf();
  return mono(dur, (t, r, u) => {
    const f = u < 0.5 ? f0 + (f1 - f0) * (u * 2) ** 1.5 : f1 + (f2 - f1) * ((u - 0.5) * 2);
    const e = Math.sin(Math.PI * Math.min(1, u ** 0.8)) ** 1.5;
    const w = r();
    return (bp(w, f, 1.6) * 0.9 + bp2(w, f * 2.1, 3) * 0.3) * e * g;
  }, seed);
}
// Cartoon voice: a glottal pulse through two formants.
function voice(dur, pitch, f1, f2, seed, { vib = 0, rough = 0, g = 0.5 } = {}) {
  const a = svf(), b = svf(), c = svf(); let ph = 0;
  return mono(dur, (t, r, u) => {
    const f = pitch(u) * (1 + vib * Math.sin(TAU * 7 * t)) * (1 + rough * r() * 0.2);
    ph = (ph + f / SFX_RATE) % 1;
    const src = (ph < 0.4 ? Math.sin((ph / 0.4) * Math.PI) : 0) * 2 - 0.5 + r() * 0.08;
    const F1 = typeof f1 === 'function' ? f1(u) : f1, F2 = typeof f2 === 'function' ? f2(u) : f2;
    const e = Math.min(1, t * 40) * Math.min(1, (1 - u) * 5);
    return Math.tanh((a(src, F1, 5) + b(src, F2, 7) * 0.7 + c(src, 2800, 6) * 0.25) * 1.5) * e * g;
  }, seed);
}
// Magpie carol: liquid FM warbles.
function carol(seed, notes = 7, base = 900) {
  const r = noiseGen(seed), seq = [];
  let at = 0;
  for (let i = 0; i < notes; i++) { const d = 0.07 + Math.abs(r()) * 0.13, f = base * 2 ** (Math.round(r() * 7) / 12 * 1.6); seq.push([at, d, f, f * (1 + r() * 0.5), Math.abs(r())]); at += d + 0.015; }
  let ph = 0, mph = 0;
  return mono(at + 0.05, t => {
    const s = seq.find(q => t >= q[0] && t < q[0] + q[1]); if (!s) return 0;
    const u = (t - s[0]) / s[1], f = s[2] + (s[3] - s[2]) * u * u + Math.sin(u * 18) * 60 * s[4];
    mph += (TAU * f * 0.5) / SFX_RATE; ph += (TAU * f) / SFX_RATE;
    return Math.sin(ph + Math.sin(mph) * 1.3 * s[4]) * Math.sin(Math.PI * u) ** 0.6 * 0.35;
  }, seed);
}
function mixBuf(...list) {
  const n = Math.max(...list.map(([b, at = 0]) => b.length + Math.floor(at * SFX_RATE))), out = new Float32Array(n);
  for (const [b, at = 0, g = 1] of list) { const o = Math.floor(at * SFX_RATE); for (let i = 0; i < b.length; i++) out[o + i] += b[i] * g; }
  return out;
}
const tone = (dur, f0, f1, decay = 8, g = 0.5, shape = Math.sin) => { let ph = 0; return mono(dur, (t, r, u) => { ph += (TAU * f0 * (f1 / f0) ** u) / SFX_RATE; return shape(ph) * Math.exp(-t * decay) * Math.min(1, t * 600) * g; }); };
const snap = (seed, g = 0.6) => { const bp = svf(); return mono(0.05, (t, r) => bp(r(), 3200, 2) * Math.exp(-t * 120) * g * 2, seed); };
const thud = (f = 120, g = 0.8) => tone(0.25, f * 2, f * 0.5, 16, g);

export const SFX = {
  swoop0: () => whoosh(1.1, 300, 1500, 500, 11, 0.8),
  swoop1: () => whoosh(1.0, 350, 1800, 600, 12, 0.8),
  swoop2: () => whoosh(1.2, 260, 1300, 450, 13, 0.8),
  pull: () => mixBuf([whoosh(0.45, 500, 2200, 1400, 21, 0.7)], ...[0, 0.09, 0.18].map(d => [whoosh(0.08, 300, 700, 300, 22, 0.9), d])),
  // beak clack + bonk; pitched up the ladder at playback for chains
  bonk0: () => mixBuf([snap(31), 0], [snap(32), 0.045, 0.8], [tone(0.18, 520, 180, 22, 0.6), 0.01], [thud(110, 0.5), 0]),
  bonk1: () => mixBuf([snap(33), 0], [snap(34), 0.05, 0.8], [tone(0.16, 640, 240, 24, 0.55), 0.01], [thud(130, 0.5), 0]),
  bonk2: () => mixBuf([snap(35), 0], [snap(36), 0.04, 0.8], [tone(0.2, 430, 300, 18, 0.5, p => Math.sin(p + Math.sin(p * 1.5) * 2)), 0.01], [thud(100, 0.5), 0]),
  chime: () => fromTape(0.7, tp => { tp.marimba(0, 81, 1.6); tp.marimba(0.0, 93, 0.5); }, 1.2),
  perfect: () => fromTape(0.8, tp => { [88, 93, 97].forEach((n, i) => tp.marimba(i * 0.04, n, 1)); tp.reverb(0.3); }, 1.2),
  yelp0: () => voice(0.32, u => 260 + 160 * Math.sin(u * 2.5), u => 500 + 300 * u, 1300, 41),
  yelp1: () => voice(0.4, u => 420 + 200 * Math.sin(u * 3), 800, u => 1400 + 600 * u, 42, { vib: 0.03 }),
  yelp2: () => voice(0.28, u => 180 + 90 * Math.sin(u * 3), u => 700 - 300 * u, u => 1100 - 300 * u, 43, { rough: 0.3 }),
  yelp3: () => voice(0.5, u => 520 - 150 * u + 60 * Math.sin(u * 20), 850, 1500, 44, { vib: 0.05, g: 0.4 }),
  yelp4: () => voice(0.36, u => 150 + 120 * u, u => 400 + 400 * u, u => 2200 - 900 * u, 45, { rough: 0.2 }),
  yelp5: () => mixBuf([voice(0.12, u => 330 + 80 * u, 600, 1700, 46)], [voice(0.25, u => 420 - 100 * u, 750, 1200, 47), 0.14]),
  oi: () => voice(0.35, u => 170 + 60 * Math.sin(u * 3), u => 550 - 150 * u, u => 900 + 1300 * u, 48, { rough: 0.4, g: 0.6 }),
  hurt: () => mixBuf([thud(80, 1)], [(() => { const bp = svf(); return mono(0.3, (t, r) => bp(r(), 1800, 0.8) * Math.exp(-t * 18) * 1.2, 51); })()], [voice(0.4, u => 1100 - 600 * u, 1500, 2600, 52, { rough: 1, g: 0.45 }), 0.05], [tone(0.5, 300, 90, 5, 0.3, p => Math.sign(Math.sin(p)) * 0.5), 0.08]),
  squawk: () => voice(0.3, u => 900 + 300 * Math.sin(u * 3), 1400, 2500, 53, { rough: 1.2, g: 0.4 }),
  carol0: () => carol(61, 8, 800),
  carol1: () => carol(62, 6, 1000),
  carol2: () => carol(63, 10, 700),
  bell: () => mixBuf(...[0, 0.16].map(d => [mono(0.6, t => (Math.sin(TAU * 2350 * t) + 0.6 * Math.sin(TAU * 2350 * 2.76 * t) * Math.exp(-t * 8) + 0.4 * Math.sin(TAU * 3520 * t)) * Math.exp(-t * 7) * (0.75 + 0.25 * Math.sin(TAU * 30 * t)) * 0.22), d])),
  poop: () => { let ph = 0; const bp = svf(); return mono(0.32, (t, r, u) => { ph += (TAU * (95 - 30 * u + 12 * Math.sin(t * 90))) / SFX_RATE; const s = Math.sin(ph) > 0.3 ? 1 : -0.4; return bp(s + r() * 0.3, 500 + 300 * Math.sin(u * 3), 1.5) * Math.sin(Math.PI * u) * 0.7; }, 71); },
  splat: () => { const bp = svf(); return mixBuf([mono(0.3, (t, r, u) => bp(r(), 2500 - 2000 * Math.sqrt(u), 2) * Math.exp(-t * 14) * 1.3, 72)], [tone(0.15, 200, 700, 20, 0.4), 0.02]); },
  plip: () => { const bp = svf(); return mono(0.15, (t, r) => bp(r(), 1200, 2) * Math.exp(-t * 35) * 0.8, 73); },
  refuse: () => mixBuf([tone(0.08, 180, 170, 20, 0.3, p => Math.tanh(Math.sin(p) * 3))], [tone(0.1, 140, 130, 20, 0.3, p => Math.tanh(Math.sin(p) * 3)), 0.09]),
  click: () => tone(0.06, 900, 1300, 60, 0.3),
  back: () => tone(0.07, 800, 500, 50, 0.3),
  ambush: () => mixBuf([fromTape(1.0, tp => { tp.brass(0, [57, 64, 69], 0.1, 2); tp.brass(0.12, [61, 69, 73, 76], 0.4, 2.2); tp.crash(0.12, 1); tp.reverb(0.3); }, 1.3)], [thud(70, 0.9)]),
  streak: () => fromTape(1.2, tp => { [69, 73, 76, 81, 85, 88].forEach((n, i) => tp.marimba(i * 0.05, n, 1.3)); tp.reverb(0.35); }, 1.3),
  shave: () => mixBuf([whoosh(0.3, 2000, 5000, 3000, 81, 0.6)], [tone(0.4, 1760, 2640, 9, 0.2), 0.05]),
  charged: () => fromTape(1.3, tp => { [57, 61, 64, 69, 73, 76].forEach((n, i) => tp.pluck(i * 0.05, n + 12, 0.5, 1.4, 0, 0.9)); tp.brass(0.3, [69, 73, 76], 0.5, 1.5); tp.reverb(0.3); }, 1.2),
  cassowary: () => {
    let ph = 0; const boom = mono(1.6, (t, r, u) => { ph += (TAU * (42 + 20 * Math.sin(u * 3))) / SFX_RATE; const am = 0.6 + 0.4 * Math.sin(TAU * 9 * t); return Math.tanh(Math.sin(ph) * 2.5 + Math.sin(ph * 2) * 0.8) * am * Math.sin(Math.PI * u) * 0.7; });
    const roar = voice(0.9, u => 110 + 80 * Math.sin(u * 3), 600, 1100, 91, { rough: 2, g: 0.7 });
    return mixBuf([boom], [roar, 0.05], [fromTape(1.6, tp => { for (let i = 0; i < 8; i++) tp.tom(i * 0.17, 70 + (i % 2) * 15, 1); tp.crash(0, 1.5); }, 1.2), 0, 0.8]);
  },
  bowl: () => mixBuf([thud(90, 0.9)], [tone(0.35, 200, 900, 6, 0.3, p => Math.sin(p + 3 * Math.sin(p * 0.05)))]),
  bark: () => mixBuf([voice(0.13, u => 420 - 150 * u, 900, 1800, 95, { rough: 1.5, g: 0.6 })], [voice(0.15, u => 450 - 180 * u, 900, 1800, 96, { rough: 1.5, g: 0.6 }), 0.18]),
  transit: () => mixBuf([whoosh(2.6, 200, 1600, 300, 101, 0.8)], [carol(64, 9, 900), 0.5, 0.8]),
  count: () => fromTape(0.4, tp => tp.marimba(0, 76, 2), 1.2),
  go: () => mixBuf([fromTape(1.2, tp => { tp.brass(0, [69, 73, 76, 81], 0.5, 2.5); tp.crash(0, 1.2); tp.kick(0, 1); tp.reverb(0.3); }, 1.2)], [carol(65, 5, 1100), 0.1, 0.7]),
  over: () => fromTape(2.2, tp => { [[64, 0], [63, 0.3], [62, 0.6]].forEach(([n, a]) => tp.brass(a, [n - 12, n], 0.25, 2)); tp.brass(0.9, [49, 61], 0.9, 2); tp.reverb(0.3); }, 1.2),
  best: () => fromTape(2.4, tp => { [[69, 0], [73, 0.12], [76, 0.24], [81, 0.36]].forEach(([n, a]) => tp.brass(a, [n - 12, n], 0.1, 2)); tp.brass(0.55, [57, 69, 73, 76, 81], 1.0, 2.5); tp.crash(0.55, 1.4); tp.kick(0.55); [81, 85, 88, 93].forEach((n, i) => tp.marimba(0.6 + i * 0.07, n, 1)); tp.reverb(0.35); }, 1.1),
  unlock: () => fromTape(1.6, tp => { [76, 81, 85, 88, 93].forEach((n, i) => { tp.marimba(i * 0.08, n, 1.4); tp.pluck(i * 0.08, n - 12, 0.6, 1, 0, 0.8); }); tp.reverb(0.4); }, 1.2),
  tick: () => tone(0.03, 1800, 1800, 120, 0.15),
};
export const semis = n => 2 ** (n / 12);

const LEVEL = { swoop: 0.55, pull: 0.5, bonk: 0.7, chime: 0.4, perfect: 0.4, yelp: 0.32, oi: 0.4, hurt: 0.95, squawk: 0.35, carol: 0.3, bell: 0.5, poop: 0.5, splat: 0.6, plip: 0.35, refuse: 0.3, click: 0.3, back: 0.3, tick: 0.15, cassowary: 0.9, bark: 0.4, bowl: 0.6 };
export function build(name) {
  const b = SFX[name](); let p = 1e-6;
  for (const v of b) p = Math.max(p, Math.abs(v));
  const g = (LEVEL[name.replace(/\d$/, '')] ?? 0.7) / p;
  for (let i = 0; i < b.length; i++) b[i] *= g;
  return b;
}

const HIGH = new Set(['jogger', 'shopper', 'fixie', 'skater']);
// Map a simulation event to sounds: [name, gain, rate, delay].
export function cues(e, pick = n => Math.floor(Math.random() * n)) {
  const v = (n, k) => n + pick(k), wob = () => 0.94 + Math.random() * 0.12;
  switch (e.type) {
    case 'swoop': return [[v('swoop', 3), 1, wob()], ...(pick(5) === 0 ? [['squawk', 0.6, wob()]] : [])];
    case 'pull': return [['pull', 1, wob()]];
    case 'hit': {
      const step = LADDER[Math.min(LADDER.length - 1, e.chain + 1)] - 81;
      const out = [[v('bonk', 3), 1, wob()], ['chime', 0.9, semis(step), 0.02]];
      if (e.ambush) out.push(['ambush', 1, 1]);
      else if (e.perfect) out.push(['perfect', 0.7, 1, 0.05]);
      if (e.chain < 4 || pick(2)) out.push([v('yelp', 6), 0.9, (HIGH.has(e.kind) ? 1.25 : e.kind === 'grump' || e.kind === 'mayor' ? 0.8 : 1) * wob(), 0.06]);
      return out;
    }
    case 'hurt': return [['hurt', 1, 1], e.kind === 'cyclist' ? ['bell', 0.8, 1] : ['oi', 1, wob(), 0.1], ...(e.kind === 'grump' ? [['bark', 1, 1, 0.2]] : [])];
    case 'points': return e.kind === 'streak' ? [['streak', 1, 1]] : e.kind === 'shave' ? [['shave', 1, 1]] : e.kind === 'jackpot' ? [['streak', 1, 1.12], ['perfect', 1, 1, 0.1]] : e.kind === 'bonus' ? [['chime', 0.7, 1.5]] : [];
    case 'poop': return [['poop', 1, wob()]];
    case 'splat': return e.kind === 'ground' ? [['plip', 1, wob()]] : [['splat', 1, wob()], [v('yelp', 6), 1, 1.1, 0.08]];
    case 'refuse': return [['refuse', 1, 1]];
    case 'bell': return [['bell', 1, 1]];
    case 'guard': return [['bark', 1, 1], ['oi', 0.8, 0.85, 0.1]];
    case 'charged': return [['charged', 1, 1]];
    case 'cassowary': return [['cassowary', 1, 1]];
    case 'bowl': return [['bowl', 1, wob()], [v('yelp', 6), 0.8, 1.2 * wob(), 0.05]];
    case 'transit': return [['transit', 1, 1]];
    case 'miss': return e.misses % 3 === 0 ? [[v('carol', 3), 0.8, 1]] : [];
    case 'land': return e.chain >= 2 && pick(3) === 0 ? [[v('carol', 3), 0.8, 1]] : [];
    default: return [];
  }
}
