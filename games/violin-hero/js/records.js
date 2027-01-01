// Progress kept between visits. Mirrors the auto/1 validator on the hub
// (services/realtime/violin-hero.mjs). Preferences never go in here.
import { SETLIST } from './quartet.js';

export const MAX_SCORE = 2_000_000;
const N = SETLIST.length * 4;
export const LIMITS = { plays: 10_000_000, notes: 1_000_000_000, streak: 5000, fulls: 10_000_000, gigs: 10_000_000, wins: 10_000_000 };
export const blank = () => ({ best: Array(N).fill(0), stars: '0'.repeat(N), plays: 0, notes: 0, streak: 0, fulls: 0, gigs: 0, wins: 0 });
const int = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
export function validRecord(d) {
  if (d === null || typeof d !== 'object' || Array.isArray(d)) return false;
  const keys = ['best', 'stars', ...Object.keys(LIMITS)];
  return Object.keys(d).length === keys.length && keys.every(k => Object.hasOwn(d, k)) &&
    Array.isArray(d.best) && d.best.length === N && d.best.every(v => int(v, MAX_SCORE)) &&
    typeof d.stars === 'string' && d.stars.length === N && /^[0-5]+$/.test(d.stars) &&
    Object.entries(LIMITS).every(([k, max]) => int(d[k], max));
}
export const slot = (song, level) => song * 4 + level;
export const bestOf = (rec, song, level) => ({ score: rec.best[slot(song, level)] || 0, stars: Number(rec.stars[slot(song, level)] || 0) });
export const totalStars = rec => [...rec.stars].reduce((a, c) => a + Number(c), 0);

export function bank(rec, { song, level, res, live = false, won = false, ranked = true }) {
  const r = { ...blank(), ...rec, best: [...rec.best] };
  const i = slot(song, level);
  r.plays++; r.notes += res.hits; r.streak = Math.max(r.streak, res.maxCombo);
  if (live) { r.gigs++; if (won) r.wins++; }
  else if (ranked && !res.failed) {
    r.best[i] = Math.max(r.best[i], Math.min(MAX_SCORE, res.score));
    const s = r.stars.split(''); s[i] = String(Math.max(Number(s[i]), res.stars)); r.stars = s.join('');
    if (res.full) r.fulls++;
  }
  for (const [k, max] of Object.entries(LIMITS)) r[k] = Math.min(max, r[k]);
  return r;
}

export const RANKS = [[0, 'Busker'], [5, 'Section player'], [12, 'Principal'], [22, 'Concertmaster'], [35, 'Soloist'], [50, 'Virtuoso'], [70, 'Maestro'], [90, 'Legend']];
export function rankFor(stars) {
  let i = 0; while (i + 1 < RANKS.length && stars >= RANKS[i + 1][0]) i++;
  const nx = RANKS[i + 1];
  return { i, name: RANKS[i][1], next: nx ? nx[1] : null, need: nx ? nx[0] - stars : 0, frac: nx ? (stars - RANKS[i][0]) / (nx[0] - RANKS[i][0]) : 1 };
}
// Soloists unlock with total stars.
export const UNLOCK = [0, 0, 3, 8, 14, 20];
export const describe = d => `${rankFor(totalStars(d)).name} · ${totalStars(d)} stars · ${d.plays} performances`;
