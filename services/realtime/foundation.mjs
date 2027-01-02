import { MODE, SEATS, initial, presence, tick, reduce, validState, validEvent } from '../../games/foundation/core/net.js';
import { validSave } from '../../games/foundation/core/save.js';

// Foundation's Convocation. The hub runs one shared Galaxy per room and owns
// Insight, interventions, crisis votes and forecasts.
export function foundation(exact, integer) {
  // A simulation fault must never take the shared hub down.
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  return {
    liveModes: { [MODE]: {
      max: SEATS,
      validate: (s, prev) => validState(s, prev),
      validateEvent: (e, prev) => validEvent(e, prev),
      shared: { initial: seed => initial(seed), presence: guard(presence, () => undefined), tick: guard(tick, () => false), reduce: guard(reduce, w => w) },
    } },
    boards: { [MODE]: ({ score, stats }) => integer(score, 0, 999_999) && exact(stats) },
    slots: { auto: { 1: d => validSave(d) } },
  };
}
