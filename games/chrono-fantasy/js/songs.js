// The score of Aeon Requiem. Three leitmotifs run through it:
// the Aeon theme (hope), Lyra's theme (longing) and Rictus's waltz.
import { Song } from './score.js';

// ---- leitmotifs (D minor / F major), 8 bars of 4/4 each
const AEON_CH = 'Dm G/D Bbmaj7 A7sus4:2 A:2 Dm C Bb Gm:2 A:2';
const AEON = `D5:1 A5:1.5 G5:.5 F5:.5 G5:.5 | E5:1 D5:.5 E5:.5 B4:2 | D5:1 F5:1.5 E5:.5 D5:.5 C5:.5 | D5:2 C#5:1.5 r:.5 |
D5:1 A5:1.5 G5:.5 A5:.5 C6:.5 | B5:1 G5:.5 E5:.5 G5:2 | F5:1 Bb5:1.5 A5:.5 G5:.5 F5:.5 | G5:1 F5:.5 D5:.5 E5:1.5 C#5:.5`;
const AEON_B_CH = 'Bb C Am Dm Gm C F A7';
const AEON_B = `F5:1.5 F5:.5 D6:2 | C6:1 Bb5:.5 A5:.5 G5:2 | E5:1.5 E5:.5 C6:2 | A5:3 r:1 | Bb5:1.5 A5:.5 G5:1 D5:1 | E5:1.5 F5:.5 G5:1 Bb5:1 | A5:1.5 G5:.5 F5:1 C6:1 | C#6:2 A5:1 G5:.5 E5:.5`;
const AEON_END_CH = 'Dm G/D Bbmaj7 A7sus4:2 A:2 Bb C Dm D';
const AEON_END = `D5:1 A5:1.5 G5:.5 F5:.5 G5:.5 | E5:1 D5:.5 E5:.5 B4:2 | D5:1 F5:1.5 E5:.5 D5:.5 C5:.5 | D5:2 C#5:1.5 r:.5 |
D5:1 F5:1.5 E5:.5 F5:.5 A5:.5 | G5:1.5 E5:.5 C6:2 | A5:1 F5:.5 G5:.5 A5:1 D6:1 | D6:4`;

const LYRA_CH = 'F C/E Dm Am/C Bb F/A Gm C7sus4:2 C:2';
const LYRA = `C5:1 F5:1 G5:1 A5:1 | G5:2 E5:1.5 r:.5 | D5:1 E5:.5 F5:.5 A5:1.5 G5:.5 | E5:3 r:1 | D5:1 F5:1 Bb5:1.5 A5:.5 | A5:1 G5:.5 F5:.5 C5:2 | Bb4:1 D5:1 G5:1.5 F5:.5 | F5:2 E5:2`;
const LYRA2_CH = 'F C/E Dm Bb Gm Am Bb:2 C:2 F';
const LYRA2 = `C5:1 F5:1 G5:1 A5:1 | C6:2 G5:1.5 r:.5 | F5:1 G5:.5 A5:.5 D6:1.5 C6:.5 | Bb5:3 r:1 | Bb5:1 A5:.5 G5:.5 D5:2 | C6:1 Bb5:.5 A5:.5 E5:2 | F5:1.5 G5:.5 G5:1 E5:1 | F5:4`;

// Rictus: a crooked little waltz in C minor, 3/4
const RICT_CH = 'Cm Cm Ab G7 Cm Fm D7 G7';
const RICT = `G5:.5' F#5 G5 Eb5 C5:1' | G5:.5' F#5 G5 C6 B5:1' | Ab5:.5' G5 Ab5 Eb5 C5:1' | B4:.5 D5 F5 Ab5 G5:1! |
G5:.5' F#5 G5 Eb5 C5:1' | F5:.5' Ab5 C6 Ab5 F5:1' | F#5:.5 A5 C6 Eb6 D6:.5 C6 | B5:.5 G5 D5 B4 G4:1!`;

const S = {};
// master, accompaniment and drum trims, measured so every track sits at a similar loudness
const MIX = {
  title: [0.72, 0.8, 1], march: [0.78, 0.74, 0.8], sorrow: [0.8, 0.62, 1], jubilee: [0.84, 0.64, 1], rictus: [0.68, 0.78, 1],
  battle: [0.77, 1.04, 0.61], boss: [0.6, 1.16, 0.73], victory: [0.93, 0.6, 1], defeat: [0.98, 0.6, 1], hero: [0.73, 0.8, 1],
  vale: [0.67, 0.84, 1], inkwell: [0.68, 1.4, 1], ash: [0.6, 0.71, 1], still: [0.66, 0.46, 1.6], hall: [0.82, 0.74, 1],
  aria: [0.48, 0.95, 1], sky: [0.67, 0.52, 0.94], tension: [0.67, 0.92, 0.61], ruin: [0.67, 0.93, 1], spire: [0.62, 0.72, 0.85],
  final: [0.48, 1.14, 0.88], ending: [0.72, 0.8, 1],
};
const song = (name, bpm, o, fn) => { const [gain, acc, drums] = MIX[name]; S[name] = () => fn(new Song(bpm, { name, gain, acc, drums, ...o })); };
const whole = [[0, 4, 0]], half = [[0, 2, 0], [2, 2, 'f']];
const drive = [[0, .5, 0, 1.1], [.5, .5, 0, .7], [1, .5, 12, .9], [1.5, .5, 0, .7], [2, .5, 0, 1.1], [2.5, .5, 0, .7], [3, .5, 12, .9], [3.5, .5, 'f', .8]];
const harpUp = [0, 1, 2, 3, 4, 5, 4, 3], harpWave = [0, 2, 3, 4, 5, 4, 3, 2];

// ================================================================ title
song('title', 76, { room: 0.9 }, s => {
  // intro: harp alone, the old prelude gesture, then horn
  let p = s.prog(0, 'Dm9 Bbmaj7 Fmaj7 A7sus4:2 A:2');
  s.arp('harp', p, [0, 1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2, 1], 0.25, { lo: 45, v: 0.55, n: 4 });
  s.pad('slowstr', p, { at: 62, v: 0.32 });
  s.mel('horn', 8, 'r:1 A4:1 C5:1 E5:1 | D5:2 C#5:2', { v: 0.5 });
  const L = 16;
  p = s.prog(L, AEON_CH);
  s.arp('harp', p, harpWave, 0.5, { lo: 45, v: 0.4 });
  s.pad('strings', p, { at: 60, v: 0.36 }); s.bass('cbass', p, whole, { v: 0.6 });
  s.mel('horn', L, AEON, { tr: -12, v: 0.85, len: 32 }); s.mel('flute', L, AEON, { v: 0.35, pan: 0.3 });
  p = s.prog(L + 32, AEON_B_CH);
  s.mel('violin', L + 32, AEON_B, { v: 0.8, len: 32, pan: -0.2 }); s.mel('strings', L + 32, AEON_B, { tr: -12, v: 0.6 });
  s.pad('choir', p, { at: 64, v: 0.4 }); s.pad('brass', p, { at: 55, v: 0.25 }); s.bass('cbass', p, half, { v: 0.7 });
  s.arp('harp', p, [0, 2, 4, 5, 7, 5, 4, 2], 0.5, { lo: 50, v: 0.35 });
  s.bass('timp', p, [[0, 1, 0, 1], [2.5, .5, 0, .5], [3, 1, 'f', .7]], { lo: 38, v: 0.6 });
  s.hit('crash', L + 32, 0.6); s.roll('timp', L + 62, 2, 'A2', 0.2, 0.8);
  p = s.prog(L + 64, AEON_END_CH);
  s.hit('crash', L + 64, 0.8);
  s.mel('trumpet', L + 64, AEON_END, { tr: -12, v: 0.75, len: 32 }); s.mel('violin', L + 64, AEON_END, { v: 0.75 }); s.mel('horn', L + 64, AEON_END, { tr: -12, v: 0.6, pan: -0.3 });
  s.pad('choir', p, { at: 67, v: 0.45, n: 4 }); s.pad('strings', p, { at: 57, v: 0.4 }); s.bass('cbass', p, whole, { v: 0.75 });
  s.bass('timp', p, [[0, 1, 0, 1], [1.5, .5, 0, .5], [2, 1, 0, .8], [3, .5, 'f', .6], [3.5, .5, 'f', .7]], { lo: 38, v: 0.6 });
  s.drums(L + 64, 28, { snare: 'x..gx.g.x..gx.gg' }, 0.25, 0.35);
  s.roll('timp', L + 92, 4, 'D2', 0.7, 0.2);
  p = s.prog(L + 96, 'Dm Bbmaj7');
  s.arp('celesta', p, [0, 2, 4, 3, 5, 4, 2, 1], 0.5, { lo: 62, v: 0.4 }); s.pad('slowstr', p, { v: 0.25 });
  return s.done(L + 104, L);
});

// ================================================================ prologue march
song('march', 92, {}, s => {
  const ch = 'Cm Cm Ab G Cm Cm Fm G Ab Fm Cm G Ab Bb G G';
  const p = s.prog(0, ch);
  const ost = [[0, .75, 0, 1.1], [.75, .25, 0, .7], [1, .5, 0, .9], [1.5, .5, 0, .8], [2, .75, 0, 1], [2.75, .25, 0, .7], [3, .5, 'f', .9], [3.5, .5, 0, .8]];
  s.bass('stacc', p, ost, { lo: 36, v: 0.75, gate: 0.7 }); s.bass('cbass', p, [[0, 1.5, 0], [2, 1.5, 0]], { lo: 31, v: 0.6 });
  s.drums(0, 64, { snare: 'X.gg x.g. X.gg x.xx', kick: 'x... .... x... ....' }, 0.25, 0.5);
  s.drums(0, 64, { taiko: 'x.......x...x...' }, 0.5, 0.5);
  s.pad('slowstr', p, { at: 58, v: 0.3 });
  const A = 'G4:1.5 G4:.5 C5:2 | Eb5:1.5 D5:.5 C5:1 G4:1 | Ab4:1.5 C5:.5 Eb5:2 | D5:3 r:1 | G4:1.5 G4:.5 C5:2 | Eb5:1.5 F5:.5 G5:2 | Ab5:1.5 G5:.5 F5:1 Eb5:1 | D5:2 B4:1 r:1';
  s.mel('horn', 0, A, { v: 0.8, len: 32, tr: -12 }); s.mel('oboe', 16, 'G5:1.5 G5:.5 C6:2 | Eb6:1.5 F6:.5 G6:2 | r:8', { v: 0.3, tr: -12, pan: 0.4 });
  const B = 'C5:2 Eb5:1.5 C5:.5 | F5:3 Eb5:.5 C5:.5 | Eb5:1.5 D5:.5 C5:1 G4:1 | B4:3 r:1 | C5:1 Eb5:1 Ab5:2 | G5:1.5 F5:.5 D5:2 | F5:1.5 Eb5:.5 D5:1 B4:1 | G4:2 D5:1 r:1';
  s.mel('violin', 32, B, { tr: 12, v: 0.6, len: 32 }); s.mel('cello', 32, B, { tr: -12, v: 0.6 });
  s.pad('choir', p.slice(8), { at: 63, v: 0.35 });
  s.stab('brass', p.slice(8), 'X.....x.....x...', 0.25, { at: 55, v: 0.35 });
  s.hit('crash', 32, 0.5); s.hit('gong', 0, 0.4);
  return s.done(64, 0);
});

// ================================================================ sorrow (Lyra's theme)
song('sorrow', 66, { room: 0.9 }, s => {
  let p = s.prog(0, LYRA_CH);
  s.arp('piano', p, [0, 2, 3, 4, 5, 4, 3, 2], 0.5, { lo: 41, v: 0.36, hold: 1.5 });
  s.mel('oboe', 0, LYRA, { v: 0.7, len: 32 }); s.pad('slowstr', p, { at: 60, v: 0.2 });
  p = s.prog(32, LYRA2_CH);
  s.arp('piano', p, [0, 2, 3, 4, 5, 4, 3, 2], 0.5, { lo: 41, v: 0.38, hold: 1.5 });
  s.mel('violin', 32, LYRA2, { v: 0.7, len: 32 });
  s.pad('strings', p, { at: 62, v: 0.3 }); s.bass('cello', p, whole, { lo: 41, v: 0.4 });
  s.mel('cello', 32, 'A3:4 G3:4 F3:4 F3:4 Bb3:4 C4:4 D4:2 E4:2 F3:4', { v: 0.35, pan: 0.3 });
  return s.done(64, 0);
});

// ================================================================ jubilee
song('jubilee', 132, { swing: 0.08 }, s => {
  const A = 'G D/F# Em C G Am D7 G', B = 'C D Bm Em Am D G G7', C = 'C Cm G E7 Am D7 G D7';
  const oom = [[0, .5, 0, 1], [1, .5, 'f', .8], [2, .5, 0, 1], [3, .5, 'f', .8]];
  const melA = `D5:.5 G5 B5 A5:.5 G5:.5 B5:.5 D6:1 | C6:.5 B5 A5 F#5 A5:1.5 r:.5 | E5:.5 G5 B5 A5 G5:.5 E5:.5 G5:1 | E5:.5 G5 C6:1 B5:.5 A5 G5:1 |
D5:.5 G5 B5 A5 G5:.5 B5:.5 D6:1 | E6:.5 D6 C6 A5 C6:1.5 r:.5 | F#5:.5 A5 C6:.5 E6:.5 D6:.5 C6 A5 F#5 | G5:1 B5:.5 A5 G5:1 r:1`;
  const melB = `E5:1.5 G5:.5 C6:2 | A5:1 F#5:.5 A5:.5 D6:2 | D6:1 B5:.5 F#5:.5 B5:1.5 A5:.5 | G5:3 r:1 | A5:.5 B5 C6:1 E6:1 C6:1 | D6:1.5 C6:.5 A5:1 F#5:1 | G5:.5 A5 B5 D6 G6:1.5 r:.5 | F6:1 D6:1 B5:1 G5:1`;
  const melC = `G5:1 E5:.5 G5:.5 C6:1.5 B5:.5 | C6:1 G5:.5 Eb5:.5 G5:2 | B5:1 G5:.5 B5:.5 D6:1.5 B5:.5 | G#5:1 B5:1 E6:1 D6:1 | C6:1.5 B5:.5 A5:1 E5:1 | F#5:.5 G5 A5 B5 C6:1 A5:1 | B5:.5 D6 B5 G5 D5:.5 G5 B5:1 | A5:1 F#5:.5 E5 D5:.5 E5 F#5 A5`;
  [[0, A, melA], [32, B, melB], [64, C, melC]].forEach(([at, ch, mel], k) => {
    const p = s.prog(at, ch);
    s.bass('pizz', p, oom, { lo: 40, v: 0.9 }); s.bass('bass', p, oom, { lo: 36, v: 0.35, gate: 0.6 });
    s.stab('guitar', p, '..x...x...x...x.', 0.25, { at: 62, v: 0.4, strum: 0.03, pan: -0.3 });
    s.stab('pizz', p, '..x...x.', 0.5, { at: 67, v: 0.3, pan: 0.3 });
    s.drums(at, 32, { sleigh: 'x.o.x.o.', kick: 'o...o...', tamb: '..x...x.' }, 0.5, 0.5);
    if (k === 0) { s.mel('flute', at, mel, { v: 0.8, len: 32, gate: 0.8 }); s.mel('marimba', at, mel, { v: 0.5, pan: 0.3 }); }
    if (k === 1) { s.mel('accordion', at, mel, { v: 0.8, tr: -12, len: 32 }); s.mel('violin', at, mel, { v: 0.5, pan: -0.2 }); s.pad('strings', p, { v: 0.22 }); }
    if (k === 2) { s.mel('clarinet', at, mel, { v: 0.75, tr: -12, len: 32 }); s.mel('glock', at, mel, { v: 0.45, pan: 0.3 }); }
    s.hit('tri', at, 0.6);
  });
  s.arp('celesta', s.prog(64, C), [4, null, 5, null, 6, null, 5, 4], 0.5, { lo: 60, v: 0.25 });
  return s.done(96, 0);
});

// ================================================================ Rictus
song('rictus', 168, { bar: 3 }, s => {
  const B_CH = 'Ab Ab Eb Eb Fm C7 Fm G7', B = `C6:1 Eb6:.5' C6 Ab5:1 | Bb5:.5' C6 Eb6:1 C6:1 | Bb5:1 G5:.5' Bb5 Eb6:1 | D6:.5 Eb6 F6:1 Eb6:1 | F6:1 C6:.5' Ab5 F5:1 | E5:.5 G5 Bb5 Db6 C6:1 | Ab5:.5' G5 F5 Ab5 C6:1 | B5:.5 Ab5 G5 F5 D5:1`;
  const oompah = [[0, 1, 0, 1.1]];
  const secs = [[0, RICT_CH, RICT], [24, RICT_CH, RICT], [48, B_CH, B], [72, RICT_CH, RICT]];
  secs.forEach(([at, ch, mel], k) => {
    const tr = k === 3 ? 1 : 0;
    const sh = k === 3 ? ch.replace(/[A-G]b?/g, m => ({ C: 'Db', Ab: 'A', G: 'Ab', F: 'F#', D: 'Eb' })[m]) : ch;
    const q = s.prog(at, sh, 3);
    s.bass('pizz', q, oompah, { per: 3, lo: 38, v: 1 }); s.bass('bass', q, oompah, { per: 3, lo: 34, v: 0.45, gate: 0.5 });
    s.stab('harpsi', q, '..x.x.', 0.5, { at: 64, v: 0.55, origin: at }); s.stab('pizz', q, '..x.x.', 0.5, { at: 60, v: 0.4, origin: at });
    if (k === 0) { s.mel('clarinet', at, mel, { v: 0.85, len: 24, tr: -12 }); s.mel('glock', at, mel, { v: 0.4 }); }
    if (k === 1) { s.mel('oboe', at, mel, { v: 0.8 }); s.mel('violin', at, mel, { v: 0.5, tr: 12, pan: 0.3 }); s.mel('cello', at, 'C3:3 Eb3 G3 F3 Eb3 F3 F#3 G3', { v: 0.4 }); }
    if (k === 2) { s.mel('violin', at, mel, { v: 0.75, len: 24 }); s.mel('accordion', at, mel, { v: 0.6, tr: -12 }); s.pad('trem', q, { v: 0.3 }); }
    if (k === 3) { s.mel('trumpet', at, mel, { v: 0.6, tr: tr - 12 }); s.mel('organ', at, mel, { v: 0.6, tr }); s.mel('glock', at, mel, { v: 0.4, tr: 13 }); }
    s.drums(at, 24, { tri: 'x.....', tamb: '..x.x.', kick: 'o.....' }, 0.5, k ? 0.45 : 0.25);
  });
  return s.done(96, 0);
});

// ================================================================ battle
song('battle', 164, { room: 0.8 }, s => {
  // two-bar pickup
  s.mel('synbass', 0, 'E2:.5 E2 E3 E2 E2 E3 D3 B2 E2 E2 E3 E2 G2:.5 A2 B2 D3', { v: 0.9 });
  s.stab('brass', s.prog(0, 'Em:3 D:1 C:2 B7:2'), 'X-----X-X---X---', 0.5, { at: 62, v: 0.6 });
  s.drums(0, 8, { snare: 'x..x..x.x.x.xxxx', kick: 'x.....x.x...x...' }, 0.5, 0.7); s.hit('crash', 0);
  const kit = { kick: 'x..x..x.x..x..x.', snare: '....X.......X..g', hat: 'x.o.x.o.x.o.x.oo' };
  const A_CH = 'Em Em C D Em Em C B7', A = `E5:.75! E5:.75 G5:.5 F#5:.5 E5:.5 B4:1 | r:.5 B4 E5 G5 B5:1.5 A5:.5 | G5:.75 G5:.75 E5:.5 G5:1 C6:1 | B5:.5 A5 F#5 D5 A5:2 |
E5:.75! E5:.75 G5:.5 F#5:.5 E5:.5 B4:1 | r:.5 E5 G5 B5 E6:1.5 D6:.5 | C6:.75 B5:.75 G5:.5 E5:1 G5:1 | F#5:1.5 D#5:.5 B4:1 r:1`;
  const B_CH = 'Am D G Em C Am F#m7b5 B7', B = `A5:1.5 B5:.5 C6:1 E6:1 | D6:1.5 C6:.5 A5:2 | B5:1.5 A5:.5 G5:1 D6:1 | E6:3 r:.5 B5:.5 | C6:1 G5:.5 C6:.5 E6:1.5 D6:.5 | C6:1 A5:1 E5:1 A5:1 | C6:1.5 A5:.5 F#5:1 E5:1 | D#5:1 F#5:1 B5:1 A5:.5 F#5`;
  const C_CH = 'C D Bm Em C D B7 B7';
  let t = 8;
  const sec = (ch, fn) => { const p = s.prog(t, ch); s.bass('synbass', p, drive, { lo: 33, v: 0.8 }); s.drums(t, 32, kit, 0.25, 0.75); s.hit('crash', t, 0.7); s.arp('stacc', p, [0, 2, 1, 2, 3, 2, 1, 2], 0.25, { lo: 52, v: 0.32, hold: 0.2, pan: -0.3 }); fn(p, t); s.drums(t + 30, 2, { snare: 'x.x.xxxx', tomh: 'x.......', toml: '....x.x.' }, 0.25, 0.6); t += 32; };
  sec(A_CH, (p, t) => { s.mel('trumpet', t, A, { v: 0.8, len: 32 }); s.mel('violin', t, A, { v: 0.45, pan: 0.3 }); s.stab('brass', p, 'X..x....X..x....', 0.25, { at: 58, v: 0.3 }); });
  sec(B_CH, (p, t) => { s.mel('violin', t, B, { v: 0.85, len: 32 }); s.mel('strings', t, B, { v: 0.6, tr: -12 }); s.pad('brass', p, { at: 57, v: 0.3 }); s.pad('choir', p, { at: 66, v: 0.25 }); });
  sec(A_CH, (p, t) => { s.mel('synth', t, A, { v: 0.8 }); s.mel('brass', t, A, { v: 0.6, tr: -12 }); s.mel('violin', t, A, { v: 0.4, tr: 12 }); });
  sec(C_CH, (p, t) => {
    // the Aeon theme, heroic, over the bridge
    const H = 'E5:1 B5:1.5 A5:.5 G5:.5 A5:.5 | F#5:1 E5:.5 F#5:.5 D5:2 | D5:1 F#5:1.5 E5:.5 D5:.5 B4:.5 | E5:3 r:1 | E5:1 C6:1.5 B5:.5 G5:1 | A5:1.5 F#5:.5 D6:2 | D#6:2 B5:2 | F#5:1 D#5:1 B4:1 r:1';
    s.mel('horn', t, H, { v: 0.9, tr: -12, len: 32 }); s.mel('trumpet', t, H, { v: 0.55 }); s.pad('strings', p, { at: 64, v: 0.4 });
  });
  return s.done(t, 8);
});

// ================================================================ boss
song('boss', 152, { room: 0.82 }, s => {
  s.mel('organ', 0, '[C4 Eb4 F#4 A4]:.5! r:.5 [C4 Eb4 F#4 A4]:.5! r:.5 [B3 D4 F4 Ab4]:2 [C4 Eb4 G4]:.25 [D4 F4 Ab4] [Eb4 G4 Bb4] [F4 Ab4 C5] [G4 B4 D5] [Ab4 C5 Eb5] [B4 D5 F5] [D5 F5 Ab5] [G4 B4 D5 G5]:2', { v: 0.9 });
  s.roll('timp', 4, 4, 'G2', 0.3, 1); s.hit('crash', 0); s.hit('taiko', 0); s.hit('taiko', 1); s.hit('taiko', 2);
  const kit = { kick: 'x.x...x.x.x...x.', snare: '....X.......X.oX', ride: 'x.x.x.x.x.x.x.x.' };
  const gallop = [[0, .5, 0, 1.1], [.5, .25, 0, .7], [.75, .25, 0, .7], [1, .5, 0, 1], [1.5, .25, 0, .7], [1.75, .25, 0, .7], [2, .5, 0, 1.1], [2.5, .25, 12, .7], [2.75, .25, 0, .7], [3, .5, 'f', 1], [3.5, .5, 12, .8]];
  const A_CH = 'Cm Cm Ab G Cm Eb Fm G7', A = `C5:1.5! G5:1.5 F#5:.5 G5:.5 | Ab5:1 G5:.5 Eb5:.5 C5:2 | Eb5:1.5 Ab5:1.5 G5:.5 Ab5:.5 | B5:2 G5:1 r:1 | C6:1.5! G5:1.5 Eb5:1 | Bb5:1.5 G5:1.5 Eb5:1 | Ab5:1 G5:.5 F5:.5 C6:1 Ab5:1 | G5:1 F5:.5 Eb5:.5 D5:1 B4:1`;
  const B_CH = 'Ab Bb Gm Cm Fm Db G G7', B = `Eb6:3 C6:1 | D6:2 Bb5:1 F5:1 | D6:3 Bb5:1 | C6:4 | Ab5:1.5 Bb5:.5 C6:2 | Db6:2 Ab5:2 | B5:2 D6:2 | F6:1 D6:1 B5:1 G5:1`;
  let t = 8;
  const sec = (ch, fn, k = kit) => { const p = s.prog(t, ch); s.bass('synbass', p, gallop, { lo: 34, v: 0.8 }); s.bass('stacc', p, gallop, { lo: 40, v: 0.4 }); s.drums(t, 32, k, 0.25, 0.75); s.hit('crash', t, 0.8); fn(p, t); t += 32; };
  sec(A_CH, (p, t) => { s.mel('brass', t, A, { v: 0.95, len: 32 }); s.mel('trumpet', t, A, { v: 0.5 }); s.stab('organ', p, 'X..X..X...x.x...', 0.25, { at: 60, v: 0.4 }); s.arp('harpsi', p, [0, 1, 2, 3, 2, 1], 0.25, { lo: 60, v: 0.4 }); });
  sec(B_CH, (p, t) => { s.mel('choir', t, B, { v: 1, tr: -12, len: 32 }); s.mel('violin', t, B, { v: 0.7 }); s.pad('choir', p, { at: 60, v: 0.4 }); s.pad('trem', p, { at: 67, v: 0.35 }); s.drums(t, 32, { taiko: 'x..x..x...x.x...' }, 0.25, 0.6); });
  sec(A_CH, (p, t) => { s.mel('violin', t, A, { v: 0.8, tr: 12 }); s.mel('organ', t, A, { v: 0.7 }); s.mel('brass', t, A, { v: 0.7, tr: -12 }); s.arp('stacc', p, [0, 2, 3, 5, 3, 2, 4, 2], 0.25, { lo: 55, v: 0.35, hold: 0.2 }); });
  return s.done(t, 8);
});

// ================================================================ victory & defeat
song('victory', 138, {}, s => {
  // the Aeon leap, turned major and bright
  s.mel('trumpet', 0, "C5:.5! G5:.75 F5:.25 E5:.25 F5:.25 G5:1 A5:.75 G5:.25 A5:.5 B5:.5 C6:2.75 r:.25", { v: 0.9, len: 8 });
  s.mel('brass', 0, 'G4:.5 E5:.75 D5:.25 C5:.25 D5:.25 E5:1 F5:.75 E5:.25 F5:.5 G5:.5 E5:2.75 r:.25', { v: 0.8 });
  s.mel('horn', 0, 'E4:.5 C5:1.5 C5:1 C5:1 D5:1 G4:2.75 r:.25', { v: 0.7 });
  const p = s.prog(0, 'C:3 F:1 G:1 C:3'); s.bass('cbass', p, [[0, 4, 0]], { v: 0.8 }); s.pad('strings', p, { at: 67, v: 0.4 });
  s.arp('glock', s.prog(5, 'C:1'), [0, 1, 2, 3], 0.25, { lo: 72, v: 0.4 });
  s.roll('snare', 0, 0.5, null, 0.3, 0.8); s.hit('crash', 0.5); s.hit('crash', 5); s.n('timp', 0.5, 1, 'C3', 1); s.n('timp', 5, 1, 'C3', 1); s.roll('timp', 4, 1, 'G2', 0.3, 0.8);
  const L = 8, q = s.prog(L, 'F G Em Am Dm G C C');
  s.arp('marimba', q, [0, 2, 3, 4, 3, 2, 3, 4], 0.5, { lo: 55, v: 0.45 }); s.bass('pizz', q, [[0, 1, 0], [1.5, .5, 'f'], [2, 1, 0], [3, 1, 'f']], { lo: 40, v: 0.8 });
  s.mel('flute', L, 'A5:1.5 G5:.5 F5:1 A5:1 | G5:3 r:1 | G5:1.5 E5:.5 B4:1 E5:1 | C5:3 r:1 | D5:1 F5 A5 C6 | B5:1.5 A5:.5 G5:2 | E5:.5 G5 C6:3 | r:4', { v: 0.55, len: 32 });
  s.pad('strings', q, { v: 0.2 }); s.drums(L, 32, { shaker: 'x.o.', tri: 'x.......' }, 0.5, 0.4);
  return s.done(40, L);
});
song('defeat', 60, { room: 0.9 }, s => {
  const p = s.prog(0, 'Am F Dm E');
  s.arp('harp', p, [0, 1, 2, 3, 4, 3, 2, 1], 0.5, { lo: 45, v: 0.4 }); s.pad('slowstr', p, { v: 0.3 });
  s.mel('oboe', 0, 'E5:2 C5:1 B4:1 | A4:3 r:1 | F5:2 D5:1 C5:1 | B4:4', { v: 0.6 });
  return s.done(16, 0);
});

// ================================================================ heroic
song('hero', 112, {}, s => {
  let p = s.prog(0, AEON_CH);
  const march = [[0, 1, 0, 1], [1, .5, 0, .6], [1.5, .5, 0, .7], [2, 1, 'f', .9], [3, 1, 0, .8]];
  const kit = { snare: 'X..g x.g. X..g x.xx', kick: 'x.......x.......' };
  s.mel('trumpet', 0, AEON, { v: 0.75, tr: -12 }); s.mel('horn', 0, AEON, { v: 0.7, tr: -12, pan: -0.3 });
  s.bass('stacc', p, march, { lo: 38, v: 0.7 }); s.bass('cbass', p, half, { v: 0.5 }); s.stab('strings', p, 'x-.xx-..x-.xx-x-', 0.25, { at: 62, v: 0.4 });
  s.drums(0, 32, kit, 0.25, 0.5); s.hit('crash', 0, 0.6);
  p = s.prog(32, AEON_B_CH);
  s.mel('violin', 32, AEON_B, { v: 0.85 }); s.mel('brass', 32, AEON_B, { v: 0.6, tr: -12 }); s.pad('choir', p, { v: 0.35, at: 62 });
  s.bass('stacc', p, march, { lo: 38, v: 0.7 }); s.bass('cbass', p, half, { v: 0.55 }); s.drums(32, 32, kit, 0.25, 0.55); s.hit('crash', 32, 0.7);
  s.bass('timp', p, [[0, 1, 0], [2, 1, 'f', .7], [3.5, .5, 0, .6]], { lo: 38, v: 0.6 });
  s.arp('glock', p, [3, null, 4, null, 5, null, 4, null], 0.5, { lo: 60, v: 0.25 });
  return s.done(64, 0);
});

// ================================================================ the vale (6/8-flavoured 12/8 in 4 beats of triplets)
song('vale', 84, {}, s => {
  const T3 = 1 / 3;
  const A_CH = 'G C/G G D Em C Am7 D', A = `B4:2/3 D5:1/3 G5:1 F#5:2/3 G5:1/3 A5:2/3 G5:1/3 | E5:1 C5:2/3 E5:1/3 G5:2 | B4:2/3 D5:1/3 G5:1 B5:2/3 A5:1/3 G5:2/3 B5:1/3 | A5:3 r:1 |
G5:2/3 F#5:1/3 E5:1 B4:1 E5:2/3 G5:1/3 | G5:1.0 E5:2/3 C5:1/3 E5:2 | C5:2/3 E5:1/3 A5:1 G5:2/3 E5:1/3 C5:1 | D5:2/3 F#5:1/3 A5:1 F#5:1 r:1`;
  const B_CH = 'C D Bm Em C D G G', B = `E5:2 G5:1 C6:1 | A5:3 F#5:1 | D5:1 F#5:1 B5:2 | G5:3 r:1 | E5:2/3 G5:1/3 C6:2 B5:2/3 A5:1/3 | A5:2 F#5:1 D5:1 | G5:2/3 B5:1/3 D6:2 B5:1 | G5:3 r:1`;
  const lil = [[0, 1, 0, 1], [1, 2 / 3, 'f', .6], [5 / 3, 1 / 3, 'f', .5], [2, 1, 0, .9], [3, 1, 'f', .6]];
  [[0, A_CH, A], [32, B_CH, B], [64, A_CH, A]].forEach(([at, ch, mel], k) => {
    const p = s.prog(at, ch);
    s.arp(k === 1 ? 'harp' : 'guitar', p, [0, 2, 3, 4, 3, 2, 1, 2, 3, 5, 3, 2], T3, { lo: 43, v: 0.45, acc: 3, n: 3 });
    s.bass('bass', p, lil, { lo: 36, v: 0.4 });
    s.pad('slowstr', p, { at: 60, v: k ? 0.3 : 0.2 });
    s.drums(at, 32, { shaker: 'x.ox.o', conga: 'x..o..', bongo: '.....o' }, T3, 0.35);
    if (k === 0) s.mel('flute', at, mel, { v: 0.85, len: 32 });
    if (k === 1) { s.mel('horn', at, mel, { v: 0.8, tr: -12, len: 32 }); s.mel('oboe', at, mel, { v: 0.4 }); }
    if (k === 2) { s.mel('violin', at, mel, { v: 0.75 }); s.mel('clarinet', at, mel, { v: 0.45, tr: -12 }); s.arp('celesta', p, [6, null, null, 7, null, null, 8, null, 7, null, null, null], T3, { lo: 55, v: 0.25, n: 3 }); }
  });
  return s.done(96, 0);
});

// ================================================================ Inkwell: pompous oom-pah
song('inkwell', 126, { swing: 0.12 }, s => {
  const ch = 'F F C7 C7 C7 C7 F F F F7 Bb Bdim7 F/C D7 Gm:2 C7:2 F';
  const p = s.prog(0, ch);
  s.bass('brass', p, [[0, .5, 0, 1], [1, .5, 'f', .8], [2, .5, 0, 1], [3, .5, 'f', .8]], { lo: 34, v: 0.9, gate: 0.8 });
  s.stab('accordion', p, '.x.x.x.x', 0.5, { at: 62, v: 0.45 });
  s.drums(0, 64, { kick: 'x...x...', snare: '..x...x.', block: '.o.....o' }, 0.5, 0.45);
  const A = `F4:.5' A4 C5:.5' r:.5 C5:.5' D5 C5:1 | A4:.5' C5 F5:1! r:.5 E5 F5:1 | E5:.5' G4 Bb4 E5 G5:1 E5:1 | C5:.25 D5 E5 F5 G5:.5 E5 C5:1 r:1 |
G4:.5' Bb4 E5 r:.5 E5:.5' F5 E5:1 | C5:.5' E5 G5:1! r:.5 F#5 G5:1 | A5:.5' F5 C5 A4 C5:1 F5:1 | A5:.5 G5 F5 C5 F4:1 r:1`;
  const B = `A5:1.5 Ab5:.5 A5:1 F5:1 | Eb5:1.5 D5:.5 Eb5:1 C5:1 | D5:.5 F5 Bb5:1! A5:.5 Bb5 D6:1 | Db6:1 Bb5 Ab5 F5 | F5:.5' A5 C6:.5' A5 F5:1 C5:1 | F#5:.5' A5 C6 A5 D6:1 C6 | Bb5:.5 A5 G5 D5 E5:.5 G5 Bb5 G5 | F5:1 C5:.5' A4 F4:1 r:1`;
  s.mel('clarinet', 0, A, { v: 0.9, len: 32 }); s.mel('trumpet', 0, A, { v: 0.35, tr: -12, pan: 0.3 });
  s.mel('trumpet', 32, B, { v: 0.7, tr: -12, len: 32 }); s.mel('marimba', 32, B, { v: 0.6 }); s.mel('oboe', 32, B, { v: 0.4 });
  return s.done(64, 0);
});

// ================================================================ ashes of 2300
song('ash', 70, { room: 0.92, wet: 1.8 }, s => {
  const ch = 'Em9:8 Cmaj7:8 Am9:8 B7sus4:4 B7:4 Em9:8 Cmaj7:8 Fmaj7:8 B7:8';
  const p = s.prog(0, ch);
  s.pad('pad', p, { at: 55, v: 0.5, n: 4 }); s.bass('cbass', p, [[0, 8, 0]], { per: 8, lo: 33, v: 0.5 });
  s.arp('epiano', p, [0, null, 2, null, null, 4, null, 3, null, null, 5, null, null, null, 1, null], 0.5, { lo: 52, v: 0.35, hold: 2 });
  s.mel('ocarina', 4, 'B4:3 G4:1 F#4:4 | r:2 E5:2 D5:1 B4:1 G4:4 | r:4 A4:2 C5:1 E5:1 D5:3 C5:1 | B4:6 r:2', { v: 0.5, pan: -0.2 });
  s.mel('cello', 32, 'E3:4 G3:2 B3:2 | C4:6 B3:2 | A3:4 C4:2 E4:2 | D#4:4 B3:4', { v: 0.6, len: 32 });
  s.mel('musicbox', 36, 'r:4 E6:1 G6 F#6:2 r:4 B5:1 D6 E6:4 r:6 A5:1 C6 B5:4', { v: 0.4, pan: 0.4 });
  s.drums(0, 64, { taiko: 'o...............', anvil: '...........g....', toml: '......g.........' }, 0.5, 0.4);
  for (let t = 0; t < 64; t += 16) s.n('bell', t, 4, 'E3', 0.5);
  return s.done(64, 0);
});

// ================================================================ the Still Hour
song('still', 60, { room: 0.93, wet: 2 }, s => {
  const p = s.prog(0, 'Dmaj9:8 Bm9:8 Gmaj7:8 Em9:4 A7sus4:4');
  s.pad('oohs', p, { at: 60, v: 0.4, n: 4 }); s.pad('pad', p, { at: 50, v: 0.4 });
  s.arp('celesta', p, [0, 2, 4, 6, 5, 3, 4, 2, 1, 3, 5, 7, 6, 4, 3, 1], 0.5, { lo: 62, v: 0.32, hold: 2 });
  s.arp('harp', p, [0, null, null, 2, null, null, 4, null], 1, { lo: 45, v: 0.4, hold: 3 });
  s.drums(0, 32, { block: 'o...g...o...g...' }, 0.25, 0.35); // the ticking of every clock
  s.mel('voice', 8, 'r:2 F#5:3 E5:1 D5:2 | B4:4', { v: 0.4, glide: 1 });
  s.mel('flute', 20, 'B5:2 A5 F#5:4 E5:4', { v: 0.35 });
  s.n('bell', 0, 4, 'D4', 0.5); s.n('bell', 16, 4, 'G3', 0.5);
  return s.done(32, 0);
});

// ================================================================ opera house & aria
song('hall', 96, { bar: 3 }, s => {
  const ch = 'D Bm G A7 D F#m G:1.5 A:1.5 D Bm Em A D G Em A A7';
  const p = s.prog(0, ch, 3);
  s.bass('pizz', p, [[0, 1, 0]], { per: 3, lo: 38, v: 0.9 }); s.stab('pizz', p, '..x.x.', 0.5, { at: 62, v: 0.4 });
  s.pad('slowstr', p, { v: 0.22 });
  const M = `F#5:2 A5:1 | D6:1.5 C#6:.5 B5:1 | B5:1 G5 D5 | E5:2 r:1 | F#5:1 A5 D6 | C#6:2 A5:1 | B5:1.5 C#6:.5 E6:1 | D6:2 r:1 |
D6:1 C#6 B5 | G5:2 B5:1 | C#6:1 B5 A5 | F#5:3 | G5:1 B5 D6 | E6:1.5 D6:.5 B5:1 | C#6:2 E6:1 | A5:2 r:1`;
  s.mel('violin', 0, M, { v: 0.7, len: 48 }); s.mel('flute', 24, M.split('|').slice(8).join('|'), { v: 0.4, pan: 0.3 });
  s.arp('harpsi', p, [0, 1, 2, 3, 2, 1], 0.5, { lo: 50, v: 0.3 });
  return s.done(48, 0);
});
song('aria', 63, { bar: 3, room: 0.92, wet: 1.9 }, s => {
  // Lyra's longing recast as Isolde's aria, in E flat, 3/4.
  const intro = s.prog(0, 'Eb Cm Ab Bb7', 3);
  s.arp('harp', intro, [0, 1, 2, 3, 4, 5], 0.5, { lo: 46, v: 0.4 }); s.pad('slowstr', intro, { v: 0.3 });
  s.mel('oboe', 0, 'G5:2 Bb5:1 | G5:3 | F5:1 Eb5 C5 | D5:3', { v: 0.5 });
  const A_CH = 'Eb Bb/D Cm Gm/Bb Ab Eb/G Fm7 Bb7 Eb Bb/D Cm Ab Fm7 Cm Ab:1.5 Bb7:1.5 Eb';
  const A = `Bb4:1 Eb5 F5 | F5:2 D5:1 | Eb5:1 G5:1.5 F5:.5 | D5:3 | C5:1 Eb5 Ab5 | G5:2 Eb5:1 | F5:1 Ab5:1.5 G5:.5 | F5:2 r:1 |
Bb4:1 Eb5 G5 | Bb5:2 F5:1 | G5:1 C6:1.5 Bb5:.5 | Ab5:3 | Ab5:1.5 G5:.5 F5:1 | G5:2 Eb5:1 | F5:1.5 Eb5:.5 D5:1 | Eb5:3`;
  const B_CH = 'Ab Bb Gm Cm Ab Fm Bb7sus4 Bb7 Cm Ab Eb/Bb Bb7 Ab Eb/G Fm7:1.5 Bb7:1.5 Eb';
  const B = `C6:2 Bb5:1 | Bb5:1.5 Ab5:.5 F5:1 | Bb5:2 G5:1 | G5:3 | Ab5:1 C6 Eb6 | C6:2 Ab5:1 | Bb5:3 | r:1 Ab5 F5 |
G5:1.5 F5:.5 Eb5:1 | C6:2 Ab5:1 | Bb5:1.5 G5:.5 Eb5:1 | F5:3 | Eb5:1 Ab5 C6 | Bb5:2 G5:1 | Ab5:1.5 G5:.5 F5:1 | Eb5:3`;
  let t = 12;
  for (const [ch, mel, k] of [[A_CH, A, 0], [B_CH, B, 1]]) {
    const p = s.prog(t, ch, 3);
    s.mel('voice', t, mel, { v: 0.95, len: 48, glide: 1, gate: 0.98 });
    s.arp('harp', p, [0, 2, 3, 4, 3, 2], 0.5, { lo: 43, v: 0.36, n: 3 });
    s.pad('strings', p, { at: 60, v: 0.3 + k * 0.1 }); s.bass('cello', p, [[0, 3, 0]], { per: 3, lo: 39, v: 0.45 });
    if (k) { s.pad('oohs', p, { at: 65, v: 0.3 }); s.mel('horn', t, 'Eb4:3 F4 D4 Eb4 Eb4 C4 Eb4 D4 Eb4 Eb4 G4 F4 Eb4 Eb4 C4:1.5 D4 Eb4:3', { v: 0.35 }); }
    t += 48;
  }
  return s.done(t, 12);
});

// ================================================================ Ilios: modal, hand percussion, wide-eyed
song('sky', 100, { room: 0.9, wet: 1.8 }, s => {
  const ch = 'Am9 Fmaj7 G6 Em7 Am9 Fmaj7 Dm9 E7';
  const ch2 = 'Fmaj7 G Em7 Am7 Dm9 G Cmaj7 E7';
  const A = `E5:3 D5:.5 B4:.5 | C5:4 | r:1 D5:1 E5 G5 | B5:3 r:1 | A5:2 G5:1 E5:1 | C6:3 A5:1 | F5:1.5 E5:.5 D5:1 A5:1 | G#5:4`;
  const A2 = `r:.5 E5 A5 B5 C6:1.5 B5:.5 | A5:2 E5:2 | r:.5 D5 G5 A5 B5:1.5 A5:.5 | G5:4 | r:.5 E5 A5 B5 C6:1 E6:1 | D6:1 C6:1 A5:2 | F5:1 A5 C6 E6 | D6:2 B5:2`;
  const Bm = `C6:3 A5:1 | B5:2 D6:2 | B5:3 G5:1 | C6:4 | A5:2 F5:1 E5:1 | D5:2 G5:2 | E5:1 G5 B5:2 | B5:2 G#5:2`;
  const kit = { conga: 'x..x..x...x.x...', bongo: '..x..x.x.x...x.x', shaker: 'xoxoxoxoxoxoxoxo', taiko: 'o.......o.......' };
  const syn = [0, 2, 4, 1, 3, 5, 2, 4];
  [[0, ch], [32, ch], [64, ch2], [96, ch]].forEach(([at, c], k) => {
    const p = s.prog(at, c);
    s.arp('marimba', p, syn, 0.5, { lo: 52, v: 0.5, n: 4 }); s.arp('harp', p, [4, null, 6, 5, null, 7, null, 6], 0.5, { lo: 52, v: 0.3 });
    s.pad(k === 2 ? 'choir' : 'oohs', p, { at: 62, v: 0.38, n: 4 }); s.pad('pad', p, { at: 52, v: 0.3 });
    s.bass('bass', p, [[0, 1.5, 0, 1], [1.5, 1, 0, .7], [2.5, .5, 'f', .6], [3, 1, 12, .7]], { lo: 36, v: 0.5 });
    s.drums(at, 32, kit, 0.25, k === 0 ? 0.4 : 0.55);
    if (k === 0) s.mel('flute', at, A, { v: 0.8, len: 32 });
    if (k === 1) { s.mel('voice', at, A2, { v: 0.6, len: 32, glide: 1 }); s.mel('oboe', at, A2, { v: 0.3, tr: -12 }); }
    if (k === 2) { s.mel('violin', at, Bm, { v: 0.7, len: 32 }); s.mel('horn', at, Bm, { v: 0.5, tr: -12 }); }
    if (k === 3) { s.mel('flute', at, A, { v: 0.7 }); s.mel('violin', at, A, { v: 0.5, tr: -12 }); s.arp('celesta', p, [7, null, null, 6, null, null, 5, null], 0.5, { lo: 60, v: 0.3 }); }
  });
  return s.done(128, 32);
});

// ================================================================ tension
song('tension', 120, {}, s => {
  const p = s.prog(0, 'Dm Dm Eb/D Dm Dm Bb Gm A7');
  s.bass('stacc', p, [[0, .5, 0, 1], [.5, .5, 0, .6], [1, .5, 0, .6], [1.5, .5, 0, 1], [2, .5, 0, .6], [2.5, .5, 0, .6], [3, .5, 0, 1], [3.5, .5, 'f', .7]], { lo: 38, v: 0.7 });
  s.pad('trem', p, { at: 64, v: 0.45 }); s.pad('choir', p, { at: 55, v: 0.3 });
  s.mel('horn', 0, 'D4:3 Eb4:1 | D4:4 | r:4 | r:2 A3:2 | D4:3 F4:1 | F4:4 | G4:2 Bb4:2 | A4:4', { v: 0.7 });
  s.drums(0, 32, { taiko: 'x..x..x.........', snare: '............g.gg' }, 0.25, 0.6);
  s.bass('timp', p, [[0, 1, 0]], { lo: 38, v: 0.6 });
  return s.done(32, 0);
});

// ================================================================ world in cinders
song('ruin', 72, { room: 0.9 }, s => {
  const ch = 'Am Am/G F E7 Am C/G Dm E', ch2 = 'F G Em Am Dm Am/C Bdim E7';
  const A = `A4:2 C5:1 B4:1 | A4:1.5 G4:.5 E4:2 | F4:1 A4:1 C5:1.5 D5:.5 | B4:3 r:1 | A4:1 C5:1 E5:2 | D5:1 C5:.5 B4:.5 G4:2 | F4:1 A4 D5:1.5 C5:.5 | B4:2 G#4:2`;
  const B = `A5:3 G5:.5 F5:.5 | G5:2 D5:2 | E5:1 G5 B5:1.5 G5:.5 | A5:4 | F5:2 E5:1 D5:1 | E5:2 C5:2 | D5:1.5 C5:.5 B4:1 A4:1 | G#4:2 B4:2`;
  let p = s.prog(0, ch);
  s.arp('guitar', p, [0, 2, 3, 4, 3, 2, 3, 2], 0.5, { lo: 40, v: 0.5, n: 3 }); s.pad('slowstr', p, { v: 0.25, at: 57 });
  s.mel('clarinet', 0, A, { v: 0.75, len: 32 });
  p = s.prog(32, ch2);
  s.arp('guitar', p, [0, 2, 3, 4, 3, 2, 3, 2], 0.5, { lo: 40, v: 0.5, n: 3 }); s.pad('strings', p, { v: 0.32 }); s.bass('cbass', p, whole, { v: 0.45 });
  s.mel('cello', 32, B, { v: 0.8, tr: -12, len: 32 }); s.mel('oboe', 48, B.split('|').slice(4).join('|'), { v: 0.4, tr: 12 });
  s.drums(32, 32, { taiko: 'o.......g.......' }, 0.5, 0.4);
  return s.done(64, 0);
});

// ================================================================ the spire
song('spire', 108, { room: 0.9 }, s => {
  const ch = 'F#m F#m D C#7 F#m Bm G C#7 D E C#m F#m Bm G C#7 C#7';
  const p = s.prog(0, ch);
  s.arp('organ', p, [0, 1, 2, 3, 4, 3, 2, 1, 0, 2, 1, 3, 2, 4, 3, 5], 0.25, { lo: 54, v: 0.3, hold: 0.25, n: 3 });
  s.bass('organ', p, whole, { lo: 30, v: 0.8 }); s.bass('stacc', p, drive, { lo: 42, v: 0.4 });
  s.pad('choir', p, { at: 61, v: 0.45 });
  // Rictus's waltz, stretched into a dirge
  s.mel('brass', 0, 'C#5:1 B#4:.5 C#5:.5 A4:1 F#4:1 | C#5:1 B#4:.5 C#5:.5 F#5:2 | D5:1 C#5:.5 D5:.5 A4:2 | G#4:1 B4 D5 C#5 | C#5:2 F#5:2 | F#5:1 E5 D5 B4 | D5:2 G5:2 | E#5:4', { v: 0.75, len: 32 });
  s.mel('choir', 32, 'A5:4 | G#5:4 | G#5:2 E5:2 | F#5:4 | F#5:2 D5:2 | G5:4 | E#5:4 | G#5:4', { v: 0.9, tr: -12, len: 32 });
  s.mel('trumpet', 32, 'F#5:3 E5:1 | E5:2 B4:2 | E5:3 C#5:1 | C#5:4 | D5:3 F#5:1 | D5:2 B4:2 | C#5:4 | r:4', { v: 0.5 });
  s.drums(0, 64, { taiko: 'x.....x...x.....', snare: '....x.......x.gx', anvil: 'x...............' }, 0.25, 0.55);
  s.hit('gong', 0, 0.6); s.hit('crash', 32, 0.6);
  return s.done(64, 0);
});

// ================================================================ final boss: three movements in one loop
song('final', 160, { room: 0.88 }, s => {
  // I. toccata
  s.mel('organ', 0, 'D6:.25 A5 F5 E5 D5 A4 D5 F5 A5:.5! G#5 A5:1 | [D4 F4 A4 D5]:2 [D4 G4 Bb4 D5]:2 | [C#4 E4 G4 Bb4]:4', { v: 1, len: 12 });
  s.mel('organ', 0, 'D3:4 | D2:2 G2:2 | A2:4', { v: 1 });
  s.roll('timp', 8, 4, 'A2', 0.3, 1); s.hit('gong', 0, 0.8);
  let t = 12;
  const kit = { kick: 'x..x..x.x..x..x.', snare: '....X..g.g..X.XX', ride: 'x.xxx.xxx.xxx.xx' };
  const ost = [[0, .5, 0, 1.1], [.5, .5, 0, .7], [1, .5, 12], [1.5, .5, 0, 1], [2, .25, 0], [2.25, .25, 0, .7], [2.5, .5, 'f'], [3, .5, 0, 1], [3.5, .5, 12]];
  const sec = (ch, fn, o = {}) => { const p = s.prog(t, ch); s.bass('synbass', p, ost, { lo: 33, v: 0.75 }); s.bass('cbass', p, whole, { lo: 33, v: 0.5 }); s.drums(t, p.end - t, o.kit ?? kit, 0.25, 0.75); s.hit('crash', t, 0.9); fn(p, t); t = p.end; };
  // Rictus motif in 4/4, furious
  const R_CH = 'Dm Dm:2 A/C#:2 Bb A7 Dm Gm E7 A7';
  const RM = 'A5:.5 G#5 A5 F5 D5:1 A4:1 | A5:.5 G#5 A5 D6 C#6:2 | Bb5:.5 A5 Bb5 F5 D5:1 F5:1 | E5:.5 G5 Bb5 C#6 E6:2 | D6:.5 C#6 D6 A5 F5:1 D5:1 | G5:.5 Bb5 D6 Bb5 G5:2 | G#5:.5 B5 D6 F6 E6:1 D6:1 | C#6:.5 A5 E5 C#5 A4:2';
  sec(R_CH, (p, t) => { s.mel('organ', t, RM, { v: 1, len: 32 }); s.mel('violin', t, RM, { v: 0.6 }); s.stab('brass', p, 'X..X..X...X.X...', 0.25, { at: 58, v: 0.45 }); s.pad('choir', p, { at: 62, v: 0.4 }); });
  // II. chorale of ruin
  const C_CH = 'Bb F/A Gm Dm Eb Bb/D C7 A7';
  const CM = 'D5:2 F5:2 | F5:3 C5:1 | D5:2 Bb4:2 | A4:4 | G4:2 Bb4:2 | D5:2 F5:2 | E5:2 G5:2 | A5:4';
  sec(C_CH, (p, t) => { s.mel('choir', t, CM, { v: 1.1, len: 32 }); s.mel('choir', t, CM, { v: 0.7, tr: -12 }); s.pad('choir', p, { at: 57, v: 0.5, n: 4 }); s.arp('organ', p, [0, 1, 2, 3, 4, 5, 4, 3], 0.25, { lo: 57, v: 0.3, hold: 0.25, n: 3 }); s.mel('trumpet', t + 16, 'Bb5:4 | Bb5:2 D6:2 | C6:2 Bb5:2 | A5:4', { v: 0.5 }); }, { kit: { taiko: 'X..x..X...x.x...', kick: 'x.......x.......', snare: '........X.....gg', crash: 'o...............' } });
  // III. the heroes answer with the Aeon theme
  sec(AEON_CH, (p, t) => { s.mel('trumpet', t, AEON, { v: 0.85 }); s.mel('violin', t, AEON, { v: 0.8 }); s.mel('horn', t, AEON, { v: 0.8, tr: -12 }); s.pad('strings', p, { at: 64, v: 0.4 }); s.pad('choir', p, { at: 60, v: 0.4 }); s.arp('stacc', p, [0, 1, 2, 3, 2, 1, 2, 3], 0.25, { lo: 50, v: 0.35, hold: 0.2, n: 3 }); });
  sec(AEON_B_CH, (p, t) => { s.mel('violin', t, AEON_B, { v: 0.9 }); s.mel('brass', t, AEON_B, { v: 0.8, tr: -12 }); s.mel('choir', t, AEON_B, { v: 0.6, tr: -12 }); s.pad('organ', p, { at: 60, v: 0.35 }); s.arp('harpsi', p, [0, 2, 4, 5, 4, 2, 3, 1], 0.25, { lo: 55, v: 0.45 }); s.roll('timp', t + 28, 4, 'A2', 0.3, 1); });
  return s.done(t, 12);
});

// ================================================================ ending
song('ending', 80, { room: 0.9 }, s => {
  let p = s.prog(0, LYRA_CH);
  s.arp('harp', p, harpUp, 0.5, { lo: 41, v: 0.42, n: 3 }); s.mel('flute', 0, LYRA, { v: 0.75 }); s.pad('slowstr', p, { v: 0.25 });
  p = s.prog(32, LYRA2_CH);
  s.arp('harp', p, harpUp, 0.5, { lo: 41, v: 0.42, n: 3 }); s.mel('violin', 32, LYRA2, { v: 0.75 }); s.mel('horn', 32, LYRA2, { v: 0.4, tr: -12 }); s.pad('strings', p, { v: 0.32 }); s.bass('cbass', p, whole, { v: 0.5 });
  p = s.prog(64, AEON_B_CH);
  s.hit('crash', 64, 0.6);
  s.mel('trumpet', 64, AEON_B, { v: 0.6, tr: -12 }); s.mel('violin', 64, AEON_B, { v: 0.8 }); s.pad('choir', p, { v: 0.4, at: 62 }); s.bass('cbass', p, half, { v: 0.65 });
  s.bass('timp', p, [[0, 1, 0], [2, 1, 'f', .6], [3, .5, 0, .5], [3.5, .5, 0, .6]], { lo: 38, v: 0.6 }); s.arp('harp', p, [0, 2, 4, 5, 7, 5, 4, 2], 0.5, { lo: 48, v: 0.35, n: 3 });
  p = s.prog(96, AEON_END_CH);
  s.hit('crash', 96, 0.8);
  s.mel('trumpet', 96, AEON_END, { v: 0.7, tr: -12 }); s.mel('violin', 96, AEON_END, { v: 0.85 }); s.mel('horn', 96, AEON_END, { v: 0.7, tr: -12 }); s.mel('glock', 96, AEON_END, { v: 0.3 });
  s.pad('choir', p, { v: 0.45, at: 66, n: 4 }); s.pad('brass', p, { v: 0.3, at: 55 }); s.bass('cbass', p, whole, { v: 0.7 });
  s.bass('timp', p, [[0, 1, 0], [1.5, .5, 0, .5], [2, 1, 0, .8], [3, 1, 'f', .6]], { lo: 38, v: 0.6 });
  s.roll('timp', 124, 4, 'D2', 0.8, 0.1);
  return s.done(132, 0);
});

export const SONGS = Object.keys(S);
const built = {};
export const getSong = name => (built[name] ??= S[name]?.());
