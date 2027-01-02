import { R, MODE, BOARD, initial, presence, tick, reduce, validState, validEvent, validSave } from '../../games/ready-player-one/core/live.js';

// Ready Player One. Each client plays its own campaign; the hub owns the world
// boss clock, its health and each hunter's share of the damage.
export function readyPlayerOne(exact, integer) {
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
