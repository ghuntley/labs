import { T } from './tuning.js';
import { ERAS } from './eras.js';

const int = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const KEYS = ['best', 'squad', 'era', 'rescues'];
export const records = {
  initial: { best: 0, squad: 0, era: 0, rescues: 0 },
  legacy: () => null,
  valid: d => d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 4 &&
    KEYS.every(k => Object.hasOwn(d, k)) && int(d.best, T.maxScore) && int(d.squad, T.maxScore) && int(d.era, 4) && int(d.rescues, 1_000_000),
  describe: d => `Solo ${d.best.toLocaleString('en-US')} · Squadron ${d.squad.toLocaleString('en-US')} · Reached ${ERAS[d.era].year} · ${d.rescues} rescued`,
};

// Fold a finished run into the saved record. `era` is the furthest era reached.
export function merge(d, run) {
  const out = { ...d };
  if (run.ranked) {
    if (run.squad) out.squad = Math.max(d.squad, run.score); else out.best = Math.max(d.best, run.score);
  }
  out.era = Math.max(d.era, Math.min(4, run.stage));
  out.rescues = Math.min(1_000_000, d.rescues + run.rescues);
  return out;
}
