import { MODE, BOARD, LIM, initial, presence, reduce, validState, validEvent, validSave } from '../../games/house-of-leaves/core/net.js';

// House of Leaves: up to four readers share one expedition. The hub keeps a
// bounded ledger per occupied scene (objectives, steps, damage per attacker),
// relays revives and fills one beacon for the whole room.
const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };

export function houseOfLeaves(exact, integer) {
  return {
    liveModes: { [MODE]: {
      max: LIM.seats,
      validate: (s, prev) => validState(s, prev),
      validateEvent: (e, prev) => validEvent(e, prev),
      shared: { initial: () => initial(), presence: guard(presence, () => undefined), reduce: guard(reduce, w => w) },
    } },
    boards: { [BOARD]: ({ score, stats }) => integer(score, 0, 9_999_999) && exact(stats) },
    // One bookmark for the whole book. Conflicts are chosen between, never merged.
    slots: { auto: { 1: validSave } },
  };
}
