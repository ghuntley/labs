import { MODE, BOARD, R, initial, presence, tick, reduce, validState, validEvent, validSave } from '../../games/service-model/js/rules.js';

// Service Model's duty rota. The hub owns the shared mutual-aid meter, the
// commendation it pays out and which odd jobs have been done. Each client
// plays its own chapter.
export function serviceModel(exact, integer) {
  // A reducer fault must never take the shared hub down.
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  return {
    liveModes: { [MODE]: {
      max: R.seats,
      validate: (s, prev) => validState(s, prev),
      validateEvent: (e, prev) => validEvent(e, prev),
      shared: { initial: seed => initial(seed), presence: guard(presence, () => undefined), tick: guard(tick, () => false), reduce: guard(reduce, w => w) },
    } },
    boards: { [BOARD]: ({ score, stats }) => integer(score, 0, R.maxScore) && exact(stats) },
    slots: { auto: { 1: d => validSave(d) } },
  };
}
