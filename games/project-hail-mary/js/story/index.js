// The campaign: chapters in order, the people in it, and what each chapter unlocks.
import { ACTS } from './acts.js';
import { parse, walk } from '../../core/script.js';
import { PUZZLES } from '../../core/puzzles/index.js';

export { ACTS };
export const CHAPTERS = [];
ACTS.forEach((a, act) => { for (const c of a.list) { const beats = parse(c.src); CHAPTERS.push({ ...c, act, i: CHAPTERS.length, beats, plays: [...walk(beats)].filter(b => b.k === 'play') }); } });
export const chapterIndex = id => CHAPTERS.findIndex(c => c.id === id);
export const chapterOf = id => CHAPTERS.find(c => c.plays.some(p => p.id === id));

/** Choices remembered across the story, in bit order. */
export const FLAGS = ['eager', 'honest', 'coma', 'kind', 'brave', 'stay'];
export const FLAG_NOTES = {
  eager: ['You said yes to Stratt on the spot.', 'You turned Stratt down, and went anyway.'],
  honest: ['You told your class the plain truth about the sun.', 'You softened the news for your class.'],
  coma: ['You backed the coma plan.', 'You warned Stratt against the coma plan.'],
  kind: ['You told Rocky he was no longer alone.', 'You promised Rocky you would be one good scientist between you.'],
  brave: ['You turned the ship around without hesitating.', 'You reached for home first, and could not take it.'],
  stay: ['You chose to stay on Erid.', 'You left the door home open, for someday.'],
};

/** Lore and words met before chapter i, so that jumping ahead still fills the notebook. */
export function metBefore(i) {
  const lore = [], words = [], plays = [];
  for (const c of CHAPTERS.slice(0, i)) for (const b of walk(c.beats)) {
    if (b.k === 'lore') lore.push(...b.args);
    else if (b.k === 'word') words.push(...b.args);
    else if (b.k === 'play') { plays.push(b.id); for (const d of PUZZLES[b.id]?.stages || []) if (d.k === 'talk') for (const r of d.rounds) if (r.learn || r.k === 'echo' || r.k === 'make') words.push(...[].concat(r.learn || r.w).flatMap(w => w.split(' '))); }
  }
  return { lore, words, plays };
}

const p = (name, col) => ({ name, col });
export const PEOPLE = {
  narr: p('Grace', '#c8d4e4'), grace: p('Grace', '#7cc0ff'), rocky: p('Rocky', '#ffb060'), stratt: p('Stratt', '#e8e0d0'), comp: p('Computer', '#9ad0c8'),
  marissa: p('Marissa', '#f0a0a0'), elias: p('Sandra Elias', '#c0b0f0'), browne: p('Dr. Browne', '#b0c0d0'), larry: p('Larry', '#a0e080'), abby: p('Abby', '#f0a0d0'), jeff: p('Jeff', '#e0d080'),
  steve: p('Steve', '#b0c890'), voigt: p('Minister Voigt', '#c0b8a8'), xi: p('Dr. Xi', '#f0c0a0'), dimitri: p('Dimitri', '#ff9070'), lokken: p('Dr. Lokken', '#a0d8f0'),
  canton: p('Mr. Canton', '#c8b0a0'), judge: p('Judge', '#d0c0b0'), easton: p('Easton', '#b8b0a0'), redell: p('Redell', '#ffa040'), leclerc: p('Dr. Leclerc', '#a8c8a0'),
  lamai: p('Dr. Lamai', '#e0b0f0'), yao: p('Commander Yáo', '#f0d080'), ilyukhina: p('Ilyukhina', '#ff90a8'), dubois: p('DuBois', '#c0c8ff'), shapiro: p('Shapiro', '#90e0c0'),
  forrester: p('Forrester', '#a0c0c0'), hatch: p('Steve Hatch', '#d0e080'), kid: p('Student', '#ffc890'), kids: p('The class', '#ffc890'), guard: p('Guard', '#b0b0b0'),
};
