// The order of scenes and the saved record of a playthrough.
import { CHAPTERS, loadChapter } from './story/index.js';
import { blankProfile, cleanProfile, bankFrom } from './feed.js';

export { CHAPTERS };
export const SCENES = [];
CHAPTERS.forEach((c, ci) => c.scenes.forEach((title, si) => SCENES.push({ i: SCENES.length, ci, si, ch: c, title, id: `${c.n}.${si + 1}`, kind: c.kinds?.[si] || 'talk' })));
export const sceneById = id => SCENES.find(s => s.id === id);
export const MODE_NAMES = { talk: 'Story', explore: 'Explore', chat: 'Conversation', fly: 'Flight', roam: 'On foot', bounce: 'Low gravity', swarm: 'Inside the feed', sift: 'Keep or skip', dance: 'Dance', resist: 'Browse, never buy', maze: 'Maze race', rite: 'Moment' };

const cache = new Map();
export function chapter(ci) {
  if (!cache.has(ci)) cache.set(ci, loadChapter(CHAPTERS[ci].f).catch(e => { cache.delete(ci); throw e; }));
  return cache.get(ci);
}
let bankJob = null;
export const bank = () => (bankJob ||= loadChapter('c00').then(bankFrom).catch(() => { bankJob = null; return {}; }));
export const NOTES = new Map(CHAPTERS.flatMap(c => c.notes.map(([id, title, x]) => [id, { id, title, x, ch: c.n }])));

// The consumer profile travels as sixteen whole numbers.
const PKEYS = ['credit', 'hype', 'aware', 'handle', 'bought', 'read', 'skipped', 'spent', 'own', 'sponsored'];
const whole = v => Math.min(10_000_000, Math.max(0, Math.round(v) || 0));
export const packProfile = p => [...PKEYS.map(k => whole(p[k])), ...p.w.map(whole)];
export function unpackProfile(a) {
  if (!Array.isArray(a) || a.length !== 16) return blankProfile();
  const p = { w: a.slice(10) }; PKEYS.forEach((k, i) => { p[k] = a[i]; });
  return cleanProfile(p);
}

// Mirrors the auto/1 slot in services/realtime/feed.mjs.
export const LIMITS = { at: 255, best: 20_000, total: 10_000_000, deeds: 100_000_000, rush: 100_000 };
const int = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
export const blank = () => ({ at: 0, best: 0, total: 0, deeds: 0, rush: 0, done: [0, 0, 0, 0], profile: packProfile(blankProfile()) });
export const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 7 &&
  Object.entries(LIMITS).every(([k, max]) => Object.hasOwn(d, k) && int(d[k], max)) &&
  Array.isArray(d.done) && d.done.length === 4 && d.done.every(v => int(v, 2 ** 30 - 1)) &&
  Array.isArray(d.profile) && d.profile.length === 16 && d.profile.every(v => int(v, 10_000_000));

export const isDone = (d, i) => i < 120 && !!(d.done[Math.floor(i / 30)] & (1 << (i % 30)));
export const countDone = d => SCENES.reduce((n, s) => n + (isDone(d, s.i) ? 1 : 0), 0);
export const chapterScenes = ci => SCENES.filter(s => s.ci === ci);
export const chapterDone = (d, ci) => chapterScenes(ci).filter(s => isDone(d, s.i)).length;
export const resumeAt = d => Math.min(d.at, SCENES.length - 1);
const cap = (k, v) => Math.min(LIMITS[k], Math.max(0, Math.floor(v)));

export function record(d, i, score, stats = {}, profile) {
  const done = d.done.slice();
  if (i < 120) done[Math.floor(i / 30)] |= 1 << (i % 30);
  return { ...d, at: Math.min(i + 1, SCENES.length - 1), best: cap('best', Math.max(d.best, score)), total: cap('total', d.total + score),
    deeds: cap('deeds', d.deeds + (stats.good || 0) + (stats.perfect || 0) + (stats.gates || 0) + (stats.read || 0)), done, profile: profile ? packProfile(profile) : d.profile };
}
export const recordRush = (d, score) => ({ ...d, rush: cap('rush', Math.max(d.rush, score)) });
export const describe = d => `${countDone(d)}/${SCENES.length} scenes · ${SCENES[resumeAt(d)].ch.title}`;

export const moveTo = (d, i, profile) => ({ ...d, at: cap('at', Math.min(i, SCENES.length - 1)), profile: profile ? packProfile(profile) : d.profile });
// A bookmark kept on this device for the scene in progress.
export const validMark = b => !!b && typeof b === 'object' && int(b.i, SCENES.length - 1) && b.id === SCENES[b.i].id && int(b.top, 10000) && Array.isArray(b.log) && b.log.length <= 200 &&
  b.log.every(e => Array.isArray(e) && (e[0] === 'c' || e[0] === 'v') && int(e[1], 50));
