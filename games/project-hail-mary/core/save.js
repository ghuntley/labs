// Checkpoint schema shared by the browser and the hub. Flat bounded integers.
const M = 2 ** 31 - 1;
export const FIELDS = {
  ch: 63, beat: 511,                 // where the story stands
  done: M, flags: 1023,              // chapters finished, choices made
  lore: M, lore2: M, lore3: M,       // notebook pages
  words: M, words2: M, words3: M,    // Eridian vocabulary
  solved: M, solved2: M, solved3: M, // puzzles cleared
  gold: M, gold2: M, gold3: M,       // puzzles cleared cleanly
  best: 9999999, runs: 1e6, crew: 1e6, live: 1e6, // joint missions
};
export const blank = () => Object.fromEntries(Object.keys(FIELDS).map(k => [k, 0]));
export function validSave(d) {
  if (d === null || typeof d !== 'object' || Array.isArray(d)) return false;
  const keys = Object.keys(FIELDS);
  return Object.keys(d).length === keys.length && keys.every(k => Object.prototype.hasOwnProperty.call(d, k) && Number.isSafeInteger(d[k]) && d[k] >= 0 && d[k] <= FIELDS[k]);
}
export const clampSave = d => Object.fromEntries(Object.keys(FIELDS).map(k => [k, Math.max(0, Math.min(FIELDS[k], Math.round(Number(d?.[k]) || 0)))]));

const field = (name, i) => (i < 31 ? name : name + (Math.floor(i / 31) + 1));
export const has = (d, name, i) => i >= 0 && Math.floor((d[field(name, i)] || 0) / 2 ** (i % 31)) % 2 === 1;
export function mark(d, name, i) { if (i < 0 || has(d, name, i) || !(field(name, i) in FIELDS)) return false; d[field(name, i)] += 2 ** (i % 31); return true; }
export const count = (d, name) => { let n = 0; for (let i = 0; i < 93; i++) if (has(d, name, i)) n++; return n; };
/** Everything earned only ever grows, so two live copies can be united. The position comes from `a`. */
export function merge(a, b) {
  const o = { ...a };
  for (const k of Object.keys(FIELDS)) if (k !== 'ch' && k !== 'beat' && k !== 'flags') o[k] = /^(best|runs|crew|live)$/.test(k) ? Math.max(a[k], b[k]) : (a[k] | b[k]);
  return o;
}
