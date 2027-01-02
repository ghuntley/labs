import { PARTY, BRAWL, RUSH, BOARDS, NET, party, brawl, rush, validParty, validBrawl, validRush, validEvent, validSave } from '../../games/shrek-the-third/core/net.js';

// Shrek the Third: companions across the story fill a shared spirit meter, up to four
// players hold the swamp together and up to six race for onions. The hub owns the
// meter, the waves, foe health, onion claims and the clocks.
export function shrekTheThird(exact, integer) {
  // A reducer fault must never take the shared hub down.
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const mode = (max, valid, r) => ({
    max, validate: (s, prev) => valid(s, prev), validateEvent: (e, prev) => validEvent(e, prev),
    shared: { initial: seed => r.initial(seed), presence: guard(r.presence, () => undefined), tick: guard(r.tick, () => false), reduce: guard(r.reduce, w => w) },
  });
  const board = max => ({ score, stats }) => integer(score, 0, max) && exact(stats);
  return {
    liveModes: { [PARTY]: mode(NET.partySeats, validParty, party), [BRAWL]: mode(NET.brawlSeats, validBrawl, brawl), [RUSH]: mode(NET.rushSeats, validRush, rush) },
    boards: { [BOARDS.story]: board(NET.maxScore), [BOARDS.brawl]: board(NET.maxScore), [BOARDS.rush]: board(NET.maxScore) },
    slots: { auto: { 1: validSave } },
  };
}
