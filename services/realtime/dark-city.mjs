import { ECHO, SHIFT, R, int, echo, shift, validEcho, validShift, validEvent, validSave } from '../../games/dark-city/js/core/rules.js';

// Dark City: two live worlds for up to six.
// echo-v1: each player follows their own story. The hub keeps the shared Will,
// rate-limits help and raises tremors the group resists together.
// shift-v1: Midnight Shift. The hub owns the clock and the twelve buildings.
const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
const world = m => ({
  initial: seed => m.initial(seed),
  presence: guard((w, seats, now) => m.presence(w, seats, now), () => undefined),
  tick: guard((w, now) => m.tick(w, now), () => false),
  reduce: guard((w, s, p, c) => m.reduce(w, s, p, c), w => w),
});

export function darkCity(exact) {
  const board = ({ score, stats }) => int(score, 0, R.maxScore) && exact(stats);
  return {
    liveModes: {
      [ECHO]: { max: R.seats, validate: validEcho, validateEvent: validEvent, shared: world(echo) },
      [SHIFT]: { max: R.seats, validate: validShift, validateEvent: validEvent, shared: world(shift) },
    },
    boards: { [ECHO]: board, [SHIFT]: board },
    slots: { auto: { 1: validSave } },
  };
}
