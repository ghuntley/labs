// The saved record. Mirrors the auto/1 slot in services/realtime/big-lebowski.mjs.
import { CHAPTERS } from './chapters.js';

export const LIMITS = { ch: 63, sc: 63, mark: 255, best: 20000, total: 10000000, found: 100000, league: 300 };
const int = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
const cap = (k, v) => Math.min(LIMITS[k], Math.max(0, Math.floor(v) || 0));
export const blank = () => ({ ch: 0, sc: 0, mark: 0, best: 0, total: 0, found: 0, league: 0, done: 0 });
export const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 8 &&
  Object.entries(LIMITS).every(([k, max]) => Object.hasOwn(d, k) && int(d[k], max)) && int(d.done, 2 ** 30 - 1);

export const isDone = (d, i) => !!(d.done & (1 << i));
export const countDone = d => CHAPTERS.reduce((n, c, i) => n + (isDone(d, i) ? 1 : 0), 0);
export const where = d => ({ ch: Math.min(d.ch, CHAPTERS.length - 1), sc: d.sc, until: d.mark - 1 });
// `until` is the checkpoint index, -1 for the top of the scene.
export const mark = (d, ch, sc, until = -1) => ({ ...d, ch: cap('ch', ch), sc: cap('sc', sc), mark: cap('mark', until + 1) });
export const record = (d, i, score, found = 0) => ({ ...d, ch: Math.min(i + 1, CHAPTERS.length - 1), sc: 0, mark: 0, best: cap('best', Math.max(d.best, score)), total: cap('total', d.total + score), found: cap('found', d.found + found), done: d.done | (1 << i) });
export const recordLeague = (d, score) => ({ ...d, league: cap('league', Math.max(d.league, score)) });
export const describe = d => `${countDone(d)}/${CHAPTERS.length} chapters · ${CHAPTERS[where(d).ch].title}`;
