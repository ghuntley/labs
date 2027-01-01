import { C, validState, createCircle, join, part, advance, apply, publish } from '../../games/nd-journey/js/circle.js';
import { validRecord, LIMITS } from '../../games/nd-journey/js/records.js';

// Higher Dimensions. The hub keeps the Circle's clock, course seeds, arrival
// order, the contested pie and the shared haze. Each client walks its own
// traveller through the same generated R^n course.

const inner = new WeakMap();
const show = view => Object.assign(view, publish(inner.get(view)));
// A fault in one room must never take the shared hub down.
const guard = (fn, fallback) => (view, ...rest) => { try { return fn(view, inner.get(view), ...rest); } catch { return fallback(view); } };

export function ndJourney(exact, integer) {
  return {
    liveModes: {
      'circle-v1': {
        max: C.seats,
        validate: validState,
        // Emotes from a fixed palette, rationed by a forward counter.
        validateEvent: (e, prev) => exact(e, 'n', 'e') && integer(e.n, (prev?.n ?? 0) + 1, 1e6) && integer(e.e, 0, 5),
        shared: {
          initial(seed) { const view = {}; const w = createCircle(seed, Date.now()); w.fresh = true; inner.set(view, w); return show(view); },
          presence: guard((view, w, seats, now) => {
            if (w.fresh) { delete w.fresh; Object.assign(w, createCircle(w.seed, now)); }
            for (const p of [...w.players]) if (!seats.some(s => s.seatId === p.id)) part(w, p.id);
            for (const s of seats) join(w, s.seatId, now).on = s.online;
            advance(w, now); show(view);
          }, () => undefined),
          tick: guard((view, w, now) => { if (!advance(w, now)) return false; show(view); return true; }, () => false),
          reduce: guard((view, w, s, prev, { seatId, now }) => { apply(w, seatId, s, now); return show(view); }, view => view),
        },
      },
    },
    boards: { 'drift-v1': ({ score, stats }) => integer(score, 0, LIMITS.endless) && exact(stats) },
    slots: { auto: { 1: validRecord } },
  };
}
