import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../services/realtime/blindsight.mjs';
import { MODE, NET, EV, encode, decode } from '../../games/blindsight/js/net.js';
import { Game } from '../../games/blindsight/js/sim.js';
import { SCENES, sceneById, loadScene, blank, validSave, record } from '../../games/blindsight/js/campaign.js';
import { T } from '../../games/blindsight/js/tuning.js';

globalThis.addEventListener ??= () => {};
const { Link } = await import('../../games/blindsight/js/live.js');
const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
const R = S.blindsight(exact, integer), M = R.liveModes[MODE];
const ALL = await Promise.all(SCENES.map(s => loadScene(s.i)));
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
  h.join = async (id, scene = 'tour') => {
    const s = ALL[sceneById(scene).i], g = new Game(s), log = [];
    const l = new Link(Object.fromEntries(['join', 'part', 'move', 'gift', 'round', 'breach', 'breachEnd', 'event'].map(k => [k, (...a) => log.push([k, ...a])])));
    l.setClient(h.client(id)); l.attach(g, s.i); await null; await null; await null;
    return { g, l, log, has: k => log.filter(e => e[0] === k).length };
  };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; for (const p of ps) p.l.update(0.1); M.shared.tick(h.w, h.now); h.push(); } };
  return h;
}

test('client and hub agree on limits and formats', () => {
  assert.equal(NET.seats, S.SEATS); assert.equal(NET.lim, S.LIM); assert.equal(NET.goal, S.GOAL); assert.equal(NET.maxScene, S.MAX_SCENE);
  assert.ok(T.courageCooldownS * 1000 >= S.GIFT_MS);
  for (const s of ALL) { const g = new Game(s); const st = encode(g, s.i, { d: 0, c: 0, k: 0, o: 0 }); assert.ok(M.validate(st, null), s.id); assert.ok(Math.abs(decode(st).x - g.p.x) < 0.06); }
  const g = new Game(ALL[2]); Object.assign(g.p, { x: 1e9, y: NaN, z: -1e9, yaw: -100 });
  const st = encode(g, 999, { d: 1e12, c: 0, k: 0, o: 0 }); assert.ok(M.validate(st, null)); assert.ok(JSON.stringify(st).length <= 256);
  assert.ok(!M.validate({ ...st, d: 0 }, st)); assert.ok(!M.validate({ ...st, extra: 1 }, null)); assert.ok(!M.validate({ ...st, a: 8 }, null));
  for (const d of [blank(), record(blank(), 65, 20000, { secrets: 5 }, { bio: 80, gang: 20, bates: 55, gear: 9 }), { ...blank(), done: [0, 2 ** 30, 0] }, { ...blank(), done: [0, 0] }, { ...blank(), at: 90 }, { ...blank(), bio: 101 }, { ...blank(), gear: 16 }, { ...blank(), x: 1 }, null]) assert.equal(!!R.slots.auto[1](d), validSave(d));
  assert.ok(R.boards[MODE]({ score: T.maxScore, stats: {} })); assert.ok(!R.boards[MODE]({ score: T.maxScore + 1, stats: {} }));
});

test('observers see, supply and aid one another', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b'), c = await h.join('c', 'yard');
  h.run([a, b, c], 1);
  assert.equal(a.l.status, 'live'); assert.equal(a.l.peers.size, 2); assert.equal(a.l.here.length, 1);
  assert.equal([...a.l.peers.values()][0].name, 'Observer b');
  b.g.p.x += 3; h.run([a, b, c], 1); assert.ok(Math.abs(a.l.here[0].x - b.g.p.x) < 0.1);
  a.l.give(); a.l.give(); h.run([a, b, c], 0.2);
  assert.equal(b.has('gift'), 1, 'gifts are rate limited'); assert.equal(c.has('gift'), 1); assert.equal(a.has('gift'), 0);
  a.l.emit(EV.aid); assert.equal(b.has('event'), 1);
  h.run([a], 1); a.l.emit(EV.ping); assert.equal(b.log.filter(e => e[0] === 'event')[1][1], EV.ping);
  c.l.attach(new Game(a.g.scene), a.g.scene.i); h.run([a, b, c], 0.5); assert.equal(a.l.here.length, 2); assert.equal(a.has('move'), 1);
  for (let i = 0; i < 12; i++) { b.l.deed(4); h.run([a, b, c], 0.2); }
  assert.equal(a.has('round'), 1); assert.equal(b.has('round'), 1);
  c.l.leave(); h.run([a, b], 0.2); assert.equal(a.has('part'), 1); assert.equal(c.l.status, 'off');
});

test('intrusions are repelled together', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b');
  h.run([a, b], S.BREACH_EVERY_MS / 2000 + 1);
  assert.equal(a.has('breach'), 1); assert.ok(a.l.answer()); h.run([a, b], 0.2);
  assert.deepEqual(b.log.find(e => e[0] === 'breachEnd'), ['breachEnd', true, false]);
  h.run([a, b], (S.BREACH_EVERY_MS + S.BREACH_MS) / 1000 + 1);
  assert.equal(a.log.filter(e => e[0] === 'breachEnd')[1][1], false);
});

test('a lone observer meets no intrusions and late joiners get no replay', async () => {
  const h = hub(), a = await h.join('a');
  h.run([a], 100); assert.equal(a.has('breach'), 0);
  a.l.give(); h.run([a], 0.5);
  const b = await h.join('b'); h.run([a, b], 0.5); assert.equal(b.has('gift'), 0);
});
