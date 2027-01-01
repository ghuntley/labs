import { F, initial, presence, reduce, tick, validState } from '../../games/trench-dawn/js/front.js';

// Until First Light: neighbouring posts along one stretch of line. Each
// client keeps its own watch; the hub seats the posts, relays a short list
// of rate-limited signals between neighbours and sends gas and raids down
// the shared front.
export function trenchDawn(exact, integer) {
  // A reducer fault must never take the shared hub down.
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const n = max => v => integer(v, 0, max);
  const fields = { best: n(12000), watches: n(1e6), dawns: n(1e6), saved: n(1e6), longest: n(240), fates: n(255) };
  return {
    liveModes: {
      'line-v1': {
        max: F.seats,
        validate: validState,
        shared: { initial, presence: guard(presence, () => undefined), tick: guard(tick, () => false), reduce: guard(reduce, w => w) },
      },
    },
    boards: { 'watch-v1': ({ score, stats }) => integer(score, 0, 12000) && exact(stats) },
    slots: { auto: { 1: d => exact(d, ...Object.keys(fields)) && Object.entries(fields).every(([k, ok]) => ok(d[k])) && d.dawns <= d.watches && d.saved <= d.watches } },
  };
}
