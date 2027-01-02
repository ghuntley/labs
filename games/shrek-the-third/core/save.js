// Scoring and save updates.
import { CHAPTERS } from './chapters.js';
import { NET, prune, validMemo } from './net.js';
import { PAR } from './par.js';

export const DIFFS = ['Story', 'Adventure', 'Heroic'];
const STATS = ['score', 'kos', 'falls', 'time', 'perfect', 'coins', 'combo', 'secrets'];

export function tally(st, { id, beats = 1, from = 0, skips = 0, difficulty = 1 } = {}) {
  const share = beats ? Math.max(0, beats - from - skips) / beats : 1, par = PAR[id] || 0;
  const ratio = par ? st.score / (par * Math.max(0.1, share)) : Math.min(1.2, 0.6 + st.score / 3000);
  const mult = [0.75, 1, 1.5][difficulty] ?? 1;
  const score = Math.min(NET.maxScore, Math.round((1000 * share + Math.min(2, ratio) * 2000 * share + Math.max(0, 500 - st.falls * 150) * (share ? 1 : 0) + (st.secrets || 0) * 250) * mult));
  const merit = ratio - st.falls * 0.15 - skips * 0.3 + (st.secrets ? 0.1 : 0);
  return { score, stars: skips > beats / 2 ? 1 : merit >= 0.9 ? 3 : merit >= 0.5 ? 2 : 1 };
}
export const cleared = d => [...d.s].filter(c => c !== '0').length;
export const starTotal = d => [...d.s].reduce((n, c) => n + +c, 0);
export const started = d => d.ch > 0 || d.b > 0 || cleared(d) > 0;
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const fit = m => { m = prune(m) || {}; for (const k of ['v', 'c', 'f', 's']) { if (validMemo(m)) return m; delete m[k]; } return {}; };
export function mark(d, ch, b, { vars, carry, stats = {}, from = 0, skips = 0, ranked = false, found = [] } = {}) {
  return { ...d, ch, b: Math.min(31, b), memo: fit({ v: obj(vars), c: obj(carry), s: [...STATS.map(k => Math.round(stats[k] || 0)), from, skips, ranked ? 1 : 0], f: [...found].slice(-40) }) };
}
export const carried = d => JSON.parse(JSON.stringify(obj(d.memo?.c)));
export const foundIn = d => (Array.isArray(d.memo?.f) ? d.memo.f.filter(x => typeof x === 'string') : []);
export function resume(d, ch, b) {
  const a = d.memo?.s; if (!b || d.ch !== ch || d.b !== b || !Array.isArray(a)) return null;
  const n = i => (Number.isFinite(a[i]) && a[i] >= 0 ? a[i] : 0);
  return { vars: { ...obj(d.memo.v) }, stats: Object.fromEntries(STATS.map((k, i) => [k, n(i)])), from: n(8), skips: n(9), ranked: n(10) === 1 };
}
export function complete(d, ch, t, { carry, found = [], fresh = 0 } = {}) {
  const s = d.s.split(''); s[ch] = String(Math.max(+s[ch], t.stars));
  return { ...d, ch: Math.min(CHAPTERS.length - 1, ch + 1), b: 0, s: s.join(''), best: Math.max(d.best, t.score), onions: Math.min(10000, d.onions + fresh), memo: fit({ c: obj(carry), f: [...found].slice(-40) }) };
}
export const describe = d => `Chapter ${d.ch + 1}: ${CHAPTERS[d.ch]?.title ?? ''} · ${cleared(d)}/${CHAPTERS.length} done · ${starTotal(d)} stars`;
