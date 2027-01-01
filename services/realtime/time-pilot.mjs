import { initial, presence, reduce, tick, validPacket, MODE } from '../../games/time-pilot/js/squad.js';
import { T } from '../../games/time-pilot/js/tuning.js';

// Time Pilot: the hub flies the shared sky for a squadron of up to four.
// Pilots report their own pose, hits and losses; the hub owns enemies,
// ordnance, rescues, the mothership and squadron points.
// The hub ticks every room in one loop; never let this sky interrupt the others.
function safeTick(w, now) {
  try { return tick(w, now); } catch { return false; }
}

export function timePilot() {
  const int = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
  const score = ({ score, stats }) => int(score, 0, T.maxScore) && score % 100 === 0 &&
    stats !== null && typeof stats === 'object' && !Array.isArray(stats) && Object.keys(stats).length === 0;
  const keys = ['best', 'squad', 'era', 'rescues'];
  const record = d => d !== null && typeof d === 'object' && !Array.isArray(d) &&
    Object.keys(d).length === keys.length && keys.every(k => Object.hasOwn(d, k)) &&
    int(d.best, 0, T.maxScore) && int(d.squad, 0, T.maxScore) && int(d.era, 0, 4) && int(d.rescues, 0, 1_000_000);
  return {
    liveModes: { [MODE]: { max: T.maxPilots, validate: validPacket, shared: { initial, presence, reduce, tick: safeTick } } },
    boards: { 'solo-v1': score, 'squadron-v1': score },
    slots: { auto: { 1: record } },
  };
}
