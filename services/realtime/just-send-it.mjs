import { CUP, initial, presence, reduce, tick, validPose, validEmote } from '../../games/just-send-it/js/cup.js';

// Just Send It!: rolling live races. The hub owns the round clock and seed,
// referees contested crowns and the shared storm cloud, and keeps capped
// standings. Each client simulates its own racer.
export function justSendIt(exact, integer) {
  // A reducer fault must never disturb the shared hub.
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const caps = { best: CUP.maxScore, races: 1e6, wins: 1e6, sends: 1e8, chain: 1e5, crowns: 1e7, medals: 4095 };
  return {
    liveModes: {
      'cup-v1': {
        max: CUP.seats,
        validate: validPose,
        validateEvent: validEmote,
        shared: { initial, presence: guard(presence, () => undefined), tick: guard(tick, () => false), reduce: guard(reduce, w => w) },
      },
    },
    boards: { 'glory-v1': ({ score, stats }) => integer(score, 0, CUP.maxScore) && exact(stats) },
    slots: { auto: { 1: d => exact(d, ...Object.keys(caps)) && Object.entries(caps).every(([k, max]) => integer(d[k], 0, max)) && d.wins <= d.races } },
  };
}
