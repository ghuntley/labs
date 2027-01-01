// Original pieces for solo violin and band. Melodies use the notation
// described in score.js; `ch` holds one bar of harmony per "|".

// Figuration helpers for sequences, the bread and butter of violin writing.
const fig = (pitches, idx, dur, flag = '') => {
  const ps = pitches.split(' ');
  return idx.map((i, k) => {
    if (i >= ps.length || i < 0) throw new Error(`fig ${pitches} [${i}]`);
    return `${ps[i]}:${dur}${typeof flag === 'function' ? flag(k) : flag}`;
  }).join(' ');
};
const slurN = n => k => (k % n ? '~' : '');
const up = n => Array.from({ length: n }, (_, i) => i);

// ---------------------------------------------------------------- 1
const daybreak = {
  id: 'daybreak', title: 'Daybreak on the Quay', genre: 'Cinematic folk', bpm: 112, key: 'D major', tonic: 62,
  scale: [0, 2, 4, 5, 7, 9, 11], tier: 1, venue: 0, tone: 'classic', look: 0,
  blurb: 'A sunrise hymn that swells into a harbour-side anthem.',
  sections: {
    intro: { label: 'Intro', e: 0.3, ch: 'D | A/C# | Bm7 | G',
      mel: `r:4 | r:4 | r:2 F#4:1 A4:1 | B4:2 A4:1~ G4:1~ |` },
    verse: { label: 'Verse', e: 0.45, ch: 'D | A/C# | Bm | G | D/F# | G | Em7 | A',
      mel: `F#4:1.5 A4:.5~ D5:1.5 E5:.5 |
            E5:2 C#5:1 A4:1~ |
            B4:1.5 D5:.5~ F#5:1.5 E5:.5 |
            D5:3* r:.5 D5:.5 |
            D5:1 E5:.5 F#5:.5~ A5:1.5 F#5:.5 |
            G5:1.5 F#5:.5~ D5:1 B4:1 |
            E5:1.5 F#5:.5~ G5:1 E5:.5 D5:.5~ |
            C#5:2 E5:1 A4:1 |` },
    lift: { label: 'Rise', e: 0.65, star: true, ch: 'G | A | F#m | Bm | G | A | Bm | A7sus4 . A7 .',
      mel: `B4:1 D5:1 G5:1.5 F#5:.5~ |
            E5:1 C#5:1 A4:2 |
            C#5:1 F#5:1 A5:1.5 G5:.5~ |
            F#5:3* D5:.5 E5:.5 |
            G5:.5 F#5~ G5 B5~ A5:1 G5:1 |
            A5:.5 G5~ E5 C#5~ E5:1 A5:1 |
            B5:1.5 A5:.5~ F#5:1 D5:1 |
            E5:2> C#5:1 E5:.5 A5:.5 |` },
    chorus: { label: 'Chorus', e: 0.9, ch: 'G | A | F#m Bm | Em7 A | G | A | Bm A | G A',
      mel: `B5:1.5> A5:.5~ G5:1 D5:1 |
            C#5:.5 E5~ A5:2* G5:.5 F#5:.5~ |
            A5:1.5 F#5:.5~ D5:1 F#5:1 |
            G5:1.5 F#5:.5~ E5:1 C#5:.5 E5:.5~ |
            D5+B4:.5! r:.5 B4:.5 D5 G5:1 B5:1 |
            C#6:1.5> B5:.5~ A5:1 E5:1 |
            F#5:1 D6:1 C#6:1 A5:1 |
            B5:1 G5:1 A5:2* |` },
    chorus2: { label: 'Chorus', kind: 'chorus', e: 1, star: true, ch: 'G | A | F#m Bm | Em7 A | G | A | Asus4 A | D',
      mel: `D6:1.5> B5:.5~ G5:1 B5:1 |
            A5:.5 C#6~ E6:2* C#6:.5 A5:.5~ |
            A5:1 F#5:.5 A5~ B5:1 D6:1 |
            B5:1.5 G5:.5~ A5:1 E5:1 |
            G4+D5:.5! r:.5 ${fig('G4 B4 D5 G5', [1, 2, 3, 2], '.5', slurN(2))} B5:1 |
            A4+E5:.5! r:.5 ${fig('A4 C#5 E5 A5', [1, 2, 3, 2], '.5', slurN(2))} C#6:1 |
            D6:2* C#6:1.5 A5:.5~ |
            D6:4* |` },
    bridge: { label: 'Pizzicato bridge', e: 0.4, ch: 'Bm | G | D | A | Bm | G | Em | A',
      mel: `F#5:.5, B4, D5, F#5, r B4, D5, F#5, |
            G5, B4, D5, G5, r B4, D5, G5, |
            F#5, A4, D5, F#5, A5, F#5, D5, A4, |
            E5, A4, C#5, E5, A5:1, r:1 |
            B4:.5' D5' F#5' D5' B5' F#5' D5' F#5' |
            B4' D5' G5' D5' B5' G5' D5' G5' |
            E5:.5 G5~ B5 G5~ E5 G5~ B5:1 |
            A5:1> G5:.5 E5 C#5:.5 E5 E5+A4:1! |` },
    outro: { label: 'Finale', e: 0.8, ch: 'G | D/F# | Em7 A | D | D',
      mel: `B5:1.5 A5:.5~ G5:2 | A5:1.5 F#5:.5~ D5:2 | G5:1 E5:1 C#5:1 E5:1 | D5+F#4:4* | -:2 r:2 |` },
  },
  form: ['intro', 'verse', 'lift', 'chorus', 'bridge', ['chorus2', { label: 'Last chorus' }], 'outro'],
};

// ---------------------------------------------------------------- 2
const tango = {
  id: 'tango', title: 'Velvet & Daggers', genre: 'Tango nuevo', bpm: 124, key: 'G minor', tonic: 67,
  scale: [0, 2, 3, 5, 7, 8, 11], tier: 2, venue: 1, tone: 'classic', look: 1,
  blurb: 'A dangerous tango under the chandeliers. Sharp bows, long sighs.',
  sections: {
    intro: { label: 'Intro', e: 0.5, ch: 'Gm | Gm | Cm | D7',
      mel: `r:4 | r:4 | r:4 | r:1 D5:.5' r F#5' r A5:.5> r |` },
    a: { label: 'Tema', e: 0.65, ch: 'Gm | Gm | D7/F# | D7b9 . D7 . | Cm | Gm/D | Eb D7 | Gm',
      mel: `G4+D5:1.5! Bb4:.5' A4:.75 G4:.25~ F#4:.5 G4~ |
            Bb4:1.5 A4:.5~ G4:1 r:.5 D5:.5' |
            C5:1.5> A4:.5' F#4:.75 G4:.25~ A4:.5 C5~ |
            Eb5:1.5 D5:.5~ C5:1 r:.5 A4:.5' |
            C5:1.5> Eb5:.5 G5:1 F#5:.5 G5~ |
            Bb5:1.5 A5:.5~ G5:1 D5:1 |
            G5:.75> F#5:.25~ G5:.5 Eb5 F#5:.75> E5:.25~ F#5:.5 A5 |
            G5:2* r:1 D5:.5' F#5' |` },
    a2: { label: 'Tema', kind: 'a', e: 0.75, star: true, ch: 'Gm | G7 | Cm | Cm | Am7b5 | D7 | Gm D7 | Gm',
      mel: `G5:1.5> D5:.5' G5:.75 A5:.25~ Bb5:.5 A5~ |
            G5:1.5 F5:.5~ D5:1 B4:1 |
            C5:.5' Eb5' G5' C6' B5:.75 C6:.25~ G5:1 |
            Eb5:3* r:.5 D5:.5 |
            C5:1.5> Eb5:.5 A5:1 G5:1 |
            F#5:.5' A5' C6' A5' F#5:.75 Eb5:.25~ D5:1 |
            Bb4+G4:.5! r:.5 D5 G5~ F#5:.5> A5 D5 F#5 |
            G4+D5:1! r:2 D5:.5 E5~ |` },
    b: { label: 'Cantando', e: 0.6, ch: 'Bb | F/A | Gm | Dm/F | Eb | Bb/D | Cm | D7',
      mel: `F5:3* D5:.5 F5~ |
            C6:2 A5:1 F5:1~ |
            Bb5:3* A5:.5 G5~ |
            A5:2 F5:2~ |
            G5:1.5 F5:.5~ Eb5:1 G5:1 |
            F5:1.5 Eb5:.5~ D5:1 Bb4:1 |
            C5:1 Eb5 G5 C6 |
            A5:2* F#5:1 D5:1 |` },
    brk: { label: 'Corte', e: 0.85, ch: 'Gm | Gm | Cm6 | D7',
      mel: `G4+D5:.5! r:1 G4+D5:.5! r:.5 Bb4' A4' G4' |
            G4+D5:.5! r:1 G4+D5:.5! r:.5 D5' C5' Bb4' |
            C5+G5:.5! r:1 C5+G5:.5! r:.5 Eb5' D5' C5' |
            ${fig('D5 Eb5 F#5 G5 A5 Bb5 C6 D6', up(8), '.25', slurN(4))} D6:.5> r A5' F#5' |` },
    c: { label: 'Variación', e: 0.95, star: true, ch: 'Gm | Gm | D7/F# | D7 | Cm | Gm/D | Eb D7 | D7',
      mel: `${fig('G4 A4 Bb4 C5 D5 Eb5 F#5 G5', [7, 6, 7, 4, 2, 4, 3, 2, 1, 2, 3, 4, 5, 4, 3, 2], '.25', slurN(4))} |
            ${fig('G4 A4 Bb4 C5 D5 Eb5 F#5 G5', [0, 2, 4, 7, 6, 7, 4, 2], '.25', slurN(4))} Bb4+G5:1! G5:.5 F5~ |
            ${fig('F#4 A4 C5 D5 Eb5 F#5 A5 C6', [5, 4, 3, 2, 3, 4, 5, 6, 5, 3, 2, 1, 2, 3, 4, 3], '.25', slurN(4))} |
            ${fig('F#4 A4 C5 D5 Eb5 F#5 A5 C6', [1, 2, 3, 5, 6, 5, 3, 2], '.25', slurN(4))} F#4+C5:1! A4:.5 C5~ |
            ${fig('C5 D5 Eb5 F5 G5 Ab5 B5 C6', [0, 1, 2, 3, 4, 3, 2, 1, 2, 3, 4, 5, 4, 2, 0, 2], '.25', slurN(4))} |
            ${fig('G4 A4 Bb4 C5 D5 Eb5 F#5 G5 Bb5', [4, 7, 8, 7, 4, 7, 4, 2, 4, 2, 1, 0], '.25', slurN(4))} Bb4:1 |
            G5:.75> Bb5:.25~ G5:.5 Eb5 F#5:.75> A5:.25~ F#5:.5 D5 |
            ${fig('D5 E5 F#5 G5 A5 Bb5 C6 D6 Eb6', [0, 1, 2, 3, 4, 5, 6, 7], '.25', slurN(4))} C6:.5> A5' F#5' A5' |` },
    outro: { label: 'Chan-chan', e: 0.9, ch: 'Gm Cm | D7 | Gm D7 | Gm',
      mel: `Bb5:1.5> G5:.5~ C6:1.5> G5:.5~ | A5:1 F#5:.5' A5' D6:1 C6:.5 A5~ | G5:1> r:1 F#4+C5:.5! r:1.5 | G4+D5:1! r:3 |` },
  },
  form: ['intro', 'a', 'a2', 'b', 'brk', 'c', ['b', { label: 'Gran cantando', e: 0.95, style: 'b2', star: true }], 'outro'],
};

// ---------------------------------------------------------------- 3
const reel = {
  id: 'reel', title: 'Saltgale Reel', genre: 'Celtic rock', bpm: 138, key: 'E minor', tonic: 64,
  scale: [0, 2, 3, 5, 7, 9, 10], tier: 4, venue: 2, tone: 'rock', look: 4,
  blurb: 'A storm-lashed fiddle reel with the amps turned all the way up.',
  sections: {
    intro: { label: 'Intro', e: 0.6, ch: 'Em | Em | D | Em',
      mel: `r:4 | r:4 | r:4 | r:2 E4+B4:.5! r:.5 B4:.5 D5 |` },
    a: { label: 'Reel', e: 0.7, ch: 'Em | Em | D | D | Em | Em | G D | Em',
      mel: `E5:.5> B4 E5 F#5~ G5 F#5~ E5 D5~ |
            E5 B4 G4 B4~ E5:1 G5:.5 E5 |
            F#5> D5 A4 D5~ F#5 E5~ D5 F#5~ |
            A5 F#5~ D5 F#5~ A5:1 F#5:.5 D5 |
            E5> B4 E5 F#5~ G5 A5~ B5 G5~ |
            E5 G5~ B5 G5~ E6:1 B5:.5 G5 |
            D6 B5~ G5 B5~ A5 F#5~ D5 F#5~ |
            E5:1> E4+B4:.5! r:.5 E5:1 B4:.5 D5 |` },
    a2: { label: 'Reel', kind: 'a', e: 0.8, star: true, ch: 'Em | Em | D | D | C | C | D B7 | Em',
      mel: `G5:.5> E5 B4 E5~ G5 E5~ B5 G5~ |
            E5:.25 F#5~ G5~ F#5~ E5:.5 B4 G4 B4~ E5:1 |
            F#5:.5> A5 F#5 D5~ A4 D5~ F#5 A5~ |
            B5:.25 A5~ F#5~ E5~ D5:.5 F#5 A5:1 F#5:.5 A5 |
            G5:.5> E5 C5 E5~ G5 C6~ B5 G5~ |
            E5 G5~ C6 B5~ G5:1 E5:.5 G5 |
            F#5> A5 D6 A5~ B5 A5~ F#5 D#5~ |
            E5:2* r:1 E5:.5 F#5 |` },
    b: { label: 'High strain', e: 0.9, ch: 'G | D | Em | C D | G | D | C | B7',
      mel: `G5:1> B5:.5 G5~ D6:1 B5:.5 G5~ |
            A5:1> F#5:.5 A5~ D6:1 A5:.5 F#5~ |
            G5 B5~ E6 B5~ G5 B5~ E6:1 |
            E6:.5 D6~ C6 G5~ F#5 A5~ D6:1 |
            D6:1.5> B5:.5~ G5:1 B5:1 |
            A5:1.5> F#5:.5~ D5:1 F#5:1 |
            E5:.5 G5~ C6:1 E6:.5 D6~ C6 G5~ |
            F#5:2* D#5:.5 F#5 B5 A5~ |` },
    b2: { label: 'High strain', kind: 'b', e: 1, star: true, ch: 'G | D | Em | C D | Am | Em | C D | Em',
      mel: `B5:.5> G5 D5 G5~ B5 D6~ B5 G5~ |
            A5> F#5 D5 F#5~ A5 D6~ A5 F#5~ |
            G5> B5 E6:1 D6:.5 B5~ G5 B5~ |
            C6:1 G5:.5 E5~ F#5 A5~ D6:1 |
            C6:.5> B5~ A5 E5~ A5 C6~ E6:1 |
            E6:.5> D6~ B5 G5~ B5:1 G5:.5 E5~ |
            E5 G5~ C6 E6~ D6 A5~ F#5 D5~ |
            B4+E5:1! r:.5 E5' G5' B5' E6:1> |` },
    brk: { label: 'Eye of the storm', e: 0.4, ch: 'C | G/B | Am7 | Em | C | G | Am | B7',
      mel: `E5:3* D5:.5 C5~ | D5:3* B4:1 | C5:2 E5:1 A5:1~ | G5:4* |
            G5:1.5 E5:.5~ C5:1 E5:1 | D5:1.5 G5:.5~ B5:2 | A5:1 C6 B5 A5~ | B5:2> ${fig('B5 A5 G5 F#5 E5 D#5 B4 F#4', up(8), '.25', slurN(4))} |` },
    solo: { label: 'Fiddle solo', e: 1, star: true, ch: 'Em | D | C | B7 | Em | D | C B7 | Em',
      mel: `${fig('E4 G4 B4 E5 F#5 G5 A5 B5', [0, 1, 2, 3, 2, 3, 5, 3, 5, 7, 6, 5, 4, 5, 3, 2], '.25', slurN(4))} |
            ${fig('D4 F#4 A4 D5 E5 F#5 G5 A5', [0, 1, 2, 3, 2, 3, 5, 3, 5, 7, 6, 5, 4, 5, 3, 2], '.25', slurN(4))} |
            ${fig('E4 G4 C5 E5 G5 A5 B5 C6', [0, 1, 2, 3, 2, 3, 4, 3, 4, 7, 6, 5, 4, 3, 2, 1], '.25', slurN(4))} |
            D#5:.5' F#5' B5' F#5' ${fig('B4 C#5 D#5 E5 F#5 G5 A5 B5', up(8), '.25', slurN(4))} |
            ${fig('E5 G5 A5 B5 E6', [4, 0, 3, 0, 2, 0, 3, 0, 4, 0, 3, 0, 2, 0, 1, 0], '.25', k => (k % 4 ? '' : '>'))} |
            ${fig('D5 F#5 G5 A5 D6', [4, 0, 3, 0, 2, 0, 3, 0, 4, 0, 3, 0, 2, 0, 1, 0], '.25', k => (k % 4 ? '' : '>'))} |
            ${fig('C5 D5 E5 F#5 G5 A5 B5 C6', [0, 2, 4, 7, 6, 4, 2, 4], '.25', slurN(4))} D#5:.5> F#5 B5 D#6 |
            E6:2* E4+B4:.5! r:.5 B4:.5 D5 |` },
    outro: { label: 'Finale', e: 1, ch: 'C | D | B7 | Em | Em',
      mel: `E6:1.5> C6:.5~ G5:1 C6:1 | D6:1.5> A5:.5~ F#5:1 A5:1 | B5:.5 A5~ F#5 D#5~ F#5 A5~ B5 D#6~ | E6:4* | E4+B4:1! r:3 |` },
  },
  form: ['intro', 'a', 'a2', 'b', 'brk', 'solo', 'b2', 'outro'],
};

// ---------------------------------------------------------------- 4
const neon = {
  id: 'neon', title: 'Neon Nocturne', genre: 'Electro symphony', bpm: 128, key: 'F♯ minor', tonic: 66,
  scale: [0, 2, 3, 5, 7, 8, 10], tier: 3, venue: 3, tone: 'electric', look: 3,
  blurb: 'Electric violin over a midnight skyline and a four-on-the-floor pulse.',
  sections: {
    intro: { label: 'Intro', e: 0.4, ch: 'F#m | D | A | E',
      mel: `r:4 | r:4 | C#5:4* | B4:2 G#4:1 B4:1~ |` },
    verse: { label: 'Verse', e: 0.55, ch: 'F#m | D | A | E | F#m | D | Bm | C#7',
      mel: `C#5:.75 F#5:.75 E5:.5~ C#5:1 A4:.5 B4~ |
            A4:.75 D5:.75 F#5:.5 E5:.5 D5:1.5~ |
            C#5:.75 E5:.75 A5:.5 G#5:1 E5:1 |
            G#5:2.5* r:.5 E5 F#5~ |
            A5:.75 G#5:.75~ F#5:.5 C#5:1 F#5:.5 A5~ |
            B5:.75 A5:.75~ F#5:.5 D5:1.5 F#5:.5 |
            D6:.75 C#6:.75~ B5:.5 F#5:1 D5:1 |
            F5:2* G#5:1 C#6:1 |` },
    build: { label: 'Build', e: 0.75, star: true, ch: 'D | E | F#m | F#m | D | E | C#sus4 | C#',
      mel: `F#5:.5' F#5' A5' F#5' D5' F#5' A5' F#5' |
            G#5' G#5' B5' G#5' E5' G#5' B5' G#5' |
            A5' A5' C#6' A5' F#5' A5' C#6' A5' |
            C#6:1> A5:.5 F#5~ A5:1 C#6:1 |
            D6:.5' A5' F#5' A5' D6' A5' F#5' A5' |
            E6' B5' G#5' B5' E6' B5' G#5' B5' |
            ${fig('C#5 F#5 G#5 C#6', [0, 1, 2, 3, 0, 1, 2, 3, 1, 2, 3, 2, 1, 2, 3, 2], '.25', slurN(4))} |
            C#6:2> r:1 G#5:.5 B5 |` },
    drop: { label: 'Drop', e: 1, ch: 'F#m | D | A | E | F#m | D | A | E',
      mel: `C#6:1.5> A5:.75~ F#5:.75 A5:.5 C#6~ |
            D6:1.5> A5:.75~ F#5:.75 A5:.5 D6~ |
            E6:1.5> C#6:.75~ A5:.75 C#6:.5 E6~ |
            E6:1 D6:.5~ B5 G#5:1 B5:1 |
            C#6:.5> F#5' A5' C#6:.75~ B5:.75 A5:.5 F#5~ |
            D6:.5> F#5' A5' D6:.75~ C#6:.75 A5:.5 F#5~ |
            C#6:1.5 E6:.5~ C#6:1 A5:1 |
            B5:3* G#5:.5 B5~ |` },
    drop2: { label: 'Final drop', kind: 'drop', e: 1, star: true, ch: 'D | E | C#m | F#m | Bm | C#m | D E | F#m',
      mel: `F#5+D5:.5! r:.25 F#5:.5 A5:.75 D6:1 C#6:.5 A5~ |
            G#5+E5:.5! r:.25 G#5:.5 B5:.75 E6:1 D6:.5 B5~ |
            C#6:1.5> G#5:.5~ E5:1 G#5:1 |
            A5:.75 G#5~ F#5:.5~ C#5:2* |
            D5:.5 F#5~ B5 D6~ C#6:.75 B5:.75~ F#5:.5 |
            E5:.5 G#5~ C#6 E6~ C#6:.75 B5:.75~ G#5:.5 |
            F#5:.5 A5~ D6:1 E6:.5 D6~ B5 G#5~ |
            F#5:4* |` },
    bridge: { label: 'Afterglow', e: 0.4, ch: 'D | A/C# | Bm7 | F#m | D | E | F#m | C#7',
      mel: `A5:3* F#5:1~ | E5:3* C#5:1~ | D5:2 F#5:1 A5:1~ | A5:1 G#5:.5 F#5~ C#5:2* |
            D5:.5, F#5, A5, D6, A5, F#5, D5, F#5, | E5, G#5, B5, E6, B5, G#5, E5, G#5, |
            F#5 A5~ C#6 A5~ F#5 A5~ C#6:1 | F5:1 G#5 B5 C#6 |` },
    solo: { label: 'Overdrive solo', e: 1, star: true, ch: 'F#m | D | A | E | Bm | D | E | C#7',
      mel: `${fig('F#4 A4 C#5 E5 F#5 G#5 A5 B5 C#6', [0, 1, 2, 4, 2, 4, 6, 4, 6, 8, 7, 6, 5, 4, 3, 2], '.25', slurN(4))} |
            ${fig('F#4 A4 D5 E5 F#5 G#5 A5 B5 D6', [0, 1, 2, 4, 2, 4, 6, 4, 6, 8, 7, 6, 5, 4, 3, 2], '.25', slurN(4))} |
            ${fig('A4 C#5 E5 A5 B5 C#6 E6', [0, 1, 2, 3, 1, 2, 3, 5, 2, 3, 5, 6, 5, 4, 3, 2], '.25', slurN(4))} |
            B5:.75> G#5:.75~ E5:.5 ${fig('E5 F#5 G#5 A5 B5 C#6 D6 E6', up(8), '.25', slurN(4))} |
            ${fig('D6 C#6 B5 A5 F#5 E5 D5', [0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5, 4, 5, 6, 5], '.25', slurN(4))} |
            ${fig('D5 E5 F#5 A5 B5 D6 E6', [0, 1, 2, 3, 2, 3, 4, 5, 3, 4, 5, 6, 5, 4, 3, 2], '.25', slurN(4))} |
            ${fig('E5 G#5 B5 E6', [3, 2, 1, 0, 3, 2, 1, 0, 3, 2, 1, 2, 3, 2, 1, 2], '.25', k => (k % 2 ? '~' : ''))} |
            ${fig('C#5 E#5 G#5 B5 C#6', [0, 1, 2, 3, 4, 3, 2, 1], '.25', slurN(4))} C#6:1> G#5:.5 B5 |` },
    outro: { label: 'Finale', e: 0.9, ch: 'D | E | F#m | F#m',
      mel: `D6:1.5> A5:.5~ F#5:2 | E6:1.5> B5:.5~ G#5:2 | F#5+C#5:4* | -:2 r:2 |` },
  },
  form: ['intro', 'verse', 'build', 'drop', 'bridge', 'solo', 'drop2', 'outro'],
};

// ---------------------------------------------------------------- 5
const Dm = 'D4 E4 F4 G4 A4 Bb4 C#5 D5 E5 F5 G5 A5 Bb5 C#6 D6 E6 F6';
const inferno = {
  id: 'inferno', title: 'Inferno Capriccioso', genre: 'Baroque metal', bpm: 156, key: 'D minor', tonic: 62,
  scale: [0, 2, 3, 5, 7, 8, 11], tier: 5, venue: 4, tone: 'rock', look: 5,
  blurb: 'The maestro’s last caprice. Bring rosin and asbestos.',
  sections: {
    intro: { label: 'Toccata', e: 0.8, ch: 'Dm | Dm | Bb A | Dm',
      mel: `r:4 | r:4 | D5+Bb4:.5! r:.5 D5+Bb4 r C#5+A4! r C#5+A4 r | D5+A4:1! r:1 ${fig(Dm, [7, 8, 9, 10, 11, 12, 13, 14], '.25', slurN(4))} |` },
    a: { label: 'Caprice', e: 0.85, ch: 'Dm | Gm | C | F | Bb | Gm6 | A7 | Dm',
      mel: `D6:.5> A5' F5' A5' D6' E6' F6 E6~ |
            D6> Bb5' G5' Bb5' D6' C6' Bb5 G5~ |
            C6> G5' E5' G5' C6' D6' E6 D6~ |
            C6> A5' F5' A5' C6' Bb5' A5 F5~ |
            Bb5> F5' D5' F5' Bb5' C6' D6 Bb5~ |
            G5> Bb5' E6' D6' Bb5 G5~ E5 G5~ |
            A5> C#6' E6' C#6' ${fig('G5 A5 Bb5 C#6 D6 E6', [5, 4, 3, 2, 1, 0, 1, 3], '.25', slurN(4))} |
            D6:1> A5+D5:.5! r:.5 D5:.5' F5' A5' D6' |` },
    a2: { label: 'Sequences', kind: 'a', e: 0.9, star: true, ch: 'Dm | Gm7 | C7 | Fmaj7 | Bbmaj7 | Em7b5 | A7 | A7',
      mel: `${fig(Dm, [14, 13, 14, 11, 9, 11, 14, 11, 9, 7, 9, 11, 9, 7, 4, 7], '.25', slurN(4))} |
            ${fig('G4 Bb4 D5 F5 G5 Bb5 D6 F6', [7, 6, 5, 4, 6, 5, 4, 3, 5, 4, 3, 2, 4, 3, 2, 1], '.25', slurN(4))} |
            ${fig('E4 G4 Bb4 C5 E5 G5 Bb5 C6 E6', [8, 7, 6, 5, 7, 6, 5, 4, 6, 5, 4, 3, 5, 4, 3, 2], '.25', slurN(4))} |
            ${fig('F4 A4 C5 E5 F5 A5 C6 E6', [7, 6, 5, 4, 6, 5, 4, 3, 5, 4, 3, 2, 4, 3, 2, 1], '.25', slurN(4))} |
            ${fig('D5 F5 A5 Bb5 D6 F6', [0, 1, 2, 3, 1, 2, 3, 4, 2, 3, 4, 5, 4, 3, 2, 1], '.25', slurN(4))} |
            ${fig('D5 E5 G5 Bb5 D6 E6', [0, 1, 2, 3, 1, 2, 3, 4, 2, 3, 4, 5, 4, 3, 2, 1], '.25', slurN(4))} |
            ${fig('C#5 E5 G5 A5 C#6 E6', [0, 1, 2, 3, 1, 2, 3, 4, 2, 3, 4, 5, 4, 3, 4, 5], '.25', slurN(4))} |
            E6:1> C#6:.5 A5 E5 A5 C#6 E6 |` },
    b: { label: 'Lacrimosa', e: 0.75, ch: 'Bb | F/A | Gm | Dm/F | Eb | Bb/D | Gm A7 | Dm',
      mel: `D6:3* C6:.5 Bb5~ | C6:3* A5:1 | Bb5:2 A5:1 G5:1~ | A5:4* |
            G5:1.5 Bb5:.5~ Eb6:2 | D6:1.5 Bb5:.5~ F5:2 | G5:1 Bb5 A5 C#6 | D6:4* |` },
    c: { label: 'Perpetuum', e: 1, star: true, ch: 'Dm | C | Bb | A | Dm | C | Bb A | Dm',
      mel: `${fig('D5 E5 F5 G5 A5', [0, 1, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 2, 1, 0, 1], '.25', k => (k % 4 ? "'" : '>'))} |
            ${fig('C5 D5 E5 F5 G5', [0, 1, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 2, 1, 0, 1], '.25', k => (k % 4 ? "'" : '>'))} |
            ${fig('Bb4 C5 D5 E5 F5', [0, 1, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 2, 1, 0, 1], '.25', k => (k % 4 ? "'" : '>'))} |
            ${fig('A4 Bb4 C#5 D5 E5 F5 G5 A5', [0, 1, 2, 3, 4, 3, 2, 1, 2, 3, 4, 5, 6, 7, 6, 4], '.25', slurN(4))} |
            ${fig('D5 F5 G5 A5 D6 E6', [4, 0, 3, 0, 2, 0, 3, 0, 4, 0, 3, 0, 2, 0, 1, 0], '.25', k => (k % 4 ? '' : '>'))} |
            ${fig('C5 E5 F5 G5 C6 D6', [4, 0, 3, 0, 2, 0, 3, 0, 4, 0, 3, 0, 2, 0, 1, 0], '.25', k => (k % 4 ? '' : '>'))} |
            ${fig('F4 Bb4 D5 F5 Bb5 D6', [5, 4, 3, 2, 1, 2, 3, 4], '.25', slurN(4))} ${fig('E4 A4 C#5 E5 A5 C#6', [5, 4, 3, 2, 1, 2, 3, 4], '.25', slurN(4))} |
            D5+A4:.5! r D5+A4! r ${fig(Dm, up(8).map(i => i + 7), '.25', slurN(8))} |` },
    brk: { label: 'Danse macabre', e: 0.5, ch: 'Dm | Dm | Gm/D | A7/C# | Dm | Bb | Gm | A',
      mel: `D5:1, A4:.5, A4, F5:1, D5:1, | A5:.5, G5, F5, E5, D5:1, A4:1, | Bb4:1, D5:.5, G5, Bb5:1, G5:1, | A5:.5, E5, C#5, E5, G5:1, E5:1, |
            F5:.5' E5' D5' E5' F5' G5' A5:1 | Bb5:.5' A5' G5' F5' D5:1 F5:1 |
            G5:.5 Bb5~ D6 Bb5~ G5 Bb5~ D6:1 | C#6:2> ${fig('A5 Bb5 C#6 D6 E6', [0, 1, 2, 3, 4, 3, 2, 3], '.25', slurN(4))} |` },
    cadenza: { label: 'Cadenza', e: 1, star: true, ch: 'Gm | Dm/A | A7 | Dm | Gm | Dm/A | Bb | A7',
      mel: `${fig('G4 A4 Bb4 C5 D5 E5 F#5 G5 A5 Bb5 C6 D6', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 10, 9, 8, 7], '.25', slurN(4))} |
            ${fig('D5 E5 F5 G5 A5 Bb5 C#6 D6 E6 F6', [9, 8, 7, 6, 7, 6, 5, 4, 5, 4, 3, 2, 3, 2, 1, 0], '.25', slurN(4))} |
            ${fig('C#5 D5 E5 F5 G5 A5 Bb5 C#6 D6 E6', [0, 2, 4, 2, 4, 6, 4, 6, 7, 6, 7, 9, 8, 7, 6, 5], '.25', slurN(4))} |
            F5+D5:.5! r:.5 A5+D5:.5! r D6:2* |
            ${fig('G5 A5 Bb5 C6 D6 Eb6 D6', [0, 2, 4, 2, 5, 4, 3, 2, 1, 2, 3, 4, 3, 2, 1, 0], '.25', slurN(2))} |
            ${fig('F5 G5 A5 Bb5 C#6 D6 E6 F6', [0, 2, 5, 2, 7, 5, 4, 5, 2, 4, 5, 6, 7, 6, 5, 4], '.25', slurN(2))} |
            D6:.5> F6 D6 Bb5~ F5 Bb5~ D6 F6~ |
            E6:.75> C#6:.75 A5:.5 ${fig('E5 F5 G5 A5 Bb5 C#6 D6 E6', up(8), '.25', slurN(8))} |` },
    outro: { label: 'Apotheosis', e: 1, ch: 'Bb | C | A7/C# | Dm | Bb A | Dm | Dm',
      mel: `F6:2* D6:1 Bb5:1 | E6:2* C6:1 G5:1 | ${fig('A4 C#5 E5 G5 A5 C#6 E6', [0, 1, 2, 3, 4, 5, 6, 5, 4, 5, 6, 5, 3, 4, 5, 6], '.25', slurN(4))} |
            F6:3* E6:.5 D6~ | D6+Bb5:.5! r D6+Bb5 r C#6+A5! r E6+A5 r | D6+D5:4* | -:2 r:2 |` },
  },
  form: ['intro', 'a', 'a2', 'b', 'c', 'brk', ['b', { label: 'Lacrimosa furiosa', e: 1, style: 'b2' }], 'cadenza', 'outro'],
};

export const SONGS = [daybreak, tango, neon, reel, inferno];
export const songById = id => SONGS.find(s => s.id === id);
