// The order of scenes and the saved record of a career.
import { CHAPTERS, SPEAKERS } from '../story/index.js';
import { MISSIONS } from './sim/missions.js';

export { CHAPTERS, SPEAKERS };
export const PARTS = ['', 'Part One · The Maple Syrup War', 'Part Two · SAPL', 'Part Three · Troy Rising'];
export const SCENES = CHAPTERS.flatMap((c, ci) => c.scenes.map((s, si) => Object.assign(s, { ci, si, ch: c, key: `${c.n}.${s.id}` })));
SCENES.forEach((s, i) => { s.i = i; });
export const sceneById = id => SCENES.find(s => s.key === id || s.id === id);
export const IDS = Object.keys(MISSIONS);
export const sceneOf = id => SCENES.find(s => s.play.includes(id));

const loaded = new Map();
export function loadChapter(n) {
  if (!loaded.has(n)) loaded.set(n, import(`../story/c${n}.js`).then(m => m.default).catch(e => { loaded.delete(n); throw e; }));
  return loaded.get(n);
}
export async function loadScene(i) {
  const s = SCENES[i], ch = await loadChapter(s.ch.n);
  return Object.assign(ch.scenes[s.si], { i: s.i, ci: s.ci, si: s.si, ch: s.ch, key: s.key });
}

// Mirrors the auto/1 slot in services/realtime/live-free-or-die.mjs.
// at, step and line mark the exact place to carry on from. stars holds one digit per mission.
export const LIMITS = { at: 127, step: 15, line: 127, best: 10_000, total: 10_000_000, free: 1_000_000 };
const int = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
export const blank = () => ({ at: 0, step: 0, line: 0, best: 0, total: 0, free: 0, done: [0, 0, 0, 0], stars: '' });
export const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === Object.keys(LIMITS).length + 2 &&
  Object.entries(LIMITS).every(([k, max]) => Object.hasOwn(d, k) && int(d[k], max)) &&
  Array.isArray(d.done) && d.done.length === 4 && d.done.every(v => int(v, 2 ** 30 - 1)) && typeof d.stars === 'string' && /^[0-3]{0,96}$/.test(d.stars);

export const isDone = (d, i) => i < 120 && !!(d.done[Math.floor(i / 30)] & (1 << (i % 30)));
export const countDone = d => SCENES.reduce((n, s) => n + (isDone(d, s.i) ? 1 : 0), 0);
export const chapterDone = (d, c) => c.scenes.filter(s => isDone(d, s.i)).length;
export const resumeAt = d => Math.min(d.at, SCENES.length - 1);
const cap = (k, v) => Math.min(LIMITS[k], Math.max(0, Math.floor(v) || 0));
export const starsOf = (d, id) => +(d.stars[IDS.indexOf(id)] || 0);
export const allStars = d => [...d.stars].reduce((s, c) => s + +c, 0);

export function award(d, id, stars, score) {
  const i = IDS.indexOf(id); if (i < 0) return d;
  const s = d.stars.padEnd(IDS.length, '0').split(''); s[i] = String(Math.max(+s[i], stars));
  return { ...d, stars: s.join(''), best: cap('best', Math.max(d.best, score)), total: cap('total', d.total + score) };
}
export function record(d, i) {
  const done = d.done.slice(); if (i < 120) done[Math.floor(i / 30)] |= 1 << (i % 30);
  return { ...d, at: Math.min(i + 1, SCENES.length - 1), step: 0, line: 0, done };
}
export const recordFree = (d, score) => ({ ...d, free: cap('free', Math.max(d.free, score)) });
export const bookmark = (d, i, step = 0, line = 0) => ({ ...d, at: cap('at', i), step: cap('step', step), line: cap('line', line) });
export const started = d => countDone(d) > 0 || d.at > 0 || d.step > 0 || d.line > 0;
export const describe = d => `${countDone(d)}/${SCENES.length} scenes · Chapter ${SCENES[resumeAt(d)].ch.n}: ${SCENES[resumeAt(d)].ch.title}`;

// Every line of a scene, in reading order.
export function linesOf(scene) {
  const out = [];
  const walk = b => { for (const x of b) { if (x.t) out.push(x); else if (x.opts) for (const o of x.opts) walk(o.body); } };
  for (const s of scene.steps) { if (s.body) walk(s.body); else for (const k of ['start', 'push', 'half', 'late', 'win', 'lose']) walk(s.cues[k] || []); }
  return out;
}
