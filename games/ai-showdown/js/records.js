// Lifetime records. The same validator guards the auto/1 slot on the hub.
// Outfits unlock from these counters; no settings live here.
export const LIMITS = { best: 9999999, coop: 9999999, cleared: 5, cups: 1000000, wins: 10000000, rounds: 10000000, gold: 100000000, dodges: 100000000 };
export const blank = () => Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0]));
export const validRecord = d => d !== null && typeof d === 'object' && !Array.isArray(d) &&
  Object.keys(d).length === Object.keys(LIMITS).length &&
  Object.entries(LIMITS).every(([k, max]) => Object.hasOwn(d, k) && Number.isSafeInteger(d[k]) && d[k] >= 0 && d[k] <= max);

export function bank(rec, r) {
  const n = { ...blank(), ...rec };
  n.rounds += 1;
  n.gold += r.gold ?? 0;
  n.dodges += r.dodges ?? 0;
  if (r.won) n.wins += 1;
  if (r.coop) n.coop = Math.max(n.coop, r.score ?? 0);
  else {
    if (r.won) n.cleared = Math.max(n.cleared, (r.venue ?? 0) + 1);
    if (r.cup) n.cups += 1;
    if (r.total) n.best = Math.max(n.best, r.total);
  }
  for (const k in LIMITS) n[k] = Math.min(LIMITS[k], Math.max(0, Math.round(n[k])));
  return n;
}
export const describe = d => `Best ${d.best.toLocaleString('en-US')} · ${d.cleared}/5 rounds cleared · ${d.cups} ${d.cups === 1 ? 'cup' : 'cups'}`;
