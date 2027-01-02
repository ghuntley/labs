import src from './story.js';
import { parseScript } from './script.js';
const all = parseScript(src);
export const CHAPTERS = all.filter(c => c.n > 0);
export const MOMENTS = CHAPTERS.flatMap(c => c.moments);
MOMENTS.forEach((m, i) => { m.i = i; });
/** Barks for multiplayer and first-time hints. */
export const BARKS = Object.fromEntries(['welcome', 'page', 'read', 'hurry', 'turned', 'great', 'joined', 'light', 'window', 'sight', 'unstuck', 'where', 'fine', 'awe', 'goes'].map((k, i) => [k, all.find(c => c.n === 0).moments[0].steps[i]]));
export const chapterOf = m => CHAPTERS.find(c => c.n === m.ch);
export const byId = id => MOMENTS.find(m => m.id === id);
/** A sortable year for the timeline, or null for dreams and metaphors. */
export const yearOf = m => { const y = /\b(1[89]\d\d)/.exec(m.year); return y ? +y[1] : null; };
