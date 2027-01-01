import { O, initial, presence, tick, reduce, validState } from '../../games/enterprise-hell/js/office.js';

// Circle Back's shared office. Each client runs its own career; the hub owns
// data requests, assists, coffee, kudos, incidents and the shared goal.
const guard = (fn, fallback) => (w, ...rest) => {
  // A reducer fault must never take the shared hub down.
  try { return fn(w, ...rest); } catch { return fallback(w); }
};

export function enterpriseHell(exact, integer) {
  const limits = { best: O.maxScore, runs: 1_000_000, wins: 1_000_000, promos: 10_000_000, rank: 5, shipped: 10_000_000, crowns: 31, starts: 31, assists: 10_000_000, fired: 1_000_000 };
  const keys = Object.keys(limits);
  return {
    liveModes: {
      'office-v1': {
        max: O.seats,
        validate: s => validState(s),
        shared: {
          initial: seed => initial(seed),
          presence: guard(presence, () => undefined),
          tick: guard(tick, () => false),
          reduce: guard(reduce, w => w),
        },
      },
    },
    boards: { 'career-v1': ({ score, stats }) => integer(score, 0, O.maxScore) && exact(stats) },
    slots: { auto: { 1: d => exact(d, ...keys) && keys.every(k => integer(d[k], 0, limits[k])) } },
  };
}
