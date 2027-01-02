import { MODE, BOARD, RUMBLE_BOARD, N, initial, presence, tick, reduce, validState, validEvent, validSave, validScore } from '../../games/shrek-2/core/net.js';

// Shrek 2's travelling party. The hub owns the shared cheer meter and the
// health of every foe in the co-op Royal Rumble. Story co-op relays casual hits.
export function shrek2() {
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  return {
    liveModes: { [MODE]: {
      max: N.seats,
      validate: (s, prev) => validState(s, prev),
      validateEvent: (e, prev) => validEvent(e, prev),
      shared: { initial: seed => initial(seed), presence: guard(presence, () => undefined), tick: guard(tick, () => false), reduce: guard(reduce, w => w) },
    } },
    boards: { [BOARD]: validScore, [RUMBLE_BOARD]: validScore },
    slots: { auto: { 1: validSave } },
  };
}
