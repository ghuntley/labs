import { R, initial, presence, tick, reduce, validState } from '../../games/you-are-the-pet/js/referee.js';

// Raise Your Human "Roommates". The hub owns the round clock, the shared
// human and cursor, contested snacks, shoves and the hype meter. Each client
// simulates its own pet's movement.
const guard = (fn, fallback) => (w, ...rest) => {
  // A reducer fault must never take the shared hub down.
  try { return fn(w, ...rest); } catch { return fallback(w); }
};

export function youAreThePet(exact, integer) {
  const limits = { best: 9_999_999, party: R.maxScore, runs: 10_000_000, wins: 10_000_000, total: 2_000_000_000, trained: 100_000_000, forms: 4095, crowns: 10_000_000, day: 4 };
  const keys = Object.keys(limits);
  const board = max => ({ score, stats }) => integer(score, 0, max) && exact(stats);
  return {
    liveModes: {
      'roomies-v1': {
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
    boards: { 'life-v1': board(9_999_999), 'roomies-v1': board(R.maxScore) },
    slots: { auto: { 1: d => exact(d, ...keys) && keys.every(k => integer(d[k], 0, limits[k])) } },
  };
}
