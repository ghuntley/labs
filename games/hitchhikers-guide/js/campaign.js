// The order of scenes and the saved record of a journey.
import { CHAPTERS, SPEAKERS } from '../story/index.js';

export { CHAPTERS, SPEAKERS };
export const SCENES = CHAPTERS.flatMap((c, ci) => c.scenes.map((s, si) => Object.assign(s, { ci, si, ch: c, key: `${c.n}-${s.id}` })));
SCENES.forEach((s, i) => { s.i = i; });
export const sceneById = id => SCENES.find(s => s.key === id || s.id === id);
export const chapterName = c => (c.n ? `Chapter ${c.n}` : 'Prologue');
export const nameOf = w => SPEAKERS[w] ?? '';

const loaded = new Map();
export function loadChapter(n) {
  if (!loaded.has(n)) loaded.set(n, import(`../story/ch${n}.js`).then(m => m.default).catch(e => { loaded.delete(n); throw e; }));
  return loaded.get(n);
}
export async function loadScene(i) {
  const s = SCENES[i], ch = await loadChapter(s.ch.n);
  return Object.assign(ch.scenes[s.si], { i: s.i, ci: s.ci, si: s.si, ch: s.ch, key: s.key });
}

// Mirrors the auto/1 slot in services/realtime/hitchhikers-guide.mjs.
// at, step, spots and line mark the exact place to carry on from.
export const LIMITS = { at: 89, step: 31, spots: 1023, line: 255, best: 20_000, total: 10_000_000, secrets: 1_000_000, stars: 10_000_000 };
const int = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
export const blank = () => ({ at: 0, step: 0, spots: 0, line: 0, best: 0, total: 0, secrets: 0, stars: 0, done: [0, 0, 0] });
export const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === Object.keys(LIMITS).length + 1 &&
  Object.entries(LIMITS).every(([k, max]) => Object.hasOwn(d, k) && int(d[k], max)) &&
  Array.isArray(d.done) && d.done.length === 3 && d.done.every(v => int(v, 2 ** 30 - 1));

export const isDone = (d, i) => i < 90 && !!(d.done[Math.floor(i / 30)] & (1 << (i % 30)));
export const countDone = d => SCENES.reduce((n, s) => n + (isDone(d, s.i) ? 1 : 0), 0);
export const chapterDone = (d, c) => c.scenes.filter(s => isDone(d, s.i)).length;
export const resumeAt = d => Math.min(d.at, SCENES.length - 1);
const cap = (k, v) => Math.min(LIMITS[k], Math.max(0, Math.floor(v)));

export function record(d, i, score, stats = {}) {
  const done = d.done.slice();
  if (i < 90) done[Math.floor(i / 30)] |= 1 << (i % 30);
  return { at: Math.min(i + 1, SCENES.length - 1), step: 0, spots: 0, line: 0, best: cap('best', Math.max(d.best, score)), total: cap('total', d.total + score),
    secrets: cap('secrets', d.secrets + (stats.secrets || 0)), stars: cap('stars', d.stars + (stats.perfect || 0) + (stats.games || 0)), done };
}
export const bookmark = (d, i, m = {}) => ({ ...d, at: cap('at', i), step: cap('step', m.step || 0), spots: cap('spots', m.spots || 0), line: cap('line', m.line || 0) });
export const started = d => countDone(d) > 0 || d.at > 0 || d.step > 0 || d.spots > 0 || d.line > 0;
export const describe = d => `${countDone(d)}/${SCENES.length} scenes · ${chapterName(SCENES[resumeAt(d)].ch)}: ${SCENES[resumeAt(d)].ch.title}`;

// Every line of a scene, in reading order, for the journal.
export function linesOf(scene) {
  const out = [];
  const walk = b => { for (const x of b) { if (x.t) out.push(x); else if (x.opts) for (const o of x.opts) walk(o.body); } };
  for (const s of scene.steps) {
    if (s.body) walk(s.body);
    if (s.spots) { walk(s.barks); for (const sp of s.spots) walk(sp.body); }
    if (s.cues) { walk(s.cues); for (const a of s.asks) { out.push(a); walk(a.r?.[0] || []); } }
  }
  return out;
}
