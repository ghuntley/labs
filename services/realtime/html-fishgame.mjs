import { MODE, SEATS, initial, presence, tick, reduce, validPacket, validEvent } from '../../games/html-fishgame/js/tide.js';
import { validSave, MAX_SCORE } from '../../games/html-fishgame/js/save.js';

// html_fishgame: up to six anglers share one cove. The hub owns the health of
// every shared fish, the tide meter, King Krab and the drifting hot spot,
// using the same rules as offline play. Each browser moves its own angler,
// steers the fish it landed and judges the blows that reach it.
const guard = (fn, fallback) => (w, ...rest) => {
  try { return fn(w, ...rest); } catch { return fallback(w); }
};

export function htmlFishgame(exact, integer) {
  return {
    liveModes: {
      [MODE]: {
        max: SEATS,
        validate: validPacket,
        validateEvent: validEvent,
        shared: {
          initial: seed => initial(seed),
          presence: guard(presence, () => undefined),
          tick: guard(tick, () => false),
          reduce: guard(reduce, w => w),
        },
      },
    },
    // coins earned in one session
    boards: { 'haul-v1': ({ score, stats }) => integer(score, 0, MAX_SCORE) && exact(stats) },
    slots: { auto: { 1: validSave } },
  };
}
