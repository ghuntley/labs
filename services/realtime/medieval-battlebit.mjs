// Bannerbreak: up to eight players share one conquest battle filled with bots.
// The hub runs the same simulation as offline play and owns soldiers, health,
// banners, tickets, engines and destruction. Each browser moves its own
// soldier and reports bounded, numbered hits that the hub checks and budgets.
import { MODE, SEATS, initial, presence, tick, reduce, fault, validPacket, validEvent } from '../../games/medieval-battlebit/core/wire.js';
import { validSave } from '../../games/medieval-battlebit/core/save.js';
import { T } from '../../games/medieval-battlebit/core/tuning.js';

// A fault in one battle must never disturb the shared hub.
const guard = (fn, fallback) => (w, ...rest) => {
  try { return fn(w, ...rest); } catch {
    try { fault(w); } catch { /* leave the battle closed */ }
    return fallback(w);
  }
};

export function medievalBattlebit(exact, integer) {
  return {
    liveModes: {
      [MODE]: {
        max: SEATS,
        validate: validPacket,
        validateEvent: validEvent,
        shared: {
          initial: seed => initial(seed),
          presence: guard(presence, () => undefined),
          tick: guard(tick, () => true),
          reduce: guard(reduce, w => w),
        },
      },
    },
    boards: { 'valor-v1': ({ score, stats }) => integer(score, 0, T.maxScore) && exact(stats) },
    slots: { auto: { 1: validSave } },
  };
}
