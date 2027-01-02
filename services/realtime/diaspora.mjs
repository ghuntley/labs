import { MODE, BOARD, RUN_BOARD, N, initial, presence, tick, reduce, validState, validEvent, validSave } from '../../games/diaspora/js/net.js';

// Diaspora: up to six travellers share one trail. Deeds anywhere fill a shared
// meter, and those on the Long Pursuit hold slipping doorways together. The hub
// owns the meter, the waymarks, the clock of each universe and the credit.
export function diaspora(exact, integer) {
  // A reducer fault must never take the shared hub down.
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  return {
    liveModes: { [MODE]: {
      max: N.seats,
      validate: (s, prev) => validState(s, prev),
      validateEvent: (e, prev) => validEvent(e, prev),
      shared: { initial: seed => initial(seed), presence: guard(presence, () => undefined), tick: guard(tick, () => false), reduce: guard(reduce, w => w) },
    } },
    boards: {
      [BOARD]: ({ score, stats }) => integer(score, 0, N.maxScore) && exact(stats),
      [RUN_BOARD]: ({ score, stats }) => integer(score, 0, N.maxRun) && exact(stats),
    },
    slots: { auto: { 1: validSave } },
  };
}
