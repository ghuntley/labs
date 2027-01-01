import { R, initial, presence, tick, reduce, validState } from '../../games/ghost-driver/js/rules.js';

// Ghost Driver live pack. The hub owns the heat clock, contested relics,
// Enforcer health, the shared dread meter and cover credit. Driving and
// personal pursuers are simulated by each client.
export function ghostDriver(exact, integer) {
  // A reducer fault must never take the shared hub down.
  const guard = (fn, fallback) => (w, ...rest) => {
    try { return fn(w, ...rest); } catch { return fallback(w); }
  };
  const limits = { best: 99_999_999, heat: R.maxScore, unlocked: 4, takedowns: 100_000_000, runs: 10_000_000, escapes: 10_000_000, wins: 10_000_000 };
  const keys = Object.keys(limits);
  return {
    liveModes: { 'pack-v1': {
      max: R.seats,
      validate: (s, prev) => validState(s, prev),
      shared: {
        initial: seed => initial(seed),
        presence: guard(presence, () => undefined),
        tick: guard(tick, () => false),
        reduce: guard(reduce, w => w),
      },
    } },
    boards: {
      'escape-v1': ({ score, stats }) => integer(score, 0, limits.best) && exact(stats),
      'heat-v1': ({ score, stats }) => integer(score, 0, R.maxScore) && exact(stats),
    },
    slots: { auto: { 1: d => exact(d, ...keys) && keys.every(k => integer(d[k], 0, limits[k])) } },
  };
}
