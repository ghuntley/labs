// Lifetime record. The same validator guards the auto/1 slot on the hub.
// Only monotone totals and bests live here; mantles derive from `total`.
export const LIMITS = { best: 9_999_999, coop: 200_000, runs: 10_000_000, lives: 10_000_000, total: 2_000_000_000, reached: 6, laurels: 4095, defences: 10_000_000, kills: 1_000_000_000 };
const KEYS = Object.keys(LIMITS);
export const blank = () => Object.fromEntries(KEYS.map(k => [k, 0]));
const nat = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
export const validRecord = d => d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === KEYS.length && KEYS.every(k => Object.hasOwn(d, k) && nat(d[k], LIMITS[k]));
const tidy = n => { for (const k of KEYS) n[k] = Math.min(LIMITS[k], Math.max(0, Math.round(n[k] || 0))); return n; };

// Two bits of laurels per chapter.
export const laurelOf = (rec, ch) => (rec.laurels >> (ch * 2)) & 3;
export const laurelCount = rec => [0, 1, 2, 3, 4, 5].reduce((a, i) => a + laurelOf(rec, i), 0);
export function bankChapter(rec, { ch, laurels, gained, kills }) {
  const n = { ...blank(), ...rec };
  n.reached = Math.max(n.reached, Math.min(6, ch + 1));
  if (laurels > laurelOf(n, ch)) n.laurels = (n.laurels & ~(3 << (ch * 2))) | (laurels << (ch * 2));
  n.total += Math.max(0, gained); n.kills += kills;
  return tidy(n);
}
export function bankRun(rec, { score, won, ranked }) {
  const n = { ...blank(), ...rec }; n.runs++; if (won) n.lives++;
  if (ranked) n.best = Math.max(n.best, score);
  return tidy(n);
}
export function bankCoop(rec, { score, won, kills }) {
  const n = { ...blank(), ...rec }; n.coop = Math.max(n.coop, score); n.total += Math.round(score / 2); n.kills += kills; if (won) n.defences++;
  return tidy(n);
}
export const describe = d => `Best ${d.best.toLocaleString('en-US')} · ${d.lives} ${d.lives === 1 ? 'life' : 'lives'} · ${laurelCount(d)}/18 laurels`;

// An unfinished life stays on this device.
export const packRun = r => JSON.stringify({ v: 1, seed: r.seed, ch: r.ch, phase: r.phase, score: r.score, chScore: r.chScore, boons: r.boons, ranked: r.ranked, cycle: r.cycle, stats: r.stats, laurels: r.laurels, falls: r.falls, time: Math.round(r.time) });
const STATS = ['kills', 'dodges', 'falls', 'smites', 'time'];
export function unpackRun(d, known, phases) {
  if (!d || typeof d !== 'object' || d.v !== 1) return null;
  if (!nat(d.seed, 2 ** 32) || !nat(d.ch, 5) || !nat(d.phase, phases[d.ch] - 1) || !nat(d.score, LIMITS.best) || !nat(d.chScore, LIMITS.best) || !nat(d.cycle, 1000) || typeof d.ranked !== 'boolean' || !nat(d.falls, 1e5) || !nat(d.time, 1e6)) return null;
  if (!Array.isArray(d.boons) || d.boons.length > 5 || new Set(d.boons).size !== d.boons.length || !d.boons.every(b => known.includes(b))) return null;
  if (!Array.isArray(d.laurels) || d.laurels.length > 6 || !d.laurels.every(l => nat(l, 3))) return null;
  if (!d.stats || typeof d.stats !== 'object') return null;
  const stats = {}; for (const k of STATS) { if (!nat(d.stats[k], 1e7)) return null; stats[k] = d.stats[k]; }
  return { seed: d.seed, ch: d.ch, phase: d.phase, score: d.score, chScore: d.chScore, boons: [...d.boons], ranked: d.ranked, cycle: d.cycle, stats, laurels: [...d.laurels], falls: d.falls, time: d.time };
}
