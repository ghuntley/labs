// Progress kept in the auto/1 slot. Mirrors services/realtime/oauth2.mjs.
// Stars per shift are two bits each; hats unlock from these totals.
export const LIMITS = { stars: 4095, best: 200000, rush: 200000, runs: 10000000, errands: 100000000, foiled: 100000000, exact: 100000000 };
export const blank = () => Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0]));
export const validRecord = d => d !== null && typeof d === 'object' && !Array.isArray(d) &&
  Object.keys(d).length === Object.keys(LIMITS).length &&
  Object.entries(LIMITS).every(([k, max]) => Object.hasOwn(d, k) && Number.isSafeInteger(d[k]) && d[k] >= 0 && d[k] <= max);

export const starsOf = (rec, i) => (rec.stars >> (i * 2)) & 3;
export const totalStars = rec => [0, 1, 2, 3, 4, 5].reduce((n, i) => n + starsOf(rec, i), 0);
export const cleared = rec => [0, 1, 2, 3, 4, 5].filter(i => starsOf(rec, i) > 0).length;
export const nextShift = rec => { for (let i = 0; i < 6; i++) if (!starsOf(rec, i)) return i; return -1; };
export const isOpen = (rec, i) => i === 0 || starsOf(rec, i) > 0 || starsOf(rec, i - 1) > 0;

export function rate(cfg, won, score) {
  if (!won) return 0;
  return score >= cfg.par[2] ? 3 : score >= cfg.par[1] ? 2 : 1;
}

export function bank(rec, { shift = -1, stars = 0, score = 0, stats }) {
  const n = { ...blank(), ...rec };
  n.runs++;
  n.errands += stats.jobs; n.exact += stats.exact;
  n.foiled += stats.pkce + stats.states + stats.bonks + stats.revokes;
  if (shift >= 0) {
    if (stars > starsOf(n, shift)) n.stars = (n.stars & ~(3 << (shift * 2))) | (stars << (shift * 2));
    n.best = Math.max(n.best, score);
  } else n.rush = Math.max(n.rush, score);
  for (const k in LIMITS) n[k] = Math.min(LIMITS[k], Math.max(0, Math.round(n[k])));
  return n;
}
export const describe = d => `${totalStars(d)}★ · ${cleared(d)}/6 shifts · ${d.errands} errands · rush best ${d.rush.toLocaleString('en-US')}`;

// Hat unlocks, in the order of HATS.
export const UNLOCKS = [
  { need: '', ok: () => true },
  { need: 'Clear 2 shifts', ok: r => cleared(r) >= 2 },
  { need: 'Clear 4 shifts', ok: r => cleared(r) >= 4 },
  { need: 'Earn 15 stars', ok: r => totalStars(r) >= 15 },
  { need: 'Finish 40 errands', ok: r => r.errands >= 40 },
  { need: 'Foil 25 attacks', ok: r => r.foiled >= 25 },
];
