import { T } from '../../games/integral-trees/core/tuning.js';
import { MODE, initial, presence, tick, reduce, validState } from '../../games/integral-trees/core/net.js';
import { BOARDS, LIMITS, validSave } from '../../games/integral-trees/core/save.js';

// The Integral Trees skirmish. While one rider flies alone the room sleeps.
// With two or more, the hub runs the match: bots, standards, structures,
// health and credit. Each client flies its own rider and reports its hits.
export function integralTrees(exact, integer) {
  // A simulation fault must never take the shared hub down.
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const board = ({ score, stats }) => integer(score, 0, LIMITS.score) && exact(stats);
  return {
    liveModes: { [MODE]: {
      max: T.seats,
      validate: (s, prev) => validState(s, prev),
      shared: { initial: seed => initial(seed), presence: guard(presence, () => undefined), tick: guard(tick, () => false), reduce: guard(reduce, w => w) },
    } },
    boards: { [BOARDS.story]: board, [BOARDS.war]: board },
    slots: { auto: { 1: validSave } },
  };
}
