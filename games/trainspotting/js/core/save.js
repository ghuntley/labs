// The saved record. Mirrors the auto/1 slot in services/realtime/trainspotting.mjs.
import { CHAPTERS } from '../campaign.js';

export const LIMITS = { ch: 63, sc: 255, done: 2 ** 30 - 1, total: 10_000_000, best: 20000, live: 20000, started: 1 };
export const blank = () => ({ ch: 0, sc: 0, done: 0, total: 0, best: 0, live: 0, started: 0 });
const int = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
export const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === Object.keys(LIMITS).length && Object.entries(LIMITS).every(([k, m]) => Object.hasOwn(d, k) && int(d[k], m));
const cap = (k, v) => Math.min(LIMITS[k], Math.max(0, Math.floor(v) || 0));

export const isDone = (d, i) => !!(d.done & (1 << i));
export const countDone = d => CHAPTERS.reduce((n, c, i) => n + (isDone(d, i) ? 1 : 0), 0);
export const resumeAt = d => ({ ch: Math.min(d.ch, CHAPTERS.length - 1), sc: d.sc });
export const mark = (d, ch, sc) => ({ ...d, ch: cap('ch', ch), sc: cap('sc', sc), started: 1 });
export function record(d, ch, score) {
  const next = Math.min(ch + 1, CHAPTERS.length - 1);
  return { ...d, ch: next, sc: 0, started: 1, done: d.done | (1 << ch), total: cap('total', d.total + score), best: cap('best', Math.max(d.best, score)) };
}
export const recordLive = (d, score) => ({ ...d, live: cap('live', Math.max(d.live, score)) });
export const describe = d => `${countDone(d)}/${CHAPTERS.length} chapters · ${CHAPTERS[resumeAt(d).ch].title}`;
