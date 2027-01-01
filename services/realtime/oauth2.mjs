import { R, initial, presence, tick, reduce, validState } from '../../games/oauth2/js/rules.js';

// Grand Redirect's shared plaza. The hub owns seats, the contested VIP
// errand, the plaza goal and festival, raids and relayed assists. Each
// browser moves its own valet and runs its own simulated OAuth flow.
const guard = (fn, fallback) => (w, ...rest) => {
  // A referee fault must never take the shared hub down.
  try { return fn(w, ...rest); } catch { return fallback(w); }
};

export function oauth2(exact, integer) {
  const limits = { stars: 4095, best: R.maxScore, rush: R.maxScore, runs: 10_000_000, errands: 100_000_000, foiled: 100_000_000, exact: 100_000_000 };
  const keys = Object.keys(limits);
  const board = ({ score, stats }) => integer(score, 0, R.maxScore) && exact(stats);
  return {
    liveModes: {
      'plaza-v1': {
        max: R.seats,
        validate: (s, prev) => validState(s, prev),
        shared: {
          initial: seed => initial(seed),
          presence: guard(presence, () => undefined),
          tick: guard(tick, () => false),
          reduce: guard(reduce, w => w),
        },
      },
    },
    boards: { 'rush-v1': board, 'shift-v1': board },
    slots: { auto: { 1: d => exact(d, ...keys) && keys.every(k => integer(d[k], 0, limits[k])) } },
  };
}
