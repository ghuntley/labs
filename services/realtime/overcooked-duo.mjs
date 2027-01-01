// Overclocked Kitchen co-op. The hub runs the same kitchen simulation and
// autopilot chef as offline play. Browsers send where their chef stands and
// which buttons they pressed; items, orders, fire and score are decided here.
import { hub, duo, validPacket, LIVE } from '../../games/overcooked-duo/core/live.js';
import { validRecord, boardId } from '../../games/overcooked-duo/core/records.js';
import { LEVELS } from '../../games/overcooked-duo/core/levels.js';
import { T } from '../../games/overcooked-duo/core/tuning.js';

export function overcookedDuo(exact, integer) {
  // A fault in one kitchen must never disturb the shared hub.
  const guard = (fn, fallback) => (w, ...rest) => {
    try { return fn(w, ...rest); } catch { return fallback(w); }
  };
  const board = ({ score, stats }) => integer(score, 0, T.maxScore) && exact(stats);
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
    modes: {
      [LIVE.room]: {
        min: 2, max: 2, durationMs: 60 * 60_000,
        validate: s => validPacket(s),
        match: {
          initial: duo.initial,
          act: guard(duo.act, m => { m.done = true; }),
          view: (m, id) => duo.view(m, id),
          forfeit: guard(duo.forfeit, m => { m.done = true; }),
          finished: duo.finished,
        },
      },
    },
    boards: Object.fromEntries([...LEVELS.map((_, i) => boardId(i)), 'live-v1'].map(id => [id, board])),
    slots: { auto: { 1: validRecord } },
  };
}
