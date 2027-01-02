// Saved progress. The checkpoint mirrors the auto/1 validator on the hub;
// the finer bookmark (choices made, score so far, last goal) stays on the device.
import { CHAPTERS } from './chapters.js';

export const LIMITS = { at: CHAPTERS.length - 1, scene: 15, begun: 1, done: 2 ** CHAPTERS.length - 1, total: 100_000_000, helped: 1_000_000, side: 20000 };
const N = CHAPTERS.length, ROWS = { best: 20000, photos: 15 };
const int = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
const cap = (v, max) => Math.max(0, Math.min(max, Math.floor(v) || 0));

export const blank = () => ({ at: 0, scene: 0, begun: 0, done: 0, total: 0, helped: 0, side: 0, best: Array(N).fill(0), photos: Array(N).fill(0) });
export const validSave = d => d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === Object.keys(LIMITS).length + 2 &&
  Object.entries(LIMITS).every(([k, max]) => Object.hasOwn(d, k) && int(d[k], max)) &&
  Object.entries(ROWS).every(([k, max]) => Object.hasOwn(d, k) && Array.isArray(d[k]) && d[k].length === N && d[k].every(v => int(v, max)));

export const isDone = (d, i) => !!(d.done & (1 << i));
export const countDone = d => CHAPTERS.reduce((n, _, i) => n + (isDone(d, i) ? 1 : 0), 0);
export const countPhotos = d => d.photos.reduce((n, m) => n + [1, 2, 4, 8].filter(b => m & b).length, 0);
export const describe = d => `${countDone(d)}/${N} chapters · ${CHAPTERS[d.at].title}`;

export const markAt = (d, i, scene) => ({ ...d, at: cap(i, LIMITS.at), scene: cap(scene, 15), begun: 1 });
export function finish(d, i, stats) {
  const best = d.best.slice(), score = cap(stats.score, 20000); best[i] = Math.max(best[i], score);
  return { ...d, best, done: d.done | (1 << i), at: Math.min(N - 1, i + 1), scene: 0, begun: 1, total: cap(d.total + score, LIMITS.total), helped: cap(d.helped + (stats.helped || 0), LIMITS.helped) };
}
export const finishSide = (d, score) => ({ ...d, side: Math.max(d.side, cap(score, LIMITS.side)) });
export function addPhoto(d, i, k) {
  if (k < 0 || k > 3 || d.photos[i] & (1 << k)) return d;
  const photos = d.photos.slice(); photos[i] |= 1 << k; return { ...d, photos };
}
export const photosOf = (d, i, ch) => (ch.photos || []).filter((_, k) => k < 4 && d.photos[i] & (1 << k)).map(p => `${ch.id}/${p.id}`);

const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
// Keep only small JSON values.
export function trim(o, max = 1500) {
  if (!plain(o)) return {};
  const out = {}; let size = 2;
  for (const [k, v] of Object.entries(o)) {
    let s; try { s = JSON.stringify(v); } catch { continue; }
    if (s === undefined || size + s.length + k.length > max) continue;
    size += s.length + k.length + 4; out[k] = JSON.parse(s);
  }
  return out;
}
export function bookmark(i, scene, g) {
  const st = g.savedStats || g.stats;
  return { at: i, scene, memo: trim(g.saved || g.memo), carry: trim(g.carry), stats: { score: cap(st.score, 20000), fails: cap(st.fails, 9999), perfect: cap(st.perfect, 9999), clues: cap(st.clues, 999), photos: cap(st.photos, 99), time: cap(st.time, 1e6), helped: cap(st.helped, 999), skipped: cap(st.skipped, 99) }, goal: String(g.ui.goal || '').slice(0, 120) };
}
// The bookmark that belongs to this checkpoint, or null.
export function resume(d, b) {
  if (!plain(b)) return null;
  const carry = trim(b.carry);
  if (b.at !== d.at || b.scene !== d.scene) return { memo: {}, carry, stats: null, goal: '' };
  const stats = {}; if (plain(b.stats)) for (const k of ['score', 'fails', 'perfect', 'clues', 'photos', 'time', 'helped', 'skipped']) stats[k] = cap(b.stats[k], k === 'score' ? 20000 : 1e6);
  return { memo: trim(b.memo), carry, stats: plain(b.stats) ? stats : null, goal: typeof b.goal === 'string' ? b.goal.slice(0, 120) : '' };
}
// `par` is what a clean run through the chapter scores.
export function rank(stats, par = 2400) {
  const k = (stats.score - stats.fails * 150 - (stats.skipped || 0) * 600) / Math.max(400, par || 2400);
  return k >= 0.9 ? 'High Roller' : k >= 0.65 ? 'Sharp' : k >= 0.35 ? 'Regular' : 'Tourist';
}
