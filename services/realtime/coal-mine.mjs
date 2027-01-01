// Hard Graft: one shared pit per crew. The hub owns the coal in the faces,
// loose lumps and the crew wagon, using the same rules as offline play.
import * as pit from '../../games/coal-mine/js/pit.js';
import { BOUNDS } from '../../games/coal-mine/js/mine.js';

const KEYS = ['x', 'z', 'r', 'a', 'k', 'l', 'h', 'n', 'q'];
const cm = (m) => Math.round(m * 100);

export function coalRoom(exact, integer) {
  return {
    max: pit.PIT.maxSeats,
    // x,z in cm; r yaw in centiradians; a action; k carried kg (tenths); l lean %;
    // h seat being helped; n count of ops issued; q the newest unconfirmed ops.
    validate(s, prev) {
      if (!exact(s, ...KEYS)) return false;
      if (!integer(s.x, cm(BOUNDS.x0), cm(BOUNDS.x1)) || !integer(s.z, cm(BOUNDS.z0), cm(BOUNDS.z1))) return false;
      if (!integer(s.r, -315, 315) || !integer(s.a, 0, 15) || !integer(s.k, 0, 4000) || !integer(s.l, -100, 100)) return false;
      if (!integer(s.h, 0, 1e9)) return false;
      if (!Array.isArray(s.q) || s.q.length > pit.PIT.maxOps || !s.q.every(pit.validOp)) return false;
      const done = prev ? prev.n : 0;
      return integer(s.n, done, Math.min(pit.PIT.maxOp, done + s.q.length));
    },
    // 0 swing, 1 wave, 2 help up, 3 sigh. Cosmetic or consensual only.
    validateEvent: (e, prev) => exact(e, 'n', 't', 'v') && integer(e.n, (prev ? prev.n : 0) + 1, 1e9) && integer(e.t, 0, 3) && integer(e.v, 0, 1e9),
    shared: { initial: pit.initial, presence: pit.presence, reduce: pit.reduce, tick: pit.tick },
  };
}

const LIMITS = { scrip: 9999999, kg: 9999999, best: 4000, loads: 999999, lumps: 9999999, falls: 9999999, swings: 99999999, pick: 3, frame: 3, harness: 3, boots: 2, lamp: 2, flask: 2 };
export const coalGame = (exact, integer) => ({
  liveModes: { 'pit-v1': coalRoom(exact, integer) },
  // heaviest single load weighed in during one shift, in tenths of a kg
  boards: { 'load-v1': ({ score, stats }) => integer(score, 1, 4000) && exact(stats) },
  slots: { auto: { 1: (d) => exact(d, ...Object.keys(LIMITS)) && Object.entries(LIMITS).every(([k, max]) => integer(d[k], 0, max)) } },
});
