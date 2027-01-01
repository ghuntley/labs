// Saved progress. The hub validates the same shape (auto/1).
// legs: best stars (0-3), best time in deciseconds (0 = none) and best score per leg.
export const NLEGS = 9;
export const LIMITS = { time: 36000, score: 20000, endless: 2000000, deep: 16, rips: 1e7, donuts: 1e6, wins: 1e6 };

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const arr = (a, max) => Array.isArray(a) && a.length === NLEGS && a.every(v => int(v, 0, max));
const KEYS = ['stars', 'times', 'scores', 'endless', 'deep', 'rips', 'donuts', 'wins'];

export const blank = () => ({ stars: Array(NLEGS).fill(0), times: Array(NLEGS).fill(0), scores: Array(NLEGS).fill(0), endless: 0, deep: 0, rips: 0, donuts: 0, wins: 0 });
export function validRecord(d) {
  if (d === null || typeof d !== 'object' || Array.isArray(d) || Object.keys(d).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(d, k))) return false;
  return arr(d.stars, 3) && arr(d.times, LIMITS.time) && arr(d.scores, LIMITS.score) &&
    ['endless', 'deep', 'rips', 'donuts', 'wins'].every(k => int(d[k], 0, LIMITS[k]));
}
const copy = d => ({ ...d, stars: d.stars.slice(), times: d.times.slice(), scores: d.scores.slice() });
const bump = (d, k, v) => { d[k] = Math.min(LIMITS[k], d[k] + Math.max(0, Math.round(v))); };

export function addLeg(rec, i, { stars, time, score, rips = 0, donuts = 0 }) {
  const d = copy(rec), ds = Math.max(1, Math.min(LIMITS.time, Math.round(time * 10)));
  d.stars[i] = Math.max(d.stars[i], Math.min(3, stars));
  d.times[i] = d.times[i] ? Math.min(d.times[i], ds) : ds;
  d.scores[i] = Math.max(d.scores[i], Math.min(LIMITS.score, Math.max(0, Math.round(score))));
  bump(d, 'rips', rips); bump(d, 'donuts', donuts);
  return d;
}
export function addEndless(rec, { score, deep, rips = 0, donuts = 0 }) {
  const d = copy(rec);
  d.endless = Math.max(d.endless, Math.min(LIMITS.endless, Math.round(score)));
  d.deep = Math.max(d.deep, Math.min(LIMITS.deep, deep));
  bump(d, 'rips', rips); bump(d, 'donuts', donuts);
  return d;
}
export function addRace(rec, { won, rips = 0 }) { const d = copy(rec); if (won) bump(d, 'wins', 1); bump(d, 'rips', rips); return d; }

export const unlocked = d => { let i = 0; while (i < NLEGS - 1 && d.stars[i] > 0) i++; return i; };
export const totalStars = d => d.stars.reduce((a, b) => a + b, 0);
export const describe = d => `${d.stars.filter(Boolean).length}/${NLEGS} legs · ${totalStars(d)}★` + (d.deep ? ` · deepest ${d.deep}D` : '');
