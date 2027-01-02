// The order of scenes and the saved record of a journey through the book.
import { CHAPTERS, PARTS, loadChapter } from './story/index.js';

export { CHAPTERS, PARTS };
export const partName = c => { const p = PARTS.find(q => q[1] === c.part); return p ? `Part ${p[1]} · ${p[2]}` : ''; };
export const SCENES = [];
CHAPTERS.forEach((c, ci) => c.scenes.forEach((title, si) => SCENES.push({ i: SCENES.length, ci, si, ch: c, title, id: `${c.n}.${si + 1}`, kind: c.kinds?.[si] || 'talk' })));
export const sceneById = id => SCENES.find(s => s.id === id);
export const MODE_NAMES = { talk: 'Conversation', explore: 'Explore', parley: 'Parley', foot: 'Run', ride: 'Ride', fly: 'Flight', drive: 'Drive', drop: 'Drop', climb: 'Climb', sneak: 'Stealth', duel: 'Duel', fight: 'Battle', drill: 'Drill', rite: 'Trial' };

const cache = new Map();
export function chapter(ci) {
  if (!cache.has(ci)) cache.set(ci, loadChapter(CHAPTERS[ci].f).catch(e => { cache.delete(ci); throw e; }));
  return cache.get(ci);
}
export const NOTES = new Map(CHAPTERS.flatMap(c => c.notes.map(([id, title, x]) => [id, { id, title, x, ch: c.n }])));

// Mirrors the auto/1 slot in services/realtime/red-rising.mjs.
export const LIMITS = { at: 255, best: 20_000, total: 10_000_000, deeds: 100_000_000, cross: 100_000 };
const int = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
export const blank = () => ({ at: 0, best: 0, total: 0, deeds: 0, cross: 0, done: [0, 0, 0, 0] });
export const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 6 &&
  Object.entries(LIMITS).every(([k, max]) => Object.hasOwn(d, k) && int(d[k], max)) &&
  Array.isArray(d.done) && d.done.length === 4 && d.done.every(v => int(v, 2 ** 30 - 1));

export const isDone = (d, i) => i < 120 && !!(d.done[Math.floor(i / 30)] & (1 << (i % 30)));
export const countDone = d => SCENES.reduce((n, s) => n + (isDone(d, s.i) ? 1 : 0), 0);
export const chapterScenes = ci => SCENES.filter(s => s.ci === ci);
export const chapterDone = (d, ci) => chapterScenes(ci).filter(s => isDone(d, s.i)).length;
export const resumeAt = d => Math.min(d.at, SCENES.length - 1);
const cap = (k, v) => Math.min(LIMITS[k], Math.max(0, Math.floor(v)));

export function record(d, i, score, stats = {}) {
  const done = d.done.slice();
  if (i < 120) done[Math.floor(i / 30)] |= 1 << (i % 30);
  return { ...d, at: Math.min(i + 1, SCENES.length - 1), best: cap('best', Math.max(d.best, score)), total: cap('total', d.total + score),
    deeds: cap('deeds', d.deeds + (stats.good || 0) + (stats.perfect || 0) + (stats.gates || 0) + (stats.foes || 0)), done };
}
export const recordCross = (d, score) => ({ ...d, cross: cap('cross', Math.max(d.cross, score)) });
export const describe = d => `${countDone(d)}/${SCENES.length} scenes · ${SCENES[resumeAt(d)].ch.title}`;

export const moveTo = (d, i) => ({ ...d, at: cap('at', Math.min(i, SCENES.length - 1)) });
// A bookmark kept on this device for the scene in progress.
export const validMark = b => !!b && typeof b === 'object' && int(b.i, SCENES.length - 1) && b.id === SCENES[b.i].id && int(b.top, 10000) && Array.isArray(b.log) && b.log.length <= 200 &&
  b.log.every(e => Array.isArray(e) && (e[0] === 'c' || e[0] === 'v') && int(e[1], 50));
