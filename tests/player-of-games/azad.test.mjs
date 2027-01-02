import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../games/player-of-games/core/azad.js';
import { choose, playTurn, STYLES } from '../../games/player-of-games/core/ai.js';

const { K, C, G, OP } = A;
const duel = (o = {}) => A.create({ seed: 7, players: [{ doc: 2 }, { doc: 2, ai: 1 }], ...o });
/** An empty plain board keeping only the two Premises. */
function bare(o = {}) {
  const s = duel(o); s.t.fill(G.PLAIN); s.own.fill(-1); s.pc = s.pc.filter(p => p.k === K.PREMISE); s.pl.forEach(p => { p.hand = []; });
  return s;
}
const play = s => { let n = 0; while (!s.over && n++ < 500) { playTurn(s); s.ev = []; } return s; };

test('hex geometry is symmetric', () => {
  const g = A.geo(5); assert.equal(g.n, 91);
  for (let c = 0; c < g.n; c++) for (const x of g.nb[c]) { assert.equal(g.d(c, x), 1); assert.ok(g.nb[x].includes(c)); }
});

test('the same seed builds the same board and every player starts whole', () => {
  assert.deepEqual(duel(), duel());
  for (let board = 0; board < 4; board++) for (let n = 2; n <= 6; n++) {
    const s = A.create({ seed: n * 13 + board, board, players: Array.from({ length: n }, (_, i) => ({ doc: i % 5 })) });
    assert.equal(new Set(s.pc.map(p => p.c)).size, s.pc.length);
    for (let i = 0; i < n; i++) assert.ok(A.premise(s, i));
    assert.ok(s.t.includes(G.CRUX));
  }
});

test('a move claims ground, spends an order and cannot be repeated', () => {
  const s = bare(), g = A.geo(s.R), p = A.add(s, 0, K.TROOP, g.find(0, 2)), to = g.find(0, 0);
  assert.ok(A.act(s, 0, [OP.MOVE, p.id, to]));
  assert.equal(p.c, to); assert.equal(s.orders, 2); assert.equal(s.own[to], 0); assert.equal(s.own[g.find(0, 1)], 0);
  assert.ok(g.nb[to].every(c => s.own[c] === 0));
  assert.equal(A.act(s, 0, [OP.MOVE, p.id, g.find(1, 0)]), false);
});

test('illegal commands are refused', () => {
  const s = duel(), mine = s.pc.find(p => p.o === 0), theirs = s.pc.find(p => p.o === 1);
  for (const [i, cmd] of [[1, [OP.END]], [0, [OP.MOVE, theirs.id, 0]], [0, [OP.MOVE, mine.id, 9999]], [0, [OP.MOVE, 999, 0]], [0, [OP.CARD, 9, 0]], [0, [7]], [0, null]]) assert.equal(A.act(s, i, cmd), false);
});

test('support, terrain and elements decide fights', () => {
  const s = bare({ board: 2 }), g = A.geo(s.R), a = A.add(s, 0, K.TROOP, g.find(0, 1)), d = A.add(s, 1, K.TROOP, g.find(0, 0));
  a.el = 4; d.el = 4;
  const even = A.odds(s, a, d, a.c); assert.equal(even.diff, 0); assert.equal(even.win, 0);
  a.el = 1; d.el = 0; assert.equal(A.odds(s, a, d, a.c).diff, 2, 'water quenches fire');
  a.el = 0; d.el = 1; assert.equal(A.odds(s, a, d, a.c).diff, -2);
  a.el = d.el = 4; s.t[d.c] = G.FOREST; assert.equal(A.odds(s, a, d, a.c).diff, -1);
  s.t[d.c] = G.PLAIN; A.add(s, 0, K.TROOP, g.find(1, 0)); assert.equal(A.odds(s, a, d, a.c).diff, 1);
  assert.ok(A.act(s, 0, [OP.MOVE, a.id, d.c]));
  assert.ok(!A.byId(s, d.id)); assert.equal(a.c, d.c); assert.equal(s.pl[0].kills, 1);
});

test('pieces pass through friends but never strike from a friend\'s hex', () => {
  const s = bare(), g = A.geo(s.R), a = A.add(s, 0, K.TROOP, g.find(0, 2)); A.add(s, 0, K.TROOP, g.find(0, 1));
  const d = A.add(s, 1, K.TROOP, g.find(0, 0));
  for (const c of [g.find(1, 1), g.find(-1, 2)]) A.add(s, 0, K.TROOP, c);
  assert.ok(!A.reach(s, a).get(d.c));
});

test('odds on Origin add up over the dice', () => {
  const s = bare(), g = A.geo(s.R), a = A.add(s, 0, K.TROOP, g.find(0, 1)), d = A.add(s, 1, K.TROOP, g.find(0, 0));
  assert.ok(Math.abs(A.odds(s, a, d, a.c).win - 3 / 9) < 1e-9);
});

test('losing the Premise ends the game', () => {
  const s = bare({ board: 2 }), pr = A.premise(s, 1), g = A.geo(s.R); pr.m = 1;
  const a = A.add(s, 0, K.HEAVY, g.nb[pr.c][0], 3); s.surge = 2;
  assert.ok(A.act(s, 0, [OP.MOVE, a.id, pr.c]));
  assert.equal(s.over, 1); assert.equal(s.win, 0); assert.equal(s.pl[1].out, 1);
});

test('cards: one a turn, ambushes bite, sway converts', () => {
  const s = bare(), g = A.geo(s.R), p = A.add(s, 0, K.TROOP, g.find(0, 1)), q = A.add(s, 1, K.TROOP, g.find(0, 0), 1);
  s.pl[0].hand = [C.SWAY, C.SURGE];
  assert.ok(A.act(s, 0, [OP.CARD, 0, q.c])); assert.equal(q.o, 0);
  assert.equal(A.act(s, 0, [OP.CARD, 0, 0]), false);
  const e = A.add(s, 1, K.TROOP, g.find(3, -3), 3); s.traps.push({ c: g.find(3, -2), o: 0 });
  A.act(s, 0, [OP.END]);
  assert.ok(A.act(s, 1, [OP.MOVE, e.id, g.find(3, -1)]));
  assert.equal(e.c, g.find(3, -2)); assert.equal(e.m, 1); assert.ok(p);
});

test('every card can be played on some board', () => {
  for (let card = 0; card < A.CARDS.length; card++) {
    const s = bare({ board: 2 }), g = A.geo(s.R); A.add(s, 0, K.TROOP, g.find(0, 1), 1); A.add(s, 1, K.TROOP, g.find(0, 0), 1);
    s.pl[0].hand = [card];
    const t = A.targets(s, 0, card); assert.ok(t.length, A.CARDS[card].name);
    const c = card === C.AIR ? A.targets(s, 0, card, t[0])[0] : 0;
    assert.ok(A.act(s, 0, [OP.CARD, 0, t[0], c]), A.CARDS[card].name);
  }
});

test('biotechs mature into what their ground makes', () => {
  const s = bare(), g = A.geo(s.R), p = A.add(s, 0, K.SEED, g.find(0, 0)); s.t[p.c] = G.FOREST;
  for (let i = 0; i < 4; i++) A.act(s, s.turn, [OP.END]);
  assert.equal(p.k, K.SNARE);
});

test('the wire form round-trips and hides ambushes', () => {
  const s = duel(); for (let i = 0; i < 4; i++) playTurn(s); s.traps.push({ c: 3, o: 0 });
  const w = JSON.parse(JSON.stringify(A.pack(s))), u = A.unpack(w);
  assert.deepEqual(A.scores(u), A.scores(s)); assert.deepEqual(u.t, s.t); assert.deepEqual(u.pc, s.pc); assert.equal(u.traps.length, 0);
});

test('opponents only choose legal moves and finish every game', () => {
  for (let k = 0; k < 8; k++) {
    const n = 2 + (k % 4), s = A.create({ seed: 100 + k, board: k % 4, rounds: 6, players: Array.from({ length: n }, (_, i) => ({ doc: (i + k) % 5, ai: 1, style: (i + k) % STYLES.length, skill: 0.3 + i * 0.15 })) });
    let steps = 0;
    while (!s.over && steps++ < 2000) { const cmd = choose(s); assert.ok(A.act(s, s.turn, cmd), JSON.stringify(cmd)); s.ev = []; assert.equal(new Set(s.pc.map(p => p.c)).size, s.pc.length); }
    assert.ok(s.over); assert.ok(s.win >= 0);
  }
});

test('a stronger player usually wins', () => {
  let w = 0;
  for (let k = 0; k < 16; k++) { const me = k % 2, s = play(A.create({ seed: 500 + k, board: k % 3, rounds: 8, players: [0, 1].map(i => ({ doc: 2, ai: 1, skill: i === me ? 1 : 0.1 })) })); if (s.win === me) w++; }
  assert.ok(w >= 11, `won ${w}/16`);
});
