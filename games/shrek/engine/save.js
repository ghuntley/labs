// Save format, shared with the realtime hub. No imports.
export const MAX_CHAPTERS = 40, MAX_SCORE = 9999999;
export const blank = () => ({ ch: 0, sc: 0, stars: '0'.repeat(MAX_CHAPTERS), best: 0, memo: {} });
const int = (n, hi) => Number.isSafeInteger(n) && n >= 0 && n <= hi;
const obj = d => d !== null && typeof d === 'object' && !Array.isArray(d);
export function valid(d) {
  if (!obj(d) || Object.keys(d).length !== 5) return false;
  if (!int(d.ch, MAX_CHAPTERS - 1) || !int(d.sc, 63) || !int(d.best, MAX_SCORE) || typeof d.stars !== 'string' || !/^[0-3]{40}$/.test(d.stars) || !obj(d.memo)) return false;
  try { return JSON.stringify(d.memo).length <= 2400; } catch { return false; }
}
const copy = o => { try { return JSON.parse(JSON.stringify(o || {})); } catch { return {}; } };
function fit(m) {
  const size = () => JSON.stringify(m).length;
  if (size() > 2400) delete m.v;
  // Automatic records of passing choices go first.
  if (m.m) for (const k of Object.keys(m.m)) { if (size() <= 2400) break; if (k.includes('.')) delete m.m[k]; }
  while (size() > 2400 && m.m?.found?.length) m.m.found.splice(0, 10);
  return size() > 2400 ? {} : m;
}
export const STAT_KEYS = ['score', 'bonks', 'falls', 'time', 'perfect', 'combo', 'found', 'tries'];
export function checkpoint(d, ch, sc, { vars, memory, stats, from = 0 } = {}) {
  return { ...d, ch, sc: Math.min(63, sc), memo: fit({ v: copy(vars), m: copy(memory ?? d.memo.m), s: [...STAT_KEYS.map(k => Math.round(stats?.[k] || 0)), from] }) };
}
export function resumeAt(d, ch, sc) {
  if (!sc || d.ch !== ch || d.sc !== sc || !Array.isArray(d.memo.s)) return null;
  return { vars: copy(d.memo.v), stats: Object.fromEntries(STAT_KEYS.map((k, i) => [k, +d.memo.s[i] || 0])), from: +d.memo.s[STAT_KEYS.length] || 0 };
}
// Three stars for a clean, lively run.
export function rate(stats, { skips = 0, scenes = 1 } = {}) {
  // Three perfect moments, or a third of the chances in a quieter chapter, earn the last star.
  const need = stats.tries === undefined ? 3 : Math.min(3, Math.ceil(Math.max(stats.tries, stats.perfect) / 3));
  const merit = 2 + Math.min(1.5, (need ? stats.perfect / need * 0.75 : 0.75) + stats.found * 0.5 + stats.combo / 20) - stats.falls * 0.5 - skips;
  return skips > scenes / 2 ? 1 : merit >= 2.75 ? 3 : merit >= 1.25 ? 2 : 1;
}
export function complete(d, ch, stars, score, memory, total) {
  const s = d.stars.split(''); s[ch] = String(Math.max(+s[ch], stars));
  return { ch: Math.min(total - 1, ch + 1), sc: 0, stars: s.join(''), best: Math.min(MAX_SCORE, Math.max(d.best, Math.round(score))), memo: fit({ m: copy(memory ?? d.memo.m) }) };
}
export const cleared = d => [...d.stars].filter(c => c !== '0').length;
export const starSum = d => [...d.stars].reduce((a, c) => a + +c, 0);
export const started = d => d.ch > 0 || d.sc > 0 || cleared(d) > 0;
