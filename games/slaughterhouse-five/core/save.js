// Reading and updating the saved record.
import { MOMENTS, CHAPTERS } from './book.js';
import { blank, validSave, LIMITS } from './net.js';
export { blank, validSave };

const bit = (a, i) => !!(a[Math.floor(i / 30)] & (1 << (i % 30)));
const setBit = (a, i) => { a[Math.floor(i / 30)] |= 1 << (i % 30); };
const cap = (k, v) => Math.min(LIMITS[k], Math.max(0, Math.floor(v) || 0));
const copy = d => ({ ...d, done: d.done.slice(), seen: d.seen.slice() });

export const isDone = (d, i) => bit(d.done, i);
export const isSeen = (d, i, k) => k < 4 && bit(d.seen, i * 4 + k);
export const countDone = d => MOMENTS.reduce((n, m) => n + (isDone(d, m.i) ? 1 : 0), 0);
export const countSeen = (d, list = MOMENTS) => list.reduce((n, m) => n + m.details.reduce((a, _, k) => a + (isSeen(d, m.i, k) ? 1 : 0), 0), 0);
export const totalDetails = (list = MOMENTS) => list.reduce((n, m) => n + m.details.length, 0);
export const chapterDone = (d, c) => c.moments.filter(m => isDone(d, m.i)).length;
export const resumeAt = d => Math.min(d.at, MOMENTS.length - 1);

export function record(d, i, { score = 0, seen = [], perfect = 0, chapter = 0 } = {}) {
  const o = copy(d); setBit(o.done, i);
  for (const k of seen) if (k < 4) setBit(o.seen, i * 4 + k);
  Object.assign(o, { at: Math.min(i + 1, MOMENTS.length - 1), step: 0, picks: 0, pts: 0 }); o.total = cap('total', d.total + score); o.perfect = cap('perfect', d.perfect + perfect); o.best = cap('best', Math.max(d.best, chapter));
  return o;
}
/** Keep the player's place inside a moment, and any details noticed so far. */
export function bookmark(d, i, { step = 0, picks = 0, pts = 0 } = {}, seen = []) {
  const o = copy(d); for (const k of seen) if (k < 4) setBit(o.seen, i * 4 + k);
  return Object.assign(o, { at: i, step: cap('step', step), picks: cap('picks', picks), pts: cap('pts', pts) });
}
export const started = d => d.step > 0 || d.at > 0 || countDone(d) > 0;
export const placeIn = (d, i) => (d.at === i && d.step > 0 ? { step: d.step, picks: d.picks, pts: d.pts } : null);
export const recordCoop = (d, score) => ({ ...copy(d), coop: cap('coop', Math.max(d.coop, score)) });
export const describe = d => `${countDone(d)}/${MOMENTS.length} moments · ${countSeen(d)}/${totalDetails()} details · Chapter ${CHAPTERS[MOMENTS[resumeAt(d)].ch - 1].n}`;
