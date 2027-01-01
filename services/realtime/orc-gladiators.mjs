import { MODE, SEATS, initial, presence, tick, reduce, recover, validPacket, validEvent } from '../../games/orc-gladiators/js/wire.js';
import { validSave } from '../../games/orc-gladiators/js/save.js';
import { T } from '../../games/orc-gladiators/js/tuning.js';

// Tusk & Chain: up to five gladiators share one pit. The hub runs the same
// simulation as offline play once two are present, and owns foes, waves,
// damage, gold and the crowd. Each browser moves its own gladiator.
// A fault in one pit hands its players back to local play.
const guard = (fn, fallback) => (w, ...rest) => {
  try { return fn(w, ...rest); } catch { try { recover(w); } catch { /* nothing left to do */ } return fallback(w); }
};

export function orcGladiators(exact, integer) {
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
    boards: { 'glory-v1': ({ score, stats }) => integer(score, 0, T.maxScore) && score % 10 === 0 && exact(stats) },
    slots: { auto: { 1: validSave } },
  };
}
