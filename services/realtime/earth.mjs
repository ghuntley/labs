// Down to Earth: one shared survey expedition per live room. The hub owns the
// round clock, the chosen site, first claims on gates and the crew goal.
import * as rules from '../../games/earth/js/rules.js';

export const earthRoom = {
  max: 8,
  validate: (s) => rules.validState(s),
  validateEvent: (e, prev) => rules.validEvent(e, prev),
  shared: {
    initial: (seed) => rules.newWorld(seed),
    presence: rules.presence,
    reduce: (w, s, prev, { seatId, now }) => rules.report(w, seatId, s, now),
    tick: rules.tick,
  },
};
export const earthSave = (d) => d !== null && typeof d === 'object' && !Array.isArray(d) &&
  Object.keys(d).length === 3 && ['best', 'runs', 'atlas'].every((k) => Object.hasOwn(d, k)) &&
  rules.int(d.best, 0, rules.R.maxScore) && rules.int(d.runs, 0, 1_000_000) &&
  typeof d.atlas === 'string' && /^[0-4]{24}$/.test(d.atlas);
