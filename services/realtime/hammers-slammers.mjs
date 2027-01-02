import { MODE, N, initial, presence, tick, reduce, validState, validEvent, validSave } from '../../games/hammers-slammers/core/net.js';

// Hammer's Slammers regiment net. Kills by anyone in the room charge a shared
// fire mission, and in a joint operation the hub moves the attackers and owns
// their health, the firebase and each commander's credit.
export function hammersSlammers(exact, integer) {
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const board = ({ score, stats }) => integer(score, 0, N.maxScore) && exact(stats);
  return {
    liveModes: { [MODE]: {
      max: N.seats,
      validate: (s, prev) => validState(s, prev),
      validateEvent: (e, prev) => validEvent(e, prev),
      shared: { initial: seed => initial(seed), presence: guard(presence, () => undefined), tick: guard(tick, () => false), reduce: guard(reduce, w => w) },
    } },
    boards: { 'chapter-v1': board, 'contract-v1': board, 'op-v1': board },
    slots: { auto: { 1: validSave } },
  };
}
