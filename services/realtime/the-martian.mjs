import { MODE, NET, initial, reduce, presence, validState, validEvent, validSave } from '../../games/the-martian/core/net.js';

// The Martian: each player runs their own mission. The hub relays where everyone
// is and owns the shared support meter that pays out supply drops to the room.
export function theMartian(exact, integer) {
  return {
    liveModes: { [MODE]: {
      max: NET.seats,
      validate: (s, prev) => validState(s, prev),
      validateEvent: (e, prev) => validEvent(e, prev),
      shared: {
        initial: () => initial(),
        reduce: (w, s, prev, ctx) => { try { return reduce(w, s, prev, ctx); } catch { return w; } },
        presence: (w, seats) => { try { presence(w, seats); } catch { /* keep going */ } },
      },
    } },
    boards: { [MODE]: ({ score, stats }) => integer(score, 0, 100000) && exact(stats) },
    slots: { auto: { 1: validSave } },
  };
}
