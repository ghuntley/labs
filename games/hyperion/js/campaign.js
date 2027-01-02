// The order of scenes and the saved record of a pilgrimage.
import { CHAPTERS, FRONT } from './story.js';

export { CHAPTERS, FRONT };
export const SCENES = CHAPTERS.flatMap((c, ci) => c.scenes.map((s, si) => Object.assign(s, { ci, si, ch: c })));
SCENES.forEach((s, i) => { s.i = i; });
export const sceneById = id => SCENES.find(s => s.id === id);
export const MODE_NAMES = { explore: 'Explore', investigate: 'Investigate', talk: 'Converse', combat: 'Battle', brawl: 'Brawl', duel: 'Duel', survive: 'Hold the line', trek: 'Journey', stealth: 'Shadow', flight: 'Voyage', rhythm: 'Perform' };

// Mirrors the auto/1 slot in services/realtime/hyperion.mjs.
export const LIMITS = { at: 255, best: 20_000, total: 10_000_000, lore: 100_000_000, deeds: 100_000_000 };
const int = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
export const blank = () => ({ at: 0, best: 0, total: 0, lore: 0, deeds: 0, done: [0, 0, 0, 0] });
export const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 6 &&
  Object.entries(LIMITS).every(([k, max]) => Object.hasOwn(d, k) && int(d[k], max)) &&
  Array.isArray(d.done) && d.done.length === 4 && d.done.every(v => int(v, 2 ** 30 - 1));

export const isDone = (d, i) => i < 120 && !!(d.done[Math.floor(i / 30)] & (1 << (i % 30)));
export const countDone = d => SCENES.reduce((n, s) => n + (isDone(d, s.i) ? 1 : 0), 0);
export const chapterDone = (d, c) => c.scenes.filter(s => isDone(d, s.i)).length;
export const resumeAt = d => Math.min(d.at, SCENES.length - 1);

export function record(d, i, score, stats = {}) {
  const done = d.done.slice();
  if (i < 120) done[Math.floor(i / 30)] |= 1 << (i % 30);
  const cap = (k, v) => Math.min(LIMITS[k], Math.max(0, Math.floor(v)));
  return {
    at: Math.min(i + 1, SCENES.length - 1), best: cap('best', Math.max(d.best, score)), total: cap('total', d.total + score),
    lore: cap('lore', d.lore + (stats.lore || 0)), deeds: cap('deeds', d.deeds + (stats.kills || 0) + (stats.rings || 0) + (stats.perfect || 0) + (stats.quiz || 0)), done,
  };
}
export const describe = d => `${countDone(d)}/${SCENES.length} scenes · ${SCENES[resumeAt(d)].ch.title} · best ${d.best.toLocaleString('en-US')}`;

// Journal entries for a scene, including front matter on the first.
export const entries = s => [...(s.i === 0 ? FRONT : []), ...s.beats.filter(b => b.p)];
