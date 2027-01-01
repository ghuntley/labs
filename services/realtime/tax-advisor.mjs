import { F } from '../../games/tax-advisor/src/tuning.js';
import { initial, presence, reduce, tick, validPacket } from '../../games/tax-advisor/src/firm.js';

// Filing Frenzy. Up to four advisors share one firm. The hub checks every
// verdict against the answer key and owns the wave, surges, passes and cover.
export const firmRoom = {
  max: F.maxSeats,
  validate: validPacket,
  shared: { initial, presence, reduce, tick },
};
