import { MODE, R, initial, presence, tick, reduce, validState, validEvent, validSave } from '../../games/cryptonomicon/core/net.js';

// Cryptonomicon's Societas. Readers share where they are in the book and pass
// intel. In the Golgotha Dig the hub owns caches, rivals, AI partners and score.
export function cryptonomicon(exact, integer) {
  // A fault here must never take the shared hub down.
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  return {
    liveModes: { [MODE]: {
      max: R.seats,
      validate: (s, prev) => validState(s, prev),
      validateEvent: (e, prev) => validEvent(e, prev),
      shared: { initial: seed => initial(seed), presence: guard(presence, () => undefined), tick: guard(tick, () => false), reduce: guard(reduce, w => w) },
    } },
    boards: { [MODE]: ({ score, stats }) => integer(score, 0, 9_999_999) && exact(stats) },
    slots: { auto: { 1: d => validSave(d) } },
  };
}
