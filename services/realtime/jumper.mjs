import { R, story, relay, validStory, validRelay } from '../../games/jumper/js/rules.js';

// Jumper. In `story-v1` each jumper plays their own scene and the hub keeps a shared charge
// and rate-limits aid. In `relay-v1` the hub referees a co-operative rescue: the clock, who
// carries whom, the jump sites the crew shares and the fill-in rescuers.
export function jumper(exact, integer) {
  // A reducer fault must never take the shared hub down.
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const shared = r => ({ initial: seed => r.initial(seed), presence: guard(r.presence, () => undefined), tick: guard(r.tick, () => false), reduce: guard(r.reduce, w => w) });
  const validateEvent = (e, prev) => exact(e, 'n', 'k') && integer(e.n, (prev?.n ?? 0) + 1, 1e9) && integer(e.k, 0, 3);
  const board = ({ score, stats }) => integer(score, 0, 50_000) && exact(stats);
  // at and step: the place in the story to resume from.
  const fields = { at: 255, step: 255, best: 50_000, total: 10_000_000, jumps: 10_000_000, relay: 50_000, saved: 1_000_000 };
  return {
    liveModes: {
      'story-v1': { max: R.seats, validate: validStory, validateEvent, shared: shared(story) },
      'relay-v1': { max: R.seats, validate: validRelay, validateEvent, shared: shared(relay) },
    },
    boards: { 'story-v1': board, 'relay-v1': board },
    slots: { auto: { 1: d => exact(d, ...Object.keys(fields), 'done') && Object.entries(fields).every(([k, max]) => integer(d[k], 0, max)) &&
      Array.isArray(d.done) && d.done.length === 6 && d.done.every(v => integer(v, 0, 2 ** 30 - 1)) } },
  };
}
