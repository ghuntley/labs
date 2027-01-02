import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../services/realtime/three-body-problem.mjs';
import { MODE, NET, SOLVED, encode, decode, vote, unvote, votesAt } from '../../games/three-body-problem/js/net.js';
import { Game } from '../../games/three-body-problem/js/sim.js';
import { SCENES, CHOICES, LIMITS, MAX_PICKS, sceneById, blank, validSave, record, checkpoint } from '../../games/three-body-problem/js/campaign.js';
import { T } from '../../games/three-body-problem/js/tuning.js';
import { layoutOf } from '../../games/three-body-problem/js/world/sets.js';

globalThis.addEventListener ??= () => {};
const { Link } = await import('../../games/three-body-problem/js/live.js');
const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
const R = S.threeBodyProblem(exact, integer), M = R.liveModes[MODE];
const J = o => JSON.parse(JSON.stringify(o));

function hub() {
  const h = { now: 1000, w: M.shared.initial(1), seats: [], n: 0 };
  const presence = () => { M.shared.presence(h.w, h.seats.map(s => ({ seatId: s.seatId, online: true })), h.now); h.push(); };
  h.view = () => J({ roomId: 'r', serverMs: h.now, shared: h.w, members: h.seats.map(({ seatId, playerId, name, seq, state }) => ({ seatId, playerId, name, seq, state, online: true })) });
  h.push = () => { for (const s of h.seats) s.onView(h.view()); };
  h.client = id => ({ playerId: id, now: () => h.now, onStatus() {},
    async joinLive(mode, o) {
      assert.equal(mode, MODE);
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, seq: 0, state: null }; h.seats.push(s); presence();
      return { view: h.view(),
        send(st) { st = J(st); assert.ok(JSON.stringify(st).length <= 256); assert.ok(M.validate(st, s.state), JSON.stringify(st)); h.w = M.shared.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; s.seq++; return true; },
        emit(e) { assert.ok(M.validateEvent(e, s.ev)); s.ev = e; for (const x of h.seats) if (x !== s) x.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    } });
  h.join = async (id, scene = 'madness/ruan') => {
    const s = sceneById(scene), g = new Game(s, layoutOf(s)), log = [];
    const l = new Link(Object.fromEntries(['join', 'part', 'move', 'signal', 'breakthrough', 'decided', 'chaos', 'chaosEnd', 'event'].map(k => [k, (...a) => log.push([k, ...a])])));
    l.setClient(h.client(id)); l.attach(g, s.i); await null; await null; await null;
    return { g, l, log, has: k => log.filter(e => e[0] === k).length };
  };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; for (const p of ps) p.l.update(0.1); M.shared.tick(h.w, h.now); h.push(); } };
  return h;
}

test('client and hub agree on limits and formats', () => {
  assert.equal(NET.seats, S.SEATS); assert.equal(NET.lim, S.LIM); assert.equal(NET.goal, S.GOAL); assert.equal(NET.maxScene, S.MAX_SCENE); assert.equal(NET.maxChoice, S.MAX_CHOICE);
  assert.equal(MAX_PICKS, S.MAX_CHOICE); assert.equal(LIMITS.at, S.MAX_SCENE);
  assert.ok(T.signalCooldownS * 1000 >= S.SIGNAL_MS);
  const zero = { d: 0, c: 0, k: 0, o: 0, v: 0 };
  for (const s of SCENES) { const g = new Game(s, layoutOf(s)); const st = encode(g, s.i, zero); assert.ok(M.validate(st, null), s.key); assert.ok(Math.abs(decode(st).x - g.p.x) < 0.06); }
  const g = new Game(SCENES[2], layoutOf(SCENES[2])); Object.assign(g.p, { x: -9999, y: -9999, z: -9999, a: -100 });
  const big = encode(g, 999, { d: 1e12, c: 1e12, k: 1e12, o: 1e12, v: 1e12 }); assert.ok(M.validate(big, null)); assert.ok(JSON.stringify(big).length <= 256, JSON.stringify(big));
  g.p.y = NaN; const st = encode(g, 3, { ...zero, d: 5 }); assert.ok(M.validate(st, null));
  assert.ok(!M.validate({ ...st, d: 0 }, st)); assert.ok(!M.validate({ ...st, extra: 1 }, null)); assert.ok(!M.validate({ ...st, a: 8 }, null)); assert.ok(!M.validate({ ...st, v: 769 }, null));
  assert.deepEqual(unvote(vote(CHOICES.length - 1, 3)), { n: CHOICES.length - 1, i: 3 });
  for (const d of [blank(), record(blank(), 70, 20000, 5, '1234'), checkpoint(blank(), 9, 200, ''), { ...blank(), done: [0, 0, 2 ** 30] }, { ...blank(), at: 128 }, { ...blank(), picks: 'a' }, { ...blank(), x: 1 }, null]) assert.equal(!!R.slots.auto[1](d), validSave(d));
  assert.ok(R.boards[MODE]({ score: LIMITS.best, stats: {} })); assert.ok(!R.boards[MODE]({ score: LIMITS.best + 1, stats: {} }));
});

test('observers see, signal and help one another', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b'), c = await h.join('c', 'spring/forest'), all = [a, b, c];
  h.run(all, 1);
  assert.equal(a.l.status, 'live'); assert.equal(a.l.peers.size, 2); assert.equal(a.l.here.length, 1);
  assert.equal([...a.l.peers.values()][0].name, 'Observer b');
  b.g.p.x += 3; h.run(all, 1); assert.ok(Math.abs(a.l.here[0].x - b.g.p.x) < 0.1);
  a.l.signal(); a.l.signal(); h.run(all, 0.2);
  assert.equal(b.has('signal'), 1, 'signals are rate limited'); assert.equal(c.has('signal'), 1); assert.equal(a.has('signal'), 0);
  a.l.emit(2); assert.equal(b.has('event'), 1); assert.equal(c.has('event'), 0, 'clues stay in their scene');
  a.l.decided(4, 1); h.run(all, 0.2);
  assert.deepEqual(b.log.find(e => e[0] === 'decided')[2], { n: 4, i: 1 }); assert.equal(a.has('decided'), 0);
  a.l.decided(4, 2); h.run(all, 0.2);
  assert.deepEqual(votesAt(b.l.world, 4, b.l.seat).map(v => v.i), [2], 'one vote per observer');
  const s = sceneById('madness/ruan'); c.l.attach(new Game(s, layoutOf(s)), s.i); h.run(all, 0.5); assert.equal(a.l.here.length, 2); assert.equal(a.has('move'), 1);
  for (let i = 0; i < 10; i++) { b.l.deed(4); h.run(all, 0.2); }
  assert.equal(a.has('breakthrough'), 1); assert.equal(b.has('breakthrough'), 1);
  c.l.leave(); h.run([a, b], 0.2); assert.equal(a.has('part'), 1); assert.equal(c.l.status, 'off');
});

test('the record of decisions stays bounded', () => {
  const w = M.shared.initial(); M.shared.presence(w, [{ seatId: 1, online: true }], 1);
  const g = new Game(SCENES[0], layoutOf(SCENES[0])); let prev = encode(g, 0, { d: 0, c: 0, k: 0, o: 0, v: 0 });
  for (let i = 0; i < 90; i++) { const s = { ...prev, v: vote(i, 0) }; M.shared.reduce(w, s, prev, { seatId: 1, now: 2 }); prev = s; }
  assert.equal(w.votes.length, S.MAX_VOTES); assert.ok(M.validateEvent({ n: 1, s: 0, k: SOLVED }, null));
});

test('chaotic eras are weathered together', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b');
  h.run([a, b], S.CHAOS_EVERY_MS / 2000 + 1);
  assert.equal(a.has('chaos'), 1); assert.ok(a.l.answer()); h.run([a, b], 0.2);
  assert.deepEqual(b.log.find(e => e[0] === 'chaosEnd'), ['chaosEnd', true, false]);
  h.run([a, b], (S.CHAOS_EVERY_MS + S.CHAOS_MS) / 1000 + 1);
  assert.equal(a.log.filter(e => e[0] === 'chaosEnd')[1][1], false);
});

test('a lone observer meets no chaotic era and late joiners get no replay', async () => {
  const h = hub(), a = await h.join('a');
  h.run([a], 100); assert.equal(a.has('chaos'), 0);
  a.l.signal(); h.run([a], 0.5);
  const b = await h.join('b'); h.run([a, b], 0.5); assert.equal(b.has('signal'), 0);
  b.g.assist(); assert.ok(b.g.aid > 0);
});
