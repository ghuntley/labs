// What this device remembers between shared checkpoints: the exact line reached and any puzzle left half done.
import { replay } from './play/index.js';

const obj = o => o !== null && typeof o === 'object' && !Array.isArray(o);
const int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;

/** A bookmark is only good while the shared checkpoint it extends still stands. */
export function bookmark(d, mark, chapters) {
  if (!obj(mark) || mark.base !== `${d.ch}:${d.beat}` || mark.ch !== d.ch || !int(mark.beat, d.beat, 511) || !chapters[mark.ch] || mark.beat >= chapters[mark.ch].beats.length) return null;
  return mark;
}
export const markFor = (d, beat) => ({ base: `${d.ch}:${d.beat}`, ch: d.ch, beat });

/** A half-finished puzzle, checked by replaying it. Returns null when it cannot be trusted. */
export function kept(f, puzzle, at) {
  try {
    if (!obj(f) || !puzzle || f.id !== puzzle.id || (at !== undefined && f.at !== at)) return null;
    if (!int(f.i, 0, puzzle.stages.length - 1) || !int(f.seed, 0, 2 ** 32) || !Array.isArray(f.log) || f.log.length > 2000) return null;
    if (!f.log.every(a => Array.isArray(a) && a.length === 4 && a.every(Number.isInteger))) return null;
    const s = replay(puzzle.stages[f.i], { seed: (f.seed + f.i) >>> 0, easy: !!f.easy }, f.log);
    if (!s) return null;
    const next = s.over === 1 && f.i + 1 < puzzle.stages.length;
    return { id: f.id, i: f.i + (next ? 1 : 0), seed: f.seed, easy: !!f.easy, log: s.over ? [] : f.log, miss: int(f.miss, 0, 9999) ? f.miss : 0, fired: Array.isArray(f.fired) ? f.fired.filter(c => typeof c === 'string').slice(0, 40) : [] };
  } catch { return null; }
}
