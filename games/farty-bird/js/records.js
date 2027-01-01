// Lifetime totals. Mirrors the auto/1 validator in services/realtime/registry.mjs.
// Unlocks derive from these counters; nothing here is a setting.
export const LIMITS = { best: 9_999_999, bestGates: 100_000, battle: 200_000, runs: 10_000_000, gates: 100_000_000, gassed: 100_000_000, smashed: 100_000_000, wins: 10_000_000 };
export const blank = () => Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0]));
export const validRecord = d => d !== null && typeof d === 'object' && !Array.isArray(d) &&
  Object.keys(d).length === Object.keys(LIMITS).length &&
  Object.entries(LIMITS).every(([k, max]) => Object.hasOwn(d, k) && Number.isSafeInteger(d[k]) && d[k] >= 0 && d[k] <= max);

export function bank(rec, bird, { battle = false, won = false } = {}) {
  const n = { ...blank(), ...rec };
  n.runs += 1;
  n.gates += bird.gates;
  n.gassed += bird.stats.snobs;
  n.smashed += bird.stats.smashes;
  if (battle) {
    n.battle = Math.max(n.battle, bird.score);
    if (won) n.wins += 1;
  } else {
    n.best = Math.max(n.best, bird.score);
    n.bestGates = Math.max(n.bestGates, bird.gates);
  }
  for (const k in LIMITS) n[k] = Math.min(LIMITS[k], Math.max(0, Math.round(n[k])));
  return n;
}
export const describe = d => `Best ${d.best.toLocaleString()} · ${d.gates.toLocaleString()} gates · ${d.wins} battle ${d.wins === 1 ? 'win' : 'wins'}`;
