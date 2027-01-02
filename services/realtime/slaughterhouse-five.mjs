import { DRIFT, PAGE, BOARD_STORY, BOARD_PAGE, NET, drift, pages, validDrift, validPage, validEvent, validSave } from '../../games/slaughterhouse-five/core/net.js';

// Slaughterhouse-Five. In the story the hub owns the shared glow that opens a
// window on time for everyone, and rate-limits the lights travellers send. In
// All at Once it owns the page clock, every fragment and the scores.
export function slaughterhouseFive(exact, integer) {
  // A reducer fault must never take the shared hub down.
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const safe = R => ({ initial: seed => R.initial(seed), presence: guard(R.presence, () => undefined), tick: guard(R.tick, () => false), reduce: guard(R.reduce, w => w) });
  const board = ({ score, stats }) => integer(score, 0, NET.maxScore) && exact(stats);
  return {
    liveModes: {
      [DRIFT]: { max: NET.seats, validate: validDrift, validateEvent: validEvent, shared: safe(drift) },
      [PAGE]: { max: NET.seats, validate: validPage, validateEvent: validEvent, shared: safe(pages) },
    },
    boards: { [BOARD_STORY]: board, [BOARD_PAGE]: board },
    slots: { auto: { 1: validSave } },
  };
}
