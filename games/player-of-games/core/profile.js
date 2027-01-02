// Moves the campaign profile and the career in and out of the flat checkpoint.
import { PERKS, ARMIES, DECKS, UNLOCKS, LAURELS, newProfile, rankOf } from './meta.js';
import { GAME_IDS } from './games/index.js';
import { toMask, fromMask, hasWide, setWide, bit, setBit } from './save.js';

export const DONE = ['done', 'done2'], LORE = ['lore', 'lore2', 'lore3'];
const idx = (l, id) => Math.max(0, l.findIndex(x => x.id === id));

export const readProfile = d => newProfile({ focus: d.focus, standing: d.standing, insight: d.insight, perks: fromMask(d.perks, PERKS), doc: Math.min(4, d.kit % 10), army: (ARMIES[Math.floor(d.kit / 10) % 10] || ARMIES[0]).id, deck: (DECKS[Math.floor(d.kit / 100)] || DECKS[0]).id });
export function writeProfile(d, p) { Object.assign(d, { focus: p.focus, standing: p.standing, insight: p.insight, perks: toMask(p.perks, PERKS), kit: p.doc + idx(ARMIES, p.army) * 10 + idx(DECKS, p.deck) * 100 }); return d; }
export const readCareer = d => ({ rating: d.rating || 1000, renown: d.renown, unlocks: fromMask(d.unlocks, UNLOCKS), laurels: fromMask(d.laurels, LAURELS), cycles: d.cycles, crowns: d.crowns, deepest: d.deepest });
export function writeCareer(d, c) { Object.assign(d, { rating: c.rating, renown: c.renown, unlocks: toMask(c.unlocks, UNLOCKS), laurels: toMask(c.laurels, LAURELS), cycles: c.cycles, crowns: c.crowns, deepest: c.deepest }); return d; }

export const isDone = (d, i) => hasWide(d, DONE, i);
export const markDone = (d, i) => setWide(d, DONE, i);
export const countDone = d => { let n = 0; for (let i = 0; i < 62; i++) if (isDone(d, i)) n++; return n; };
export const knows = (d, i) => hasWide(d, LORE, i);
export const learnLore = (d, i) => { if (i < 0 || knows(d, i)) return false; setWide(d, LORE, i); return true; };
export const wonLesser = (d, id) => bit(d.lesser, GAME_IDS.indexOf(id));
export const markLesser = (d, id) => { d.lesser = setBit(d.lesser, GAME_IDS.indexOf(id)); return GAME_IDS.every(g => wonLesser(d, g)); };

/** Points for the casual ladder: the board score, scaled by difficulty, plus a bonus for winning. */
export const ladderScore = (r, level = 1) => Math.max(0, Math.min(99999, Math.round(((r.scores[r.me ?? 0] || 0) * 10 + (r.won ? 500 : 0) + (r.kills?.[r.me ?? 0] || 0) * 20) * [0.6, 1, 1.5][level])));

export const describe = d => `${rankOf(d.rating).name} ${d.rating} · ${countDone(d)} chapters · ${d.wins} wins${d.crowns ? ` · ${d.crowns} crowns` : ''}`;
