// The one checkpoint: best score and rank per contract, plus a few tallies.
// Unlocks derive from these, so nothing here can be spent or double counted.
import { CONTRACTS, TOTEMS, T } from './tuning.js';

export const RANKS = ['', 'D', 'C', 'B', 'A', 'S'];
const LIMITS = { wins: 1e6, runs: 1e7, falls: 1e8, perfects: 1e7 };
CONTRACTS.forEach((_, i) => { LIMITS['b' + i] = T.maxScore; LIMITS['r' + i] = RANKS.length - 1; });
const KEYS = Object.keys(LIMITS);

export const blankSave = () => Object.fromEntries(KEYS.map(k => [k, 0]));
export function validSave(d) {
  if (d === null || typeof d !== 'object' || Array.isArray(d) || Object.keys(d).length !== KEYS.length) return false;
  return KEYS.every(k => Object.hasOwn(d, k) && Number.isSafeInteger(d[k]) && d[k] >= 0 && d[k] <= LIMITS[k]);
}
export const cleared = d => CONTRACTS.reduce((n, _, i) => n + (d['r' + i] > 0 ? 1 : 0), 0);
export const unlocked = (d, i) => i === 0 || d['r' + (i - 1)] > 0 || d['r' + i] > 0;
export const hasTotem = (d, i) => !!TOTEMS[i] && cleared(d) >= TOTEMS[i].need;

export function record(d, { contract, won, score, rank, falls = 0, perfect = false }) {
  const o = { ...blankSave(), ...d };
  const add = (k, n) => { o[k] = Math.min(LIMITS[k], o[k] + n); };
  add('runs', 1); add('falls', falls);
  if (won) {
    add('wins', 1); if (perfect) add('perfects', 1);
    o['b' + contract] = Math.max(o['b' + contract], Math.min(T.maxScore, score));
    o['r' + contract] = Math.max(o['r' + contract], RANKS.indexOf(rank));
  }
  return o;
}
export const describe = d => `${cleared(d)}/${CONTRACTS.length} contracts · ${d.wins} clean getaways · best ${Math.max(...CONTRACTS.map((_, i) => d['b' + i])).toLocaleString('en')}`;
