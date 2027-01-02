import { MODE, W, initial, presence, tick, reduce, validState, validEvent } from '../../games/electric-sheep/core/net.js';
import { validSheet } from '../../games/electric-sheep/core/rpg.js';

// Electric Sheep. Up to eight hunters share one room. Story players see each
// other's progress and climb Mercer's hill together. At the Flying Wedge
// checkpoint the hub owns the suspect, the shared question budget and the verdict.
export function electricSheep(exact, integer) {
  // A fault here must never take the shared hub down.
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  return {
    liveModes: { [MODE]: {
      max: W.seats,
      validate: s => validState(s),
      validateEvent: (e, prev) => validEvent(e, prev),
      shared: { initial: seed => initial(seed), presence: guard(presence, () => undefined), tick: guard(tick, () => false), reduce: guard(reduce, w => w) },
    } },
    boards: { [MODE]: ({ score, stats }) => integer(score, 0, 9_999_999) && exact(stats) },
    slots: { auto: { 1: d => validSheet(d) } },
  };
}
