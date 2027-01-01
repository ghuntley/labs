import { MODE, SEATS, initial, presence, tick, reduce, validPacket, validEvent } from '../../games/flickerbeams/js/wire.js';
import { validSave } from '../../games/flickerbeams/js/save.js';
import { T } from '../../games/flickerbeams/js/tuning.js';

// Princess Flickerbeams: up to four share one expedition. The hub runs the
// same simulation as offline play once two are present, and owns foes,
// wardens, gates and shared progress. Each browser moves its own princess
// and judges the blows that land on her.
const guard = (fn, fallback) => (w, ...rest) => {
  try { return fn(w, ...rest); } catch { return fallback(w); }
};

export function flickerbeams(exact, integer) {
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
    boards: { 'radiance-v1': ({ score, stats }) => integer(score, 0, T.maxScore) && score % 10 === 0 && exact(stats) },
    slots: { auto: { 1: validSave } },
  };
}
