// Chapter scoring and save updates.
import { CHAPTERS } from './chapters.js';
import { NET, prune, validMemo } from './net.js';

export const GRADE = ['', 'C', 'B', 'A', 'S'];
export const DIFFS = ['Story', 'Operative', 'The One'];

// Every finished chapter earns a base; skill adds to it and deaths and skips cost.
// `par` is what a strong run of this chapter earns, so quiet and loud chapters weigh the same.
export function tally(stats, { beats = 1, from = 0, skips = 0, difficulty = 1, par = 0 } = {}) {
  const played = Math.max(0, beats - from - skips), share = beats ? played / beats : 1;
  const ratio = par > 0 ? stats.score / (par * Math.max(0.1, share)) : 0;
  const base = Math.round(1000 * share), clean = Math.round(Math.max(0, 500 - stats.deaths * 150) * (share > 0 ? 1 : 0));
  const skill = par > 0 ? Math.round(Math.min(2, ratio) * 2000 * share + (stats.secrets || 0) * 100) : stats.score;
  const mult = [0.75, 1, 1.5][difficulty] ?? 1;
  const score = Math.min(NET.maxScore, Math.round((base + skill + clean) * mult));
  const merit = (par > 0 ? Math.min(5, ratio * 4.5) + Math.min(1, (stats.secrets || 0) * 0.5) : (stats.perfect * 0.5 + Math.min(3, stats.combo / 10) + Math.min(3, skill / 800))) - stats.deaths * 1.2 - skips * 2;
  const grade = skips > beats / 2 ? 1 : merit >= 4 && !stats.deaths ? 4 : merit >= 1.5 || (!stats.deaths && !skips) ? 3 : merit >= -1.5 ? 2 : 1;
  return { score, grade, base, skill, clean, mult };
}
export const cleared = d => [...d.g].filter(c => c !== '0').length;
export const started = d => d.ch > 0 || d.b > 0 || cleared(d) > 0;
export const at = (d, ch, b) => ({ ...d, ch: Math.max(0, Math.min(CHAPTERS.length - 1, ch)), b: Math.max(0, Math.min(31, b)) });

const STATS = ['score', 'kills', 'deaths', 'time', 'perfect', 'hits', 'combo', 'secrets'];
const packStats = (s = {}, from = 0, skips = 0, ranked = false) => [...STATS.map(k => Math.round(s[k] || 0)), from, skips, ranked ? 1 : 0];
const unpackStats = a => {
  a = Array.isArray(a) ? a.map(v => (Number.isFinite(v) && v >= 0 ? v : 0)) : [];
  return { stats: Object.fromEntries(STATS.map((k, i) => [k, a[i] || 0])), from: a[8] || 0, skips: a[9] || 0, ranked: a[10] === 1 };
};
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
// Drop the least important facts first when a memo grows too large.
function fit(memo) {
  const m = prune(memo) || {};
  for (const k of ['m', 'v', 'c', 's']) { if (validMemo(m)) return m; delete m[k]; }
  return {};
}
// Remember the scene just entered, with everything needed to pick it up again.
export function mark(d, i, b, { vars, carry, stats, from, skips, ranked } = {}) {
  return { ...at(d, i, b), memo: fit({ ...obj(d.memo), v: obj(vars), c: obj(carry ?? d.memo?.c), s: packStats(stats, from, skips, ranked) }) };
}
export const carried = d => JSON.parse(JSON.stringify(obj(d.memo?.c)));
// What to restore when continuing at the saved scene; null when starting elsewhere.
export function resume(d, i, b) {
  if (!b || d.ch !== i || d.b !== b || !Array.isArray(d.memo?.s)) return null;
  return { vars: { ...obj(d.memo.v) }, ...unpackStats(d.memo.s) };
}
export function markMode(d, id, b, { vars, stats } = {}) {
  const { m, ...rest } = obj(d.memo);
  return { ...d, memo: fit(id ? { ...rest, m: { id, b, v: obj(vars), s: packStats(stats) } } : rest) };
}
export function resumeMode(d, id) {
  const m = obj(d.memo?.m);
  return m.id === id && Number.isInteger(m.b) && m.b > 0 ? { b: m.b, vars: { ...obj(m.v) }, ...unpackStats(m.s) } : null;
}
export function complete(d, ch, { score, grade }, carry) {
  const { v, s, ...rest } = obj(d.memo);
  const g = d.g.split(''); g[ch] = String(Math.max(+g[ch], grade));
  return { ...d, ch: Math.min(CHAPTERS.length - 1, ch + 1), b: 0, g: g.join(''), best: Math.max(d.best, score), total: Math.min(NET.maxCount, d.total + score), memo: fit({ ...rest, c: obj(carry ?? rest.c) }) };
}
export const describe = d => `Chapter ${d.ch + 1}: ${CHAPTERS[d.ch]?.title ?? ''} · ${cleared(d)}/${CHAPTERS.length} cleared${d.wave ? ` · siege wave ${d.wave}` : ''}`;
