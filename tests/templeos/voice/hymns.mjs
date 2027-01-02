// Dumps the timed notes and lyrics of every hymn that has words, for score.py.
import { HYMNS } from '../../../games/templeos/core/data/hymns.js';
import { sequence } from '../../../games/templeos/core/music.js';
const out = [];
for (const [name, , , tempo, parts] of HYMNS) {
  const s = sequence(parts, tempo);
  if (s.notes.some(n => n.word.trim())) out.push({ name, tempo, len: s.len, notes: s.notes.map(({ t, d, ona, word, god }) => ({ t, d, ona, word, god })) });
}
console.log(JSON.stringify(out));
