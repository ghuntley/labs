// Shape and validation of the checkpoint. Shared by the browser and the realtime hub.
import { R } from './tuning.js';
import { ITEMS, TECHS, T, BUILDINGS, B, RECIPES, DOCTRINES, GALAXY, THRONE } from './data.js';
import { isCode, unpackLayout } from './codec.js';

export const MAX_SECS = 9_999_999;
export const TIME_BOARD = 1_000_000; // board score = TIME_BOARD - seconds to dominion
export const MAX_CODE = 2500;
export const hasR = k => !!BUILDINGS[k].pick || k === B.gate;
export const LIMITS = { hasR, kinds: BUILDINGS.length, maxB: R.maxBuildings, maxL: R.maxBelts };

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const KEYS = ['v', 'secs', 'tech', 'res', 'prog', 'doc', 'mask', 'won', 'awake', 'stock', 'map', 'best', 'wins', 'top'];

export const EMPTY = Object.freeze({
  v: 0, secs: 0, tech: 0, res: 0, prog: 0, doc: 0, mask: 1, won: 0, awake: 0,
  stock: ITEMS.map(i => R.startStock[i.id] || 0), map: '', best: 0, wins: 0, top: 0,
});

export function decode(code) {
  if (!isCode(code, MAX_CODE)) return null;
  if (code === '') return { blds: [], belts: new Map() };
  const L = unpackLayout(code, LIMITS);
  if (!L) return null;
  for (const [, k, , r] of L.blds) {
    if (k === B.gate) { if (r >= ITEMS.length || (r >= 0 && ITEMS[r].kind === 'ship')) return null; }
    else if (r >= 0 && RECIPES[r]?.at !== BUILDINGS[k].id) return null;
  }
  return L;
}

export function validSave(d) {
  if (d === null || typeof d !== 'object' || Array.isArray(d)) return false;
  if (Object.keys(d).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(d, k))) return false;
  if (!int(d.v, 0, 3) || !int(d.secs, 0, MAX_SECS) || !int(d.tech, 0, 2 ** TECHS.length - 1) || !int(d.res, 0, TECHS.length) ||
    !int(d.doc, 0, DOCTRINES.length) || !int(d.mask, 1, 2 ** GALAXY.length - 1) || !(d.mask & 1) ||
    !int(d.won, 0, MAX_SECS) || !int(d.awake, 0, MAX_SECS) || !int(d.best, 0, MAX_SECS) || !int(d.wins, 0, 99999) || !int(d.top, 0, 4)) return false;
  if (!int(d.prog, 0, d.res ? TECHS[d.res - 1].units - 1 : 0)) return false;
  if (d.res && (d.tech >> (d.res - 1)) & 1) return false;
  const ascended = (d.tech >> T.ascension) & 1;
  if (d.doc && !ascended) return false;
  if (!d.doc && d.mask !== 1) return false;
  if (!!d.won !== !!((d.mask >> THRONE) & 1)) return false;
  if (!Array.isArray(d.stock) || d.stock.length !== ITEMS.length || !d.stock.every(n => int(n, 0, R.stockCap))) return false;
  return !!decode(d.map);
}
export const hasRun = d => !!d && d.secs > 0;
