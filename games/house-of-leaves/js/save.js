// Reading and advancing the one bookmark kept for the whole book.
import { blankSave, validSave, MID } from '../core/net.js';
import { CHAPTERS, TOTAL_PAGES } from './story/index.js';
import { PERKS, T } from './tuning.js';
import { rng } from './util.js';

export { blankSave, validSave };

const put = (s, i, ch, fill = '0') => { const a = s.padEnd(i + 1, fill).split(''); a[i] = ch; return a.join('').replace(/0+$/, ''); };
// 0 unread, 1 finished, 2 finished without falling
export const doneOf = (d, c) => +(d.done[c] || 0);
export const cleared = d => CHAPTERS.reduce((n, c) => n + (doneOf(d, c.i) ? 1 : 0), 0);
export const started = d => d.runs > 0 || d.at > 0 || d.sc > 0 || d.mid.length > 0 || d.done !== '' || d.pages !== '';

export function hasPage(d, c, i) { const nib = parseInt(d.pages[c * 10 + (i >> 2)] || '0', 16); return !!(nib & (1 << (i & 3))); }
export function withPage(d, c, i) {
  if (i >= 40 || hasPage(d, c, i)) return d;
  const k = c * 10 + (i >> 2), nib = parseInt(d.pages[k] || '0', 16) | (1 << (i & 3));
  return { ...d, pages: put(d.pages, k, nib.toString(16)) };
}
export const pagesIn = (d, c) => { let n = 0; for (let i = 0; i < CHAPTERS[c].pages; i++) if (hasPage(d, c, i)) n++; return n; };
export const pageCount = d => CHAPTERS.reduce((n, c) => n + pagesIn(d, c.i), 0);
export function foundIn(d, scene) { const s = new Set(); scene.notes.forEach((_, i) => { if (hasPage(d, scene.ch, scene.page0 + i)) s.add(i); }); return s; }

export const perksOf = d => Object.fromEntries(PERKS.map((p, i) => [p.id, Math.min(p.max, +(d.perks[i] || 0))]).filter(([, v]) => v));
export function withPerk(d, id) { const i = PERKS.findIndex(p => p.id === id); if (i < 0) return d; return { ...d, perks: put(d.perks, i, String(Math.min(PERKS[i].max, +(d.perks[i] || 0) + 1))) }; }
export function offer(d, c) { const have = perksOf(d); return rng(c * 7919 + d.runs * 31 + 1).shuffle(PERKS.filter(p => (have[p.id] || 0) < p.max)).slice(0, 3); }

export const bookmark = d => { const c = Math.min(d.at, CHAPTERS.length - 1); return { c, k: Math.min(d.sc, CHAPTERS[c].scenes.length - 1) }; };
export const moveTo = (d, c, k) => ({ ...d, at: c, sc: k, mid: [] });

// The place inside a scene, with the chapter's tally so far.
const FLAG = { whole: 1, assisted: 2, skipped: 4 };
export function withPlace(d, c, k, snap, run) {
  const flags = (run.from === 0 ? FLAG.whole : 0) | (run.assisted ? FLAG.assisted : 0) | (run.skipped ? FLAG.skipped : 0);
  const v = [snap.si, snap.mask, snap.x * 10, snap.z * 10, snap.hp, snap.flares, run.score, run.kills, run.deaths, run.time, flags];
  return { ...d, at: c, sc: k, mid: v.map((n, i) => Math.max(MID[i][0], Math.min(MID[i][1], Math.round(n) || 0))) };
}
export function placeOf(d) {
  if (!d.mid?.length) return null;
  const [si, mask, x, z, hp, flares, score, kills, deaths, time, f] = d.mid, b = bookmark(d);
  return { ...b, snap: hp ? { si, mask, x: x / 10, z: z / 10, hp, flares } : null, run: { score, kills, deaths, time, from: f & FLAG.whole ? 0 : Math.max(1, b.k), assisted: !!(f & FLAG.assisted), skipped: !!(f & FLAG.skipped) } };
}
export const addKills = (d, n) => ({ ...d, kills: Math.min(1e8, d.kills + n) });
export function finishChapter(d, c, score, flawless) {
  const last = c >= CHAPTERS.length - 1;
  return { ...d, done: put(d.done, c, String(Math.max(doneOf(d, c), flawless ? 2 : 1))), at: last ? c : c + 1, sc: 0, mid: [], best: Math.max(d.best, Math.min(T.maxScore, score)), runs: Math.min(1e7, d.runs + 1) };
}
export const chapterName = c => (/^[IVX]+$/.test(c.num) ? `${c.num}. ${c.title}` : c.title);
export const describe = d => `${chapterName(CHAPTERS[bookmark(d).c])} · ${cleared(d)}/${CHAPTERS.length} chapters · ${pageCount(d)}/${TOTAL_PAGES} pages`;
