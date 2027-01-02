import { CIC, RUN, BOARD_STORY, BOARD_RUN, NET, cic, run, validCic, validRun, validEvent, validSave } from '../../games/snow-crash/core/net.js';

// Snow Crash. On the CIC network the hub owns the shared uplink charge, surges
// and the damage partners share in one fight. In Street Run it owns the race
// clock, contested hypercards and finishing order. Clients simulate movement.
export function snowCrash(exact, integer) {
  // A reducer fault must never take the shared hub down.
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const safe = R => ({ initial: seed => R.initial(seed), presence: guard(R.presence, () => undefined), tick: guard(R.tick, () => false), reduce: guard(R.reduce, w => w) });
  const board = ({ score, stats }) => integer(score, 0, NET.maxScore) && exact(stats);
  return {
    liveModes: {
      [CIC]: { max: NET.seats, validate: validCic, validateEvent: validEvent, shared: safe(cic) },
      [RUN]: { max: NET.seats, validate: validRun, validateEvent: validEvent, shared: safe(run) },
    },
    boards: { [BOARD_STORY]: board, [BOARD_RUN]: board },
    slots: { auto: { 1: validSave } },
  };
}
