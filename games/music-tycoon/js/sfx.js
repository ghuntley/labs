// Interface and reward sounds, synthesized like the music.
import * as S from './synth.js';
const { buf, add, sample, partials, thump, nz, hz, norm, fade, noise, sweep, filt } = S;

const cut = (b, sec, f = 0.08) => fade(b.slice(0, Math.floor(sec * S.SR)), Math.min(f, sec / 2));
const cat = (sec, ...parts) => { const b = buf(sec); for (const [x, at = 0, g = 1] of parts) add(b, x, at, g); return b; };
const seq = (inst, notes, gap, tail = 0.8, g = 0.6, hold) => cat(notes.length * gap + tail, ...notes.map((n, i) => [hold ? cut(sample(inst, n), hold) : sample(inst, n), i * gap, g]));
const chord = (inst, notes, hold, g = 0.4) => cat(hold + 0.05, ...notes.map(n => [cut(sample(inst, n), hold, hold * 0.5), 0, g]));
function blip(f0, f1, sec, dec = sec / 3, h = 0) {
  const b = buf(sec); let ph = 0;
  for (let i = 0; i < b.length; i++) { const t = i / S.SR, u = i / b.length; ph += 2 * Math.PI * f0 * (f1 / f0) ** u / S.SR; b[i] = (Math.sin(ph) + h * Math.sin(2 * ph)) * Math.exp(-t / dec); }
  return fade(b, 0.005, 0.002);
}
const whoosh = (sec, f0, f1, seed = 3) => { const b = sweep(noise(sec, seed), t => f0 * (f1 / f0) ** (t / sec), 1.5, 'bp'); for (let i = 0; i < b.length; i++) b[i] *= Math.sin(Math.PI * i / b.length) ** 2; return b; };
function crowd(sec, seed = 5) {
  const b = buf(sec);
  for (let k = 0; k < 6; k++) { const v = filt(noise(sec, seed + k), 'bp', 500 + k * 330, 1.4); for (let i = 0; i < v.length; i++) { const t = i / S.SR; v[i] *= 0.6 + 0.4 * Math.sin(t * (5 + k * 1.7) + k); } add(b, v, 0, 1); }
  const r = S.noiseGen(seed);
  for (let i = 0; i < sec * 40; i++) add(b, nz(0.03, 'bp', 1200 + r() * 600, 1.2, 0.006, i), Math.abs(r()) * (sec - 0.05), 0.5);
  for (let i = 0; i < b.length; i++) { const u = i / b.length; b[i] *= Math.min(1, u * 6) * (1 - u) ** 1.2; }
  return b;
}
const coin = () => cat(0.5, [partials(1976, 0.08, [[1, 1, 0.05], [2, 0.3, 0.03]]), 0, 0.6], [partials(2637, 0.45, [[1, 1, 0.15], [2, 0.3, 0.08], [3.01, 0.15, 0.05]]), 0.06, 0.7]);

export const SFX = {
  click: () => cat(0.06, [blip(900, 600, 0.05, 0.012, 0.3)], [nz(0.02, 'bp', 3000, 2, 0.003), 0, 0.3]),
  open: () => cat(0.25, [whoosh(0.16, 600, 2400), 0, 0.5], [blip(500, 800, 0.1, 0.04), 0.02, 0.5]),
  close: () => cat(0.2, [whoosh(0.14, 2000, 600), 0, 0.5], [blip(700, 450, 0.08, 0.03), 0, 0.4]),
  refuse: () => cat(0.22, [cut(sample('muted', 45), 0.1), 0, 1], [cut(sample('muted', 44), 0.12), 0.08, 1], [blip(140, 120, 0.15, 0.05, 0.5), 0, 0.15]),
  select: () => cut(sample('marimba', 79), 0.3),
  tick: () => blip(2000, 1800, 0.025, 0.006),
  slider: () => blip(600, 620, 0.05, 0.015, 0.4),
  // Orb pickups are rendered at C and re-pitched into the key of the song.
  orb0: () => partials(hz(84), 0.35, [[1, 1, 0.09], [2, 0.25, 0.05], [3, 0.08, 0.03]], 0.004),
  orb1: () => partials(hz(72), 0.3, [[1, 1, 0.07], [4, 0.3, 0.02]], 0.002),
  orb2: () => cat(0.5, [partials(hz(84), 0.4, [[1, 1, 0.12], [2.76, 0.3, 0.06]]), 0], [partials(hz(91), 0.4, [[1, 0.7, 0.12]]), 0.05]),
  orb3: () => cat(0.25, [blip(220, 110, 0.2, 0.06, 0.8)], [nz(0.08, 'bp', 700, 2, 0.02), 0, 0.5]),
  fix: () => cat(0.2, [blip(500, 1200, 0.08, 0.04), 0, 0.6], [partials(hz(88), 0.15, [[1, 0.6, 0.05]]), 0.05]),
  spark: () => cat(0.9, [seq('glock', [84, 88, 91, 96], 0.045, 0.7, 1.5)], [whoosh(0.3, 3000, 9000), 0, 0.15]),
  sparkIn: () => partials(hz(96), 0.5, [[1, 0.5, 0.15], [1.5, 0.4, 0.12]], 0.02),
  coin,
  cash: () => cat(0.9, [nz(0.05, 'bp', 2500, 1, 0.01), 0, 0.8], [thump(0.1, 200, 120, 0.01, 0.03), 0, 0.5], [partials(2093, 0.8, [[1, 1, 0.3], [2.4, 0.5, 0.2], [3.9, 0.3, 0.1]]), 0.08, 0.5], [partials(2637, 0.7, [[1, 1, 0.3], [2.4, 0.4, 0.2]]), 0.14, 0.5]),
  buy: () => cat(0.5, [coin(), 0, 0.7], [thump(0.12, 180, 90, 0.02, 0.04), 0, 0.6]),
  start: () => cat(0.9, ...[0, 0.18, 0.36].map(t => [sample('rim'), t, 0.6]), [sample('rim'), 0.54, 0.9]),
  stage: () => cat(0.8, [seq('marimba', [72, 76, 79], 0.07, 0.6, 1)]),
  research: () => cat(1.4, [seq('vibes', [72, 76, 79, 84, 88], 0.07, 1, 0.8)], [whoosh(0.5, 2000, 8000), 0, 0.1]),
  level: () => cat(1, [seq('pluck', [72, 79, 84], 0.08, 0.7, 1.2)], [seq('glock', [96], 0.1, 0.7, 1), 0.16]),
  hire: () => cat(1, [seq('clean', [55, 59, 62, 67, 71], 0.04, 0.8, 1)]),
  news: () => cat(0.7, ...[0, 0.07, 0.14, 0.21, 0.32].map((t, i) => [nz(0.04, 'bp', 1800 + i * 100, 2, 0.008, i), t, 1]), [partials(2400, 0.3, [[1, 0.4, 0.1]]), 0.4]),
  event: () => cat(1, [cut(sample('piano', 76), 0.8, 0.4), 0, 1], [cut(sample('piano', 72), 0.8, 0.4), 0.16, 1], [cut(sample('piano', 79), 0.7, 0.4), 0.32, 0.8]),
  good: () => seq('marimba', [72, 76, 79, 84], 0.06, 0.6, 1),
  bad: () => cat(0.9, [seq('wurli', [67, 63, 60], 0.14, 0.6, 1, 0.4)]),
  review: () => cat(0.4, [thump(0.2, 160, 70, 0.02, 0.06, 0.3), 0, 0.9], [nz(0.12, 'bp', 1500, 0.8, 0.03), 0, 0.7]),
  reviewHi: () => cat(0.8, [thump(0.2, 160, 70, 0.02, 0.06, 0.3), 0, 0.8], [seq('glock', [88, 95], 0.06, 0.6, 2.5), 0.03]),
  reviewLo: () => cat(0.5, [thump(0.25, 120, 50, 0.03, 0.08, 0.3), 0, 0.9], [blip(180, 90, 0.3, 0.12, 1), 0.02, 0.4]),
  flow: () => cat(1.6, [whoosh(0.7, 300, 6000), 0, 0.6], [seq('pluck', [60, 64, 67, 72, 76, 79, 84, 88], 0.05, 0.9, 1.2), 0.2], [sample('crash'), 0.6, 0.25]),
  flowEnd: () => whoosh(0.6, 4000, 400),
  hype: () => cat(0.8, [crowd(0.8, 9), 0, 0.8], [seq('glock', [86, 93], 0.07, 0.5, 2)]),
  cheer: () => crowd(2.4),
  fanfare: () => cat(2.6, [chord('brass', [60, 64, 67], 0.14), 0], [chord('brass', [60, 64, 67], 0.14), 0.16], [chord('brass', [60, 64, 67], 0.14), 0.32], [chord('brass', [65, 69, 72], 0.4), 0.48], [chord('brass', [67, 72, 76, 79], 1.5), 0.9], [sample('crash'), 0.9, 0.3], [sample('kick'), 0.9, 0.6], [seq('glock', [84, 88, 91, 96], 0.08, 0.8, 1.5), 0.95]),
  big: () => cat(4, [SFX.fanfare(), 0, 1], [crowd(3.6, 2), 0.4, 0.12], [chord('strings', [48, 55, 60, 64, 67], 2.8, 0.5), 0.9]),
  mid: () => cat(1.6, [chord('brass', [62, 66, 69], 0.15), 0], [chord('brass', [67, 71, 74], 0.9), 0.18], [seq('glock', [86, 91], 0.09, 0.8, 1.5), 0.2]),
  flop: () => { const n = [[58, 0, 0.3], [57, 0.32, 0.3], [56, 0.64, 0.3], [55, 0.96, 0.9]].map(([m, t, d]) => ({ m, t, d, v: 0.9 })); return S.leadLine('trumpet', n, 2.1); },
  move: () => cat(2.5, [whoosh(0.8, 200, 3000), 0, 0.5], [seq('piano', [48, 55, 60, 64, 67, 72, 76, 79, 84], 0.07, 1.6, 0.8), 0.3]),
  era: () => cat(2.5, [sample('scratch'), 0, 0.4], [whoosh(1, 300, 5000), 0.1, 0.5], [chord('synbrass', [57, 64, 69, 72, 76], 1.5, 0.4), 0.8], [sample('crash'), 0.8, 0.25]),
  join: () => seq('vibes', [79, 86], 0.1, 0.8, 1),
  rec: () => cat(0.3, [blip(1000, 1000, 0.12, 0.2), 0, 0.5]),
};
export const renderSfx = n => fade(norm(SFX[n](), 0.8), 0.01);
