// Progress kept between races. Unlocks derive from these numbers, so there
// is no inventory to drift out of sync. Mirrored in services/realtime/just-send-it.mjs.
import { MEDALS, SKINS } from './content.js';

export const CAPS = { best: 200000, races: 1000000, wins: 1000000, sends: 100000000, chain: 100000, crowns: 10000000, medals: 4095 };
export const fresh = () => ({ best: 0, races: 0, wins: 0, sends: 0, chain: 0, crowns: 0, medals: 0 });
export const valid = d => d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 7 &&
  Object.entries(CAPS).every(([k, max]) => Object.prototype.hasOwnProperty.call(d, k) && Number.isSafeInteger(d[k]) && d[k] >= 0 && d[k] <= max) && d.wins <= d.races;

export const medalCount = d => MEDALS.reduce((n, _, i) => n + ((d.medals >> i) & 1), 0);
export const hasMedal = (d, i) => !!((d.medals >> i) & 1);
export const unlocked = (d, i) => !!SKINS[i] && medalCount(d) >= SKINS[i].need;

export const format = {
  initial: fresh(), valid, legacy: () => null,
  describe: d => `Best ${d.best.toLocaleString('en')} · ${d.races} races · ${d.wins} wins · ${medalCount(d)}/${MEDALS.length} medals`,
};

// Fold one finished race into the record.
export function settle(d, run) {
  const cap = (k, v) => Math.min(CAPS[k], Math.max(0, Math.round(v)));
  let medals = d.medals; const earned = [];
  MEDALS.forEach((m, i) => { if (!hasMedal(d, i) && m.test(run)) { medals |= 1 << i; earned.push(m); } });
  const next = {
    best: cap('best', Math.max(d.best, run.score)), races: cap('races', d.races + 1),
    wins: cap('wins', d.wins + (run.finished && run.place === 1 ? 1 : 0)),
    sends: cap('sends', d.sends + run.sends), chain: cap('chain', Math.max(d.chain, run.bestCombo)),
    crowns: cap('crowns', d.crowns + run.crowns), medals,
  };
  next.wins = Math.min(next.wins, next.races);
  return { next, earned, best: run.score > d.best, skins: SKINS.filter((s, i) => unlocked(next, i) && !unlocked(d, i)) };
}
