// A small live band: backing for rhythm games at any tempo, and extra drive under the score.

// Each groove: chords per bar as [root midi, ...intervals], and parts on a 16-step grid.
// Drum parts are strings (x hit, o soft, X accent). Pitched parts: [instrument, pattern, octave shift, gain, length in steps].
// Pattern digits pick chord tones: 0 root, 1 third, 2 fifth, 3 octave, 4 tenth; c plays the whole chord.
const MAJ = [0, 4, 7], MIN = [0, 3, 7], DOM = [0, 4, 7, 10];
export const GROOVES = {
  click: { chords: [[48, MAJ], [45, MIN], [41, MAJ], [43, MAJ]], drums: { kick: 'x.......x.......', rim: '....x.......x...', hat: 'o.o.o.o.o.o.o.o.' },
    parts: [['bass', '0.....0.2...0...', -12, 0.8, 2], ['marimba', '..1...2...3...2.', 12, 0.45, 2]] },
  organ: { chords: [[46, MAJ], [51, MAJ], [46, MAJ], [41, MAJ]], drums: {},
    parts: [['church', 'c.......c.......', 12, 0.32, 8], ['church', '0.......2.......', 0, 0.5, 8], ['church', '3...2...4...2...', 12, 0.3, 4]] },
  radar: { chords: [[45, MIN], [45, MIN], [41, MAJ], [43, MAJ]], drums: { kick: 'x...x...x...x...', clap: '....x.......x...', hat: '..x...x...x...x.' },
    parts: [['synbass', '0.3.0.3.0.3.2.3.', -12, 0.6, 1.5], ['epiano', 'c.....c.........', 12, 0.3, 3]] },
  dinks: { chords: [[43, MAJ], [43, MAJ], [48, MAJ], [50, MAJ]], drums: { kick: 'x.......x.......', block: 'x...x...x.x.x...', block2: '..o...o.......o.', shaker: 'o.x.o.x.o.x.o.x.' },
    parts: [['tuba', '0.......2.......', -12, 0.8, 2], ['marimba', '0.2.1.2.3.2.1.2.', 12, 0.5, 2], ['pizz', '....c.......c...', 12, 0.35, 2]] },
  tense: { chords: [[48, MIN], [48, MIN], [44, MAJ], [43, MAJ]], drums: { kick: 'x..o............', rim: '....o.......o...' },
    parts: [['strings', 'c---------------', 12, 0.22, 16], ['pizz', '0...0...0...2...', 0, 0.7, 2], ['timp', '0...............', 0, 0.6, 4]] },
  vaudeville: { swing: 0.12, chords: [[48, MAJ], [45, DOM], [50, DOM], [43, DOM]], drums: { kick: 'x.......x.......', snare: '....x.......x..o', ride: 'x...x.x.x...x.x.' },
    parts: [['tuba', '0.......2.......', -12, 0.85, 2], ['piano', '....c.......c...', 12, 0.4, 2], ['brass', 'c.....c.........', 12, 0.25, 1.5]] },
  march: { chords: [[48, MIN], [48, MIN], [44, MAJ], [43, MAJ]], drums: { kick: 'x.......x.......', snare: 'x..ox.o.x..ox.oo' },
    parts: [['tuba', '0.......2.......', -12, 0.85, 3], ['brass', '....c.......c...', 12, 0.3, 1.5], ['timp', '0.......0...0.0.', 0, 0.5, 3]] },
  tender: { soft: true, chords: [[48, MAJ], [45, MIN], [41, MAJ], [43, MAJ]], drums: { shaker: 'o...o...o...o...' },
    parts: [['upright', '0.......2.......', -12, 0.6, 4], ['pizz', '0.2.3.2.4.2.3.2.', 12, 0.5, 2], ['strings', 'c---------------', 12, 0.16, 16]] },
  romp: { chords: [[53, MAJ], [48, DOM], [53, MAJ], [48, DOM]], drums: { kick: 'x.......x.......', snare: '....x.......x.o.', block: '..o...o...o...o.' },
    parts: [['tuba', '0.......2.......', -12, 0.85, 2], ['piano', '....c.......c...', 12, 0.38, 1.5], ['marimba', '0.1.2.3.2.1.0...', 12, 0.4, 1.5]] },
  chant: { chords: [[45, MIN], [45, MIN], [41, MAJ], [40, MAJ]], drums: { tom: 'x.....x.x.......', tom2: '...o.......o..o.', kick: 'x.......x.......', tamb: '..x...x...x...x.' },
    parts: [['bass', '0.....0.0...2...', -12, 0.8, 2], ['strings', 'c-------c-------', 12, 0.2, 8]] },
};

// Extra drive for cues that ship without a second stem, written to sit inside each cue's own rhythm.
// Quiet and unhurried cues are left alone.
export const DRIVE = {
  theme: { drums: { tom: 'x.....x.x.......', tom2: '............o.o.', snare: 'o.o.o.o.o.o.ooxo' } },
  royal: { drums: { tom: 'x.......x.......', snare: 'o..oo.o.o..oo.o.' } },
  triumph: { drums: { tom: 'x.....x.x.......', snare: 'o..oo.o.o..oo.oo' } },
  maid: { drums: { tom: 'x.....o.x.....o.', tom2: '..............oo', snare: '..o...o...o...oo' } },
  cruise: { swing: 0.06, drums: { kick: 'x.....o...x.....', tamb: '....x.......x...', shaker: '..x...x...x...x.' } },
  funk: { swing: 0.03, drums: { clap: '....x.......x...', tamb: '..x...x...x...x.', conga: '......o..o....o.' } },
  diner: { swing: 0.16, drums: { clap: '....x.......x...', tamb: 'o.o.x.o.o.o.x.o.' } },
  ragtime: { drums: { tamb: '....x.......x...', shaker: 'o.o.o.o.o.o.o.o.' } },
  circus: { drums: { kick: 'x.......x.......', tamb: '....x.......x...', snare: '..............oo' } },
  shop: { drums: { conga: '...o..x....o..x.', tamb: '....o.......o...' } },
  mob: { drums: { clap: '....o...o...', tom: 'x.....o.....', shaker: 'o.o.o.o.o.o.' } },
  desert: { drums: { tom: 'x.......x..o....', conga: '...o..x....o..x.', shaker: 'o.o.o.o.o.o.o.o.' } },
  dinks: { drums: { clap: '....x.......x...', tamb: '..o...o...o...o.', conga: '......o.......o.' } },
};

const VEL = { x: 0.8, X: 1, o: 0.4 };
// Lowest note each instrument plays comfortably; anything outside the following octave and a half folds back in.
const LOW = { bass: 31, upright: 31, tuba: 31, synbass: 31, timp: 38, church: 41, brass: 50, marimba: 55, epiano: 55 };
const fold = (inst, m) => { const lo = LOW[inst] ?? 43, hi = lo + (lo < 42 ? 19 : 36); while (m < lo) m += 12; while (m > hi) m -= 12; return m; };

// How late a sixteenth falls when eighths swing, in beats.
export function swingOf(i, sw) {
  if (!sw) return 0; const f = (i & 3) / 4;
  return (f < 0.5 ? f / 0.5 * (0.5 + sw) : 0.5 + sw + (f - 0.5) / 0.5 * (0.5 - sw)) - f;
}

// Notes due on one sixteenth step: calls play(inst, midi|null, gain, steps).
export function grooveStep(G, i, play) {
  const k = i & 15, [root, iv] = G.chords[(i >> 4) % G.chords.length];
  for (const d in G.drums) { const v = VEL[G.drums[d][k]]; if (v) play(d, null, v * 0.7, 1); }
  for (const [inst, pat, sh, g, len] of G.parts) {
    const ch = pat[k]; if (ch === '.' || ch === '-') continue;
    if (ch === 'c') { for (const n of iv.slice(0, 3)) play(inst, fold(inst, root + sh + n), g, len); continue; }
    const n = +ch, m = root + sh + iv[n % 3] + 12 * Math.floor(n / 3);
    play(inst, fold(inst, m), g, len);
  }
}
export function driveStep(P, i, play, per = 16) {
  const k = i % per;
  for (const d in P.drums) { const v = VEL[P.drums[d][k]]; if (v) play(d, null, v, 1); }
}
