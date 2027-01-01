// The one checkpoint: career totals. Rank derives from renown earned.
import { T } from './tuning.js';

export const LIMITS = { xp: 1e9, best: T.maxScore, battles: 1e7, wins: 1e7, kills: 1e9, caps: 1e8, revives: 1e8, streak: 9999, wrecks: 1e8 };
export const blankSave = () => Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0]));
export function validSave(d) {
  if (d === null || typeof d !== 'object' || Array.isArray(d)) return false;
  const ks = Object.keys(LIMITS);
  if (Object.keys(d).length !== ks.length) return false;
  for (const k of ks) if (!Object.hasOwn(d, k) || !Number.isSafeInteger(d[k]) || d[k] < 0 || d[k] > LIMITS[k]) return false;
  return d.wins <= d.battles;
}
export function record(d, r, ranked = true) {
  const o = { ...blankSave(), ...d }, add = (k, n) => { o[k] = Math.min(LIMITS[k], o[k] + Math.max(0, Math.round(n || 0))); };
  add('xp', r.score + (r.won ? 500 : 0)); add('battles', 1); add('wins', r.won ? 1 : 0); add('kills', r.k); add('caps', r.caps); add('revives', r.rev); add('wrecks', r.wrecks);
  if (ranked) o.best = Math.max(o.best, Math.min(LIMITS.best, Math.round(r.score)));
  o.streak = Math.max(o.streak, Math.min(LIMITS.streak, r.best || 0));
  return o;
}
