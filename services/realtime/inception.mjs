import { MODE, SEATS, initial, presence, tick, reduce, validPacket, validEvent } from '../../games/inception/js/wire.js';
import { validSave } from '../../games/inception/js/save.js';
import { T, CONTRACTS } from '../../games/inception/js/tuning.js';

// Three Levels Down: up to four share one dream heist. Once two are present
// the hub runs the same simulation as offline play and owns the clock, the
// dream levels, gravity, projections and the kick. Each browser moves its own
// thief and judges the blows aimed at them.
const guard = (fn, fallback) => (w, ...rest) => {
  try { return fn(w, ...rest); } catch { return fallback(w); }
};

export function inception(exact, integer) {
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
    boards: Object.fromEntries(CONTRACTS.map(c => [`${c.id}-v1`, ({ score, stats }) => integer(score, 0, T.maxScore) && score % 10 === 0 && exact(stats)])),
    slots: { auto: { 1: validSave } },
  };
}
