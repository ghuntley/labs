import { ROAD, ARENA, BOARDS, SEATS, MAX, validRoad, validEvent, roadInit, roadReduce, validArena, arenaInit, arenaPresence, arenaTick, arenaReduce } from '../../games/shrek/engine/wire.js';
import { valid } from '../../games/shrek/engine/save.js';

// Shrek: companions on the road share a pot of good deeds. In the co-op
// tournament the hub owns the waves and every foe; each browser moves its own
// hero and judges the blows aimed at them.
export function shrek(exact, integer) {
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const score = ({ score, stats }) => integer(score, 0, MAX.score) && exact(stats);
  return {
    liveModes: {
      [ROAD]: { max: SEATS, validate: validRoad, validateEvent: validEvent, shared: { initial: () => roadInit(), reduce: guard(roadReduce, w => w) } },
      [ARENA]: { max: SEATS, validate: validArena, validateEvent: validEvent,
        shared: { initial: seed => arenaInit(seed), presence: guard(arenaPresence, () => undefined), tick: guard(arenaTick, () => false), reduce: guard(arenaReduce, w => w) } },
    },
    boards: { [BOARDS.story]: score, [BOARDS.arena]: score },
    slots: { auto: { 1: valid } },
  };
}
