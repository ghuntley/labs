import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../../games/azad/core/engine.js';
import * as AI from '../../games/azad/core/ai.js';
import { makeBoard, geometry, rng } from '../../games/azad/core/board.js';
import { KINDS, K, C, CARDS, FOREST, WATER, MARSH, PLAIN, BLOOMS, STRAINS, SENSES, BEATS, edge, PREMISES } from '../../games/azad/core/data.js';
import { R } from '../../games/azad/core/rules.js';
import { table } from '../../games/azad/js/puzzles.js';

const duel = (o = {}) => E.createGame({ seed: 3, players: [{ pr: 2, ai: { lv: 1 } }, { pr: 2, ai: { lv: 1 } }], ...o });
const arena = (o = {}) => { const T = table({ rad: 5, orders: 4, ...o }); T.s.rounds = 9; T.s.flags = { endless: 1 }; return T; };
const sane = s => {
  const seen = new Set();
  for (const p of s.pcs) { assert.ok(!seen.has(p.c), 'one piece a cell'); seen.add(p.c); assert.ok(p.m > 0 && p.m <= KINDS[p.k].mor); assert.ok(p.c >= 0 && p.c < s.ter.length); assert.ok(!s.pl[p.o].out); }
  for (const v of E.scores(s)) assert.ok(Number.isInteger(v) && v >= 0);
  for (const p of s.pl) assert.ok(p.hand.every(c => CARDS[c]));
};

test('boards are deterministic, connected and fair in a duel', () => {
  for (let b = 0; b < 3; b++) for (const n of [2, 3, 4, 6, 10]) {
    const A = makeBoard({ seed: 9, board: b, players: n }), B = makeBoard({ seed: 9, board: b, players: n });
    assert.deepEqual(A.ter, B.ter); assert.equal(new Set(A.homes).size, n); assert.ok(A.cruxes.length >= Math.min(n, 5));
    const g = A.g, seen = new Set([A.homes[0]]), st = [A.homes[0]];
    while (st.length) { const c = st.pop(); for (let d = 0; d < 6; d++) { const j = g.nb[c * 6 + d]; if (j >= 0 && !seen.has(j) && A.ter[j] !== WATER) { seen.add(j); st.push(j); } } }
    for (const c of [...A.homes, ...A.cruxes]) assert.ok(seen.has(c));
    if (n === 2) for (let c = 0; c < g.n; c++) { const t = g.at(-g.q[c], -g.r[c]); assert.equal(A.ter[c], A.ter[t]); assert.equal(A.crux[c], A.crux[t]); }
  }
});

test('whole games of every size stay consistent and finish', () => {
  for (const [n, b] of [[2, 0], [2, 1], [2, 2], [4, 2], [10, 0]]) {
    const s = E.createGame({ seed: n + b, board: b, players: [...Array(n)].map((_, i) => ({ pr: i % 6, ai: { lv: 1 } })) });
    let k = 0; while (!s.over && k++ < 200) { AI.playTurn(s); sane(s); }
    assert.ok(s.over);
  }
});

test('the same seed and orders give the same game', () => {
  const run = () => { const s = duel({ board: 2 }); for (let i = 0; i < 8; i++) AI.playTurn(s); return JSON.stringify(s); };
  assert.equal(run(), run());
});

test('illegal orders are refused and change nothing', () => {
  const s = duel(), before = JSON.stringify({ ...s, acts: 0 }), mine = s.pcs.find(p => p.o === 0), theirs = s.pcs.find(p => p.o === 1);
  for (const a of [null, 5, {}, { t: 'x' }, { t: 'move', id: theirs.id, c: 3 }, { t: 'move', id: mine.id, c: -1 }, { t: 'move', id: mine.id, c: 9999 }, { t: 'move', id: mine.id, c: mine.c }, { t: 'hit', id: mine.id, d: theirs.id }, { t: 'hit', id: mine.id, d: mine.id },
    { t: 'card', i: 99, c: 1 }, { t: 'card', i: 0, c: 1.5 }, { t: 'deploy', i: -1, c: 0 }, { t: 'spring', c: 0 }, { t: 'merge', id: mine.id }, { t: 'offer', p: 1 }, { t: 'accept', p: 1 }, { t: 'break', p: 1 }, { t: 'quo' }, { t: '__proto__' }]) assert.equal(E.act(s, 0, a).ok, false, JSON.stringify(a));
  assert.equal(E.act(s, 1, { t: 'end' }).ok, false); assert.equal(E.act(s, 7, { t: 'end' }).ok, false);
  assert.equal(JSON.stringify({ ...s, acts: 0 }), before);
});

test('orders and one action per piece are enforced', () => {
  const T = arena({ orders: 2 }), a = T.p(0, 'troop', 0, 0); T.p(0, 'troop', 0, 3); const c = T.p(0, 'troop', -3, 3);
  assert.ok(E.act(T.s, 0, { t: 'move', id: a.id, c: T.at(1, 0) }).ok);
  assert.equal(E.act(T.s, 0, { t: 'move', id: a.id, c: T.at(2, 0) }).ok, false);
  assert.equal(T.s.own[T.at(2, 0)], 0, 'troops claim around them');
  assert.ok(E.act(T.s, 0, { t: 'move', id: c.id, c: T.at(-3, 2) }).ok); assert.equal(T.s.ord, 0);
  assert.ok(!T.s.pcs.some(p => E.canAct(T.s, p)));
});

test('flank, height, momentum and elements shift a clash', () => {
  const T = arena(), D = T.p(1, 'troop', 0, 0, { face: 0, h: 0 }), A = T.p(0, 'lancer', 0, 4), g = E.geo(T.s), nb = d => g.nb[D.c * 6 + d];
  const m = (c, mv = 0) => E.clash(T.s, A, D, c, mv).m;
  assert.ok(m(nb(2)) > m(nb(1)) && m(nb(1)) > m(nb(0)));
  D.h = 1; assert.ok(m(nb(4)) > m(nb(2))); D.h = 0;
  assert.equal(m(nb(0), 4), m(nb(0)) + 2);
  T.s.hgt[nb(0)] = 1; assert.equal(m(nb(0)), m(nb(5)) + 1);
  for (const [a, b] of BEATS) { assert.equal(edge(a, b), 1); assert.equal(edge(b, a), -1); }
  for (let x = -6; x < 10; x++) { const [d, k] = E.outcome(x), [d2] = E.outcome(x + 1); assert.ok(d2 >= d && d <= R.maxDamage && k <= R.maxBack); }
});

test('a shaken piece may be spared once a turn, but never under Dominion', () => {
  const T = arena(), A = T.p(0, 'breaker', 0, 1), D = T.p(1, 'troop', 0, 0, { m: 2 });
  assert.ok(E.canSpare(T.s, A, D));
  E.act(T.s, 0, { t: 'hit', id: A.id, d: D.id, s: 1 }); assert.equal(D.o, 0); assert.equal(T.s.pl[0].spared, 1);
  const B = T.p(0, 'breaker', 2, 1), F = T.p(1, 'troop', 2, 0, { m: 2 }); assert.ok(!E.canSpare(T.s, B, F));
  T.s.sparedNow = 0; T.s.pl[0].pr = 0; assert.ok(PREMISES[0].noSpare && !E.canSpare(T.s, B, F));
});

test('traps are hidden, spring on entry and can be called in', () => {
  const T = arena({ hand: ['ruin', 'dismay'] }); T.p(0, 'troop', 0, 2); const F = T.p(1, 'lancer', 0, -3);
  assert.ok(E.act(T.s, 0, { t: 'card', i: 0, c: T.at(0, 0) }).ok);
  assert.equal(E.act(T.s, 0, { t: 'card', i: 0, c: T.at(1, 1) }).ok, false, 'one card a turn');
  const v = E.view(T.s, 1); assert.equal(v.traps.length, 0); assert.equal(v.nt[0], 1); assert.equal(v.pl[0].hand.length, 0);
  E.act(T.s, 0, { t: 'end' });
  const r = E.act(T.s, 1, { t: 'move', id: F.id, c: T.at(0, 0) });
  assert.ok(r.ev.some(e => e.t === 'trap') && !E.piece(T.s, F.id));
  const U = arena(); U.trap(0, 'dismay', 0, 0); const G = U.p(1, 'breaker', 1, 0); U.p(0, 'troop', 0, 4);
  assert.ok(E.act(U.s, 0, { t: 'spring', c: U.at(0, 0) }).ok); assert.equal(G.m, KINDS[K.breaker].mor - 2);
});

test('ghosts hide in forest until observed or stumbled upon', () => {
  const T = arena(); T.t(FOREST, [0, 0]); const G = T.p(1, 'ghost', 0, 0), A = T.p(0, 'troop', 0, 2);
  assert.ok(!E.piece(E.view(T.s, 0), G.id));
  const r = E.act(T.s, 0, { t: 'move', id: A.id, c: G.c }); assert.ok(r.ok && r.ev.some(e => e.t === 'spot')); assert.ok(E.piece(E.view(T.s, 0), G.id));
  G.exp = 0; T.p(0, 'watcher', 0, 2); assert.ok(E.piece(E.view(T.s, 0), G.id));
});

test('two signs identify every strain and ground decides the bloom', () => {
  for (let i = 0; i < 4; i++) for (const kn of [3, 5, 6]) assert.deepEqual(E.strainsLeft({ sn: i, kn }), [i]);
  for (const S of SENSES) assert.equal(STRAINS.filter(s => s[S.id]).length, 2);
  const T = arena(); T.t(FOREST, [0, 0]); const p = T.p(0, 'seed', 0, 0, { sn: 1, kn: 1 });
  assert.equal(E.strainsLeft(E.piece(E.view(T.s, 0), p.id)).length, 2); assert.equal(E.strainsLeft(E.piece(E.view(T.s, 1), p.id)).length, 4);
  assert.ok(E.act(T.s, 0, { t: 'read', id: p.id }).ok);
  for (let i = 0; i < 4; i++) E.act(T.s, T.s.cur, { t: 'end' });
  assert.equal(p.k, K[BLOOMS[1].wild]);
});

test('every card can be played and keeps the board sound', () => {
  CARDS.forEach((card, k) => {
    const s = duel({ board: 2, seed: k + 1 }); for (let i = 0; i < 6; i++) AI.playTurn(s);
    const o = s.cur; s.pl[o].hand = [k]; s.cardsLeft = 1; s.traps = [];
    const cells = E.cardTargets(s, o, k); assert.ok(cells.length, card.id);
    const c = cells.find(c => s.pcs.some(p => p.c === c && p.o !== o)) ?? cells[cells.length >> 1];
    assert.ok(E.act(s, o, { t: 'card', i: 0, c }).ok, card.id); sane(s);
  });
  const T = arena({ board: 2, hand: ['e-water'] }); T.p(0, 'troop', 0, 3); E.act(T.s, 0, { t: 'card', i: 0, c: T.at(0, 0) }); assert.equal(T.s.ter[T.at(0, 0)], MARSH);
});

test('troops merge and split again', () => {
  const T = arena(), a = T.p(0, 'troop', 0, 0); T.p(0, 'troop', 1, 0); T.p(0, 'troop', 0, 1);
  assert.ok(E.act(T.s, 0, { t: 'merge', id: a.id }).ok); assert.equal(T.s.pcs.length, 1); assert.equal(a.k, K.host);
  E.act(T.s, 0, { t: 'end' }); E.act(T.s, 1, { t: 'end' });
  assert.ok(E.act(T.s, 0, { t: 'split', id: a.id }).ok); assert.equal(T.s.pcs.length, 3);
});

test('pacts bind, betrayal costs, and an agreed halt ends play', () => {
  const s = E.createGame({ seed: 2, players: [{}, {}, {}] });
  assert.ok(E.act(s, 0, { t: 'offer', p: 1 }).ok); assert.ok(E.act(s, 1, { t: 'accept', p: 0 }).ok); assert.ok(E.allied(s, 0, 1));
  assert.ok(E.act(s, 0, { t: 'break', p: 1 }).ok); assert.ok(!E.allied(s, 0, 1)); assert.equal(s.pl[0].pts, -R.betrayCost);
  s.round = 6; for (let i = 0; i < 3; i++) { E.act(s, s.cur, { t: 'quo' }); if (!s.over) E.act(s, s.cur, { t: 'end' }); }
  assert.ok(s.over); assert.equal(s.why, 'agreed');
});

test('whoever concedes a duel loses it', () => {
  const s = duel(); s.pl[0].pts = 50000; E.act(s, 0, { t: 'quit' }); assert.ok(s.over); assert.equal(E.placings(s)[0], 1);
});

test('random orders never break the rules', () => {
  const r = rng(77);
  for (const b of [0, 2]) {
    const s = E.createGame({ seed: 5, board: b, players: [0, 1, 2].map(i => ({ pr: i * 2 + 1 })) });
    for (let i = 0; i < 1500 && !s.over; i++) {
      const p = r.pick(s.pcs), q = r.pick(s.pcs), t = r.pick(['move', 'move', 'hit', 'hit', 'card', 'deploy', 'read', 'guise', 'merge', 'split', 'rest', 'spring', 'offer', 'accept', 'break', 'end']);
      E.act(s, t === 'accept' ? r.int(3) : s.cur, { t, id: p.id, d: q.id, c: t === 'hit' ? -1 : r.pick(E.geo(s).within(p.c, 3)), i: r.int(3), p: r.int(3), s: r.int(2) });
      if (i % 50 === 0) sane(s);
    }
    sane(s);
  }
});

test('stronger minds beat weaker ones', () => {
  let won = 0; const N = 10;
  for (let i = 0; i < N; i++) {
    const me = i & 1, s = E.createGame({ seed: 100 + i, board: i % 3, players: [0, 1].map(k => ({ pr: 2, ai: { lv: k === me ? 3 : 0 } })) });
    while (!s.over) AI.playTurn(s);
    if (E.placings(s)[0] === me) won++;
  }
  assert.ok(won >= 8, `master won ${won}/${N}`);
});

test('foresight plans in slices, changes nothing while thinking and ignores hidden cards', () => {
  for (const n of [2, 3]) {
    const s = E.createGame({ seed: 11, board: 0, players: [...Array(n)].map((_, i) => ({ pr: i, ai: { lv: 4, st: 'turtle' } })) });
    for (let i = 0; i < n * 2; i++) AI.playTurn(s, { lv: 1 });
    const before = JSON.stringify(s), it = AI.turn(s, { sliced: 1 });
    let slices = 0, r; while ((r = it.next()).value !== AI.THOUGHT) { assert.equal(r.value, undefined); slices++; }
    assert.ok(slices > 5); assert.equal(JSON.stringify(s), before);
    const other = E.clone(s), foe = (s.cur + 1) % n; other.pl[foe].hand = [C.scorch]; other.rs = 99;
    assert.deepEqual(AI.plan(s), AI.plan(other));
    const whole = E.clone(s); AI.playTurn(whole);
    while (!it.next().done);
    assert.equal(JSON.stringify(s), JSON.stringify(whole));
    let k = 0; while (!s.over && k++ < 60) { AI.playTurn(s, s.cur ? { lv: 1 } : { lv: 3 }); sane(s); }
    assert.ok(s.over);
  }
});
