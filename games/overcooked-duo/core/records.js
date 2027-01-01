// Best scores and lifetime totals. The same validator guards the auto/1 slot
// on the hub. Stars and hats are derived from these numbers.
import { LEVELS } from './levels.js';
import { T } from './tuning.js';

const LIM = { shifts: 1e7, served: 1e8, live: T.maxScore, washed: 1e8, catches: 1e8 };
export const blank = () => ({ best: LEVELS.map(() => 0), stars: LEVELS.map(() => 0), shifts: 0, served: 0, live: 0, washed: 0, catches: 0 });
const int = (v, hi) => Number.isSafeInteger(v) && v >= 0 && v <= hi;
const arr = (a, hi) => Array.isArray(a) && a.length === LEVELS.length && a.every(v => int(v, hi));
export const validRecord = d => d !== null && typeof d === 'object' && !Array.isArray(d) &&
  Object.keys(d).length === 7 && ['best', 'stars', ...Object.keys(LIM)].every(k => Object.hasOwn(d, k)) &&
  arr(d.best, T.maxScore) && arr(d.stars, 3) && Object.entries(LIM).every(([k, hi]) => int(d[k], hi));

export const totalStars = r => r.stars.reduce((a, b) => a + b, 0);
export const unlocked = (r, i) => i === 0 || r.stars[i - 1] > 0 || r.stars[i] > 0;
export const nextLevel = r => { const i = r.stars.findIndex(s => !s); return i < 0 ? 0 : i; };

export function bank(rec, r) {
  const n = { ...blank(), ...rec, best: [...rec.best], stars: [...rec.stars] };
  n.shifts++;
  n.served += r.served ?? 0; n.washed += r.washed ?? 0; n.catches += r.catches ?? 0;
  const score = Math.max(0, Math.min(T.maxScore, Math.round(r.score ?? 0)));
  if (r.level >= 0 && r.level < LEVELS.length) {
    n.best[r.level] = Math.max(n.best[r.level], score);
    n.stars[r.level] = Math.max(n.stars[r.level], Math.min(3, r.stars ?? 0));
  }
  if (r.live) n.live = Math.max(n.live, score);
  for (const k in LIM) n[k] = Math.min(LIM[k], Math.max(0, Math.round(n[k])));
  return n;
}
export const describe = r => `${totalStars(r)}/${LEVELS.length * 3} stars · ${r.served.toLocaleString('en-US')} dishes served`;
export const boardId = i => `${LEVELS[i].key}-v1`;
