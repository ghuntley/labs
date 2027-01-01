// Every sound effect, synthesized into mono buffers.
import { drums, voice, pluck, fm, filter, noise, mtof, reseed } from './synth.js';

const TAU = Math.PI * 2;
const buf = (sr, s) => new Float32Array(Math.floor(sr * s));
const gen = (sr, s, fn) => { const b = buf(sr, s); for (let i = 0; i < b.length; i++) b[i] = fn(i / sr, i); return b; };
const nz = (sr, s) => gen(sr, s, () => noise());
const env = (b, sr, fn) => { for (let i = 0; i < b.length; i++) b[i] *= fn(i / sr); return b; };
function mixIn(dst, src, sr, t = 0, g = 1) { const o = Math.floor(t * sr); for (let i = 0; i < src.length && o + i < dst.length; i++) dst[o + i] += src[i] * g; return dst; }
const norm = (b, peak = 0.9) => { let p = 1e-6; for (const x of b) p = Math.max(p, Math.abs(x)); for (let i = 0; i < b.length; i++) b[i] *= peak / p; const f = Math.min(200, b.length >> 2); for (let i = 0; i < f; i++) b[b.length - 1 - i] *= i / f; return b; };
const saw = (p) => 2 * (p - Math.floor(p)) - 1, sq = (p, w = 0.5) => ((p - Math.floor(p)) < w ? 1 : -1);

/** Brassy two-reed horn. pattern: [[start, dur, semis]] */
function horn(sr, f, pattern, { ratio = 1.26, bright = 2400, rasp = 0.3, bend = 0.04, w = 0.4 } = {}) {
  const end = Math.max(...pattern.map((p) => p[0] + p[1])) + 0.05, b = buf(sr, end);
  for (const [t0, d, semi = 0] of pattern) {
    const fr = f * 2 ** (semi / 12); let p1 = 0, p2 = 0;
    const v = gen(sr, d + 0.03, (t) => {
      const k = fr * (1 - bend * Math.exp(-t * 40)) * (1 + 0.004 * Math.sin(t * 50));
      p1 += k / sr; p2 += (k * ratio) / sr;
      const e = Math.min(1, t * 120) * (t > d ? Math.max(0, 1 - (t - d) / 0.03) : 1);
      return Math.tanh((sq(p1, w) * 0.6 + saw(p2) * 0.6 + saw(p1 * 2) * rasp) * 1.5) * e;
    });
    mixIn(b, v, sr, t0);
  }
  const body = filter(b.slice(), 'bp', bright * 0.6, 1.5, sr);
  filter(b, 'lp', bright, 0.9, sr);
  for (let i = 0; i < b.length; i++) b[i] = b[i] * 0.6 + body[i] * 1.2;
  return norm(filter(b, 'hp', f * 0.7, 0.7, sr), 0.8);
}

export const HORNS = {
  auto: (sr, v) => horn(sr, 520 + v * 30, v % 2 ? [[0, 0.09], [0.13, 0.09], [0.26, 0.22]] : [[0, 0.12], [0.17, 0.3]], { ratio: 1.5, bright: 3200, rasp: 0.6, w: 0.25 }),
  scooter: (sr, v) => horn(sr, 640 + v * 40, [[0, 0.08], [0.12, 0.08], ...(v ? [[0.24, 0.14]] : [])], { ratio: 1.335, bright: 3600, w: 0.3 }),
  bike: (sr, v) => horn(sr, 440 + v * 25, v % 2 ? [[0, 0.4]] : [[0, 0.1], [0.14, 0.1], [0.28, 0.1]], { ratio: 1.2, bright: 2800 }),
  car: (sr, v) => horn(sr, 400 + v * 22, [[[0, 0.45]], [[0, 0.14], [0.2, 0.35]], [[0, 0.1], [0.15, 0.1], [0.3, 0.3]]][v % 3], { ratio: 1.26, bright: 2200 }),
  taxi: (sr, v) => horn(sr, 370 + v * 15, [[0, 0.18], [0.24, 0.4]], { ratio: 1.19, bright: 1800, rasp: 0.7, bend: 0.1 }),
  classic: (sr) => horn(sr, 300, [[0, 0.25], [0.32, 0.45, 2]], { ratio: 1.5, bright: 1500, rasp: 0.8, bend: 0.18 }),
  suv: (sr, v) => horn(sr, 350 + v * 10, [[0, 0.6]], { ratio: 1.26, bright: 2000 }),
  bus: (sr, v) => horn(sr, 233 + v * 12, [[0, 0.5], [0.56, 0.25]], { ratio: 1.26, bright: 1600, rasp: 0.5 }),
  // the famous musical pressure horn
  truck: (sr, v) => {
    const tunes = [[0, 4, 7, 12, 7, 4, 7, 12], [7, 7, 9, 7, 5, 4, 2, 0], [0, 2, 4, 2, 4, 5, 7, 7], [12, 11, 9, 7, 9, 7, 5, 4]];
    const t = tunes[v % 4];
    return horn(sr, 392, t.map((s, i) => [i * 0.11, i === t.length - 1 ? 0.4 : 0.1, s]), { ratio: 1.5, bright: 2600, rasp: 0.5, bend: 0.02 });
  },
  tempo: (sr, v) => horn(sr, 480 + v * 20, [[0, 0.07], [0.1, 0.07], [0.2, 0.07], [0.3, 0.25]], { ratio: 1.41, bright: 3000, w: 0.2 }),
  bell: (sr) => { const b = buf(sr, 0.8); for (let i = 0; i < 4; i++) mixIn(b, drums.bell(sr, { f: 2100, dec: 0.12 }), sr, i * 0.07 + (i > 1 ? 0.15 : 0)); return norm(b, 0.6); },
  siren: (sr) => horn(sr, 600, [[0, 0.15, 0], [0.16, 0.15, 5], [0.32, 0.15, 0], [0.48, 0.15, 5]], { ratio: 1.005, bright: 3000 }),
};

function formant(sr, dur, f0, vowels, { breath = 0.1, amp } = {}) {
  // glottal source through three moving band-passes; vowels: [[t01, F1, F2, F3], ...]
  const n = Math.floor(dur * sr), out = new Float32Array(n);
  const st = [[0, 0], [0, 0], [0, 0]]; let ph = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n, t = i / sr;
    ph += f0(u, t) / sr;
    const src = (saw(ph) * 0.7 + sq(ph, 0.3) * 0.3) + noise() * breath;
    let k = 0; while (k < vowels.length - 2 && vowels[k + 1][0] < u) k++;
    const A = vowels[k], B = vowels[k + 1], m = Math.min(1, Math.max(0, (u - A[0]) / (B[0] - A[0] || 1)));
    let y = 0;
    for (let j = 0; j < 3; j++) {
      const F = A[j + 1] + (B[j + 1] - A[j + 1]) * m, g = 2 * Math.sin((Math.PI * F) / sr), s = st[j];
      s[0] += g * s[1]; const hp = src - s[0] - s[1] * 0.18; s[1] += g * hp;
      y += s[1] * [1, 0.7, 0.3][j];
    }
    out[i] = y * (amp ? amp(u, t) : Math.min(1, u * 12, (1 - u) * 6));
  }
  return out;
}
const V = { a: [800, 1200, 2600], e: [500, 1900, 2600], i: [300, 2300, 3000], o: [500, 900, 2500], u: [330, 800, 2400], m: [250, 1000, 2300] };
const vw = (...seq) => seq.map(([t, k]) => [t, ...V[k]]);

const arp = (sr, notes, gap, inst, len = 1.2, g = 0.5) => { const b = buf(sr, gap * notes.length + len); notes.forEach((m, i) => m && mixIn(b, inst(mtof(m), i), sr, i * gap, g)); return b; };

export const SFX = {
  ui: (sr) => norm(fm(sr, 880, 0.12, { ratio: 2, index: 1, dec: 0.04 }), 0.4),
  deny: (sr) => norm(arp(sr, [52, 51], 0.09, (f) => voice(sr, f, 0.07, { wave: 'sq', cut: 1200, r: 0.03 }), 0.2), 0.4),
  swing: (sr, v) => { const b = nz(sr, 0.22); const lo = filter(b, 'bp', 700 + v * 250, 1.2, sr); return norm(env(lo, sr, (t) => Math.sin((t / 0.22) * Math.PI) ** 2), 0.5); },
  // willow on leather: a woody thwack
  hit: (sr, v) => { const b = buf(sr, 0.3); mixIn(b, drums.kick(sr, { f0: 220, f1: 70, dec: 0.12 }), sr, 0, 0.9); mixIn(b, env(filter(nz(sr, 0.1), 'bp', 1100 + v * 200, 2, sr), sr, (t) => Math.exp(-t * 60)), sr, 0, 2.5); mixIn(b, drums.na(sr, { f: 620 + v * 60, dec: 0.05 }), sr, 0, 0.8); return norm(b, 0.9); },
  heavy: (sr) => { const b = buf(sr, 0.6); mixIn(b, SFX.hit(sr, 1), sr); mixIn(b, drums.kick(sr, { f0: 160, f1: 40, dec: 0.3 }), sr, 0, 1); mixIn(b, drums.clap(sr), sr, 0, 0.6); return norm(b); },
  ko: (sr) => { const b = buf(sr, 1.1); mixIn(b, SFX.heavy(sr), sr); mixIn(b, arp(sr, [84, 88, 91, 96, 91, 96], 0.06, (f) => fm(sr, f, 0.3, { ratio: 3.5, index: 1.5, dec: 0.1 }), 0.4), sr, 0.12, 0.5); let p = 0; mixIn(b, gen(sr, 0.4, (t) => { p += (900 - t * 1800) / sr; return Math.sin(p * TAU) * 0.25 * (1 - t / 0.4); }), sr, 0.05); return norm(b); },
  hurt: (sr, v) => { const b = buf(sr, 0.35); mixIn(b, drums.kick(sr, { f0: 140, f1: 50, dec: 0.15 }), sr); mixIn(b, norm(formant(sr, 0.2, (u) => 190 - u * 70 + v * 20, vw([0, 'u'], [0.4, 'a'], [1, 'o']), { breath: 0.3 }), 0.5), sr, 0.02); return norm(b, 0.8); },
  thud: (sr) => norm(mixIn(mixIn(buf(sr, 0.4), drums.kick(sr, { f0: 110, f1: 45, dec: 0.18 }), sr), env(filter(nz(sr, 0.2), 'lp', 600, 1, sr), sr, (t) => Math.exp(-t * 25)), sr, 0, 1.5), 0.8),
  crash: (sr, v) => {
    const d = 0.5 + v * 0.35, b = buf(sr, d + 0.3);
    mixIn(b, drums.kick(sr, { f0: 130, f1: 38, dec: 0.2 + v * 0.1 }), sr, 0, 1);
    mixIn(b, env(filter(nz(sr, d), 'lp', 2500 + v * 800, 0.7, sr), sr, (t) => Math.exp(-t * (9 - v * 2))), sr, 0, 1.3);
    for (let i = 0; i < 5 + v * 4; i++) mixIn(b, fm(sr, 300 + Math.abs(noise()) * 1800, 0.3, { ratio: 1.41 + (i % 3) * 0.37, index: 4, dec: 0.08, idec: 0.1 }), sr, Math.abs(noise()) * d * 0.4, 0.25);
    for (let i = 0; i < 4 + v * 3; i++) mixIn(b, env(filter(nz(sr, 0.06), 'bp', 1500 + Math.abs(noise()) * 3000, 3, sr), sr, (t) => Math.exp(-t * 70)), sr, Math.abs(noise()) * d * 0.6, 1.5);
    if (v > 0) for (let i = 0; i < 10; i++) mixIn(b, fm(sr, 3000 + Math.abs(noise()) * 3000, 0.15, { ratio: 2.76, index: 1, dec: 0.04 }), sr, 0.05 + Math.abs(noise()) * 0.5, 0.12);
    return norm(b);
  },
  clang: (sr) => norm(mixIn(mixIn(buf(sr, 0.7), fm(sr, 420, 0.7, { ratio: 1.41, index: 5, dec: 0.2, idec: 0.2 }), sr), fm(sr, 1130, 0.5, { ratio: 2.76, index: 3, dec: 0.12 }), sr, 0, 0.6), 0.7),
  smash: (sr, v) => { const b = buf(sr, 0.7); for (let i = 0; i < 9; i++) { const t = i === 0 ? 0 : Math.abs(noise()) * 0.35; if (v === 1) mixIn(b, fm(sr, 900 + Math.abs(noise()) * 1500, 0.12, { ratio: 2.4, index: 3, dec: 0.03 }), sr, t, 0.5); else mixIn(b, drums.tak(sr, { f: 200 + Math.abs(noise()) * 400, dec: 0.05 }), sr, t, i ? 0.4 : 1); } mixIn(b, env(filter(nz(sr, 0.3), 'bp', 1800, 0.8, sr), sr, (t) => Math.exp(-t * 14)), sr, 0, 1); return norm(b, 0.75); },
  splat: (sr) => norm(env(filter(nz(sr, 0.25), 'bp', 900, 1.5, sr), sr, (t) => Math.exp(-t * 22) * (0.6 + 0.4 * Math.sin(t * 300))), 0.6),
  jump: (sr) => norm(env(filter(nz(sr, 0.15), 'bp', 500, 1, sr), sr, (t) => Math.sin((t / 0.15) * Math.PI)), 0.25),
  step: (sr, v) => norm(env(filter(nz(sr, 0.07), 'bp', 900 + v * 300, 1.2, sr), sr, (t) => Math.exp(-t * 70)), 0.3),
  door: (sr) => { const b = buf(sr, 0.4); mixIn(b, drums.kick(sr, { f0: 180, f1: 80, dec: 0.1 }), sr, 0.08); mixIn(b, drums.tak(sr, { f: 900, dec: 0.03 }), sr, 0, 0.5); mixIn(b, drums.tak(sr, { f: 300, dec: 0.05 }), sr, 0.08, 0.7); return norm(b, 0.6); },
  whoosh: (sr) => { const n = nz(sr, 0.5), b = buf(sr, 0.5); let lp = 0, bp = 0; for (let i = 0; i < n.length; i++) { const u = i / n.length, g = 2 * Math.sin((Math.PI * (400 + 2200 * Math.sin(u * Math.PI))) / sr); lp += g * bp; bp += g * (n[i] - lp - bp * 0.5); b[i] = bp * Math.sin(u * Math.PI) ** 2; } return norm(b, 0.6); },
  boost: (sr) => { const b = buf(sr, 1.2); mixIn(b, SFX.whoosh(sr), sr); let p = 0; mixIn(b, filter(gen(sr, 1.1, (t) => { p += (80 + 300 * t) / sr; return (saw(p) * 0.5 + noise() * 0.5) * Math.min(1, t * 8) * Math.exp(-t * 2.5); }), 'lp', 1800, 1, sr), sr); return norm(b, 0.7); },
  coin: (sr) => norm(arp(sr, [88, 95], 0.07, (f) => fm(sr, f, 0.4, { ratio: 3, index: 1.2, dec: 0.15 }), 0.5), 0.5),
  cash: (sr) => { const b = arp(sr, [84, 88, 91, 96], 0.05, (f) => fm(sr, f, 0.5, { ratio: 3.5, index: 1.5, dec: 0.2 }), 0.6); mixIn(b, drums.bell(sr, { f: 4200, dec: 0.2 }), sr, 0.2, 0.5); return norm(b, 0.55); },
  // pitched to the scale in playback
  chime: (sr) => norm(mixIn(pluck(sr, mtof(74), 0.7, { damp: 0.997, bright: 0.9, buzz: 0.6 }), fm(sr, mtof(86), 0.5, { ratio: 2, index: 1, dec: 0.2 }), sr, 0, 0.4), 0.6),
  checkpoint: (sr) => { const b = arp(sr, [74, 78, 81, 86], 0.055, (f) => pluck(sr, f, 0.8, { damp: 0.997, bright: 0.9, buzz: 0.4 }), 0.9); mixIn(b, drums.ghe(sr, { f: 110 }), sr, 0, 0.6); mixIn(b, drums.bell(sr, { f: 2350, dec: 0.3 }), sr, 0.2, 0.4); return norm(b, 0.7); },
  pickup: (sr) => norm(arp(sr, [79, 83, 86], 0.06, (f) => fm(sr, f, 0.35, { ratio: 2, index: 1.5, dec: 0.12 }), 0.4), 0.5),
  chai: (sr) => { const b = arp(sr, [72, 76, 79, 84], 0.08, (f) => voice(sr, f, 0.1, { wave: 'flute', r: 0.15 }), 0.4); return norm(b, 0.5); },
  tick: (sr) => norm(drums.na(sr, { f: 880, dec: 0.08 }), 0.5),
  whistle: (sr) => { let p = 0; return norm(gen(sr, 0.75, (t) => { const on = t < 0.18 || t > 0.26 ? 1 : 0; p += (2900 + 250 * Math.sin(t * TAU * 38)) / sr; return (Math.sin(p * TAU) * (0.7 + 0.3 * Math.sin(t * TAU * 38)) + noise() * 0.08) * on * Math.min(1, t * 60, (0.75 - t) * 20); }), 0.4); },
  heat: (sr) => { const b = buf(sr, 1.2); [0, 0.16].forEach((t, i) => { for (const m of [50, 57, 62, 63]) mixIn(b, voice(sr, mtof(m + i), i ? 0.5 : 0.1, { wave: 'super', cut: 3500, cutEnd: 900, r: 0.3, detune: 0.01 }), sr, t, 0.4); mixIn(b, drums.dha(sr, { f: 70 }), sr, t, 1); }); return norm(b, 0.8); },
  escaped: (sr) => norm(arp(sr, [74, 78, 81, 85, 86], 0.09, (f) => voice(sr, f, 0.25, { wave: 'flute', a: 0.03, r: 0.4 }), 0.8), 0.5),
  moo: (sr, v) => {
    const d = v === 2 ? 0.7 : 1.3, base = [120, 105, 150][v % 3];
    const b = formant(sr, d, (u, t) => base * (0.85 + 0.3 * Math.sin(Math.min(1, u * 1.3) * Math.PI * 0.8)) * (1 + 0.01 * Math.sin(t * 30)), vw([0, 'm'], [0.2, 'u'], [0.55, 'o'], [0.8, 'a'], [1, 'u']), { breath: 0.15, amp: (u) => Math.min(1, u * 6) * Math.min(1, (1 - u) * 3) });
    return norm(filter(b, 'lp', 1800, 0.7, sr), 0.7);
  },
  // wordless exclamations: "oye!", "arre!", "hey!"
  yelp: (sr, v) => { const f = [210, 260, 170, 320][v % 4]; const seqs = [vw([0, 'o'], [0.6, 'e'], [1, 'i']), vw([0, 'a'], [0.4, 'e'], [1, 'e']), vw([0, 'e'], [1, 'i']), vw([0, 'a'], [0.5, 'i'], [1, 'o'])]; return norm(formant(sr, 0.32 + (v % 2) * 0.12, (u) => f * (1 + 0.35 * Math.sin(u * Math.PI)), seqs[v % 4], { breath: 0.2 }), 0.5); },
  windup: (sr) => { let p = 0; return norm(gen(sr, 0.3, (t) => { p += (300 + t * 1500) / sr; return Math.sin(p * TAU) * Math.sin((t / 0.3) * Math.PI) * 0.5; }), 0.25); },
  // gibberish radio chatter, a handful of syllables
  blip: (sr, v) => { const ks = ['a', 'e', 'i', 'o', 'u', 'a']; return norm(formant(sr, 0.09, (u) => 150 + (v % 3) * 12 - u * 15, vw([0, 'm'], [0.3, ks[v % 6]], [1, ks[(v + 2) % 6]]), { breath: 0.1 }), 0.5); },
  static: (sr) => norm(env(filter(nz(sr, 0.35), 'bp', 2500, 0.5, sr), sr, (t) => (0.5 + 0.5 * Math.sin(t * 90)) * Math.sin((t / 0.35) * Math.PI)), 0.35),
  jingle: (sr) => { const b = arp(sr, [67, 71, 74, 79, 78, 79], 0.09, (f) => voice(sr, f, 0.12, { wave: 'super', cut: 4000, r: 0.2 }), 0.6); for (const m of [55, 62, 67, 71]) mixIn(b, voice(sr, mtof(m), 0.5, { wave: 'super', cut: 3000, cutEnd: 800, r: 0.4 }), sr, 0.54, 0.3); mixIn(b, drums.crash(sr, 0.6), sr, 0.54, 0.4); return norm(b, 0.6); },
  pass: (sr) => { // dhol roll into a brass fanfare
    const b = buf(sr, 3.6);
    for (let i = 0; i < 8; i++) mixIn(b, i % 2 ? drums.tak(sr) : drums.dha(sr, { f: 95 }), sr, i * 0.09, 0.5 + i * 0.06);
    const mel = [[74, 0.72, 0.14], [78, 0.88, 0.14], [81, 1.04, 0.14], [86, 1.2, 0.5], [85, 1.72, 0.14], [86, 1.88, 1.1]];
    for (const [m, t, d] of mel) { mixIn(b, voice(sr, mtof(m), d, { wave: 'super', cut: 4500, cutEnd: 2000, r: 0.3, vib: 0.008, detune: 0.008 }), sr, t, 0.5); mixIn(b, voice(sr, mtof(m - 12), d, { wave: 'saw', cut: 2500, r: 0.3 }), sr, t, 0.25); }
    for (const m of [50, 57, 62, 66]) mixIn(b, voice(sr, mtof(m), 1.6, { wave: 'super', a: 0.05, cut: 1800, r: 0.6 }), sr, 1.2, 0.18);
    for (const t of [0.72, 1.2, 1.56, 1.88]) mixIn(b, drums.dha(sr, { f: 80, dec: 0.5 }), sr, t, 0.9);
    mixIn(b, drums.crash(sr, 1.2), sr, 1.88, 0.6); mixIn(b, drums.crash(sr, 0.8), sr, 1.2, 0.4);
    return norm(b, 0.85);
  },
  fail: (sr) => { const b = buf(sr, 2.2); [[62, 0], [61, 0.3], [60, 0.6], [59, 0.9]].forEach(([m, t], i) => mixIn(b, voice(sr, mtof(m), i === 3 ? 0.8 : 0.25, { wave: 'saw', cut: 1400, cutEnd: 500, r: 0.2, vib: i === 3 ? 0.02 : 0, vibDelay: 0.1, a: 0.03 }), sr, t, 0.6)); return norm(b, 0.6); },
  start: (sr) => { const b = buf(sr, 1.6); [0, 0.18, 0.27, 0.36].forEach((t, i) => mixIn(b, drums.dha(sr, { f: 80 + i * 8 }), sr, t, 0.8)); mixIn(b, drums.tak(sr), sr, 0.36, 0.6); for (const m of [57, 64, 69]) mixIn(b, pluck(sr, mtof(m), 1.1, { bright: 0.9, buzz: 0.8, damp: 0.998 }), sr, 0.36 + (m - 57) * 0.004, 0.5); return norm(b, 0.75); },
  busted: (sr) => { const b = buf(sr, 2); mixIn(b, SFX.whistle(sr), sr, 0, 0.8); for (const [i, m] of [55, 54, 50].entries()) for (const o of [0, 7, 12]) mixIn(b, voice(sr, mtof(m + o), i === 2 ? 0.9 : 0.2, { wave: 'super', cut: 2000, cutEnd: 500, r: 0.3 }), sr, 0.5 + i * 0.25, 0.3); return norm(b, 0.7); },
  land: (sr) => norm(mixIn(mixIn(buf(sr, 0.5), drums.kick(sr, { f0: 100, f1: 40, dec: 0.25 }), sr), fm(sr, 180, 0.3, { ratio: 1.41, index: 3, dec: 0.08 }), sr, 0, 0.3), 0.8),
};

// ---------------------------------------------------------------- seamless loops
function loopNoise(sr, sec, fn) { // crossfade the tail over the head
  const n = Math.floor(sec * sr), x = Math.floor(0.25 * sr), raw = fn(n + x), out = raw.slice(0, n);
  for (let i = 0; i < x; i++) { const k = i / x; out[i] = raw[i] * k + raw[n + i] * (1 - k); }
  return out;
}
export const LOOPS = {
  // one second holds a whole number of firing cycles, so these loop cleanly
  putt: (sr) => { // single-cylinder two-stroke
    const b = buf(sr, 1), cyc = 22;
    for (let c = 0; c < cyc; c++) { const g = 0.7 + 0.3 * Math.abs(noise()); mixIn(b, gen(sr, 0.045, (t) => (Math.sin(TAU * (95 * t + 2 * (1 - Math.exp(-t * 80)))) + noise() * 0.5 * Math.exp(-t * 120)) * Math.exp(-t * 70)), sr, c / cyc, g); }
    return filter(b, 'lp', 1400, 1, sr);
  },
  thump: (sr) => { const b = buf(sr, 1), cyc = 14; for (let c = 0; c < cyc; c++) mixIn(b, gen(sr, 0.07, (t) => Math.tanh(2 * Math.sin(TAU * 70 * t + 3 * Math.exp(-t * 50))) * Math.exp(-t * 38) + noise() * 0.2 * Math.exp(-t * 90)), sr, c / cyc, c % 2 ? 0.8 : 1); return b; },
  motor: (sr) => { const f = 60; const b = gen(sr, 1, (t) => { const p = t * f; return (saw(p) * 0.5 + saw(p * 2.0) * 0.25 + sq(p * 0.5, 0.3) * 0.35 + Math.sin(TAU * p * 3) * 0.15) * (0.8 + 0.2 * Math.sin(TAU * t * 15)); }); const d = new Float32Array(b.length * 2); d.set(b); d.set(b, b.length); return filter(d, 'lp', 900, 1.2, sr).slice(b.length); },
  diesel: (sr) => { const f = 36; const b = gen(sr, 1, (t) => { const p = t * f; return Math.tanh((saw(p) + sq(p * 0.5, 0.2) * 0.8 + saw(p * 1.5) * 0.4) * 1.5) * (0.7 + 0.3 * Math.sin(TAU * t * 9)); }); const d = new Float32Array(b.length * 2); d.set(b); d.set(b, b.length); return filter(d, 'lp', 600, 1, sr).slice(b.length); },
  whine: (sr) => { const f = 110; const b = gen(sr, 1, (t) => (saw(t * f) * 0.5 + saw(t * f * 2) * 0.3 + saw(t * (f / 2)) * 0.4)); const d = new Float32Array(b.length * 2); d.set(b); d.set(b, b.length); return filter(d, 'lp', 2200, 1.5, sr).slice(b.length); },
  skid: (sr) => loopNoise(sr, 1.5, (n) => { const b = new Float32Array(n); for (let i = 0; i < n; i++) b[i] = noise(); filter(b, 'bp', 1100, 6, sr); for (let i = 0; i < n; i++) b[i] *= 0.7 + 0.3 * Math.sin(i / sr * 37); return b; }),
  siren: (sr) => { let p = 0; const b = gen(sr, 2, (t) => { const f = 650 + 550 * (0.5 - 0.5 * Math.cos((t / 2) * TAU)); p += f / sr; return sq(p, 0.5) * 0.4 + Math.sin(p * TAU) * 0.6; }); return filter(b, 'lp', 2500, 0.8, sr); },
  crowd: (sr) => loopNoise(sr, 6, (n) => { // distant city murmur
    const b = new Float32Array(n); let br = 0;
    for (let i = 0; i < n; i++) { br = (br + noise() * 0.05) * 0.995; b[i] = br * 2; }
    const m = new Float32Array(n); for (let i = 0; i < n; i++) m[i] = noise(); filter(m, 'bp', 600, 0.8, sr);
    for (let i = 0; i < n; i++) { const t = i / sr; b[i] += m[i] * 0.25 * (0.6 + 0.4 * Math.sin(t * 2.1) * Math.sin(t * 3.7)); }
    for (let k = 0; k < 26; k++) { const f = 110 + Math.abs(noise()) * 160, ks = 'aeiou'; const s = formant(sr, 0.15 + Math.abs(noise()) * 0.2, (u) => f * (1 + 0.1 * Math.sin(u * 3)), vw([0, ks[k % 5]], [1, ks[(k * 3 + 1) % 5]])); mixIn(b, s, sr, Math.abs(noise()) * 5.8, 0.02); }
    return b;
  }),
  wind: (sr) => loopNoise(sr, 2, (n) => { const b = new Float32Array(n); for (let i = 0; i < n; i++) b[i] = noise(); return filter(b, 'bp', 500, 0.5, sr); }),
  rotor: (sr) => loopNoise(sr, 1, (n) => { const b = new Float32Array(n); for (let i = 0; i < n; i++) b[i] = noise(); filter(b, 'lp', 400, 1, sr); for (let i = 0; i < n; i++) b[i] *= 0.15 + Math.exp(-((i / sr * 10) % 1) * 6); return b; }),
};
export function level(b, peak = 0.8) { let p = 1e-6; for (const x of b) p = Math.max(p, Math.abs(x)); for (let i = 0; i < b.length; i++) b[i] *= peak / p; return b; }
export { reseed };
