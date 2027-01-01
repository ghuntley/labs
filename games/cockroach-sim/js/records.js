import { T } from './tuning.js';
import { HABITATS } from './layout.js';

const int = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const KEYS = ['best', 'colony', 'reached', 'wins', 'secrets'];
export const bits = n => [0, 1, 2, 3].filter(i => n & (1 << i)).length;
export const records = {
  initial: { best: 0, colony: 0, reached: 0, wins: 0, secrets: 0 },
  legacy: () => null,
  valid: d => d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === KEYS.length &&
    KEYS.every(k => Object.hasOwn(d, k)) && int(d.best, T.maxScore) && int(d.colony, T.maxScore) && int(d.reached, 3) && int(d.wins, 1_000_000) && int(d.secrets, 15),
  describe: d => `Solo ${d.best.toLocaleString('en-US')} · Colony ${d.colony.toLocaleString('en-US')} · Reached ${HABITATS[d.reached].name} · ${d.wins} migrations · ${bits(d.secrets)}/4 golden eggs`,
};
export function merge(d, run) {
  const o = { ...d };
  if (run.ranked) { const k = run.live ? 'colony' : 'best'; o[k] = Math.max(d[k], Math.min(T.maxScore, run.score)); }
  o.reached = Math.max(d.reached, Math.min(3, run.reached));
  if (run.won) o.wins = Math.min(1_000_000, d.wins + 1);
  for (const s of run.secrets) o.secrets |= 1 << s;
  return o;
}
