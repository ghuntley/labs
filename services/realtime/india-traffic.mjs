import { randomInt } from 'node:crypto';
import { MODE, MAX_SEATS, initial, presence, reduce, tick, validState, validEvent } from '../../games/india-traffic/js/rules.js';

// Horn OK Please: up to eight drivers share one city. Drivers report their own
// pose; the hub owns the rotating street events (mangoes, the runaway tow truck
// and sprint gates) and only accepts claims made close to the thing claimed.
// The hub ticks every room in one loop, so a fault here must stay here.
function safeTick(w, now) {
  try { return tick(w, now); } catch { return false; }
}

export const cityRoom = {
  max: MAX_SEATS,
  validate: validState,
  validateEvent: validEvent,
  shared: { initial: () => initial(randomInt(2 ** 32), 2), presence, reduce, tick: safeTick },
};
export const indiaTraffic = { liveModes: { [MODE]: cityRoom } };
