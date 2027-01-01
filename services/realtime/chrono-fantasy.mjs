// Aeon Requiem: one live world of travellers. The hub runs linked co-op
// battles and the shared Echo raid with the same simulation solo play uses.
import { MODE, MAX_SEATS, validState, validEvent, createWorld, presence, tick, reduce } from '../../games/chrono-fantasy/js/coop.js';
import { validSave } from '../../games/chrono-fantasy/js/state.js';

// One faulty battle must never disturb the other worlds on this hub.
const safeTick = (w, now) => { try { return tick(w, now); } catch { return false; } };
const safeReduce = (w, st, prev, ctx) => { try { return reduce(w, st, prev, ctx); } catch { return w; } };

export function chronoFantasy(exact, integer) {
  return {
    liveModes: { [MODE]: { max: MAX_SEATS, validate: validState, validateEvent: validEvent, shared: { initial: createWorld, presence, tick: safeTick, reduce: safeReduce } } },
    boards: { 'raid-v1': ({ score, stats }) => integer(score, 0, 100000) && exact(stats) },
    // A single chronicle. Conflicts are resolved by choosing one copy, never merged.
    slots: { auto: { 1: validSave } },
  };
}
