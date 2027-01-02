// Lessons aboard the Limiting Factor. Each is a small staged board, a line from
// the ship, and a test of what the player did. Pure logic, so it can be tested.
import * as E from '../core/engine.js';
import { K, C, FOREST, MARSH, WATER, WALL } from '../core/data.js';
import { table } from './puzzles.js';

function stage(o = {}) {
  const T = table({ rad: 5, orders: 3, pr: 1, ...o });
  T.s.rounds = 12; T.s.flags = { endless: 1, fixed: 1, nopact: 1 };
  T.s.pl[0].name = 'Gurgeh'; T.s.pl[0].who = 'gurgeh'; T.s.pl[1].name = 'Limiting Factor'; T.s.pl[1].who = 'ship'; T.s.pl[1].pr = 3;
  T.s.homes = [T.at(-2, 4), T.at(2, -4)];
  return T;
}
const has = (ev, t, f = () => true) => ev.some(e => e.t === t && f(e));
const mine = (s, k) => s.pcs.find(p => p.o === 0 && (k === undefined || p.k === K[k]));
const foes = s => s.pcs.filter(p => p.o === 1);
const clear = s => !foes(s).length;
const holds = s => s.goalCells.every(c => s.own[c] === 0);
const dress = T => { T.t(FOREST, [-5, 1], [-5, 2], [-4, 3], [5, -1], [4, -4], [5, -3]); T.t(WATER, [3, 2], [4, 1], [2, 3]); T.t(MARSH, [3, 1]); for (const [q, r] of [[-1, -4], [0, -4], [-2, -3]]) T.s.hgt[T.at(q, r)] = 1; return T; };

// keep: continue on the same board. allow: which actions count. reply: what the ship does on its turn.
export const LESSONS = [
  { id: 'walk', say: 'learn.walk', goal: 'Walk across the board', keys: 'Use W A S D to walk', touch: 'Use the stick to walk',
    make() { const T = dress(stage()); T.p(0, 'troop', -1, 3); T.p(0, 'troop', -2, 3); T.p(0, 'lancer', 0, 3); T.crux(0, 0); return T.s; },
    allow: [], done: (s, ev, ui) => ui.walked > 5 },
  { id: 'look', say: 'learn.look', goal: 'Look around, or take the high seat', keys: 'Drag to look around · V for the high seat', touch: 'Drag to look around · tap the view button for the high seat',
    keep: 1, allow: [], done: (s, ev, ui) => ui.turned > 1.2 || ui.viewed },
  { id: 'select', say: 'learn.select', goal: 'Choose one of your troops', keep: 1, allow: [], mark: s => s.pcs.filter(p => p.k === K.troop).map(p => p.c),
    done: (s, ev, ui) => !!ui.sel && E.piece(s, ui.sel)?.k === K.troop },
  { id: 'move', say: 'learn.move', goal: 'Move the troop onto open ground', keep: 1, allow: ['move'], done: (s, ev) => has(ev, 'move', e => e.o === 0) },
  { id: 'crux', say: 'learn.crux', goal: 'Take the crux-point', keep: 1, allow: ['move'],
    enter(s) { const c = s.cruxes[0]; s.goalCells = [c]; s.ord = Math.max(s.ord, 2); for (const p of s.pcs) p.a = 0; const q = E.at(s, c); if (q && q.o === 0) { const f = E.hooks.freeNear(s, q, s.homes[0]); if (f >= 0) q.c = f; } s.own[c] = -1; },
    done: holds },
  { id: 'end', say: 'learn.end', goal: 'End your turn', keep: 1, allow: ['end', 'move'],
    reply(s, ev) { const g = E.geo(s), c = E.hooks.freeNear(s, { k: K.troop }, g.at(1, -1), 3); const p = E.addPiece(s, 1, K.troop, c, { m: 3 }); E.hooks.face(s, p); ev.push({ t: 'add', id: p.id, c, o: 1 }); },
    done: (s, ev) => s.cur === 0 && foes(s).length > 0 },
  { id: 'attack', say: 'learn.attack', goal: 'Choose your light-attacker, then strike the enemy', keep: 1, allow: ['hit', 'move'],
    enter(s) { s.goalCells = []; s.ord = 3; const D = foes(s)[0], A = mine(s, 'lancer'); if (D && A && E.approach(s, A, D) < 0) { const g = E.geo(s); const c = g.within(D.c, 2).find(c => !E.at(s, c) && E.canStand(s, E.kind(A), c)); if (c !== undefined) A.c = c; } },
    done: clear },
  { id: 'flank', say: 'learn.flank', goal: 'Strike the weak flank, marked in orange', allow: ['hit'],
    make() { const T = dress(stage({ orders: 1 })); T.p(1, 'breaker', 0, 0, { m: 4, face: 4, h: 1 }); T.p(0, 'breaker', -1, 3); T.p(0, 'lancer', 3, 0); T.t(WALL, [-1, 1], [0, 1], [-1, 0]); return T.s; }, done: clear },
  { id: 'charge', say: 'learn.charge', goal: 'Give the light-attacker a long run before it strikes', allow: ['hit'],
    make() { const T = dress(stage({ orders: 1 })); T.p(1, 'troop', 0, -1, { m: 4, face: 4 }); T.t(WATER, [1, -2], [0, -2], [-1, -1], [1, -1], [0, 0]); T.p(0, 'lancer', -1, 1); T.p(0, 'lancer', -3, 4); return T.s; }, done: clear },
  { id: 'snare', say: 'learn.snare', goal: 'Use the trip-piece against the light-attacker', allow: ['hit'],
    make() { const T = dress(stage({ orders: 1 })); T.p(1, 'lancer', 0, 0, { m: 3, face: 4 }); T.p(0, 'troop', -2, 2); T.p(0, 'snare', 1, 2); return T.s; }, done: clear },
  { id: 'spare', say: 'learn.spare', goal: 'Strike the shaken enemy and accept its surrender', allow: ['hit'],
    make() { const T = dress(stage({ orders: 1 })); T.p(1, 'breaker', 0, 0, { m: 3, face: 4 }); T.p(0, 'breaker', -1, 2); return T.s; }, done: (s, ev) => has(ev, 'turn') },
  { id: 'terrain', say: 'learn.terrain', goal: 'Strike from the high ground', allow: ['hit'],
    make() { const T = stage({ orders: 1 }); T.p(1, 'breaker', 0, 0, { m: 3, face: 4 }); T.t(FOREST, [0, 0]); T.t(MARSH, [0, 1], [-1, 1], [1, 0]); T.s.hgt[T.at(-1, 0)] = 1; T.s.hgt[T.at(-2, 1)] = 1; T.s.hgt[T.at(-2, 0)] = 1; T.p(0, 'breaker', -2, 2); return T.s; }, done: clear },
  { id: 'merge', say: 'learn.merge', goal: 'Choose a troop and merge the three', allow: ['merge'],
    make() { const T = dress(stage({ orders: 1 })); T.p(0, 'troop', 0, 1); T.p(0, 'troop', -1, 1); T.p(0, 'troop', 0, 2); return T.s; }, done: (s, ev) => has(ev, 'merge') },
  { id: 'source', say: 'learn.source', goal: 'Move the power-source within two cells of your crux-point', allow: ['move'],
    make() { const T = dress(stage({ orders: 2 })); T.s.goalCells = [T.crux(0, -1, 0)]; T.p(0, 'source', -1, 3); return T.s; },
    done: s => E.geo(s).d(mine(s).c, s.goalCells[0]) <= 2 },
  { id: 'trap', say: 'learn.trap', goal: 'Choose the Ruin card and lay it in the marked path', allow: ['card'], after: 'learn.trap2',
    make() { const T = dress(stage({ orders: 1, hand: ['ruin'] })); T.p(0, 'troop', 0, 2); T.p(1, 'lancer', 1, -3, { m: 4 }); T.s.goalCells = [T.at(0, 0)]; T.s.marks = [T.at(0, 0), T.at(1, 0), T.at(0, 1)]; return T.s; },
    only: (s, a) => s.marks.includes(a.c),
    reply(s, ev) { const D = foes(s)[0], t = s.traps[0]; if (!D || !t) return; const r = E.act(s, 1, { t: 'move', id: D.id, c: t.c }); ev.push(...r.ev); },
    wait: 1, done: (s, ev) => has(ev, 'trap') },
  { id: 'seed', say: 'learn.seed', goal: 'Choose the seed and read a second sign', allow: ['read'],
    make() { const T = stage({ orders: 2 }); T.t(FOREST, [1, 1], [2, 1], [2, 0]); T.s.hgt[T.at(-2, 1)] = 1; T.s.hgt[T.at(-3, 2)] = 1; T.p(0, 'seed', 0, 2, { sn: 1, kn: 1 }); return T.s; },
    done: (s, ev) => has(ev, 'read') },
  { id: 'seed2', say: 'learn.seed2', goal: 'Plant the seed where it will become a Leviathan', keep: 1, allow: ['move'],
    enter(s) { const g = E.geo(s), p = mine(s); s.goalCells = [...Array(s.ter.length).keys()].filter(c => s.ter[c] === FOREST).sort((a, b) => g.d(a, p.c) - g.d(b, p.c)); },
    then(s, ev) { const p = mine(s, 'seed'); if (p && s.goalCells.includes(p.c)) { p.k = K.leviathan; p.m = 11; delete p.sn; delete p.kn; ev.push({ t: 'bloom', id: p.id, c: p.c, k: p.k, o: 0 }); } },
    done: (s, ev) => has(ev, 'bloom') },
  { id: 'ghost', say: 'learn.ghost', goal: 'Bring your observer near the forest to find what hides there', allow: ['move'],
    make() { const T = stage({ orders: 3 }); T.t(FOREST, [1, -3], [2, -3], [1, -2], [0, -3], [2, -4], [0, -2]); T.p(1, 'ghost', 1, -3); T.trap(1, 'ruin', -1, -2); T.p(0, 'watcher', -1, 3); T.s.goalCells = [T.at(1, -2)]; return T.s; },
    done: s => foes(s).every(p => !E.hiddenFrom(s, p, 0)) },
  { id: 'elements', say: 'learn.elements', goal: 'Water quenches fire. Strike the fire piece with your water piece', allow: ['hit'],
    make() { const T = dress(stage({ board: 2, orders: 1 })); T.p(1, 'breaker', 0, 0, { m: 3, face: 4 }); T.t(WATER, [1, -1], [0, -1], [-1, 0], [1, 0], [0, 1]); T.t(FOREST, [-1, 1]); T.p(0, 'host', -2, 2); T.p(0, 'lancer', -1, 2); return T.s; }, done: clear },
  { id: 'elem2', say: 'learn.elem2', goal: 'Play the Water card on the enemy', allow: ['card'],
    make() { const T = dress(stage({ board: 2, orders: 1, hand: ['e-water'] })); T.p(0, 'troop', -1, 3); T.p(1, 'breaker', 0, 0, { m: 3 }); return T.s; }, done: clear },
  { id: 'link', say: 'learn.link', goal: 'Bring your pieces together around the enemy and overwhelm it', allow: ['move', 'hit'],
    make() { const T = dress(stage({ board: 2, orders: 3 })); T.p(1, 'bastion', 0, 0, { m: 5, face: 4 }); T.p(0, 'breaker', 0, 1); T.p(0, 'troop', -2, 2); T.p(0, 'troop', 2, 1); return T.s; }, done: clear },
];

export const allows = (L, s, a) => (L.allow.includes(a.t) || (a.t === 'end' && L.free)) && (!L.only || L.only(s, a));
/** True once nothing the lesson allows can still be done. */
export function stuck(L, s) {
  if (!L.allow.length || L.allow.includes('end') || L.allow.includes('read') || L.wait) return false;
  if (L.allow.includes('card') && s.cardsLeft > 0 && s.pl[0].hand.length) return false;
  const ready = s.pcs.filter(p => p.o === 0 && E.canAct(s, p));
  if (L.allow.includes('move') || L.allow.includes('merge')) return !ready.length;
  return !L.allow.includes('hit') || !ready.some(p => E.targets(s, p).length);
}
export const marksOf = (L, s) => (L.mark ? L.mark(s) : s.marks || s.goalCells || []);

/** The short game that ends the lessons. */
export function practice(attempt = 0) {
  const army = ['premise', 'troop', 'troop', 'lancer', 'breaker', 'snare', 'seed', 'source'];
  return E.createGame({ seed: 11, hidden: 11 + attempt, board: 0, rounds: 6, rad: 5, players: [
    { who: 'gurgeh', name: 'Gurgeh', pr: 1, army, reserve: 0, adv: 1, edge: 1 },
    { who: 'ship', name: 'Limiting Factor', pr: 2, army, reserve: 0, adv: -1, ai: { lv: 0 } }] });
}
