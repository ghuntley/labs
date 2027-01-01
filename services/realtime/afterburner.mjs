import { R, initial, presence, tick, reduce, validState } from '../../games/afterburner/js/rules.js';

// Burn Vector co-op sortie. The hub owns the clock, enemy health, kill credit
// and overdrive; flight and incoming fire are simulated by each client.
function afterburnerRoom(exact, integer) {
  // A reducer fault must never take the shared hub down.
  const guard = (fn, fallback) => (w, ...rest) => {
    try { return fn(w, ...rest); } catch { return fallback(w); }
  };
  return {
    max: R.seats,
    validate: (s, prev) => validState(s, prev),
    // Cosmetic missile salvos: counter and up to eight target ids.
    validateEvent: (e, prev) => exact(e, 'n', 'm') && integer(e.n, (prev?.n ?? 0) + 1, 1e9) &&
      Array.isArray(e.m) && e.m.length >= 1 && e.m.length <= 8 && e.m.every(id => integer(id, 0, R.maxEnemies - 1)),
    shared: {
      initial: seed => initial(seed),
      presence: guard(presence, () => undefined),
      tick: guard(tick, () => false),
      reduce: guard(reduce, w => w),
    },
  };
}

export function afterburner(exact, integer) {
  const n = max => v => integer(v, 0, max);
  const fields = { best: n(99_999_999), unlocked: n(4), kills: n(100_000_000), sorties: n(10_000_000), wins: n(10_000_000) };
  return {
    liveModes: { 'sortie-v1': afterburnerRoom(exact, integer) },
    boards: { 'sortie-v1': ({ score, stats }) => integer(score, 0, 99_999_999) && exact(stats) },
    slots: { auto: { 1: d => exact(d, ...Object.keys(fields)) && Object.entries(fields).every(([k, ok]) => ok(d[k])) } },
  };
}
