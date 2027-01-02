import { MODE, BOARD, PURGE_BOARD, N, initial, presence, tick, reduce, validState, validEvent, validSave, validScore } from '../../games/eisenhorn/core/net.js';

// Eisenhorn's live Conclave. The hub owns the shared Resolve meter and the
// health of every foe in the co-op Purge. Campaign co-op relays casual hits.
export function eisenhorn() {
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  return {
    liveModes: { [MODE]: {
      max: N.seats,
      validate: (s, prev) => validState(s, prev),
      validateEvent: (e, prev) => validEvent(e, prev),
      shared: { initial: seed => initial(seed), presence: guard(presence, () => undefined), tick: guard(tick, () => false), reduce: guard(reduce, w => w) },
    } },
    boards: { [BOARD]: validScore, [PURGE_BOARD]: validScore },
    slots: { auto: { 1: validSave } },
  };
}
