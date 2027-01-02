// Checkpoint schema shared by the browser and the hub. Flat bounded integers.
export const FIELDS = {
  ch: 63, beat: 255,            // campaign position
  done: 2 ** 31 - 1, done2: 2 ** 31 - 1, // chapters finished
  flags: 2 ** 31 - 1,           // story choices
  lore: 2 ** 31 - 1, lore2: 2 ** 31 - 1, lore3: 2 ** 31 - 1, // codex pages
  focus: 100, standing: 100, insight: 99, perks: 2 ** 20 - 1, kit: 999, // campaign profile
  rating: 3000, renown: 999, unlocks: 2 ** 16 - 1, laurels: 2 ** 16 - 1, cycles: 1e6, crowns: 1e6, deepest: 9, // career
  best: 99999, wins: 1e6, games: 1e6, live: 1e6, lesser: 255, // records
};
export const blank = () => ({ ...Object.fromEntries(Object.keys(FIELDS).map(k => [k, 0])), focus: 80, standing: 40, insight: 2, rating: 1000 });
export function validSave(d) {
  if (d === null || typeof d !== 'object' || Array.isArray(d)) return false;
  const keys = Object.keys(FIELDS);
  return Object.keys(d).length === keys.length && keys.every(k => Object.prototype.hasOwnProperty.call(d, k) && Number.isSafeInteger(d[k]) && d[k] >= 0 && d[k] <= FIELDS[k]);
}
export const clampSave = d => Object.fromEntries(Object.keys(FIELDS).map(k => [k, Math.max(0, Math.min(FIELDS[k], Math.round(Number(d[k]) || 0)))]));

export const bit = (m, i) => Math.floor(m / 2 ** i) % 2 === 1;
export const setBit = (m, i) => (bit(m, i) ? m : m + 2 ** i);
export const toMask = (ids, all) => ids.reduce((m, id) => { const i = all.findIndex(x => (x.id ?? x) === id); return i >= 0 ? setBit(m, i) : m; }, 0);
export const fromMask = (m, all) => all.filter((_, i) => bit(m, i)).map(x => x.id ?? x);
/** Wide bit sets spread over several fields of 31 bits. */
export const hasWide = (d, names, i) => bit(d[names[Math.floor(i / 31)]] || 0, i % 31);
export const setWide = (d, names, i) => { const n = names[Math.floor(i / 31)]; if (n) d[n] = setBit(d[n], i % 31); };
