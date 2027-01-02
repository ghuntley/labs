// The saved record: where to resume the story, what has been finished and found, and skirmish totals.
// Shared with services/realtime/integral-trees.mjs, so it imports nothing.
export const CHAPTER_COUNT = 23;
export const LIMITS = { ch: 31, beat: 15, score: 99_999, done: 2 ** 30 - 1, total: 100_000_000, best: 99_999, wars: 1_000_000, wins: 1_000_000, kills: 100_000_000, caps: 10_000_000 };
export const BOARDS = { story: 'chapter-v1', war: 'standard-v1' };
const int = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;

// lore[i] holds one bit per record found in chapter i.
export const blank = () => ({ ch: 0, beat: 0, score: 0, done: 0, total: 0, best: 0, wars: 0, wins: 0, kills: 0, caps: 0, lore: new Array(CHAPTER_COUNT).fill(0) });
export const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === Object.keys(LIMITS).length + 1 &&
  Object.entries(LIMITS).every(([k, max]) => Object.hasOwn(d, k) && int(d[k], max)) &&
  Array.isArray(d.lore) && d.lore.length === CHAPTER_COUNT && d.lore.every(v => int(v, 255));

const cap = (k, v) => Math.min(LIMITS[k], Math.max(0, Math.floor(v) || 0));
export const isDone = (d, ch) => !!(d.done & (1 << ch));
export const countDone = d => { let n = 0; for (let i = 0; i < CHAPTER_COUNT; i++) if (isDone(d, i)) n++; return n; };
export const started = d => d.done > 0 || d.ch > 0 || d.beat > 0;

export function bookmark(d, ch, beat, score = 0, lore = d.lore[ch] || 0) {
  const l = d.lore.slice(); l[ch] = (l[ch] | lore) & 255;
  return { ...d, ch: cap('ch', ch), beat: cap('beat', beat), score: cap('score', score), lore: l };
}
export function finishChapter(d, ch, score, lore = 0) {
  const next = bookmark(bookmark(d, ch, 0, 0, lore), ch + 1 < CHAPTER_COUNT ? ch + 1 : ch, 0, 0);
  return { ...next, done: d.done | (1 << ch), total: cap('total', d.total + score), best: cap('best', Math.max(d.best, score)) };
}
export function finishWar(d, { won, kills = 0, caps = 0 }) {
  return { ...d, wars: cap('wars', d.wars + 1), wins: cap('wins', d.wins + (won ? 1 : 0)), kills: cap('kills', d.kills + kills), caps: cap('caps', d.caps + caps) };
}
