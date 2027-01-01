import { hub, validPacket, LIVE } from '../../games/bending-sim/js/arena.js';
import { validRecord, LIMITS } from '../../games/bending-sim/js/records.js';

// Fourfold co-op. The hub runs the same valley simulation and battle as
// offline play: terrain, invaders, foundries, the temple and the score.
// Browsers send bounded stroke commands and mirror the result.
export function bendingSim(exact, integer) {
  // A fault in one valley must never disturb the shared hub.
  const guard = (fn, fallback) => (w, ...rest) => {
    try { return fn(w, ...rest); } catch { return fallback(w); }
  };
  const board = ({ score, stats }) => integer(score, 0, LIMITS.score) && exact(stats);
  return {
    liveModes: {
      [LIVE.mode]: {
        max: LIVE.seats,
        validate: validPacket,
        shared: {
          initial: seed => hub.initial(seed),
          presence: guard(hub.presence, () => undefined),
          tick: guard(hub.tick, () => false),
          reduce: guard(hub.reduce, w => w),
        },
      },
    },
    boards: { 'confluence-v1': board, 'concord-v1': board },
    slots: { auto: { 1: validRecord } },
  };
}
