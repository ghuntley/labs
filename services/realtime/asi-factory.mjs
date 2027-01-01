import { C, MODE, initial, presence, reduce, tick, validState } from '../../games/asi-factory/js/concord.js';
import { validSave, TIME_BOARD } from '../../games/asi-factory/js/record.js';

// Mindforge. Each mind keeps its own factory; the hub referees the shared
// Concord: Harbinger sieges, resonance strikes and supply pods.
const guard = (fn, fallback) => (w, ...rest) => {
  try { return fn(w, ...rest); } catch { return fallback(w); }
};

export function asiFactory(exact, integer) {
  return {
    liveModes: {
      [MODE]: {
        max: C.seats,
        validate: (s, prev) => validState(s, prev),
        shared: {
          initial: seed => initial(seed),
          presence: guard(presence, () => undefined),
          tick: guard(tick, () => false),
          reduce: guard(reduce, w => w),
        },
      },
    },
    // dominion-v1: TIME_BOARD minus seconds of play to take the Throne.
    boards: { 'dominion-v1': ({ score, stats }) => integer(score, 1, TIME_BOARD - 300) && exact(stats) },
    slots: { auto: { 1: validSave } },
  };
}
