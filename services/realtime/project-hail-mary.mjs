import { MODE, LIVE, initial, presence, tick, reduce, validState, validEvent } from '../../games/project-hail-mary/core/net.js';
import { validSave } from '../../games/project-hail-mary/core/save.js';

// Project Hail Mary: a two-seat co-op crew whose puzzles the hub referees.
export function projectHailMary(exact, integer) {
  // A rules fault must never take the shared hub down.
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  return {
    liveModes: { [MODE]: {
      max: LIVE.seats,
      validate: (s, prev) => validState(s, prev),
      validateEvent: (e, prev) => validEvent(e, prev),
      shared: { initial: seed => initial(seed), presence: guard(presence, () => undefined), tick: guard(tick, () => false), reduce: guard(reduce, w => w) },
    } },
    boards: { [MODE]: ({ score, stats }) => integer(score, 0, 9999999) && exact(stats) },
    slots: { auto: { 1: d => validSave(d) } },
  };
}
