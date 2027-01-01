// Saved progress. Mirrors the auto/1 validator in services/realtime/registry.mjs.
import { exact, count } from '../../progress.js';

export const MAX_TOUR = 9 * 1900;
export const records = {
  initial: { holes: [0, 0, 0, 0, 0, 0, 0, 0, 0], tour: 0, low: 0, rounds: 0, aces: 0 },
  legacy: () => null,
  valid: d => exact(d, 'holes', 'tour', 'low', 'rounds', 'aces') && Array.isArray(d.holes) && d.holes.length === 9 &&
    d.holes.every(n => count(n, 9)) && count(d.tour, MAX_TOUR) && (d.low === 0 || count(d.low, 81, 9)) &&
    count(d.rounds, 1e6) && count(d.aces, 1e6),
  describe: d => `${d.holes.filter(Boolean).length}/9 holes played · best tour ${d.tour} pts${d.low ? ` · ${d.low} strokes` : ''}`,
};

export function withHole(d, i, strokes, sunk) {
  const holes = d.holes.slice();
  if (sunk && (!holes[i] || strokes < holes[i])) holes[i] = strokes;
  return { ...d, holes, aces: Math.min(1e6, d.aces + (sunk && strokes === 1 ? 1 : 0)) };
}
export function withTour(d, points, strokes) {
  return { ...d, tour: Math.max(d.tour, Math.min(MAX_TOUR, points)), low: d.low ? Math.min(d.low, strokes) : strokes, rounds: Math.min(1e6, d.rounds + 1) };
}
