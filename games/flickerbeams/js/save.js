// The one checkpoint document. Mirrors nothing secret: progress masks and records.
import { world } from './world.js';
import { UPGRADES, T } from './tuning.js';
import { PROG_MAX } from './realm.js';

export const LIMITS = {
  ...PROG_MAX,
  got: PROG_MAX.clr, // encounters that have paid this player
  cache: (1 << world.caches.length) - 1,
  mem: (1 << world.memories.length) - 1,
  up: (1 << UPGRADES.length) - 1,
  gun: 1,
  at: world.pads.length, // 0 = cradle, else pad + 1
  best: T.maxScore,
  wins: 1_000_000,
  kills: 100_000_000,
  falls: 10_000_000,
  time: 360_000, // best full crossing in seconds, 0 = none
};
export const blankSave = () => Object.fromEntries(Object.keys(LIMITS).map(k => [k, 0]));
export function validSave(d) {
  if (d === null || typeof d !== 'object' || Array.isArray(d)) return false;
  const ks = Object.keys(LIMITS);
  if (Object.keys(d).length !== ks.length) return false;
  for (const k of ks) {
    if (!Object.hasOwn(d, k)) return false;
    const v = d[k];
    if (!Number.isSafeInteger(v) || v < 0 || v > LIMITS[k]) return false;
  }
  return wallet(d) >= 0;
}
export function earned(d) {
  let n = 0;
  for (const c of world.caches) if (d.cache & (1 << c.id)) n += c.n;
  for (const e of world.encs) if (d.got & (1 << e.id)) n += e.reward;
  return n;
}
export function spent(up) { let n = 0; UPGRADES.forEach((u, i) => { if (up & (1 << i)) n += u.cost; }); return n; }
export const wallet = d => earned(d) - spent(d.up);
export const has = (d, id) => !!(d.up & (1 << UPGRADES.findIndex(u => u.id === id)));
export const progOf = d => ({ keys: d.keys, clr: d.clr, bosses: d.bosses, sw: d.sw, pads: d.pads });
