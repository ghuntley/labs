// Props and surfaces added by each part of the production. Later packs win.
import base from '../ext/base.js';
import standin from '../ext/standin.js';
import look from '../ext/look.js';
import cast from '../ext/cast.js';
import lanes from '../ext/lanes.js';
import early from '../ext/early.js';
import late from '../ext/late.js';

export const EXT = { base, standin, look, cast, lanes, early, late };
export const PACK_OF = {}, CARS = new Set(), EXTRA = {};
for (const k in EXT) {
  for (const p of EXT[k].props) PACK_OF[p] = k;
  for (const c of EXT[k].cars) CARS.add(c);
  Object.assign(EXTRA, EXT[k].surf);
}
export const packOf = n => PACK_OF[n] || (n.endsWith('_s') && CARS.has(n.slice(0, -2)) ? PACK_OF[n.slice(0, -2)] : null);
export const hasProp = n => !!packOf(n);
// Seat offsets of each vehicle: [driver, passenger, rear left, rear right].
export const SEATS = {};
for (const k in EXT) Object.assign(SEATS, EXT[k].seats || {});
export const seatOf = (car, i = 0) => SEATS[car]?.[i] || [[0.4, -0.25, 0], [-0.4, -0.25, 0], [0.4, -0.25, -0.9], [-0.4, -0.25, -0.9]][i % 4];
