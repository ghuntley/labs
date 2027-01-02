import { MODE, R, initial, presence, tick, reduce, validState, validEvent } from '../../games/dungeon-crawler-carl/core/net.js';

// Dungeon Crawler Carl: a shared crawl. Each client plays its own chapter; the hub
// owns the shared ratings meter and the periodic World Event boss.
export function dungeonCrawlerCarl(exact, integer) {
  // A reducer fault must never take the shared hub down.
  const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
  const n = max => v => integer(v, 0, max);
  const list = (len, min, max) => v => Array.isArray(v) && v.length <= len && v.every(x => integer(x, min, max));
  const fields = {
    ch: n(48), top: n(48), beat: n(63), run: list(16, 0, 1e6), bag: list(48, 0, 9999), worn: n(2 ** 30), loot: list(40, 0, 255), views: list(3, 0, 9e15), at: list(16, -1e4, 1e7), pts: v => Array.isArray(v) && v.length === 5 && v.every(p => integer(p, 0, 20)),
    gold: n(1e7), kills: n(1e7), deaths: n(1e6), score: n(9_999_999), feats: n(2 ** 30), gear: n(15), done: n(1),
  };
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
