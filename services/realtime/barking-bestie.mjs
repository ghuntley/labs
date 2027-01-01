import { K, MODE, initial, presence, reduce, tick, validState } from '../../games/barking-bestie/js/pack.js';
import { validSave, validRank } from '../../games/barking-bestie/js/save.js';

// My Barking Bestie. Each dog keeps its own idle progress; the hub referees
// the shared pack: Rift Raids, the howl chorus, tossed bones and emotes.
const guard = (fn, fallback) => (w, ...rest) => {
  // A reducer fault must never take the shared hub down.
  try { return fn(w, ...rest); } catch { return fallback(w); }
};

export function barkingBestie(exact) {
  return {
    liveModes: {
      [MODE]: {
        max: K.seats,
        validate: s => validState(s),
        shared: {
          initial: seed => initial(seed),
          presence: guard(presence, () => undefined),
          tick: guard(tick, () => false),
          reduce: guard(reduce, w => w),
        },
      },
    },
    // climb-v1: difficulty * 1000 + highest boss beaten in one life.
    boards: { 'climb-v1': ({ score, stats }) => validRank(score) && exact(stats) },
    slots: { auto: { 1: d => { try { return validSave(d); } catch { return false; } } } },
  };
}
