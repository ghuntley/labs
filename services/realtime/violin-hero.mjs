import { Q, SETLIST, initial, presence, tick, reduce, validState } from '../../games/violin-hero/js/quartet.js';

// Bowstorm live quartet. The hub owns the setlist clock, capped standings,
// shared Harmony and lifts; each client judges its own notes.
const MAX_SCORE = 2_000_000, SLOTS = SETLIST.length * 4;
const LEVELS = ['easy', 'medium', 'hard', 'expert'];

export function violinHero(exact, integer) {
  // A reducer fault must never take the shared hub down.
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const limits = { plays: 10_000_000, notes: 1_000_000_000, streak: 5000, fulls: 10_000_000, gigs: 10_000_000, wins: 10_000_000 };
  const board = ({ score, stats }) => integer(score, 0, MAX_SCORE) && exact(stats);
  return {
    liveModes: { 'quartet-v1': {
      max: Q.seats,
      validate: (s, prev) => validState(s, prev),
      shared: { initial: seed => initial(seed), presence: guard(presence, () => undefined), tick: guard(tick, () => false), reduce: guard(reduce, w => w) },
    } },
    boards: Object.fromEntries(SETLIST.flatMap(([id]) => LEVELS.map(l => [`${id}-${l}-v1`, board]))),
    slots: { auto: { 1: d => exact(d, 'best', 'stars', ...Object.keys(limits)) &&
      Array.isArray(d.best) && d.best.length === SLOTS && d.best.every(v => integer(v, 0, MAX_SCORE)) &&
      typeof d.stars === 'string' && d.stars.length === SLOTS && /^[0-5]+$/.test(d.stars) &&
      Object.entries(limits).every(([k, max]) => integer(d[k], 0, max)) } },
  };
}
