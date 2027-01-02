import { MODE, NET, initial, presence, reduce, tick, validState, validEvent } from '../../games/stormlight/core/shared.js';

// Stormlight: up to eight travellers share a Unity meter, lend each other
// Light, and may hold the Oathgate together against hub-run waves.
const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };
const ROW = [9e6, 99, 99, 99, 99, 511, 640, 640, 640, 20];
const TOP = { arc: 15, ch: 640, spheres: 9e6, tonics: 9, kills: 9e7, lore: 9e5, best: 9e6, waves: 9999, perfects: 9e6 };

export function stormlight(exact, integer) {
  const arr = (a, n, f) => Array.isArray(a) && a.length === n && a.every(f);
  return {
    liveModes: { [MODE]: {
      max: NET.seats, validate: validState, validateEvent: validEvent,
      shared: { initial, presence: guard(presence, () => undefined), tick: guard(tick, () => false), reduce: guard(reduce, w => w) },
    } },
    boards: { 'oathgate-v1': ({ score, stats }) => integer(score, 1, 9e6) && exact(stats) },
    // One chronicle. Conflicts are settled by choosing a copy, never merged.
    slots: { auto: { 1: d => exact(d, ...Object.keys(TOP), 'done', 'v', 'h') && Object.entries(TOP).every(([k, hi]) => integer(d[k], 0, hi)) &&
      typeof d.done === 'string' && d.done.length <= 107 && /^[A-Za-z0-9_-]*$/.test(d.done) &&
      arr(d.v, 5, n => integer(n, 0, 99999)) && arr(d.h, 13, r => arr(r, ROW.length, (n, i) => integer(n, 0, ROW[i]))) } },
  };
}
