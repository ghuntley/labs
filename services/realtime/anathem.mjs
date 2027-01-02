import { ARENA_MODE, ROAD_MODE, BOARDS, MAX_SCORE, arenaRoom, roadRoom, validArena, validRoad, validEmote } from '../../games/anathem/core/net.js';
import { validSave } from '../../games/anathem/core/save.js';

// Anathem. The hub referees the Periklyne, where Rhetors and Incanters race to
// study and then answer in Dialog. On the road it only keeps a shared tally
// and remembers who reached each source first.
export function anathem(exact, integer) {
  // A simulation fault must never take the shared hub down.
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const board = ({ score, stats }) => integer(score, 0, MAX_SCORE) && exact(stats);
  return {
    liveModes: {
      [ARENA_MODE]: {
        max: 8, validate: (s, prev) => validArena(s, prev),
        shared: { initial: seed => arenaRoom.initial(seed), presence: guard(arenaRoom.presence, () => undefined), tick: guard(arenaRoom.tick, () => false), reduce: guard(arenaRoom.reduce, w => w) },
      },
      [ROAD_MODE]: {
        max: 8, validate: (s, prev) => validRoad(s, prev), validateEvent: (e, prev) => validEmote(e, prev),
        shared: { initial: () => roadRoom.initial(), presence: guard(roadRoom.presence, () => undefined), reduce: guard(roadRoom.reduce, w => w) },
      },
    },
    boards: { [BOARDS.chapter]: board, [BOARDS.arena]: board },
    slots: { auto: { 1: d => validSave(d) } },
  };
}
