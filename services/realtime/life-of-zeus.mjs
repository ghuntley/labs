import { R, hubInitial, presence, tick, reduce, validState, validEvent } from '../../games/life-of-zeus/js/referee.js';
import { LIMITS, validRecord } from '../../games/life-of-zeus/js/records.js';

// Long Live Zeus "Pantheon". The hub owns the waves, every foe, the Hearth,
// the Titan and its attacks, drops, revivals and each god's glory. Browsers
// move their own god and report bounded damage.
const guard = (fn, fallback) => (w, ...rest) => {
  try { return fn(w, ...rest); } catch { return fallback(w); }
};

export function lifeOfZeus(exact, integer) {
  const board = max => ({ score, stats }) => integer(score, 0, max) && exact(stats);
  return {
    liveModes: {
      'pantheon-v1': {
        max: R.seats,
        validate: (s, prev) => validState(s, prev),
        validateEvent: (e, prev) => validEvent(e, prev),
        shared: {
          initial: seed => hubInitial(seed),
          presence: guard(presence, () => undefined),
          tick: guard(tick, () => false),
          reduce: guard(reduce, w => w),
        },
      },
    },
    boards: { 'life-v1': board(LIMITS.best), 'pantheon-v1': board(R.maxScore) },
    slots: { auto: { 1: validRecord } },
  };
}
