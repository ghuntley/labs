import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../services/realtime/red-rising.mjs';
import { load } from './compile.mjs';
import { MODE, NET, EV, ACT, BOARDS, encode, decode, phaseOf } from '../../games/red-rising/js/net.js';
import { Game } from '../../games/red-rising/js/sim.js';
import { CROSSING } from '../../games/red-rising/js/journey.js';
import { blank, validSave, record, recordCross } from '../../games/red-rising/js/campaign.js';
import { T } from '../../games/red-rising/js/tuning.js';

globalThis.addEventListener ??= () => {};
const { Link } = await import('../../games/red-rising/js/live.js');
const BOOK = load(), zero = () => ({ d: 0, c: 0, k: 0, f: 0, o: 0 });
const game = i => { const g = new Game(i === NET.crossing ? CROSSING : BOOK[0].scenes[i], { ch: 1 }); g.step(1 / 60); return g; };
const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
const R = S.redRising(exact, integer), M = R.liveModes[MODE];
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
  h.join = async (id, scene = NET.crossing) => {
    const g = game(scene), log = [];
    const l = new Link(Object.fromEntries(['join', 'part', 'move', 'howl', 'rise', 'sally', 'sallyEnd', 'event', 'felled'].map(k => [k, (...a) => log.push([k, ...a])])));
    l.setClient(h.client(id)); l.attach(g, scene); await null; await null; await null;
    return { g, l, log, has: k => log.filter(e => e[0] === k).length };
  };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; for (const p of ps) p.l.update(0.1); M.shared.tick(h.w, h.now); h.push(); } };
  return h;
}

test('client and hub agree on limits and formats', () => {
  assert.equal(NET.seats, S.SEATS); assert.equal(NET.lim, S.LIM); assert.equal(NET.goal, S.GOAL); assert.equal(NET.maxScene, S.MAX_SCENE); assert.equal(NET.crossing, S.SIEGE);
  assert.ok(T.rallyCooldownS * 1000 >= S.HOWL_MS);
  let i = 0;
  for (const c of BOOK) for (const s of c.scenes) { const g = new Game(s, { ch: c.n }); const st = encode(g, i++, zero()); assert.ok(M.validate(st, null), s.title); assert.ok(Math.abs(decode(st).x - g.p.x) < 0.06); }
  assert.ok(i < NET.crossing);
  const g = game(NET.crossing); assert.equal(encode(g, NET.crossing, zero()).a, ACT.ride); assert.equal(phaseOf(g), 1);
  Object.assign(g.p, { x: 1e9, y: NaN, z: -1e9, yaw: -100 });
  const big = Object.fromEntries(Object.keys(zero()).map(k => [k, 1e12]));
  const st = encode(g, 999, big); assert.ok(M.validate(st, null)); assert.ok(JSON.stringify(st).length <= 256);
  assert.ok(!M.validate({ ...st, d: 0 }, st)); assert.ok(!M.validate({ ...st, extra: 1 }, null)); assert.ok(!M.validate({ ...st, a: 8 }, null));
  for (const d of [blank(), recordCross(record(blank(), 100, 20000, { good: 5 }), 3000), { ...blank(), done: [0, 0, 0, 2 ** 30] }, { ...blank(), at: 256 }, { ...blank(), x: 1 }, null]) assert.equal(!!R.slots.auto[1](d), validSave(d));
  for (const b of Object.values(BOARDS)) { assert.ok(R.boards[b]({ score: T.maxScore, stats: {} })); assert.ok(!R.boards[b]({ score: T.maxScore + 1, stats: {} })); }
});

const toWalls = g => { g.forgo(); for (let i = 0; i < 10 && g.kind !== 'fight'; i++) g.step(1 / 60); assert.equal(g.kind, 'fight'); };

test('the pack rides together, rallies and shares its kills', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b'), c = await h.join('c', 1), all = [a, b, c];
  h.run(all, 1);
  assert.equal(a.l.status, 'live'); assert.equal(a.l.peers.size, 2); assert.equal(a.l.here.length, 1);
  assert.equal([...a.l.peers.values()][0].name, 'Howler b');
  b.g.p.x += 3; h.run(all, 1); assert.ok(Math.abs(a.l.here[0].x - b.g.p.x) < 0.1);
  a.l.bump('k'); a.l.bump('k'); h.run(all, 0.2);
  assert.equal(b.has('howl'), 1, 'howling is rate limited'); assert.equal(c.has('howl'), 1); assert.equal(a.has('howl'), 0);
  // only those on the same ground of a scene meet
  toWalls(a.g); h.run(all, 0.5); assert.equal(b.l.here.length, 0); assert.equal(b.l.inScene.length, 1);
  toWalls(b.g); h.run(all, 0.5); assert.equal(b.l.here.length, 1); assert.equal(b.l.here[0].a, ACT.fight);
  a.l.bump('f'); c.l.bump('f'); h.run(all, 0.2);
  assert.equal(h.w.felled, 1, 'only the siege counts felled defenders'); assert.equal(b.has('felled'), 1); assert.equal(a.has('felled'), 0);
  a.l.n.f += 50; a.l.flush(); assert.equal(h.w.felled, 4, 'a burst of kills is capped');
  a.l.emit(EV.fury); assert.equal(b.has('event'), 1);
  c.l.attach(game(NET.crossing), NET.crossing); h.run(all, 0.5); assert.equal(a.l.inScene.length, 2); assert.equal(a.has('move'), 1);
  for (let i = 0; i < 12; i++) { b.l.deed(4); h.run(all, 0.2); }
  assert.equal(a.has('rise'), 1); assert.equal(b.has('rise'), 1);
  a.l.bump('c'); h.run(all, 0.2); assert.equal(h.w.won, 1);
  c.l.leave(); h.run([a, b], 0.2); assert.equal(a.has('part'), 1); assert.equal(c.l.status, 'off');
});

test('counterattacks are repelled together', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b');
  h.run([a, b], S.SALLY_EVERY_MS / 2000 + 1);
  assert.equal(a.has('sally'), 1); assert.ok(a.l.answer()); h.run([a, b], 0.2);
  assert.deepEqual(b.log.find(e => e[0] === 'sallyEnd'), ['sallyEnd', true, false]);
  h.run([a, b], (S.SALLY_EVERY_MS + S.SALLY_MS) / 1000 + 1);
  assert.equal(a.log.filter(e => e[0] === 'sallyEnd')[1][1], false);
});

test('a lone player meets no counterattacks and late joiners get no replay', async () => {
  const h = hub(), a = await h.join('a');
  h.run([a], 100); assert.equal(a.has('sally'), 0);
  a.l.bump('k'); a.l.bump('f'); h.run([a], 0.5);
  const b = await h.join('b'); h.run([a, b], 0.5); assert.equal(b.has('howl') + b.has('felled'), 0);
});

test('company speeds the charge and thins the garrison', () => {
  const run = company => { const g = game(NET.crossing); g.humans = 1; g.company = company; g.mode.K.obs = []; g.mode.gates = []; g.mode.started = true; for (let i = 0; i < 300; i++) g.step(1 / 60); return g.mode.d; };
  assert.ok(run(true) > run(false) * 1.03);
  const g = game(NET.crossing); g.mode.hp = 50; g.aid(25); assert.equal(g.mode.hp, 75);
  toWalls(g); const m = g.mode, n = m.alive.length;
  m.credit(2); assert.equal(m.alive.length, n - 2);
  assert.ok(g.events.filter(e => e.type === 'kill').every(e => e.ally), 'shared kills are not sent on again');
  m.hp = 50; g.aid(25); assert.equal(m.hp, 75); assert.ok(m.fury >= 25);
});
