// The campaign: four parts, thirty chapters.
import { parse, walk, castOf } from '../../core/script.js';
import part1 from './part1.js';
import part2 from './part2.js';
import { PART3, PART4 } from './part3.js';
export { PEOPLE } from './people.js';
export { CODEX, lore } from './codex.js';

export const PARTS = [
  { n: 'One', title: 'Culture Plate', list: part1 },
  { n: 'Two', title: 'Imperium', list: part2 },
  { n: 'Three', title: 'Machina Ex Machina', list: PART3 },
  { n: 'Four', title: 'The Passed Pawn', list: PART4 },
];
export const CHAPTERS = [];
PARTS.forEach((p, pi) => {
  p.first = CHAPTERS.length;
  for (const c of p.list) {
    const beats = parse(c.src), all = [...walk(beats)];
    CHAPTERS.push({ ...c, i: CHAPTERS.length, part: pi, beats, plays: all.filter(b => b.k === 'play'), lore: all.filter(b => b.k === 'lore').flatMap(b => b.args),
      looks: [...new Set(all.filter(b => b.k === 'cast' || b.k === 'enter').flatMap(b => castOf(b.args)).map(x => x.look || x.id))] });
  }
});
/** Story flags in a fixed order, so they keep their bits in the save. */
export const FLAGS = ['eager', 'cheat', 'honest', 'hidden', 'toast', 'press', 'mercy', 'cold', 'fake', 'militant', 'mine'];
export const chapterIndex = id => CHAPTERS.findIndex(c => c.id === id);
/** The rung of the ladder reached by chapter i, or -1 before the tournament. */
export function stageBefore(i) {
  let s = -1;
  for (const c of CHAPTERS.slice(0, i)) for (const b of c.beats) if (b.k === 'stage') s = +b.args[0];
  return s;
}
