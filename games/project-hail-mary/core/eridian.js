// The Eridian language as the game plays it. Six tones; every root word is one chord.
// Later words are compounds: two root chords sung back to back.

/** MIDI pitches of the six tones: an open, slightly alien hexatonic set. */
export const TONES = [57, 60, 62, 64, 67, 71]; // A3 C4 D4 E4 G4 B4
export const TONE_NAMES = ['I', 'V', 'λ', '+', '∀', 'ℓ'];

// [id, gloss, tones, icon, group]
const ROOTS = [
  ['me', 'me', [0, 2]], ['you', 'you', [3, 5]], ['yes', 'yes', [2, 4]], ['no', 'no', [0, 1]],
  ['good', 'good', [1, 3]], ['bad', 'bad', [4, 5]], ['ask', 'question', [2, 5]],
  ['one', 'one', [0, 3]], ['two', 'two', [1, 4]], ['three', 'three', [0, 4]],
  ['star', 'star', [3, 4]], ['eat', 'eat', [0, 5]], ['see', 'observe', [1, 5]], ['make', 'make', [1, 2]], ['go', 'go', [2, 3]],
  ['sleep', 'sleep', [0, 1, 2]], ['big', 'big', [0, 2, 4]], ['small', 'small', [3, 4, 5]], ['life', 'life', [1, 3, 5]],
  ['same', 'same', [0, 3, 5]], ['time', 'time', [1, 2, 3]], ['world', 'world', [0, 2, 3]], ['home', 'home', [2, 3, 5]],
  ['heat', 'heat', [0, 4, 5]], ['air', 'air', [2, 4, 5]], ['stop', 'stop', [0, 1, 5]], ['think', 'think', [1, 3, 4]],
  ['give', 'give', [1, 2, 4]], ['up', 'up', [2, 3, 4]], ['down', 'down', [0, 1, 3]], ['left', 'left', [0, 3, 4]],
  ['right', 'right', [1, 4, 5]], ['open', 'open', [1, 2, 5]], ['many', 'many', [0, 1, 4]], ['feel', 'feel', [0, 2, 5]],
];
// [id, gloss, roots]
const COMPOUNDS = [
  ['astrophage', 'Astrophage', ['star', 'eat']],
  ['where', 'where', ['ask', 'go']],
  ['sol', 'Sol', ['you', 'star']],
  ['eridani', 'Eridani', ['me', 'star']],
  ['fix', 'fix', ['make', 'good']],
  ['crew', 'crew', ['many', 'same']],
  ['die', 'die', ['life', 'stop']],
  ['cell', 'cell', ['small', 'life']],
  ['why', 'why', ['ask', 'think']],
  ['light', 'light', ['star', 'go']],
  ['radiation', 'radiation', ['small', 'bad', 'go']],
  ['amaze', 'amaze', ['big', 'think']],
  ['ship', 'ship', ['go', 'home']],
  ['fuel', 'fuel', ['ship', 'eat']],
  ['science', 'science', ['think', 'make']],
  ['predator', 'predator', ['eat', 'life']],
  ['friend', 'friend', ['you', 'me', 'good']],
  ['danger', 'danger', ['bad', 'go']],
  ['happy', 'happy', ['feel', 'good']],
  ['sad', 'sad', ['feel', 'bad']],
  ['fear', 'fear', ['feel', 'danger']],
  ['save', 'save', ['give', 'life']],
  ['brave', 'brave', ['fear', 'go']],
  ['gravity', 'gravity', ['world', 'down']],
  ['hurry', 'hurry', ['time', 'small']],
  ['wait', 'wait', ['time', 'stop']],
  ['push', 'push', ['give', 'go']],
  ['turn', 'turn', ['go', 'same']],
  ['cold', 'cold', ['no', 'heat']],
  ['name', 'name', ['same', 'me']],
  ['understand', 'understand', ['think', 'yes']],
  ['water', 'water', ['life', 'air']],
  ['thanks', 'thank', ['good', 'give']],
];

export const WORDS = {};
export const WORD_IDS = [];
for (const [id, gloss, tones] of ROOTS) { WORDS[id] = { id, gloss, chords: [tones], i: WORD_IDS.length }; WORD_IDS.push(id); }
for (const [id, gloss, parts] of COMPOUNDS) {
  WORDS[id] = { id, gloss, parts, chords: parts.flatMap(p => WORDS[p].chords), i: WORD_IDS.length }; WORD_IDS.push(id);
}
export const ROOT_IDS = ROOTS.map(r => r[0]);
export const chordKey = tones => [...tones].sort((a, b) => a - b).join('');
const BY_CHORD = new Map(ROOTS.map(([id, , t]) => [chordKey(t), id]));
export const rootOf = tones => BY_CHORD.get(chordKey(tones)) || null;
/** The root chords a word is built from, flattened. */
export const rootsOf = id => WORDS[id].parts ? WORDS[id].parts.flatMap(rootsOf) : [id];
export const gloss = ids => ids.map(id => WORDS[id]?.gloss ?? '?').join(' ');

/** Find the word spelled by a run of roots, if any. */
export function spell(roots) {
  const k = roots.join(' ');
  return WORD_IDS.find(id => rootsOf(id).join(' ') === k) || null;
}

/** Base-six Eridian numerals. */
export const DIGITS = ['ℓ', 'I', 'V', 'λ', '+', '∀'];
export const toSix = n => { n = Math.max(0, Math.floor(n)); let s = ''; do { s = DIGITS[n % 6] + s; n = Math.floor(n / 6); } while (n); return s; };
export const fromSix = s => [...s].reduce((a, c) => a * 6 + DIGITS.indexOf(c), 0);
export const ESEC = 2.366;
