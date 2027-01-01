// Golem Duel: each knight fights a warden of their own. The hub only relays
// how far along each duel is, and keeps an opt-in board of fastest kills.

export const MODE = 'ring-v1';
export const BOARD = 'fastest-v1';
const HEALTH = 1500, PHASE_TWO = 750, PIPS = 4;
const MIN_MS = 15000, MAX_MS = 3600000;

const int = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (d, ...keys) => d !== null && typeof d === 'object' && !Array.isArray(d) &&
  Object.keys(d).length === keys.length && keys.every((k) => Object.hasOwn(d, k));
const killTime = (ms) => int(ms, MIN_MS, MAX_MS);

// r attempt, s 0 fighting / 1 won / 2 lost, h warden health, p phase, k pips, t ms, a assisted
export function validState(v, prev) {
  if (!exact(v, 'r', 's', 'h', 'p', 'k', 't', 'a')) return false;
  if (!int(v.r, 1, 1e6) || !int(v.s, 0, 2) || !int(v.h, 0, HEALTH) || !int(v.p, 1, 2) ||
    !int(v.k, 0, PIPS) || !int(v.t, 0, MAX_MS) || !int(v.a, 0, 1)) return false;
  if (v.p === 1 ? v.h <= PHASE_TWO : v.h > PHASE_TWO) return false;
  if (v.s === 1 ? v.h !== 0 || v.k === 0 : v.h === 0 || (v.s === 2) !== (v.k === 0)) return false;
  if (!prev) return true;
  if (v.r !== prev.r) return v.r > prev.r;
  // Within one attempt the warden never heals, time never runs back and an end is final.
  if (v.h > prev.h || v.t < prev.t || v.p < prev.p) return false;
  return prev.s === 0 || (v.s === prev.s && v.h === prev.h && v.t === prev.t);
}

// Highest wins, so the score counts down from the longest allowed duel.
const fastest = ({ score, stats }) => exact(stats) && int(score, MIN_MS, MAX_MS) && killTime(MAX_MS + MIN_MS - score);
const record = (d) => exact(d, 'bestMs', 'wins', 'flawless', 'furthest') && (d.bestMs === 0 || killTime(d.bestMs)) &&
  int(d.wins, 0, 1e6) && int(d.flawless, 0, d.wins) && int(d.furthest, 0, 100);

export function golemDuel() {
  return {
    liveModes: { [MODE]: { max: 8, validate: validState } },
    boards: { [BOARD]: fastest },
    slots: { auto: { 1: record } },
  };
}
