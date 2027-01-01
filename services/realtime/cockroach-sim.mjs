import { initial, presence, reduce, tick } from '../../games/cockroach-sim/js/hub.js';
import { validPacket, MODE } from '../../games/cockroach-sim/js/colony.js';
import { T } from '../../games/cockroach-sim/js/tuning.js';

// Underfoot: the hub keeps the shared larder, forage, feasts and predators
// for a colony of up to six. Each roach reports its own pose and actions.
// One bad colony must never interrupt the hub's shared tick loop.
const guard = (fn, fallback) => (w, ...a) => { try { return fn(w, ...a); } catch { return fallback(w); } };

export function cockroachSim() {
  const int = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
  const plain = o => o !== null && typeof o === 'object' && !Array.isArray(o);
  const score = ({ score, stats }) => int(score, T.maxScore) && plain(stats) && Object.keys(stats).length === 0;
  const keys = ['best', 'colony', 'reached', 'wins', 'secrets'];
  const record = d => plain(d) && Object.keys(d).length === keys.length && keys.every(k => Object.hasOwn(d, k)) &&
    int(d.best, T.maxScore) && int(d.colony, T.maxScore) && int(d.reached, 3) && int(d.wins, 1_000_000) && int(d.secrets, 15);
  return {
    liveModes: { [MODE]: { max: T.maxSeats, validate: validPacket,
      shared: { initial, presence: guard(presence, () => {}), reduce: guard(reduce, w => w), tick: guard(tick, () => false) } } },
    boards: { 'solo-v1': score, 'colony-v1': score },
    slots: { auto: { 1: record } },
  };
}
