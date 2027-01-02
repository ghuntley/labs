import { LINK, SPAR, SIEGE, BOARD_STORY, BOARD_SIEGE, NET, link, spar, siege, validLink, validArena, validEvent, validSave } from '../../games/the-matrix/core/net.js';

// The Matrix. On the broadcast the hub owns the shared signal charge and the
// damage partners share. In sparring and siege it owns health, rounds and waves.
export function theMatrix(exact, integer) {
  // A reducer fault must never take the shared hub down.
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const room = (R, max, validate) => ({ max, validate, validateEvent: validEvent,
    shared: { initial: seed => R.initial(seed), presence: guard(R.presence, () => undefined), tick: guard(R.tick, () => false), reduce: guard(R.reduce, w => w) } });
  const board = ({ score, stats }) => integer(score, 0, NET.maxScore) && exact(stats);
  return {
    liveModes: {
      [LINK]: room(link, NET.linkSeats, validLink),
      [SPAR]: room(spar, NET.sparSeats, validArena),
      [SIEGE]: room(siege, NET.siegeSeats, validArena),
    },
    boards: { [BOARD_STORY]: board, [BOARD_SIEGE]: board },
    slots: { auto: { 1: validSave } },
  };
}
