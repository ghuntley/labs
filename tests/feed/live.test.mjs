import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../services/realtime/feed.mjs';
import { load } from './compile.mjs';
import { MODE, NET, EV, BOARDS, encode, decode } from '../../games/feed/js/net.js';
import { Game } from '../../games/feed/js/sim.js';
import { RUSH, drafting } from '../../games/feed/js/flight.js';
import { blank, validSave, record, recordRush } from '../../games/feed/js/campaign.js';
import { T } from '../../games/feed/js/tuning.js';

globalThis.addEventListener ??= () => {};
const { Link } = await import('../../games/feed/js/live.js');
const BOOK = load().slice(1), zero = () => ({ d: 0, c: 0, k: 0, b: 0, n: 0, t: 0, o: 0 });
const game = i => { const g = new Game(i === NET.rush ? RUSH : BOOK[0].scenes[i], { ch: 1 }); g.step(1 / 60); return g; };
const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
const R = S.feed(exact, integer), M = R.liveModes[MODE];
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
  h.join = async (id, scene = NET.rush) => {
    const g = game(scene), log = [];
    const l = new Link(Object.fromEntries(['join', 'part', 'move', 'share', 'viral', 'trend', 'group', 'groupEnd', 'event'].map(k => [k, (...a) => log.push([k, ...a])])));
    l.setClient(h.client(id)); l.attach(g, scene); await null; await null; await null;
    return { g, l, log, has: k => log.filter(e => e[0] === k).length };
  };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; for (const p of ps) p.l.update(0.1); M.shared.tick(h.w, h.now); h.push(); } };
  return h;
}

test('client and hub agree on limits and formats', () => {
  assert.equal(NET.seats, S.SEATS); assert.equal(NET.lim, S.LIM); assert.equal(NET.goal, S.GOAL); assert.equal(NET.maxScene, S.MAX_SCENE); assert.equal(NET.cats, S.CATS); assert.equal(NET.rush, S.RUSH);
  assert.ok(T.shareCooldownS * 1000 >= S.BOOST_MS);
  let i = 0;
  for (const c of BOOK) for (const s of c.scenes) { const g = new Game(s, { ch: c.n }); const st = encode(g, i++, zero()); assert.ok(M.validate(st, null), s.title); assert.ok(Math.abs(decode(st).x - g.p.x) < 0.06); }
  assert.ok(i < NET.rush);
  const g = game(NET.rush); Object.assign(g.p, { x: 1e9, y: NaN, z: -1e9, yaw: -100 });
  const big = Object.fromEntries(Object.keys(zero()).map(k => [k, 1e12]));
  const st = encode(g, 999, big); assert.ok(M.validate(st, null)); assert.ok(JSON.stringify(st).length <= 256);
  assert.ok(!M.validate({ ...st, d: 0 }, st)); assert.ok(!M.validate({ ...st, extra: 1 }, null)); assert.ok(!M.validate({ ...st, a: 8 }, null)); assert.ok(!M.validate({ ...st, t: 5 }, null));
  for (const d of [blank(), recordRush(record(blank(), 100, 20000, { good: 5 }, g.feed.p), 3000), { ...blank(), done: [0, 0, 0, 2 ** 30] }, { ...blank(), at: 256 }, { ...blank(), x: 1 }, { ...blank(), profile: [1] }, { ...blank(), profile: Array(16).fill(-1) }, null]) assert.equal(!!R.slots.auto[1](d), validSave(d));
  for (const b of Object.values(BOARDS)) { assert.ok(R.boards[b]({ score: T.maxScore, stats: {} })); assert.ok(!R.boards[b]({ score: T.maxScore + 1, stats: {} })); }
});

test('users see one another, set the trend and boost each other', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b'), c = await h.join('c', 1), all = [a, b, c];
  h.run(all, 1);
  assert.equal(a.l.status, 'live'); assert.equal(a.l.peers.size, 2); assert.equal(a.l.here.length, 1);
  assert.equal([...a.l.peers.values()][0].name, 'User b');
  b.g.p.x += 3; h.run(all, 1); assert.ok(Math.abs(a.l.here[0].x - b.g.p.x) < 0.1);
  a.l.bump('k'); a.l.bump('k'); h.run(all, 0.2);
  assert.equal(b.has('share'), 1, 'boosts are rate limited'); assert.equal(c.has('share'), 1); assert.equal(a.has('share'), 0);
  a.l.buy(2); h.run(all, 0.2); assert.equal(h.w.trend, 2); assert.equal(c.has('trend'), 1);
  b.l.buy(4); h.run(all, 0.2); c.l.buy(4); h.run(all, 0.2); assert.equal(h.w.trend, 4); assert.equal(a.has('trend'), 2);
  b.l.bump('n'); h.run(all, 0.2); assert.equal(h.w.read, 1);
  a.l.emit(EV.buy); assert.equal(b.has('event'), 1);
  c.l.attach(game(NET.rush), NET.rush); h.run(all, 0.5); assert.equal(a.l.here.length, 2); assert.equal(a.has('move'), 1);
  for (let i = 0; i < 12; i++) { b.l.deed(4); h.run(all, 0.2); }
  assert.equal(a.has('viral'), 1); assert.equal(b.has('viral'), 1);
  a.l.bump('c'); h.run(all, 0.2); assert.equal(h.w.rushed, 1);
  c.l.leave(); h.run([a, b], 0.2); assert.equal(a.has('part'), 1); assert.equal(c.l.status, 'off');
});

test('flash sales and outages are answered together', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b');
  h.run([a, b], S.EVENT_EVERY_MS / 2000 + 1);
  assert.equal(a.has('group'), 1); assert.ok(a.l.answer()); h.run([a, b], 0.2);
  assert.deepEqual(b.log.find(e => e[0] === 'groupEnd').slice(0, 3), ['groupEnd', true, false]);
  h.run([a, b], (S.EVENT_EVERY_MS + S.EVENT_MS) / 1000 + 1);
  assert.equal(a.log.filter(e => e[0] === 'groupEnd')[1][1], false);
});

test('a lone user meets no group events and late joiners get no replay', async () => {
  const h = hub(), a = await h.join('a');
  h.run([a], 100); assert.equal(a.has('group'), 0);
  a.l.bump('k'); h.run([a], 0.5);
  const b = await h.join('b'); h.run([a, b], 0.5); assert.equal(b.has('share'), 0);
});

test('flying close refills boost faster and a boost helps', () => {
  const gain = company => { const g = game(NET.rush); g.company = company; g.mode.boost = 0; for (let i = 0; i < 60; i++) g.step(1 / 60); return g.mode.boost; };
  assert.ok(gain(true) > gain(false) * 1.8);
  assert.ok(drafting({ x: 0, z: -100 }, { x: 10, z: -100 - T.companyM + 5 })); assert.ok(!drafting({ x: 0, z: -100 }, { x: 0, z: -100 - T.companyM - 5 }));
  const g = game(NET.rush); g.mode.hp = 50; const hype = g.feed.p.hype; g.aid(T.shareBoost); assert.equal(g.mode.hp, 80); assert.ok(g.feed.p.hype > hype);
});
