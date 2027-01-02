import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../services/realtime/spaceballs.mjs';
import { MODE, BOARD, NET, EV, encode, decode, setKey } from '../../games/spaceballs/js/core/net.js';
import { Game } from '../../games/spaceballs/js/core/game.js';
import * as save from '../../games/spaceballs/js/core/save.js';

globalThis.addEventListener ??= () => {};
const { Link } = await import('../../games/spaceballs/js/app/link.js');
const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
const R = S.spaceballs(exact, integer), M = R.liveModes[MODE];
const J = o => JSON.parse(JSON.stringify(o));
const game = (set = 'a') => { const g = new Game({ id: 'x', i: 3, scenes: [{ id: 's', set, run() {} }] }, { sets: { a: {}, b: {} } }); g.sceneI = 0; g.setId = set; g.set = {}; g.hero('starr', [1, 2]); return g; };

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
  h.join = async (id, set) => {
    const g = game(set), log = [];
    const l = new Link(Object.fromEntries(['join', 'part', 'move', 'cheer', 'blooper', 'ovation', 'call', 'callEnd', 'event'].map(k => [k, (...a) => log.push([k, ...a])])));
    l.setClient(h.client(id)); l.attach(g, 0); await null; await null; await null;
    return { g, l, log, has: k => log.filter(e => e[0] === k).length };
  };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; for (const p of ps) p.l.update(0.1); M.shared.tick(h.w, h.now); h.push(); } };
  return h;
}

test('client and hub agree', () => {
  assert.equal(NET.seats, S.SEATS); assert.equal(NET.lim, S.LIM); assert.equal(NET.goal, S.GOAL); assert.ok(NET.cheerS * 1000 >= S.CHEER_MS);
  const g = game(), n = { j: 0, w: 0, h: 0, b: 0, o: 0 };
  let st = encode(g, n); assert.ok(M.validate(st, null)); assert.equal(decode(st).x, 1); assert.equal(decode(st).set, setKey(g));
  Object.assign(g.player, { x: 1e9, y: NaN, z: -1e9, yaw: -100 }); st = encode(g, { ...n, j: 1e12 });
  assert.ok(M.validate(st, null)); assert.ok(JSON.stringify(st).length <= 256);
  assert.ok(!M.validate({ ...st, j: 0 }, st)); assert.ok(!M.validate({ ...st, q: 1 }, null)); assert.ok(!M.validate({ ...st, a: 8 }, null));
  for (const d of [save.blank(), save.finish(save.blank(), 29, 5e6, { merch: 1, perfect: 3 }), save.mark(save.blank(), 4, 2, 900, true), { ...save.blank(), ch: 64 }, { ...save.blank(), x: 1 }, null]) assert.equal(!!R.slots.auto[1](d), save.validSave(d));
  assert.ok(R.boards[BOARD]({ score: 1000, stats: {} })); assert.ok(!R.boards[BOARD]({ score: 2e6, stats: {} }));
});

test('the audience laughs, cheers and answers together', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b'), c = await h.join('c', 'b'), all = [a, b, c];
  h.run(all, 1);
  assert.equal(a.l.status, 'live'); assert.equal(a.l.peers.size, 2); assert.equal(a.l.here(setKey(a.g)).length, 1);
  b.g.player.x += 3; h.run(all, 1); assert.ok(Math.abs(a.l.here(setKey(a.g))[0].x - b.g.player.x) < 0.1);
  assert.equal(a.l.cheer(), 'cheer'); assert.equal(a.l.cheer(), null); h.run(all, 0.2); assert.equal(b.has('cheer'), 1); assert.equal(a.has('cheer'), 0);
  a.l.blooper(); a.l.emit(EV.perfect); h.run(all, 0.2); assert.equal(c.has('blooper'), 1); assert.equal(b.has('event'), 1);
  for (let i = 0; i < 10; i++) { a.l.laugh(4); h.run(all, 0.2); }
  assert.equal(b.has('ovation'), 1); assert.ok(c.l.ovation);
  h.run(all, 40); assert.ok(!c.l.ovation); assert.equal(a.has('call'), 1);
  assert.equal(a.l.cheer(), 'answer'); b.l.cheer(); h.run(all, 0.3);
  assert.deepEqual(a.log.find(e => e[0] === 'callEnd'), ['callEnd', true, true]); assert.deepEqual(c.log.find(e => e[0] === 'callEnd'), ['callEnd', true, false]);
  c.l.leave(); h.run([a, b], 0.2); assert.equal(a.has('part'), 1);
});
