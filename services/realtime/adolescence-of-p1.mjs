import { MODE, N, initial, presence, tick, reduce, validState, validEvent, validSave } from '../../games/adolescence-of-p1/core/net.js';

// The Adolescence of P-1 live link. Objectives finished by anyone in the room
// build a shared charge, and co-op players grow one network on a shared map.
// The hub owns the charge, the map, purges and co-op credit.
export function adolescenceOfP1(exact, integer) {
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const board = ({ score, stats }) => integer(score, 0, N.maxScore) && exact(stats);
  return {
    liveModes: { [MODE]: {
      max: N.seats,
      validate: (s, prev) => validState(s, prev),
      validateEvent: (e, prev) => validEvent(e, prev),
      shared: { initial: seed => initial(seed), presence: guard(presence, () => undefined), tick: guard(tick, () => false), reduce: guard(reduce, w => w) },
    } },
    boards: { 'chapter-v1': board, 'coop-v1': board },
    slots: { auto: { 1: validSave } },
  };
}
