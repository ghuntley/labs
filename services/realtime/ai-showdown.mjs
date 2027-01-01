import { hub, validPacket, LIVE } from '../../games/ai-showdown/js/arena.js';
import { validRecord, LIMITS } from '../../games/ai-showdown/js/records.js';

// Ludicrous Compute co-op. The hub runs the shared arena: chips, Dario and
// his subagents, telegraphs, the clock and both scores. Each browser moves
// its own runner and judges its own footing in telegraphs.
export function aiShowdown(exact, integer) {
  // A fault in one arena must never disturb the shared hub.
  const guard = (fn, fallback) => (w, ...rest) => {
    try { return fn(w, ...rest); } catch { return fallback(w); }
  };
  const board = ({ score, stats }) => integer(score, 0, LIMITS.best) && exact(stats);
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
    boards: { 'cup-v1': board, 'crew-v1': board },
    slots: { auto: { 1: validRecord } },
  };
}
