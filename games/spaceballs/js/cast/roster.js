// Which body each character and costume wears.
import { CAST } from '../core/vocab.js';
const L = ['starr', 'barf', 'vespa', 'dot', 'helmet', 'sandurz', 'skroob', 'yogurt', 'roland'];
export const ROSTER = { extra: { '': { b: 'starr', style: 'stunt' } } };
for (const k of L) ROSTER[k] = { '': { b: k } };
ROSTER.yogurt.spirit = { b: 'yogurt', gold: 1 };
for (const k in CAST) ROSTER[k] ||= { '': CAST[k].f ? { b: 'vespa', style: 'woman' } : { b: 'sandurz', style: 'officer' } };
export function pick(kind, c, seed = 0) {
  const r = ROSTER[kind] || ROSTER.extra; let e = r[c] ?? r[''];
  if (e.mix) e = { ...e, ...e.mix[Math.floor(seed * 997) % e.mix.length] };
  return e;
}
