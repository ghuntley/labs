// The saved record: best stars and score per valley, codex of reactions, totals.
export const LIMITS = { score: 2_000_000, levels: 6, codex: (1 << 23) - 1, count: 10_000_000 };
const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const KEYS = ['stars', 'best', 'codex', 'coop', 'kills', 'wins', 'runs'];

export const blank = () => ({ stars: Array(LIMITS.levels).fill(0), best: Array(LIMITS.levels).fill(0), codex: 0, coop: 0, kills: 0, wins: 0, runs: 0 });
export function validRecord(d) {
  return d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === KEYS.length && KEYS.every(k => Object.hasOwn(d, k)) &&
    Array.isArray(d.stars) && d.stars.length === LIMITS.levels && d.stars.every(s => int(s, 0, 3)) &&
    Array.isArray(d.best) && d.best.length === LIMITS.levels && d.best.every(s => int(s, 0, LIMITS.score)) &&
    int(d.codex, 0, LIMITS.codex) && int(d.coop, 0, LIMITS.score) && int(d.kills, 0, LIMITS.count) && int(d.wins, 0, LIMITS.count) && int(d.runs, 0, LIMITS.count);
}
const cap = (v, m) => Math.max(0, Math.min(m, Math.round(v) || 0));
export const codexMask = seen => [...seen].reduce((m, r) => m | (1 << r), 0) & LIMITS.codex;
export const bits = m => { let n = 0; for (; m; m &= m - 1) n++; return n; };
export const totalStars = d => d.stars.reduce((a, b) => a + b, 0);
export const unlocked = (d, i) => i === 0 || d.stars[i - 1] > 0 || d.stars[i] > 0;

export function bank(d, { level = -1, won = false, stars = 0, score = 0, kills = 0, seen = [], coop = false, sandbox = false }) {
  const n = { ...d, stars: [...d.stars], best: [...d.best] };
  n.codex |= codexMask(seen);
  if (sandbox) return n;
  n.runs = cap(n.runs + 1, LIMITS.count); n.kills = cap(n.kills + kills, LIMITS.count);
  if (won) n.wins = cap(n.wins + 1, LIMITS.count);
  if (coop) n.coop = Math.max(n.coop, cap(score, LIMITS.score));
  else if (level >= 0 && level < LIMITS.levels && won) { n.stars[level] = Math.max(n.stars[level], cap(stars, 3)); n.best[level] = Math.max(n.best[level], cap(score, LIMITS.score)); }
  return n;
}
export const describe = d => `${totalStars(d)} of ${LIMITS.levels * 3} stars · ${bits(d.codex)} of 23 reactions · ${d.wins} victories`;
