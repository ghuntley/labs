import { hub, validPacket, LIVE } from '../../games/ask-the-ai/js/room.js';
import { validRecord, LIMITS } from '../../games/ask-the-ai/js/records.js';

// Great Question! press conferences. The hub referees shared composure, the
// clock, capped scores, follow-ups, filibusters, rate limits and Frenzy.
// Each browser runs and judges its own stream of dodges.
export function askTheAi(exact, integer) {
  // A fault in one press room must never disturb the shared hub.
  const guard = (fn, fallback) => (w, ...rest) => {
    try { return fn(w, ...rest); } catch { return fallback(w); }
  };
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
    boards: {
      'season-v1': ({ score, stats }) => integer(score, 0, LIMITS.best) && exact(stats),
      'press-v1': ({ score, stats }) => integer(score, 0, LIVE.maxScore) && exact(stats),
    },
    slots: { auto: { 1: validRecord } },
  };
}
