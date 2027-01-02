// The saved record. Shared by the browser and the hub's validator.
// Shape of a Chronicle journal (see journal.js).
export const JOURNAL = /^(?:[A-Za-z0-9_-]{2}(?:[A-Za-z0-9_-]{2}){1,16}!?(?:\.[A-Za-z0-9_-]{2}(?:[A-Za-z0-9_-]{2}){1,16}!?)*(?:~\d{1,3}:\d{1,2}:\d{1,5})?)?$/;
export const JOURNAL_MAX = 420;
export const CHAPTERS = 48, PARTS = 5;
export const LIMITS = { at: CHAPTERS - 1, beat: 15, pts: 999999, best: 999999, ages: 1000000, dawn: 99999, seen: 9999, bank: 150 };
const KEYS = ['ch', 'fx', 'j', ...Object.keys(LIMITS)];
const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;

// ch: best grade per chapter (0 unplayed). fx: legacy carried into the next solo age.
// j: one journal per part, so each part keeps its own place.
export const blank = () => ({ ch: '0'.repeat(CHAPTERS), fx: [0, 0, 0, 0, 0, 0, 0], j: Array(PARTS).fill(''), at: 0, beat: 0, pts: 0, best: 0, ages: 0, dawn: 0, seen: 0, bank: 0 });

export function validSave(d) {
  return d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === KEYS.length && KEYS.every(k => Object.hasOwn(d, k)) &&
    typeof d.ch === 'string' && /^[0-3]{48}$/.test(d.ch) && Array.isArray(d.fx) && d.fx.length === 7 && d.fx.every(v => int(v, -20, 20)) &&
    Array.isArray(d.j) && d.j.length === PARTS && d.j.every(s => typeof s === 'string' && s.length <= JOURNAL_MAX && JOURNAL.test(s)) &&
    Object.keys(LIMITS).every(k => int(d[k], 0, LIMITS[k]));
}
export const copySave = d => ({ ...d, fx: d.fx.slice(), j: d.j.slice() });
export const cleared = d => [...d.ch].filter(c => c !== '0').length;
export const cap = (k, v) => Math.max(0, Math.min(LIMITS[k], Math.round(v)));
