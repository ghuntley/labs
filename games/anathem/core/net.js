// Wire contracts and hub-side rooms.
// periklyne-v1: the refereed Rhetors v Incanters arena.
// peregrin-v1: fellow travellers in the campaign, with shared first claims.
import { T } from './tuning.js';
import { NCH } from './deck.js';
import { OP, createArena, addPlayer, removePlayer, command, step, pack } from './arena.js';

export const ARENA_MODE = 'periklyne-v1', ROAD_MODE = 'peregrin-v1';
export const MAXCMD = 4, LIM = 400;
const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const exact = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));
const pose = p => Array.isArray(p) && p.length === 4 && int(p[0], -LIM, LIM) && int(p[1], -LIM, LIM) && int(p[2], -32, 32) && int(p[3], 0, 15);

// ---- arena. p: x,z (dm), yaw (decirad), anim. f: preferred side. g: round. n,q: commands.
const AK = ['p', 'f', 'g', 'n', 'q'];
const ARG = { [OP.CLAIM]: 7, [OP.ANSWER]: 31, [OP.POWER]: 1, [OP.SIDE]: 2 };
export function validArena(s, prev) {
  if (!exact(s, AK) || !pose(s.p) || !Array.isArray(s.q) || s.q.length > MAXCMD) return false;
  const last = prev ? prev.n : 0;
  return int(s.f, 0, 2) && int(s.g, 0, 1e9) && int(s.n, Math.max(last, s.q.length), last + s.q.length) &&
    s.q.every(c => Array.isArray(c) && c.length === 2 && Object.hasOwn(ARG, c[0]) && int(c[0], 1, 4) && int(c[1], 0, ARG[c[0]]));
}
const hidden = new WeakMap();
export const arenaRoom = {
  initial(seed) { const A = createArena(seed), w = { a: pack(A) }; hidden.set(w, { A, last: 0, pub: 0 }); return w; },
  presence(w, seats) {
    const h = hidden.get(w); if (!h) return;
    for (const p of [...h.A.players]) if (!p.bot && !seats.some(s => s.seatId === p.id)) removePlayer(h.A, p.id);
    for (const p of h.A.players) if (!p.bot) p.on = !!seats.find(s => s.seatId === p.id)?.online;
    w.a = pack(h.A);
  },
  tick(w, now) {
    const h = hidden.get(w); if (!h) return false;
    if (!h.last) h.last = now;
    let dt = Math.min(1, Math.max(0, (now - h.last) / 1000)); h.last = now;
    while (dt > 1e-6) { const d = Math.min(dt, 0.1); step(h.A, d); dt -= d; }
    if (now - h.pub < 1000 / T.hubHz - 5) return false;
    h.pub = now; w.a = pack(h.A); return true;
  },
  reduce(w, s, prev, { seatId }) {
    const h = hidden.get(w); if (!h || seatId >= 100000) return w;
    const p = addPlayer(h.A, seatId, s.f);
    p.x = clampA(s.p[0] / 10); p.z = clampA(s.p[1] / 10);
    const last = prev ? prev.n : 0;
    if (s.g === h.A.round) for (const c of s.q.slice(Math.max(0, last - s.n + s.q.length))) command(h.A, seatId, c);
    if (s.n > last || !prev) w.a = pack(h.A);
    return w;
  },
};
const clampA = v => Math.max(-30, Math.min(30, v));

// ---- road. c: chapter. f: side. m: bitmask of sources this player has studied. k: insight earned (for the shared tally). s: phase.
const RK = ['p', 'c', 'f', 'm', 'k', 's'];
export const validRoad = (s, prev) => exact(s, RK) && pose(s.p) && int(s.c, 0, NCH - 1) && int(s.f, 0, 2) && int(s.m, 0, 1023) && int(s.k, prev ? prev.k : 0, 100000) && int(s.s, 0, 7);
export const validEmote = (e, prev) => exact(e, ['n', 'e']) && int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.e, 0, 7);

export const roadRoom = {
  // t: learning tallied per side. o: recent first claims [chapter, source, seat, side].
  initial() { return { t: [0, 0, 0], o: [] }; },
  reduce(w, s, prev, { seatId }) {
    const gain = Math.min(5, s.k - (prev ? prev.k : s.k));
    if (gain > 0) w.t[s.f] = Math.min(1e9, w.t[s.f] + gain);
    const fresh = prev && prev.c === s.c ? s.m & ~prev.m : 0;
    for (let i = 0; i < 10; i++) if ((fresh >> i) & 1 && !w.o.some(o => o[0] === s.c && o[1] === i)) { w.o.push([s.c, i, seatId, s.f]); if (w.o.length > 40) w.o.shift(); }
    return w;
  },
  presence(w, seats) { w.o = w.o.filter(o => seats.some(s => s.seatId === o[2])); },
};

export const BOARDS = { chapter: 'chapter-v1', arena: ARENA_MODE };
export const MAX_SCORE = 99999;
