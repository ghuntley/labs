import * as cove from '../../games/monkey-island/js/cove.js';
import { COVE } from '../../games/monkey-island/js/tuning.js';

// The Jinx of Gibber Isle. Poses are casual; the hub referees duels, invitations and hint bottles.
// Only indices into fixed tables cross the wire, never free text.
export function coveRoom(exact, integer) {
  const words = f => Array.isArray(f) && f.length === 2 && f.every(w => integer(w, 0, 0xffffffff));
  const run = r => r === null || (exact(r, 'backs', 'f', 'hints', 'jabs', 'losses', 'room', 'secs', 'seen') && words(r.f) &&
    integer(r.room, 0, COVE.rooms - 1) && integer(r.jabs, 0, 0xffff) && integer(r.backs, 0, 0xffff) && integer(r.seen, 0, 63) &&
    integer(r.hints, 0, 999) && integer(r.losses, 0, 999) && integer(r.secs, 0, 359999));
  return {
    liveModes: { 'cove-v1': {
      max: COVE.maxSeats,
      validate: cove.validPose,
      validateEvent: cove.validEmote,
      shared: { initial: cove.initial, presence: cove.presence, reduce: cove.reduce, tick: cove.tick },
    } },
    boards: { 'renown-v1': ({ score, stats }) => integer(score, 0, 5000) && exact(stats) },
    slots: { auto: { 1: d => exact(d, 'best', 'run', 'wins') && integer(d.best, 0, 5000) && integer(d.wins, 0, 1e6) && run(d.run) } },
  };
}
