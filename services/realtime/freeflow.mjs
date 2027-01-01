import { NET, duel, coop, validState, validEvent } from '../../games/freeflow/js/referee.js';

// Freeflow live play. Each browser moves its own fighter. The hub owns health,
// rounds and wins in duels, and foe health, waves and leadership in co-op.
// A fault in one arena must never disturb the shared hub.
const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
const room = (rules, max) => ({
  max, validate: validState, validateEvent: validEvent,
  shared: {
    initial: seed => rules.initial(seed),
    presence: guard(rules.presence, () => undefined),
    tick: guard(rules.tick, () => false),
    reduce: guard(rules.reduce, w => w),
  },
});

export function freeflow(exact, integer) {
  const max = 9_999_999;
  const fields = { duel: max, ginyu: max, juniors: max, endless: max, cleared: 7, combo: 99999, kos: 1e8, wins: 1e7, runs: 1e7, liveWins: 1e7, liveWaves: 1e7 };
  const board = ({ score, stats }) => integer(score, 1, max) && exact(stats);
  return {
    liveModes: { [NET.duelMode]: room(duel, NET.duelSeats), [NET.coopMode]: room(coop, NET.coopSeats) },
    boards: { 'duel-v1': board, 'ginyu-v1': board, 'juniors-v1': board, 'endless-v1': board },
    slots: { auto: { 1: d => exact(d, ...Object.keys(fields)) && Object.entries(fields).every(([k, hi]) => integer(d[k], 0, hi)) } },
  };
}
