// The order of scenes and the saved record of a journey.
import { CHAPTERS, NAMES } from '../story/index.js';

export { CHAPTERS, NAMES };
export const SCENES = CHAPTERS.flatMap((c, ci) => c.scenes.map((title, si) => ({ title, ci, si, ch: c, key: `${c.n}-${si + 1}` })));
SCENES.forEach((s, i) => { s.i = i; });
export const sceneById = id => SCENES.find(s => s.key === id) || (/^\d+$/.test(id || '') ? SCENES.find(s => s.ch.n === +id) : null);
export const chapterScenes = ci => SCENES.filter(s => s.ci === ci);
export const nameOf = w => NAMES[w] ?? '';

const loaded = new Map();
export function loadChapter(n) {
  if (!loaded.has(n)) loaded.set(n, import(`../story/c${n}.js`).then(m => m.default).catch(e => { loaded.delete(n); throw e; }));
  return loaded.get(n);
}
export async function loadScene(i) {
  const s = SCENES[i], ch = await loadChapter(s.ch.n), nx = SCENES[i + 1];
  let next = ch.scenes[s.si + 1];
  if (!next && nx) next = (await loadChapter(nx.ch.n)).scenes[0];
  return { scene: ch.scenes[s.si], next: next?.set };
}

// Mirrors the auto/1 slot in services/realtime/jumper.mjs. `at` and `step` mark where to carry on.
export const LIMITS = { at: 255, step: 255, best: 50_000, total: 10_000_000, jumps: 10_000_000, relay: 50_000, saved: 1_000_000 };
const WORDS = 6;
const int = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
export const blank = () => ({ at: 0, step: 0, best: 0, total: 0, jumps: 0, relay: 0, saved: 0, done: Array(WORDS).fill(0) });
export const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === Object.keys(LIMITS).length + 1 &&
  Object.entries(LIMITS).every(([k, max]) => Object.hasOwn(d, k) && int(d[k], max)) &&
  Array.isArray(d.done) && d.done.length === WORDS && d.done.every(v => int(v, 2 ** 30 - 1));

export const isDone = (d, i) => !!(d.done[Math.floor(i / 30)] & (1 << (i % 30)));
export const countDone = d => SCENES.reduce((n, s) => n + (isDone(d, s.i) ? 1 : 0), 0);
export const chapterDone = (d, ci) => chapterScenes(ci).filter(s => isDone(d, s.i)).length;
export const resumeAt = d => Math.min(d.at, SCENES.length - 1);
const cap = (k, v) => Math.min(LIMITS[k], Math.max(0, Math.floor(v) || 0));

export function record(d, i, score, stats = {}) {
  const done = d.done.slice(); done[Math.floor(i / 30)] |= 1 << (i % 30);
  const last = i + 1 >= SCENES.length;
  return { ...d, at: last ? i : i + 1, step: 0, best: cap('best', Math.max(d.best, score)), total: cap('total', d.total + score), jumps: cap('jumps', d.jumps + (stats.jumps || 0)), done };
}
export const recordRelay = (d, score, saved) => ({ ...d, relay: cap('relay', Math.max(d.relay, score)), saved: cap('saved', d.saved + saved) });
export const bookmark = (d, i, step = 0) => ({ ...d, at: cap('at', i), step: cap('step', step) });
export const started = d => countDone(d) > 0 || d.at > 0 || d.step > 0;
export const describe = d => { const s = SCENES[resumeAt(d)]; return `${countDone(d)}/${SCENES.length} scenes · Chapter ${s.ch.n}: ${s.title}`; };

export function* stepsOf(body) { for (const s of body) { yield s; if (s.opts) for (const o of s.opts) yield* stepsOf(o.body); } }
export function linesOf(scene) { const out = []; for (const s of stepsOf(scene.steps)) { if (s.t) out.push(s); else if (s.cues) out.push(...s.cues); } return out; }
