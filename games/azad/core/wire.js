// Compact encoding of a board and of commands, for the wire and for saves.
import { KINDS, CARDS, PREMISES } from './data.js';

export const QUICK = 'quick-v1', ROOM = 'table-v1', HALL = 'hall-v1';
const TYPES = ['move', 'hit', 'card', 'spring', 'deploy', 'read', 'guise', 'merge', 'split', 'rest', 'offer', 'accept', 'refuse', 'break', 'quo', 'end', 'quit'];
const FIELDS = ['id', 'c', 'd', 's', 'i', 'j', 'p', 'f'];

// "type.id.c.d..." with empty slots for absent fields.
export function encode(a) {
  const t = TYPES.indexOf(a.t); if (t < 0) return '';
  const parts = FIELDS.map(f => (Number.isInteger(a[f]) ? String(a[f]) : ''));
  while (parts.length && parts[parts.length - 1] === '') parts.pop();
  return [t, ...parts].join(':');
}
export function decode(str) {
  if (typeof str !== 'string' || !/^\d{1,2}(:(-1|\d{1,4})?){0,8}$/.test(str)) return null;
  const [t, ...rest] = str.split(':');
  if (!TYPES[+t]) return null;
  const a = { t: TYPES[+t] };
  rest.forEach((v, i) => { if (v !== '') a[FIELDS[i]] = +v; });
  return a;
}
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const keys = (o, allowed) => o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every(k => allowed.includes(k));

// n: command counter, a: command, pr: creed, b: preferred board, x/z/r: where the player stands (cm, centiradians)
export function validPacket(s) {
  return keys(s, ['n', 'a', 'pr', 'b', 'x', 'z', 'r', 'k']) && int(s.n, 0, 1e6) &&
    (s.a === undefined || decode(s.a) !== null) && (s.pr === undefined || int(s.pr, 0, PREMISES.length - 1)) && (s.b === undefined || int(s.b, 0, 3)) &&
    (s.x === undefined || int(s.x, -6000, 6000)) && (s.z === undefined || int(s.z, -6000, 6000)) && (s.r === undefined || int(s.r, -700, 700)) && (s.k === undefined || int(s.k, 0, 4));
}
// Presence in the open hall: where you walk, which hall, how your own game stands.
export function validPresence(s) {
  return keys(s, ['x', 'z', 'r', 'v', 'm', 'p', 'g', 'e']) && int(s.x, -6000, 6000) && int(s.z, -6000, 6000) && int(s.r, -700, 700) &&
    int(s.v, 0, 15) && int(s.m, 0, 3) && int(s.p, 0, 100000) && int(s.g, 0, 63) && int(s.e, 0, 1e6);
}
// k: seats the host wants filled by the house.
export const validEmote = (e, prev) => keys(e, ['n', 'k']) && int(e.n, (prev?.n ?? 0) + 1, 1e6) && int(e.k, 0, 7);

// ---- board packing
const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const packCells = (arr, off = 0) => { let o = ''; for (const v of arr) o += A64[v + off]; return o; };
const unpackCells = str => Array.from(str, ch => A64.indexOf(ch));
const PF = ['id', 'o', 'k', 'c', 'm', 'f', 'h', 'a', 'st', 'sap', 'up', 'age', 'life', 'sn', 'kn', 'dis', 'dz', 'exp'];

export function pack(s) {
  return {
    seed: s.seed, board: s.board, rad: s.rad, round: s.round, rounds: s.rounds, dice: s.dice, order: s.order, turn: s.turn, cur: s.cur,
    ord: s.ord, cl: s.cardsLeft, dl: s.depLeft, rl: s.readLeft, sp: s.sparedNow || 0, over: s.over, why: s.why, nid: s.nid, viewer: s.viewer,
    // one char per cell for terrain+height, one for owner+crux
    t: packCells(s.ter.map((t, i) => t + (s.hgt[i] + 1) * 10)), o: packCells(s.own.map((o, i) => (o + 1) + s.crux[i] * 16)),
    homes: s.homes, sc: s.sc, nt: s.nt || [],
    pl: s.pl.map(p => [p.name, p.pr, p.pts, p.out ? 1 : 0, p.orders, p.inc, p.nh ?? p.hand.length, p.hand, p.res, p.kills, p.spared, p.trust, p.lost]),
    pcs: s.pcs.map(p => { const r = PF.map(f => p[f] ?? -1); while (r[r.length - 1] === -1) r.pop(); if (p.sg) r.push(p.sg.map(v => v + 1).join('')); return r; }),
    traps: s.traps.map(t => [t.o, t.k, t.c, t.r]), pacts: s.pacts.map(p => [p.a, p.b, p.until, p.sworn || 0]), offers: s.offers.map(f => [f.from, f.to]), quo: s.quo,
  };
}
export function unpack(w) {
  const t = unpackCells(w.t), o = unpackCells(w.o), n = w.pl.length;
  const s = {
    v: 1, seed: w.seed, board: w.board, rad: w.rad, rs: 1, round: w.round, rounds: w.rounds, dice: w.dice, order: w.order, turn: w.turn, cur: w.cur,
    ord: w.ord, cardsLeft: w.cl, depLeft: w.dl, readLeft: w.rl, sparedNow: w.sp, over: w.over, why: w.why, nid: w.nid, viewer: w.viewer, acts: 0, flags: {}, burn: {},
    ter: t.map(v => v % 10), hgt: t.map(v => Math.floor(v / 10) - 1), own: o.map(v => (v % 16) - 1), crux: o.map(v => v >> 4),
    homes: w.homes, sc: w.sc, nt: w.nt,
    pl: w.pl.map(([name, pr, pts, out, orders, inc, nh, hand, res, kills, spared, trust, lost]) => ({ name, pr, pts, out: !!out, orders, inc, nh, hand, res, kills, spared, trust, deck: [], grudge: new Array(n).fill(0), ai: null, team: -1, lost: lost || 0, who: '' })),
    pcs: w.pcs.map(r => {
      const p = {}; let sg = null;
      r.forEach((v, i) => { if (typeof v === 'string') sg = Array.from(v, ch => +ch - 1); else if (v !== -1 && PF[i]) p[PF[i]] = v; });
      if (sg) p.sg = sg; return p;
    }),
    traps: w.traps.map(([o, k, c, r]) => ({ o, k, c, r })), pacts: w.pacts.map(([a, b, until, sworn]) => ({ a, b, until, sworn })), offers: w.offers.map(([from, to]) => ({ from, to })), quo: w.quo,
  };
  s.cruxes = []; s.crux.forEach((v, i) => { if (v) s.cruxes.push(i); });
  if (s.pcs.some(p => !KINDS[p.k]) || s.pl.some(p => p.hand.some(c => !CARDS[c]))) throw new Error('bad board');
  return s;
}
