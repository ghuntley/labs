// The score. Melodies are written out by hand; accompaniment is generated from the chord chart.
// Notation: "E5:1 G5:.5 r:.5" = note:beats. A bare note keeps the previous length. | is ignored.

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function midi(n) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(n);
  if (!m) throw new Error('bad note ' + n);
  return 12 * (+m[3] + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
export function melody(src) {
  const out = []; let t = 0, d = 1;
  for (const tok of src.trim().split(/\s+/)) {
    if (tok === '|') continue;
    const [n, len] = tok.split(':');
    if (len) d = +len;
    if (n !== 'r') for (const one of n.split('+')) out.push({ t, d, m: midi(one) });
    t += d;
  }
  return { notes: out, len: t };
}
const QUAL = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], dim: [0, 3, 6], sus: [0, 5, 7], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9] };
export function chord(name) {
  const m = /^([A-G])([#b]?)(.*)$/.exec(name);
  if (!m || !QUAL[m[3]]) throw new Error('bad chord ' + name);
  const root = (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
  return { root, iv: QUAL[m[3]] };
}
const above = (pc, lo) => lo + ((pc - lo) % 12 + 12) % 12;

// Each song: chords (one per bar, or "A,B" to split the bar), comp patterns, and melody layers per pass.
export const SONGS = {
  title: {
    bpm: 112, beats: 4, swing: 0.08, name: 'The Jinx of Gibber Isle',
    chords: 'Am Am Dm E7 Am F Dm E7 C G Am Em F C Dm E7',
    comp: { bass: 'calypso', chords: ['guitar', 'skank'], arp: ['marimba', 'calypso'], drums: 'calypso', pad: 'pad' },
    lead: [['pan', 0, 1], ['whistle', 0, 0.55]],
    lead2: [['accordion', 0, 0.7], ['marimba', 12, 0.5]],
    mel: `E5:1 A5:.5 C6:.5 B5:1 A5:1 | G#5:.5 A5:.5 E5:1 r:1 C5:.5 D5:.5 | F5:1 A5:.5 D6:.5 C6:1 A5:1 | G#5:1.5 F5:.5 E5:2 |
          E5:1 A5:.5 C6:.5 E6:1.5 D6:.5 | C6:1 A5:1 F5:1 A5:1 | D6:.5 C6:.5 A5:.5 F5:.5 D5:1 F5:1 | E5:3 r:1 |
          G5:1.5 E5:.5 G5:1 C6:1 | B5:1.5 A5:.5 G5:2 | A5:.5 B5:.5 C6:1 E6:1 C6:1 | B5:3 r:1 |
          A5:1 C6:.5 A5:.5 F5:1 A5:1 | G5:1 E5:.5 G5:.5 C6:2 | D6:1 C6:.5 A5:.5 F5:.5 A5:.5 D6:1 | B5:1 G#5:1 E5:1 r:1`,
  },
  docks: {
    bpm: 100, beats: 4, swing: 0.1, name: 'Port Gibber Shuffle',
    chords: 'F F Bb F Dm Gm C7 F Bb Bbm F D7 Gm C7 F C7',
    comp: { bass: 'calypso', chords: ['guitar', 'skank'], arp: ['marimba', 'sparse'], drums: 'light' },
    lead: [['clarinet', 0, 0.8]], lead2: [['pan', 0, 0.9]], rest: true,
    mel: `r:.5 A4:.5 C5:.5 F5:1 E5:.5 F5:.5 D5:.5 | C5:1.5 A4:.5 r:2 | r:.5 Bb4:.5 D5:.5 F5:1 G5:.5 F5:.5 D5:.5 | C5:2 r:1 A4:.5 C5:.5 |
          D5:1 F5:.5 A5:1 G5:.5 F5:1 | G5:1 D5:.5 Bb4:1.5 r:1 | C5:.5 E5:.5 G5:.5 Bb5:1 A5:.5 G5:.5 E5:.5 | F5:2 r:2 |
          D5:1.5 F5:.5 Bb5:2 | Db5:1.5 F5:.5 Bb5:1.5 Ab5:.5 | A5:1 F5:.5 C5:1.5 r:1 | F#5:1 A5:.5 C6:1 A5:.5 F#5:1 |
          G5:1.5 Bb5:.5 A5:1 G5:1 | E5:1 G5:.5 E5:.5 C5:1 Bb4:1 | A4:1 C5:1 F5:2 | r:4`,
  },
  tavern: {
    bpm: 168, beats: 3, swing: 0, name: 'The Tipsy Tamarin',
    chords: 'G G C G D7 D7 G D7 G G C C G D7 G G Em Em B7 Em C D7 G D7',
    comp: { bass: 'waltz', chords: ['accordion', 'waltz'], drums: 'waltz' },
    lead: [['fiddle', 0, 0.75]], lead2: [['accordion', 0, 0.8], ['fiddle', 12, 0.25]],
    mel: `D5:1 G5:1 B5:1 | A5:.5 G5:.5 F#5:.5 G5:.5 E5:1 | E5:1 G5:1 C6:1 | B5:2 G5:1 | F#5:1 A5:1 C6:1 | B5:.5 A5:.5 G5:.5 F#5:.5 E5:1 | D5:1 G5:1 B5:1 | A5:3 |
          D5:1 G5:1 B5:1 | D6:1.5 C6:.5 B5:1 | C6:1 B5:1 A5:1 | G5:2 E5:1 | D5:1 G5:1 B5:1 | A5:1 F#5:1 D5:1 | G5:3 | G5:1 r:1 B4:1 |
          E5:2 F#5:1 | G5:2 E5:1 | D#5:1 F#5:1 B5:1 | G5:3 | E5:1 G5:1 E5:1 | F#5:1 A5:1 F#5:1 | G5:1 B5:1 G5:1 | A5:2 r:1`,
  },
  shop: {
    bpm: 84, beats: 4, swing: 0.12, name: 'Curios and Consequences',
    chords: 'Dm Dm Gm A7 Dm Bb Gm A7 F C Dm A7 Bb Gm Edim A7',
    comp: { bass: 'sneak', arp: ['harp', 'flow'], chords: ['pizz', 'sneak'], drums: 'sneak', pad: 'pad' },
    lead: [['celesta', 12, 0.7], ['bassoon', -12, 0.5]], lead2: [['flute', 0, 0.8]], rest: true,
    mel: `D5:.5 F5:.5 A5:1 G#5:.5 A5:.5 r:1 | D6:1 A5:1 F5:1 r:1 | G5:.5 Bb5:.5 D6:1 C#6:.5 D6:.5 r:1 | C#6:1.5 Bb5:.5 A5:2 |
          r:.5 A5:.5 F5:.5 D5:.5 E5:1 F5:1 | D5:1 F5:1 Bb5:2 | A5:.5 G5:.5 F5:.5 E5:.5 D5:1 G5:1 | E5:3 r:1 |
          A5:2 G5:1 F5:1 | E5:2 G5:2 | F5:1 E5:1 D5:1 F5:1 | E5:3 r:1 | D5:1 F5:1 D6:2 | Bb5:1.5 A5:.5 G5:2 | G5:1 E5:1 Bb4:1 E5:1 | C#5:2 r:2`,
  },
  point: {
    bpm: 76, beats: 4, swing: 0, name: 'Wind over Widow\'s Point',
    chords: 'D A Bm G D A G A Bm G D A G D Em A',
    comp: { bass: 'long', arp: ['guitar', 'flow'], pad: 'pad', drums: 'air' },
    lead: [['flute', 0, 0.9]], lead2: [['fiddle', 0, 0.6]], rest: true,
    mel: `F#5:2 A5:1.5 F#5:.5 | E5:3 C#5:1 | D5:1.5 E5:.5 F#5:1 B5:1 | B5:3 r:1 | A5:2 F#5:1 A5:1 | C#6:2 B5:1 A5:1 | B5:1.5 A5:.5 G5:1 F#5:1 | E5:3 r:1 |
          D6:2 C#6:1 B5:1 | B5:2 G5:2 | A5:1.5 F#5:.5 D5:1 F#5:1 | E5:3 r:1 | G5:1 A5:1 B5:1 D6:1 | A5:3 F#5:1 | G5:1.5 F#5:.5 E5:1 D5:1 | E5:2 C#5:2`,
  },
  temple: {
    bpm: 104, beats: 4, swing: 0.06, name: 'The Abbot of Nothing',
    chords: 'Em Em C B7 Em Em Am B7 Am Em C B7 Am Em B7 Em',
    comp: { bass: 'ostinato', arp: ['marimba', 'jungle'], drums: 'jungle', pad: 'pad' },
    lead: [['bassoon', -12, 0.9]], lead2: [['flute', 0, 0.75], ['kalimba', 12, 0.4]], rest: true,
    mel: `E5:.5 r:.5 G5:.5 E5:.5 B5:1 r:1 | A5:.5 G5:.5 F#5:.5 G5:.5 E5:1 r:1 | E5:.5 r:.5 G5:.5 E5:.5 C6:1 B5:.5 A5:.5 | B5:2 F#5:1 r:1 |
          E5:.5 r:.5 G5:.5 E5:.5 B5:1 r:.5 D6:.5 | E6:1 B5:1 G5:1 r:1 | C6:.5 B5:.5 A5:.5 G5:.5 A5:1 E5:1 | D#5:2 r:2 |
          A5:1.5 C6:.5 E6:2 | D6:.5 B5:.5 G5:1 r:2 | G5:1.5 C6:.5 E6:1 D6:1 | D#6:2 B5:1 r:1 | C6:1 A5:1 E5:1 A5:1 | B5:1 G5:1 E5:2 | F#5:1 A5:1 G5:1 F#5:1 | E5:2 r:2`,
  },
  ship: {
    bpm: 92, beats: 4, swing: 0, name: 'The Sore Loser',
    chords: 'Cm Cm Ab G7 Cm Cm Fm G7 Ab Eb Fm C Db Ab G7 G7',
    comp: { bass: 'doom', arp: ['celesta', 'sparse'], pad: 'choir', drums: 'doom' },
    lead: [['clarinet', -12, 0.8]], lead2: [['fiddle', 0, 0.55], ['celesta', 12, 0.35]], rest: true,
    mel: `G5:2 Eb5:1 C5:1 | D5:1 Eb5:1 G5:2 | Ab5:2 C6:1 Ab5:1 | G5:3 r:1 | G5:1.5 G5:.5 C6:2 | Eb6:1.5 D6:.5 C6:2 | Ab5:1 C6:1 F5:1 Ab5:1 | B5:3 r:1 |
          C6:2 Eb6:2 | Bb5:3 G5:1 | Ab5:1.5 Bb5:.5 C6:1 Ab5:1 | G5:2 E5:2 | F5:2 Ab5:1 Db6:1 | C6:3 Ab5:1 | B5:2 Ab5:1 F5:1 | D5:2 r:2`,
  },
  duel: {
    bpm: 152, beats: 4, swing: 0, name: 'En Garde, Thou Whelk',
    chords: 'Dm Dm C C Bb Bb A A Dm Dm Gm Gm Bb C Dm A7',
    comp: { bass: 'gallop', chords: ['accordion', 'stab'], arp: ['pizz', 'run'], drums: 'gallop' },
    lead: [['fiddle', 0, 0.7], ['brass', -12, 0.3]], lead2: [['brass', -12, 0.55], ['fiddle', 0, 0.5]],
    mel: `D5:.5 D5:.5 F5:.5 D5:.5 A5:1 G5:.5 F5:.5 | E5:.5 F5:.5 D5:1 r:1 A4:1 | C5:.5 C5:.5 E5:.5 C5:.5 G5:1 F5:.5 E5:.5 | D5:.5 E5:.5 C5:1 r:2 |
          Bb4:.5 D5:.5 F5:.5 Bb5:.5 A5:1 G5:1 | F5:.5 E5:.5 D5:.5 F5:.5 Bb5:2 | A5:1 C#6:1 E6:1 C#6:1 | A5:.5 G5:.5 F5:.5 E5:.5 C#5:1 r:1 |
          D6:1.5 A5:.5 F5:1 A5:1 | D6:.5 E6:.5 F6:1 E6:1 D6:1 | Bb5:1.5 G5:.5 D5:1 G5:1 | Bb5:.5 C6:.5 D6:1 C6:1 Bb5:1 |
          F5:1 Bb5:1 D6:1 Bb5:1 | G5:1 C6:1 E6:1 C6:1 | F6:1 E6:.5 D6:.5 A5:1 F5:1 | E5:1 C#5:1 A4:1 r:1`,
  },
  dawn: {
    bpm: 116, beats: 4, swing: 0.08, name: 'Captain Fairweather',
    chords: 'C G Am F C G F G Am Em F C Dm G C C',
    comp: { bass: 'calypso', chords: ['guitar', 'skank'], arp: ['marimba', 'calypso'], drums: 'calypso', pad: 'pad' },
    lead: [['pan', 0, 1], ['brass', -12, 0.35]], lead2: [['whistle', 0, 0.6], ['pan', 0, 0.7]],
    mel: `E5:1 G5:.5 C6:.5 B5:1 G5:1 | D5:.5 G5:.5 B5:1 r:1 G5:1 | A5:1 C6:.5 E6:.5 D6:1 C6:1 | A5:3 r:1 |
          E5:1 G5:.5 C6:.5 E6:1.5 D6:.5 | D6:1 B5:1 G5:2 | A5:.5 C6:.5 F6:1 E6:1 C6:1 | D6:3 r:1 |
          C6:1.5 B5:.5 A5:1 E5:1 | G5:1.5 A5:.5 B5:2 | A5:1 C6:1 F5:1 A5:1 | G5:3 E5:1 | F5:1 A5:1 D6:1 C6:1 | B5:1 G5:1 A5:1 B5:1 | C6:4 | r:4`,
  },
};

const DRUMS = {
  calypso: { kick: 'x..x..x.x..x..x.', shaker: 'x.xxx.xxx.xxx.xx', conga: '......x.x.....x.', bongo: '...x.......x.x..', clave: 'x..x..x...x.x...' },
  light: { kick: 'x.......x.......', shaker: 'x.x.x.x.x.x.x.x.', conga: '......x.......xx', bongo: '...x............', clave: 'x.....x.....x...' },
  waltz: { kick: 'x...........', tamb: '....x...x...', block: '....x.......' },
  sneak: { block: '....x.......x...', shaker: '..x...x...x...x.', tumba: 'x.........x.....' },
  air: { shaker: '....x.......x.x.' },
  jungle: { tumba: 'x.....x...x.....', conga: '...x....x.....x.', bongo: 'x..x..x.x..x.x.x', shaker: 'xxxxxxxxxxxxxxxx', block: '....x.......x..x' },
  doom: { kick: 'x.......x.x.....', brush: '....x.......x...' },
  gallop: { kick: 'x...x...x...x...', snare: '....x.......x.xx', hat: 'x.x.x.x.x.x.x.x.', tamb: '..x...x...x...x.' },
};
const DRUM_GAIN = { kick: 0.5, shaker: 0.1, conga: 0.3, bongo: 0.2, clave: 0.1, tamb: 0.13, block: 0.14, tumba: 0.4, brush: 0.2, snare: 0.24, hat: 0.1 };

// Expand a song into timed note events, in beats.
export function arrange(id) {
  const S = SONGS[id], bars = S.chords.split(' '), B = S.beats, len = bars.length * B;
  const mel = melody(S.mel);
  if (Math.abs(mel.len - len) > 1e-6) throw new Error(`${id}: melody is ${mel.len} beats, chart is ${len}`);
  const comp = [], add = (i, t, d, m, v, pan = 0) => comp.push({ i, t, d, m, v, pan });
  const C = S.comp;
  bars.forEach((name, bi) => {
    const parts = name.split(','), t0 = bi * B;
    parts.forEach((cn, pi) => {
      const { root, iv } = chord(cn), span = B / parts.length, t = t0 + pi * span;
      const bs = above(root, 36), tri = iv.map(x => above((root + x) % 12, 55)).sort((a, b) => a - b);
      const at = (list, fn) => list.forEach(([o, ...rest]) => o < span && fn(t + o, ...rest));
      const fifth = bs + 7 > 50 ? bs - 5 : bs + 7;
      ({
        calypso: () => at([[0, bs, 1.2], [1.5, fifth, 0.4], [2, bs + 12 > 52 ? fifth : bs + 7, 0.9], [3, fifth, 0.5], [3.5, bs, 0.4]], (tt, m, d) => add('bass', tt, d, m, 0.62)),
        waltz: () => add('bass', t, 1, bi % 2 ? fifth : bs, 0.7),
        sneak: () => at([[0, bs], [1.5, fifth], [2.5, bs + 12], [3, fifth]], (tt, m) => add('pizz', tt, 0.5, m + 12, 0.75)),
        long: () => { add('bass', t, 2, bs, 0.55); add('bass', t + 2.5, 1, fifth, 0.35); },
        ostinato: () => at([[0, 0], [0.75, 0], [1.5, 7], [2.5, 12], [3, 10], [3.5, 7]], (tt, k) => add('bass', tt, 0.5, bs + (k === 10 && !iv.includes(3) ? 7 : k), 0.55)),
        doom: () => at([[0, bs, 1.5], [1.5, bs, 0.5], [2, fifth, 1.5], [3.5, bs + 1, 0.4]], (tt, m, d) => add('bass', tt, d, m, 0.7)),
        gallop: () => { for (let k = 0; k < span * 2; k++) add('bass', t + k / 2, 0.4, k % 4 === 3 ? fifth : k % 2 ? bs + 12 : bs, 0.55); },
      })[C.bass]();
      if (C.pad) for (const m of tri.slice(0, 3)) add(C.pad, t, span, m, C.pad === 'choir' ? 0.16 : 0.1, (m % 3 - 1) * 0.5);
      if (C.chords) {
        const [inst, pat] = C.chords;
        const hits = { skank: [[0.5, 0.3], [1.5, 0.3], [2.5, 0.3], [3.5, 0.3]], waltz: [[1, 0.5], [2, 0.5]], sneak: [[1, 0.3], [2.5, 0.3]], stab: [[0, 0.4], [0.75, 0.3], [1.5, 0.4], [2.5, 0.3], [3, 0.4]] }[pat];
        at(hits, (tt, d) => tri.forEach((m, k) => add(inst, tt + k * 0.015, d, m, inst === 'accordion' ? 0.13 : 0.2, -0.35)));
      }
      if (C.arp) {
        const [inst, pat] = C.arp, up = [...tri, ...tri.map(m => m + 12)];
        const seqs = {
          calypso: [[0, 0], [0.75, 2], [1.5, 1], [2, 3], [2.75, 2], [3.5, 4]],
          sparse: [[0, 0], [1.5, 2], [2.5, 4], [3.5, 2]],
          flow: [0, 1, 2, 3, 4, 3, 2, 1].map((n, k) => [k / 2, n]),
          jungle: [0, 2, 1, 3, 0, 2, 4, 2, 0, 3, 1, 4].map((n, k) => [[0, 0.5, 0.75, 1, 1.5, 1.75, 2, 2.5, 2.75, 3, 3.5, 3.75][k], n]),
          run: Array.from({ length: 16 }, (_, k) => [k / 4, [0, 1, 2, 3, 4, 3, 2, 1][k % 8]]),
        }[pat];
        at(seqs, (tt, n) => add(inst, tt, 0.5, up[n % up.length] + (inst === 'celesta' ? 12 : 0), pat === 'run' ? 0.2 : 0.26, 0.35));
      }
      if (C.drums === 'doom' && bi % 2 === 0) add('timp', t, 1, above(root, 40), 0.4);
    });
    const dr = DRUMS[C.drums] || {};
    for (const [inst, pat] of Object.entries(dr)) [...pat].forEach((ch, k) => { if (ch === 'x') add(inst, t0 + k / 4, 0.25, 0, DRUM_GAIN[inst] * (k % 4 ? 0.75 : 1), inst === 'shaker' || inst === 'hat' ? 0.4 : inst === 'bongo' ? -0.4 : 0); });
    if (C.drums === 'gallop' && bi % 8 === 0) add('cymbal', t0, 1, 0, 0.16);
  });
  const lead = layers => layers.flatMap(([i, tr, v], k) => mel.notes.map(n => ({ i, t: n.t, d: n.d, m: n.m + tr, v: v * 0.5, pan: k ? 0.2 : -0.05 })));
  // Passes: theme, variation, and for scene music a breather with accompaniment only.
  const passes = [lead(S.lead), lead(S.lead2)];
  if (S.rest) passes.push(lead([[S.comp.arp ? 'kalimba' : 'pizz', 0, 0.35]]).filter((_, k) => k % 2 === 0));
  const order = ev => ev.sort((a, b) => a.t - b.t);
  return { id, bpm: S.bpm, swing: S.swing, len, beats: B, passes: passes.map(p => order([...comp, ...p])) };
}
