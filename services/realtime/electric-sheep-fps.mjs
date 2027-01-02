import { MODE, N, initial, presence, tick, reduce, validState, validEvent, validSave } from '../../games/electric-sheep-fps/core/net.js';

// Electric Sheep: The Hunt. Objectives finished by anyone in the room fill a
// shared Fusion meter, and hunters in the Night Sweep clear one shared roster
// of enemies. The hub owns the meter, the roster, its health, revives and credit.
export function electricSheepFps(exact, integer) {
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const board = ({ score, stats }) => integer(score, 0, N.maxScore) && exact(stats);
  return {
    liveModes: { [MODE]: {
      max: N.seats,
      validate: (s, prev) => validState(s, prev),
      validateEvent: (e, prev) => validEvent(e, prev),
      shared: { initial: seed => initial(seed), presence: guard(presence, () => undefined), tick: guard(tick, () => false), reduce: guard(reduce, w => w) },
    } },
    boards: { 'chapter-v1': board, 'sweep-v1': board },
    slots: { auto: { 1: validSave } },
  };
}
