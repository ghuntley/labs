// "Swooping Season": an original sixteen-bar surf strut in two stems.
// The base stem always plays; the lift stem fades in as the run heats up.
import { Tape } from './synth.js';

export const BPM = 132, BARS = 16, RATE = 32000;
// [bass root, voicing]
const CH = { A: [45, [57, 61, 64, 69]], Fm: [42, [57, 61, 66, 69]], D: [38, [57, 62, 66, 69]], E: [40, [56, 59, 64, 68]], Bm: [47, [59, 62, 66, 71]], Cm: [49, [56, 61, 64, 68]], G: [43, [55, 59, 62, 67]] };
export const PROG = ['A', 'A', 'D', 'E', 'A', 'Fm', 'D', 'E', 'Fm', 'D', 'A', 'E', 'Bm', 'D', 'E', 'E'];
export const chord = i => CH[PROG[i % 16]];

// Melody in eighths: [bar, eighth, midi, length]
export const TUNE = [
  [0, 0, 76, 1], [0, 1, 76, 1], [0, 2, 81, 2], [0, 5, 80, 1], [0, 6, 81, 2],
  [1, 0, 85, 3], [1, 3, 83, 1], [1, 4, 81, 2], [1, 6, 76, 2],
  [2, 0, 78, 1], [2, 1, 78, 1], [2, 2, 81, 2], [2, 5, 78, 1], [2, 6, 74, 2],
  [3, 0, 76, 3], [3, 3, 80, 1], [3, 4, 83, 3],
  [4, 0, 76, 1], [4, 1, 76, 1], [4, 2, 81, 2], [4, 5, 80, 1], [4, 6, 81, 2],
  [5, 0, 85, 2], [5, 2, 88, 2], [5, 4, 85, 2], [5, 6, 81, 2],
  [6, 0, 86, 3], [6, 3, 85, 1], [6, 4, 83, 2], [6, 6, 81, 2],
  [7, 0, 80, 2], [7, 2, 83, 2], [7, 4, 80, 1], [7, 5, 78, 1], [7, 6, 76, 2],
  [8, 0, 81, 4], [8, 4, 80, 2], [8, 6, 78, 2],
  [9, 0, 78, 3], [9, 3, 81, 1], [9, 4, 86, 4],
  [10, 0, 85, 4], [10, 4, 83, 2], [10, 6, 81, 2],
  [11, 0, 83, 6], [11, 6, 80, 1], [11, 7, 81, 1],
  [12, 0, 83, 2], [12, 2, 86, 2], [12, 4, 85, 2], [12, 6, 83, 2],
  [13, 0, 81, 2], [13, 2, 78, 2], [13, 4, 81, 3], [13, 7, 83, 1],
  [14, 0, 83, 3], [14, 3, 80, 1], [14, 4, 76, 4],
  [15, 4, 71, 1], [15, 5, 73, 1], [15, 6, 74, 1], [15, 7, 75, 1],
];

export function groove(tp, bar, at, e, { drums = 1, bass = 1, comp = 1, idx = bar } = {}) {
  const [root, notes] = chord(idx);
  const r = root > 45 ? root - 12 : root;
  if (drums) {
    tp.kick(at, 0.9 * drums); tp.kick(at + 3 * e, 0.6 * drums); tp.kick(at + 4 * e, 0.85 * drums);
    if (bar % 2) tp.kick(at + 7 * e, 0.5 * drums);
    tp.snare(at + 2 * e, 0.8 * drums); tp.snare(at + 6 * e, 0.85 * drums);
    for (let i = 0; i < 8; i++) tp.hat(at + i * e, (i % 2 ? 0.9 : 0.5) * drums, i === 7 && bar % 4 === 3);
    if (bar % 8 === 7) for (let i = 0; i < 4; i++) tp.tom(at + (6 + i * 0.5) * e, 180 - i * 28, 0.6 * drums, 0.4 - i * 0.25);
  }
  if (bass) {
    const line = [[0, 0, 1.5], [1.5, 0, 0.5], [2, 12, 0.8], [3, 0, 0.8], [4, 7, 1.4], [5.5, 7, 0.5], [6, 12, 0.8], [7, bar % 2 ? (notes.some(n => (n - root) % 12 === 3) ? 10 : 9) : 7, 0.8]];
    for (const [s, o, l] of line) tp.bass(at + s * e, r + o, l * e, 0.75 * bass);
  }
  if (comp) for (const s of [1, 3, 5, 7]) tp.strum(at + s * e, notes, e * 0.55, 0.42 * comp, -0.4, s % 4 === 1, 0.6);
}

export function render(stem) {
  const e = 60 / BPM / 2, len = e * 8 * BARS;
  const tp = new Tape(len, RATE, true);
  for (let b = 0; b < BARS; b++) {
    const at = b * 8 * e, [, notes] = chord(b);
    if (stem === 'base') {
      groove(tp, b, at, e);
      for (let i = 0; i < 8; i++) if ([0, 3, 6].includes(i) || (b >= 8 && i === 4)) tp.marimba(at + i * e, notes[(i + b) % 4] + 12, 0.5, 0.45);
      if (b >= 8) tp.pad(at, notes.slice(0, 3), 8 * e, 0.8);
    } else {
      for (let i = 0; i < 16; i++) tp.shaker(at + (i * e) / 2, i % 2 ? 1 : 0.5);
      tp.clap(at + 2 * e, 0.8); tp.clap(at + 6 * e, 0.8);
      if (b % 4 === 0) { tp.crash(at, 0.8); tp.brass(at, notes, e * 1.5, 1.1, 0.2); tp.brass(at + 3 * e, notes, e, 0.9, 0.2); }
      if (b % 4 === 3) { tp.brass(at + 6 * e, notes, e * 0.7, 0.9, 0.2); tp.brass(at + 7 * e, notes, e * 0.7, 1, 0.2); }
      for (let i = 0; i < 8; i++) tp.twang(at + i * e, notes[[0, 2, 1, 3, 2, 1, 3, 2][i]] + 12, e * 0.8, 0.32, 0.5);
    }
  }
  let prev = 76;
  for (const [b, s, n, l] of TUNE) {
    const at = (b * 8 + s) * e;
    if (stem === 'base') { if (b < 8) tp.whistle(at, n, l * e * 0.85, 0.75, 0.1, prev); else tp.pluck(at, n, l * e, 0.9, 0.1, 0.8); }
    else { tp.twang(at, n - 12, l * e * 0.95, 0.9, -0.15); if (b >= 8) tp.whistle(at, n, l * e * 0.9, 0.7, 0.15, prev); }
    prev = n;
  }
  tp.reverb(stem === 'base' ? 0.22 : 0.3).master(stem === 'base' ? 0.9 : 0.8);
  return [tp.L, tp.R];
}
