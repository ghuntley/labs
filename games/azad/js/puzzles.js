// Set-piece problems: one turn, no dice, one right idea.
import * as E from '../core/engine.js';
import { K, C, FOREST, WALL, WATER, PLAIN } from '../core/data.js';

// Builds a small bare board. Cells are given as [q, r].
export function table({ board = 0, rad = 4, orders = 3, pr = 2, hand = [] } = {}) {
  const s = E.createGame({ seed: 5, board, rad, bare: true, dice: 0, rounds: 1, players: [{ name: 'You', pr, orders, hand }, { name: 'Rival', pr: 3, hand: [], ai: { idle: 1 } }] });
  s.ter.fill(PLAIN); s.hgt.fill(0); s.crux.fill(0); s.cruxes = []; s.own.fill(-1);
  const g = E.geo(s), at = (q, r) => { const c = g.at(q, r); if (c < 0) throw new Error(`off board ${q},${r}`); return c; };
  const T = {
    s, at,
    p(o, k, q, r, x = {}) { const { face, ...rest } = x; const p = E.addPiece(s, o, K[k], at(q, r), { h: 0, ...rest }); p.f = face ?? (o ? 4 : 1); return p; },
    t(type, ...cells) { for (const [q, r] of cells) s.ter[at(q, r)] = type; },
    crux(q, r, o = -1, v = 1) { const c = at(q, r); s.crux[c] = v; s.cruxes.push(c); s.own[c] = o; return c; },
    trap(o, k, q, r) { s.traps.push({ o, k: C[k], c: at(q, r), r: 0 }); },
  };
  return T;
}
const foesLeft = s => s.pcs.filter(p => p.o !== 0).length;
const clear = s => foesLeft(s) === 0;

const mine = s => s.pcs.filter(p => p.o === 0).length;
const holds = s => s.goalCells.every(c => s.own[c] === 0);

export const PUZZLES = [
  { id: 'p1', name: 'The open flank', text: 'Destroy the attack-piece. Only one of your two pieces can reach the side its handedness leaves open.',
    make() { const T = table({ orders: 1 }); T.p(1, 'breaker', 0, 0, { m: 4, face: 4, h: 1 }); T.p(0, 'breaker', -1, 3); T.p(0, 'lancer', 3, 0); T.t(WALL, [-1, 1], [0, 1], [-1, 0]); return T.s; }, done: clear },
  { id: 'p2', name: 'Two blows', text: 'Destroy the attack-piece and keep both of your own pieces. Mind the order of your blows.',
    make() { const T = table({ orders: 2 }); T.p(0, 'troop', -1, 1, { m: 2 }); T.p(0, 'lancer', -2, 4); T.p(1, 'breaker', 0, 0, { m: 8, face: 4 }); return T.s; }, done: s => clear(s) && mine(s) === 2 },
  { id: 'p3', name: 'Mercy has its uses', text: 'Take both crux-points and end the turn with three pieces.',
  make() { const T = table({ orders: 2, pr: 1}); const a = T.crux(-1, 1, 1), b = T.crux(2, -2, 1); T.p(1, 'troop', -1, 1, { m: 2, face: 4 }); T.p(1, 'watcher', 2, -2, { m: 3, face: 4 }); T.p(1, 'source', 0, -4);
    T.p(0, 'breaker', -2, 3); T.p(0, 'lancer', 1, 2); T.s.goalCells = [a, b]; return T.s; }, done: s => holds(s) && mine(s) === 3 },
  { id: 'p4', name: 'The right tool', text: 'Three attackers, two orders, two targets. Match each attacker to its prey.',
    make() { const T = table({ orders: 2 }); T.p(0, 'snare', -1, 2); T.p(0, 'lancer', 0, 3); T.p(0, 'breaker', 1, 2); T.p(1, 'kite', -1, 0, { m: 5, face: 4 }); T.p(1, 'snare', 2, -1, { m: 3, face: 4 }); T.t(WALL, [2, -1]); return T.s; }, done: clear },
  { id: 'p5', name: 'Out of the forest', text: 'A ghost strikes hardest from hiding. Clear the field without wasting the ambush.',
    make() { const T = table({ orders: 2 }); T.t(FOREST, [-2, 1], [-2, 2], [-1, 1], [-3, 2]); T.p(0, 'ghost', -2, 1); T.p(0, 'troop', 1, 2); T.p(1, 'breaker', 0, 0, { m: 4, face: 5 }); T.p(1, 'watcher', 2, -1, { m: 4, face: 4 }); return T.s; }, done: clear },
  { id: 'p6', name: 'With the Adjudicator', text: 'A card lies waiting with the Adjudicator. Call it in at the right moment and destroy both enemies.',
    make() { const T = table({ orders: 2 }); T.trap(0, 'dismay', 0, 0); T.p(1, 'breaker', 1, -1, { m: 6, face: 4 }); T.p(1, 'snare', -1, 0, { m: 5, face: 4 }); T.p(0, 'breaker', 0, 3); T.p(0, 'lancer', -3, 3); return T.s; }, done: clear },
  { id: 'p7', name: 'Feint within the feint', text: 'You hold two cards and may play only one. Destroy all three enemies.',
    make() { const T = table({ orders: 2, hand: ['march', 'feint'] }); T.p(0, 'breaker', 0, 2); T.p(0, 'troop', -3, 3); T.p(0, 'source', 1, 3); T.p(1, 'troop', 0, 0, { m: 3, face: 4 }); T.p(1, 'watcher', 1, -2, { m: 3, face: 4 }); T.p(1, 'fodder', -3, 1, { m: 2, face: 4 }); return T.s; }, done: clear },
  { id: 'p8', name: 'Accepting surrender', text: 'Take the far crux-point. Your own piece cannot get there this turn, but a turned enemy can.',
    make() { const T = table({ orders: 1, pr: 1, hand: ['feint'] }); const b = T.crux(2, -4, 1); T.p(1, 'lancer', 0, 0, { m: 2, face: 4 }); T.p(1, 'source', -1, -3); T.p(0, 'bastion', 0, 1); T.s.goalCells = [b]; return T.s; }, done: holds },
  { id: 'p9', name: 'Water against fire', text: 'On the Board of Becoming the elements decide. Quench both fires.',
    make() { const T = table({ board: 2, orders: 2, hand: ['e-water', 'e-earth'] }); T.p(0, 'host', 0, 3); T.p(0, 'ghost', -3, 3); T.p(1, 'breaker', 0, 0, { m: 7, face: 4 }); T.p(1, 'breaker', 1, -1, { m: 6, face: 4 }); return T.s; }, done: clear },
  { id: 'p10', name: 'A bridge of earth', text: 'The crux-point lies across the river. Take it this turn.',
    make() { const T = table({ board: 2, orders: 1, hand: ['e-earth', 'e-air'] }); const g = E.geo(T.s); for (let c = 0; c < g.n; c++) if (g.r[c] === 0) T.s.ter[c] = WATER; const a = T.crux(0, -1, 1); T.p(0, 'lancer', -1, 1); T.p(0, 'troop', 2, 2); T.p(1, 'source', 2, -4); T.s.goalCells = [a]; return T.s; }, done: holds },
  { id: 'p11', name: 'The ghost element', text: 'Life turns the shaken. Finish with three pieces of your own and no enemy left.',
    make() { const T = table({ board: 2, orders: 1, hand: ['e-life'] }); T.p(0, 'breaker', 0, 3); T.p(1, 'troop', 0, 0, { m: 5, face: 4 }); T.p(1, 'lancer', 1, 0, { m: 2, face: 4 }); return T.s; },
    done: s => clear(s) && mine(s) >= 3 },
  { id: 'p12', name: 'Three become one', text: 'One order is not enough for scattered troops. Merge them, then bring the attack-piece down.',
    make() { const T = table({ orders: 1, hand: ['feint'] }); T.p(0, 'troop', 0, 2); T.p(0, 'troop', -1, 2); T.p(0, 'troop', 1, 2); T.p(1, 'breaker', 0, 0, { m: 3, face: 4 }); T.t(WALL, [0, 0]); return T.s; }, done: s => clear(s) && s.pcs.some(p => p.k === K.host) },
];
