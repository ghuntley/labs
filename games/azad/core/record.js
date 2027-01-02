// The small checkpoint kept for each player. Shared with the hub, which validates it.
// at/step: where the Main Series resumes. done, solved, won: bit sets of chapters, set pieces and lesser games.
export const LIMITS = { at: 15, step: 63, done: 0xffff, solved: 0xffff, won: 0xff, learn: 63, wins: 1e6, games: 1e6, live: 1e6, best: 100000, rank: 15 };
export const MAX_SCORE = 100000;
export const blank = () => Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0]));
const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
export function validRecord(d) {
  return d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === Object.keys(LIMITS).length &&
    Object.entries(LIMITS).every(([k, hi]) => Object.prototype.hasOwnProperty.call(d, k) && int(d[k], 0, hi));
}
export const validScore = ({ score, stats }) => int(score, 0, MAX_SCORE) && stats !== null && typeof stats === 'object' && !Array.isArray(stats) && Object.keys(stats).length === 0;
export const bits = v => { let n = 0; for (; v; v &= v - 1) n++; return n; };
export const bump = (d, patch) => { const o = { ...d }; for (const k in patch) o[k] = Math.max(0, Math.min(LIMITS[k], Math.round(patch[k]))); return o; };
