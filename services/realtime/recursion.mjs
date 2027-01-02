import { MODE, N, initial, presence, tick, reduce, validState, validEvent, validSave } from '../../games/recursion/core/net.js';

// Recursion live echoes. Objectives finished by anyone in the room build a
// shared resonance, and investigators solve one shared case across two
// timelines. The hub owns the meter, the case, its evidence and the credit.
export function recursion(exact, integer) {
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const board = ({ score, stats }) => integer(score, 0, N.maxScore) && exact(stats);
  return {
    liveModes: { [MODE]: {
      max: N.seats,
      validate: (s, prev) => validState(s, prev),
      validateEvent: (e, prev) => validEvent(e, prev),
      shared: { initial: seed => initial(seed), presence: guard(presence, () => undefined), tick: guard(tick, () => false), reduce: guard(reduce, w => w) },
    } },
    boards: { 'chapter-v1': board, 'case-v1': board },
    slots: { auto: { 1: validSave } },
  };
}
