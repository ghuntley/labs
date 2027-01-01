// The single checkpoint document. No imports: the hub validates with this too.
// c coins, e lifetime earnings, u upgrade levels, g owned gun mask, w equipped gun,
// k champions beaten mask, b boss wins, l per-species [count, bestKg*10] flattened,
// z catches per water, s stashes found mask, t totals [catches, kills, downs, perfects, raids],
// r best session score, q contracts completed, o lure held (0 none, 1-5 champion, 6 boss).
export const N_UP = [5, 5, 4, 6, 5, 6];
export const N_SPECIES = 27;
export const MAX_COINS = 99_999_999;
export const MAX_SCORE = 9_999_999;
const KEYS = ['c', 'e', 'u', 'g', 'w', 'k', 'b', 'l', 'z', 's', 't', 'r', 'q', 'o'];

export const blankSave = () => ({
  c: 0, e: 0, u: [0, 0, 0, 0, 0, 0], g: 1, w: 0, k: 0, b: 0,
  l: new Array(N_SPECIES * 2).fill(0), z: [0, 0, 0, 0, 0], s: 0, t: [0, 0, 0, 0, 0], r: 0, q: 0, o: 0,
});

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const ints = (a, n, hi) => Array.isArray(a) && a.length === n && a.every(v => int(v, 0, hi));

export function validSave(d) {
  if (d === null || typeof d !== 'object' || Array.isArray(d)) return false;
  if (Object.keys(d).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(d, k))) return false;
  return int(d.c, 0, MAX_COINS) && int(d.e, 0, 999_999_999) && d.c <= d.e &&
    ints(d.u, 6, 6) && d.u.every((v, i) => v <= N_UP[i]) &&
    int(d.g, 1, 31) && (d.g & 1) === 1 && int(d.w, 0, 4) && ((d.g >> d.w) & 1) === 1 &&
    int(d.k, 0, 31) && int(d.b, 0, 1e6) && ints(d.l, N_SPECIES * 2, 1e7) && ints(d.z, 5, 1e7) &&
    int(d.s, 0, 63) && ints(d.t, 5, 1e8) && int(d.r, 0, MAX_SCORE) && int(d.q, 0, 1e7) && int(d.o, 0, 6);
}
export const cloneSave = d => JSON.parse(JSON.stringify(d));
export const hasProgress = d => !!d && (d.e > 0 || d.t[0] > 0 || d.t[1] > 0);
