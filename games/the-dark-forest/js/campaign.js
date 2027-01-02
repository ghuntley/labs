// Chapters, beats and the saved record of an expedition.
import { ACTS, ERAS, CHAPTERS } from './story.js';
import { spoken } from './lines.js';

export { ACTS, ERAS, CHAPTERS };
// Where the Doomsday Battle begins.
export const BATTLE = CHAPTERS.find(c => c.n === 22);
export const BEATS = [];
CHAPTERS.forEach((c, ci) => {
  c.ci = ci;
  c.lines = spoken(c);
  c.lines.forEach((l, i) => { l.v = i; l.c = ci; });
  c.notes.forEach((n, i) => { n.v = c.lines.length + i; n.ch = c.n; }); // field notes follow in the voice pack
  c.first = BEATS.length;
  c.beats.forEach((b, bi) => { Object.assign(b, { ci, bi, ch: c, i: BEATS.length }); BEATS.push(b); });
});
// The shortcut from the title screen skips the village prelude and opens with the fleet.
export const BATTLE_START = BATTLE.beats.find(b => b.mode === 'fly').i;

export const MODE_NAMES = { talk: 'Conversation', walk: 'Explore', eva: 'Spacewalk', scan: 'Observe', rig: 'Operate', drive: 'Journey', fly: 'Fly', guard: 'Gunnery', command: 'Command', forest: 'Stealth', crawl: 'Climb' };
export const chapterModes = c => [...new Set(c.beats.map(b => b.mode))].filter(m => m !== 'talk' || c.beats.every(x => x.mode === 'talk')).map(m => MODE_NAMES[m]);

// Mirrors the auto/1 slot in services/realtime/the-dark-forest.mjs.
export const LIMITS = { at: 255, best: 20_000, total: 10_000_000, finds: 1_000_000, survey: 20_000 };
const int = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
export const blank = () => ({ at: 0, best: 0, total: 0, finds: 0, survey: 0, done: [0, 0] });
export const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 6 &&
  Object.entries(LIMITS).every(([k, max]) => Object.hasOwn(d, k) && int(d[k], max)) &&
  Array.isArray(d.done) && d.done.length === 2 && d.done.every(v => int(v, 2 ** 30 - 1));

export const isDone = (d, ci) => !!(d.done[Math.floor(ci / 30)] & (1 << (ci % 30)));
export const countDone = d => CHAPTERS.reduce((n, c) => n + (isDone(d, c.ci) ? 1 : 0), 0);
export const resumeAt = d => Math.min(d.at, BEATS.length - 1);
const cap = (k, v) => Math.min(LIMITS[k], Math.max(0, Math.floor(v)));

export const mark = (d, i) => ({ ...d, at: cap('at', i) });
export function record(d, ci, score, finds = 0) {
  const done = d.done.slice(); done[Math.floor(ci / 30)] |= 1 << (ci % 30);
  const next = CHAPTERS[ci + 1];
  return { ...d, at: next ? next.first : CHAPTERS[ci].first, best: cap('best', Math.max(d.best, score)), total: cap('total', d.total + score), finds: cap('finds', d.finds + finds), done };
}
export const recordSurvey = (d, score) => ({ ...d, survey: cap('survey', Math.max(d.survey, score)) });
export const describe = d => `${countDone(d)}/${CHAPTERS.length} chapters · ${BEATS[resumeAt(d)].ch.title} · best ${d.best.toLocaleString('en-US')}`;

// The finer bookmark kept on this device: the score so far in the chapter and the point reached inside the scene.
export const BOOKMARK = 'the-dark-forest.bookmark-v1';
const STATS = ['tasks', 'finds', 'answers', 'perfect'];
export function bookmark(run, i, snap = null) {
  return { i, goal: BEATS[i].goal, score: run.score, stats: { ...run.stats }, whole: !!run.whole, heard: run.heard.filter(l => l.v !== undefined).map(l => l.v), snap };
}
// Returns { run, snap } when the bookmark belongs to scene i.
export function openBookmark(bm, i) {
  const b = BEATS[i];
  if (!bm || !b || bm.i !== i || bm.goal !== b.goal || !bm.stats || !Array.isArray(bm.heard)) return null;
  const s = bm.snap, ok = s && typeof s === 'object' && ['order', 'radio', 'left', 'fx', 'heard'].every(k => Array.isArray(s[k])) && s.left.every(Array.isArray);
  return { run: { ci: b.ci, score: cap('best', +bm.score || 0), stats: Object.fromEntries(STATS.map(k => [k, bm.stats[k] | 0])), whole: !!bm.whole, heard: bm.heard.map(v => b.ch.lines[v]).filter(Boolean) }, snap: ok ? s : null };
}
