// Lifetime totals. Mirrors auto/1 in services/realtime/you-are-the-pet.mjs.
// `forms` is a bit set of adult forms discovered; `total` unlocks colours.
export const LIMITS = { best: 9_999_999, party: 150_000, runs: 10_000_000, wins: 10_000_000, total: 2_000_000_000, trained: 100_000_000, forms: 4095, crowns: 10_000_000, day: 4 };
export const blank = () => Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0]));
export const validRecord = d => d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === Object.keys(LIMITS).length &&
  Object.entries(LIMITS).every(([k, max]) => Object.hasOwn(d, k) && Number.isSafeInteger(d[k]) && d[k] >= 0 && d[k] <= max);
const tidy = n => { for (const k in LIMITS) n[k] = Math.min(LIMITS[k], Math.max(0, Math.round(n[k]))); return n; };

export function bankRun(rec, { score, won, trained, form = -1, day = 0, ranked = true }) {
  const n = { ...blank(), ...rec };
  n.runs++; n.total += score; n.trained += trained; n.day = Math.max(n.day, day);
  if (ranked) n.best = Math.max(n.best, score);
  if (won) { n.wins++; if (form >= 0) n.forms |= 1 << form; }
  return tidy(n);
}
export function bankParty(rec, { score, won }) {
  const n = { ...blank(), ...rec };
  n.party = Math.max(n.party, score); n.total += Math.round(score / 2); if (won) n.crowns++;
  return tidy(n);
}
export const countForms = f => { let c = 0; for (; f; f >>= 1) c += f & 1; return c; };
export const describe = d => `Best ${d.best.toLocaleString('en-US')} · ${d.wins} grown up · ${countForms(d.forms)}/12 forms`;

// An unfinished life, kept on this device only, from the morning of each day.
const STATS = ['trained', 'catches', 'splats', 'poops', 'hacks', 'stars'];
const NEEDS = ['meal', 'cake', 'flush', 'toy', 'meds'];
const nat = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
export function packRun(r) {
  return JSON.stringify({ v: 1, seed: r.seed, day: r.day, score: r.score, muts: r.muts, wisdom: r.wisdom, hearts: r.hearts, stats: r.stats, retries: r.retries, ranked: r.ranked });
}
export function unpackRun(d, known) {
  if (!d || typeof d !== 'object' || d.v !== 1) return null;
  if (!nat(d.seed, 2 ** 32) || !nat(d.day, 4) || d.day < 1 || !nat(d.score, LIMITS.best) || !nat(d.hearts, 5) || d.hearts < 1 || !nat(d.retries, 1e6) || typeof d.ranked !== 'boolean') return null;
  if (!Array.isArray(d.muts) || d.muts.length !== d.day || new Set(d.muts).size !== d.day || !d.muts.every(m => known.includes(m))) return null;
  if (!d.stats || typeof d.stats !== 'object' || !d.wisdom || typeof d.wisdom !== 'object') return null;
  const stats = {}, wisdom = {};
  for (const k of STATS) { if (!nat(d.stats[k], 1e6)) return null; stats[k] = d.stats[k]; }
  for (const k of NEEDS) { const v = d.wisdom[k] ?? 0; if (typeof v !== 'number' || !(v >= 0 && v <= 1)) return null; wisdom[k] = v; }
  return { seed: d.seed, day: d.day, score: d.score, muts: [...d.muts], wisdom, hearts: d.hearts, stats, retries: d.retries, ranked: d.ranked, banked: false, bonus: 0 };
}
