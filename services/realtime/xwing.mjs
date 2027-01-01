import { R } from '../../games/xwing/core/battle.js';
import { MODE, initial, presence, tick, reduce, validState, validEvent } from '../../games/xwing/core/net.js';

// X-Wing Squadron co-op. While one pilot flies alone the room sleeps. With two
// or more, the hub flies the enemies and owns objectives, health and credit.
// Each client flies its own fighter and resolves incoming fire.
export function xwing(exact, integer) {
  // A simulation fault must never take the shared hub down.
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const n = max => v => integer(v, 0, max);
  const fields = { best: n(9_999_999), cleared: n(7), kills: n(100_000_000), battles: n(10_000_000), wins: n(10_000_000) };
  return {
    liveModes: { [MODE]: {
      max: R.seats,
      validate: (s, prev) => validState(s, prev),
      validateEvent: (e, prev) => validEvent(e, prev),
      shared: { initial: seed => initial(seed), presence: guard(presence, () => undefined), tick: guard(tick, () => false), reduce: guard(reduce, w => w) },
    } },
    boards: { [MODE]: ({ score, stats }) => integer(score, 0, 9_999_999) && exact(stats) },
    slots: { auto: { 1: d => exact(d, ...Object.keys(fields)) && Object.entries(fields).every(([k, ok]) => ok(d[k])) } },
  };
}
