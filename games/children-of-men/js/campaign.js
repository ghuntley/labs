// The order of scenes and the saved record of a reading.
import { CHAPTERS } from './story/index.js';
import { NAMES } from './story/dsl.js';
import { modelOf, meModel } from './core/script.js';

export { CHAPTERS };
export const SCENES = CHAPTERS.flatMap((ch, ci) => ch.scenes.map((sc, si) => ({ sc, ch, ci, si })));
SCENES.forEach((s, i) => { s.i = i; });
export const sceneIndex = (ci, si = 0) => SCENES.findIndex(s => s.ci === ci && s.si === si);
export const bookOf = ci => (CHAPTERS[ci].n < 20 ? 'Book One · Omega' : 'Book Two · Alpha');

// Mirrors the auto/1 slot in services/realtime/children-of-men.mjs.
export const LIMITS = { at: 255, step: 255, best: 20_000, total: 10_000_000, lore: 100_000, run: 20_000 };
const int = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
export const blank = () => ({ at: 0, step: 0, best: 0, total: 0, lore: 0, run: 0, done: [0, 0] });
export const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 7 &&
  Object.entries(LIMITS).every(([k, max]) => Object.hasOwn(d, k) && int(d[k], max)) &&
  Array.isArray(d.done) && d.done.length === 2 && d.done.every(v => int(v, 2 ** 30 - 1));
const cap = (k, v) => Math.min(LIMITS[k], Math.max(0, Math.floor(v)));

export const isDone = (d, ci) => !!(d.done[Math.floor(ci / 30)] & (1 << (ci % 30)));
export const countDone = d => CHAPTERS.reduce((n, c, i) => n + (isDone(d, i) ? 1 : 0), 0);
export const resumeAt = d => Math.min(d.at, SCENES.length - 1);
export const started = d => d.at > 0 || d.step > 0 || countDone(d) > 0;
export const mark = (d, i, step = 0) => ({ ...d, at: cap('at', i), step: cap('step', step) });
// The finer local bookmark when it belongs to the saved place, else the saved step alone.
export function bookmarkFor(d, local) {
  if (local && typeof local === 'object' && local.at === d.at && local.step === d.step) return local;
  return d.step > 0 ? { at: d.at, step: d.step, k: '' } : null;
}
export function record(d, ci, score, lore = 0) {
  const done = d.done.slice(); done[Math.floor(ci / 30)] |= 1 << (ci % 30);
  const next = ci + 1 < CHAPTERS.length ? sceneIndex(ci + 1) : sceneIndex(ci);
  return { ...d, at: next, step: 0, best: cap('best', Math.max(d.best, score)), total: cap('total', d.total + score), lore: cap('lore', d.lore + lore), done };
}
export const recordRun = (d, score) => ({ ...d, run: cap('run', Math.max(d.run, score)) });
export const describe = d => `${countDone(d)}/${CHAPTERS.length} chapters · ${SCENES[resumeAt(d)].ch.title}`;

const KINDS = { debate: 'Argument', drive: 'Drive', stealth: 'Stealth', follow: 'Pursuit', surf: 'Surf', hide: 'Evasion', aim: 'Marksmanship', act: 'Action', explore: 'Exploration' };
export function kindsOf(ch) {
  const s = new Set();
  for (const sc of ch.scenes) for (const st of sc.steps) if (KINDS[st.k] && !(st.k === 'follow' && st.escort)) s.add(KINDS[st.k]);
  return [...s].slice(0, 3).join(' · ') || 'Story';
}

const EXTRA = { landlady: 'Landlady', yule: 'Digby Yule', apron: 'Woman', host: 'Publican', keeper: 'Shopkeeper', owner: 'Woman', cox: 'Mr Cox', daisy: 'Mrs Cox', don: 'Hurstfield' };
export function speaker(sc, l) {
  if (!l.who) return '';
  if (l.as) return l.as;
  const model = l.who === 'me' ? meModel(sc) : modelOf(sc, l.who);
  return sc.cast[l.who]?.name || EXTRA[l.who] || NAMES[l.who] || NAMES[model] || '';
}

// What the diary keeps of a chapter.
export function diary(ci, upto = {}) {
  return CHAPTERS[ci].scenes.map((sc, si) => {
    const out = [];
    const add = ls => { for (const l of ls || []) out.push({ who: speaker(sc, l), text: l.text }); };
    for (const st of sc.steps.slice(0, upto[si] ?? sc.steps.length)) {
      add(st.lines);
      for (const it of st.items || []) add(it.lines);
      if (st.k === 'doc') out.push({ who: st.title, text: st.text });
      if (st.k === 'choose' && st.opts[0]) add(st.opts[0].lines);
    }
    return { place: sc.place || '', lines: out };
  });
}
