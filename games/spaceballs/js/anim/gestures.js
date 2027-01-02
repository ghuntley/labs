// Conversational gestures by family. Each is laid over captured speech, so that every mood has its own hands.
// g(p, t, beat, k): `beat` swells on stressed syllables, k is the weight.
import { S, wob } from './puppet.js';
import { O, onHips as akimbo, clasp, crossed, onChest, chin, pointAt, fistUp, openOut, pray, toBrow, chestFree } from './poses.js';

// hands on hips belong to people on their feet
const onHips = (p, s, w) => { if (!p.seated) akimbo(p, s, w); };
const palm = (p, s, x, y, z, w, g = 'open') => p.hand(s, x, y, z, { f: [0.3, 0.1, 1], n: [-0.3, 1, 0.2], g, w });
const chop = (p, s, x, y, z, w) => p.hand(s, x, y, z, { f: [0, 0.2, 1], n: [-1, 0, 0], g: 'flat', w });
const fist = (p, s, x, y, z, w) => p.hand(s, x, y, z, { f: [-0.2, 0.6, 1], n: [-1, 0, 0], g: 'fist', w });

export const GESTURES = {
  calm: (p, t, b, w, v) => palm(p, 'R', 0.2, -0.3 + b * 0.06, 0.3, w * 0.5, 'relax'),
  dry: (p, t, b, w, v) => palm(p, 'R', 0.24, -0.32 + b * 0.03, 0.24, w * 0.6, 'relax'),
  wry: (p, t, b, w, v) => { palm(p, 'R', 0.3, -0.22 + b * 0.05, 0.28, w * 0.8); onHips(p, 'L', w * 0.8); },
  joke: (p, t, b, w, v) => { const s = S(t * 3); palm(p, 'R', 0.3 + s * 0.05, -0.12 + b * 0.1, 0.32, w); palm(p, 'L', 0.28 - s * 0.05, -0.2 + b * 0.08, 0.3, w * 0.8); },
  warm: (p, t, b, w, v) => { if (v && chestFree(p)) onChest(p, 'R', w * 0.9); else { palm(p, 'R', 0.2, -0.22 + b * 0.05, 0.34, w * 0.8); palm(p, 'L', 0.2, -0.24 + b * 0.04, 0.32, w * 0.7); } },
  joy: (p, t, b, w, v) => { const s = S(t * 6); p.both(0.38 + s * 0.04, 0.05 + b * 0.15 + s * 0.04, 0.25, { f: [0.4, 1, 0.3], n: [-0.3, 0, 1], g: 'open', w: w * 0.9 }); },
  triumph: (p, t, b, w, v) => { fistUp(p, 'R', 0.15, 0.3 + b * 0.15, 0.2, w); onHips(p, 'L', w); },
  smug: (p, t, b, w, v) => { onHips(p, 'L', w); p.hand('R', 0.16, -0.18 + b * 0.04, 0.3, { f: [-0.6, 0.5, 0.6], n: [0, 0.3, -1], g: 'cup', w: w * 0.8 }); },
  sly: (p, t, b, w, v) => { const s = S(t * 9) * 0.03; p.hand('L', 0.03, -0.2 + s, 0.28, { ...O.in, touch: 1, g: 'relax', w }); p.hand('R', 0.03, -0.2 - s, 0.28, { ...O.in, touch: 1, g: 'relax', w }); },
  pomp: (p, t, b, w, v) => { p.hand('R', 0.4, 0.12 + b * 0.1, 0.3, { f: [0.5, 0.8, 0.5], n: [0, 0.6, 0.8], g: 'open', w }); if (chestFree(p)) onChest(p, 'L', w); },
  menace: (p, t, b, w, v) => p.hand('R', 0.12, -0.1 + b * 0.06, 0.4, { f: [0, 0.5, 1], n: [0, 1, -0.3], g: [0.5 + b * 0.4, 0.5 + b * 0.4], w }),
  command: (p, t, b, w, v) => { if (v) pointAt(p, 'R', w, 0.1, 0.05 + b * 0.1); else chop(p, 'R', 0.15, -0.05 - b * 0.15, 0.4, w); onHips(p, 'L', w * 0.8); },
  resolve: (p, t, b, w, v) => fist(p, 'R', 0.14, -0.15 + b * 0.08, 0.32, w),
  annoy: (p, t, b, w, v) => { if (v) crossed(p, w); else { onHips(p, 'L', w); palm(p, 'R', 0.3, -0.25 + b * 0.1, 0.3, w); } },
  anger: (p, t, b, w, v) => { const s = S(t * 14) * 0.02; fist(p, 'R', 0.2 + s, -0.08 + b * 0.15, 0.36, w); fist(p, 'L', 0.24, -0.3 + b * 0.1, 0.25, w); },
  outrage: (p, t, b, w, v) => { const s = S(t * 11) * 0.03; p.both(0.42 + s, 0.1 + b * 0.15, 0.25, { f: [0.5, 1, 0.3], n: [-0.5, 0.3, 0.8], g: 'claw', w }); },
  disgust: (p, t, b, w, v) => p.hand('R', 0.15, -0.05, 0.36 + b * 0.08, { ...O.fwd, g: 'open', w }),
  whine: (p, t, b, w, v) => { const s = S(t * 8) * 0.05; fist(p, 'L', 0.25, -0.35 + s, 0.15, w); fist(p, 'R', 0.25, -0.35 - s, 0.15, w); },
  panic: (p, t, b, w, v) => { p.hand('L', 0.35 + S(t * 13) * 0.08, 0.2 + S(t * 11) * 0.1, 0.25, { ...O.fwd, g: 'open', w }); p.hand('R', 0.35 + S(t * 12 + 2) * 0.08, 0.2 + S(t * 14) * 0.1, 0.25, { ...O.fwd, g: 'open', w }); },
  fear: (p, t, b, w, v) => p.both(0.16 + S(t * 30) * 0.006, -0.05, 0.3, { ...O.fwd, g: 'claw', w }),
  nervous: (p, t, b, w, v) => { const s = S(t * 7) * 0.02; p.hand('L', 0.04, -0.28 + s, 0.25, { ...O.in, touch: 1, g: 'cup', w }); p.hand('R', 0.04, -0.27 - s, 0.26, { ...O.in, touch: 1, g: 'cup', w }); },
  plead: (p, t, b, w, v) => pray(p, -0.1 + b * 0.05, 0.3, w),
  surprise: (p, t, b, w, v) => p.both(0.3, 0.0 + b * 0.08, 0.25, { ...O.fwd, g: 'open', w: w * 0.9 }),
  confuse: (p, t, b, w, v) => { p.shrug(0.12 * w); openOut(p, 0.38, -0.2 + b * 0.05, 0.25, w); },
  awe: (p, t, b, w, v) => p.both(0.25, -0.25 + b * 0.05, 0.3, { f: [0.2, 0.3, 1], n: [-0.5, 1, 0], g: 'open', w: w * 0.8 }),
  curious: (p, t, b, w, v) => p.hand('R', 0.15, -0.1 + b * 0.06, 0.38, { f: [0, 0.3, 1], n: [-0.5, -1, 0], g: 'point', w: w * 0.8 }),
  think: (p, t, b, w, v) => { chin(p, 'R', w); p.hand('L', -0.08, -0.3, 0.22, { touch: 1, f: [-1, 0, 0.2], n: [0, 1, 0], g: 'cup', w }); },
  relief: (p, t, b, w, v) => (chestFree(p) ? onChest(p, 'R', w) : palm(p, 'R', 0.22, -0.28, 0.3, w * 0.6, 'relax')),
  sad: (p, t, b, w, v) => clasp(p, -0.45, 0.18, w * 0.8),
  weary: (p, t, b, w, v) => { if (v && !p.seated) toBrow(p, 'R', w * 0.9); else p.hand('R', 0.25, -0.35 + b * 0.06, 0.25, { f: [0.2, -0.5, 1], n: [0, 0.5, -1], g: 'relax', w: w * 0.6 }); },
  sleepy: () => {},
  pain: (p, t, b, w, v) => { p.hand('L', 0.05, -0.35, 0.2, { ...O.self, touch: 1, g: 'claw', w }); p.hand('R', 0.2, -0.2 + b * 0.05, 0.3, { ...O.up, g: 'claw', w: w * 0.7 }); },
  flirt: (p, t, b, w, v) => { onHips(p, 'L', w); if (p.seated) return palm(p, 'R', 0.2, -0.25 + b * 0.05, 0.3, w * 0.7, 'relax'); p.hand('R', 0.12, -0.06 + b * 0.03, -0.02, { at: 'head', touch: 1, f: [0, 1, -0.3], n: [-1, 0, 0], g: 'relax', w: w * 0.9, e: [1, -1, 0.3] }); },
  solemn: (p, t, b, w, v) => { if (v) palm(p, 'R', 0.2, -0.2, 0.32, w * 0.6); else clasp(p, -0.4, 0.2, w * 0.8); },
  manic: (p, t, b, w, v) => { p.hand('L', 0.3 + wob(t * 5, 1) * 0.15, wob(t * 5, 2) * 0.25, 0.35, { f: [0, 1, 0.5], n: [-1, 0, 0.5], g: 'claw', w }); p.hand('R', 0.3 + wob(t * 5, 3) * 0.15, wob(t * 5, 4) * 0.25, 0.35, { f: [0, 1, 0.5], n: [-1, 0, 0.5], g: 'claw', w }); },
};
// Families whose hands say enough on their own while listening.
export const LISTEN = { think: 0.9, annoy: 0.8, fear: 0.6, nervous: 0.8, sad: 0.7, smug: 0.6, pain: 0.8, surprise: 0.5, relief: 0.7, panic: 0.6, solemn: 0.7, disgust: 0.5, anger: 0.6 };
