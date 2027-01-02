// The order of scenes and the saved record of a journey.
import { CHAPTERS, NAMES } from '../story/index.js';
export { CHAPTERS, NAMES };

export const SCENES = CHAPTERS.flatMap((c, ci) => c.scenes.map((title, si) => ({ title, ci, si, ch: c, key: `${c.n}-${si + 1}` })));
SCENES.forEach((s, i) => { s.i = i; });
export const sceneById = id => SCENES.find(s => s.key === id) || (/^\d+$/.test(id || '') ? SCENES.find(s => s.ch.n === +id) : undefined);
export const chapterScenes = ci => SCENES.filter(s => s.ci === ci);
export const sceneIndex = (n, si) => SCENES.find(s => s.ch.n === n && s.si === si)?.i ?? 0;
export const nameOf = w => NAMES[w] ?? '';

const loaded = new Map();
export function loadChapter(n) {
  if (!loaded.has(n)) loaded.set(n, import(`../story/c${n}.js`).then(m => m.default).catch(e => { loaded.delete(n); throw e; }));
  return loaded.get(n);
}
export function* stepsOf(body) { for (const s of body) { yield s; if (s.opts) for (const o of s.opts) yield* stepsOf(o.body); } }
export function linesOf(scene) {
  const out = [];
  for (const s of stepsOf(scene.steps)) {
    if (s.v) out.push(s);
    else if (s.cues) { out.push(...s.cues); for (const it of s.items) for (const l of it.say) if (l.v) out.push(l); }
  }
  return out;
}

// Mirrors the auto/1 slot in services/realtime/gravitys-rainbow.mjs.
// at and step: where to carry on. done: one bit per finished scene.
export const LIMITS = { at: 63, step: 255, best: 50_000, total: 10_000_000, links: 1_000_000, coop: 50_000, wired: 1_000_000, done: 2 ** 30 - 1 };
const int = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
export const blank = () => Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0]));
export const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === Object.keys(LIMITS).length &&
  Object.entries(LIMITS).every(([k, max]) => Object.hasOwn(d, k) && int(d[k], max));
const cap = (k, v) => Math.min(LIMITS[k], Math.max(0, Math.floor(v) || 0));

export const isDone = (d, i) => !!(d.done & (1 << i));
export const countDone = d => SCENES.reduce((n, s) => n + (isDone(d, s.i) ? 1 : 0), 0);
export const chapterDone = (d, ci) => chapterScenes(ci).filter(s => isDone(d, s.i)).length;
export const resumeAt = d => Math.min(d.at, SCENES.length - 1);
export const bookmark = (d, i, step = 0) => ({ ...d, at: cap('at', i), step: cap('step', step) });
export const clearScene = (d, i) => ({ ...d, done: d.done | (1 << i), at: Math.min(i + 1, SCENES.length - 1), step: 0 });
export const record = (d, score, links = 0) => ({ ...d, best: cap('best', Math.max(d.best, score)), total: cap('total', d.total + score), links: cap('links', d.links + links) });
export const recordCoop = (d, score, wired) => ({ ...d, coop: cap('coop', Math.max(d.coop, score)), wired: cap('wired', d.wired + wired) });
export const started = d => d.done > 0 || d.at > 0 || d.step > 0;
export const describe = d => `${countDone(d)}/${SCENES.length} scenes · Chapter ${SCENES[resumeAt(d)].ch.n}: ${SCENES[resumeAt(d)].ch.title}`;
