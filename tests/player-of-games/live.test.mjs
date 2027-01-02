import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../games/player-of-games/core/azad.js';
import * as N from '../../games/player-of-games/core/net.js';
import { choose } from '../../games/player-of-games/core/ai.js';
import { blank } from '../../games/player-of-games/core/save.js';
import { playerOfGames } from '../../services/realtime/player-of-games.mjs';

globalThis.addEventListener ??= () => {};
const { Link } = await import('../../games/player-of-games/js/live.js');
const copy = o => JSON.parse(JSON.stringify(o));

// An in-memory stand-in for the hub and the SDK.
function hub() {
  const h = { now: 1000, w: N.initial(5), seats: [], n: 0, max: 0 };
  const presence = () => { N.presence(h.w, h.seats.map(s => ({ seatId: s.seatId, online: s.online })), h.now); h.push(); };
  h.view = () => { const v = JSON.stringify({ roomId: 'r', shared: h.w, members: h.seats.map(({ seatId, playerId, name, state, online }) => ({ seatId, playerId, name, state, online })) }); h.max = Math.max(h.max, v.length); return JSON.parse(v); };
  h.push = () => { for (const s of h.seats) if (s.online) s.onView(h.view()); };
  h.online = (id, on) => { h.seats.find(s => s.playerId === id).online = on; presence(); };
  h.client = id => ({ playerId: id, onStatus() {},
    async joinLive(mode, o) {
      assert.equal(mode, N.MODE);
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, state: null, online: true }; h.seats.push(s); presence();
      return { view: h.view(),
        send(st) { st = copy(st); assert.ok(JSON.stringify(st).length <= 256); assert.ok(N.validState(st, s.state), JSON.stringify(st)); N.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; queueMicrotask(h.push); return true; },
        emit(e) { assert.ok(N.validEvent(e, s.ev)); s.ev = e; for (const o of h.seats) if (o !== s) o.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    } });
  h.join = async (id, doc = 0) => {
    const p = { w: null, released: 0, heard: [], fresh: 0 };
    p.l = new Link(); p.l.setClient(h.client(id));
    p.l.attach({ adopt(w, seat, names, fresh) { p.w = w; p.me = w.seats.indexOf(seat); p.names = names; if (fresh) p.fresh++; }, release() { p.w = null; p.released++; }, salute(seat, i) { p.heard.push([seat, i]); } }, doc);
    await h.flush(); return p;
  };
  h.flush = async () => { for (let i = 0; i < 5; i++) await null; };
  h.run = async ms => { for (let t = 0; t < ms; t += 250) { h.now += 250; if (N.tick(h.w, h.now)) h.push(); } await h.flush(); };
  return h;
}

test('malformed commands are rejected', () => {
  const s = { g: 1, n: 1, d: 0, q: [1, 2, 3, 0] };
  assert.ok(N.validState(s, null));
  for (const bad of [null, [], {}, { ...s, x: 1 }, { ...s, n: 5 }, { ...s, d: 9 }, { ...s, q: [9, 0, 0, 0] }, { ...s, q: [1, 2, 3] }, { ...s, q: [1, -1, 0, 0] }, { ...s, q: [1, 1.5, 0, 0] }]) assert.equal(N.validState(bad, null), false, JSON.stringify(bad));
  assert.ok(N.validEvent({ n: 1, s: 0 }, null)); assert.ok(!N.validEvent({ n: 1, s: 0 }, { n: 1 })); assert.ok(!N.validEvent({ n: 2, s: 99 }, null));
  const r = playerOfGames(() => true, (v, a, b) => v >= a && v <= b);
  assert.ok(r.slots.auto[1](blank())); assert.ok(r.boards[N.MODE]({ score: 100, stats: {} })); assert.ok(!r.boards[N.MODE]({ score: 1e9, stats: {} }));
  assert.equal(r.liveModes[N.MODE].shared.tick({}, 0), false);
});

test('alone the table waits; a second player opens a shared game', async () => {
  const h = hub(), a = await h.join('a', 2);
  assert.equal(a.l.status, 'waiting'); assert.equal(a.w, null);
  const b = await h.join('b', 1); await h.run(500);
  assert.equal(a.l.status, 'live'); assert.deepEqual(a.w, b.w); assert.equal(a.me, 0); assert.equal(b.me, 1);
  const s = A.unpack(a.w.b); assert.equal(s.pl.length, 3); assert.equal(s.pl[0].doc, 2); assert.equal(s.pl[1].doc, 1);
  assert.equal(await b.l.send([A.OP.END, 0, 0, 0]), false, 'out of turn');
  assert.equal(await a.l.send(choose(s, 0)), true);
  await h.flush(); assert.equal(b.w.b.q, s.seq + 1);
  a.l.salute(2); assert.deepEqual(b.heard, [[1, 2]]);
  b.l.leave(); await h.flush(); assert.equal(a.released, 1); assert.equal(a.l.status, 'waiting');
  a.l.leave();
});

test('newcomers take over a bot seat and a dropped player is covered', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b'); await h.run(500);
  const c = await h.join('c'); assert.equal(c.me, 2);
  const d = await h.join('d'); assert.equal(d.me, -1, 'a fourth player watches until the next game');
  h.online('a', false); const q = b.w.b.q; await h.run(3000); assert.ok(b.w.b.q > q, 'the hub plays for the absent seat');
  h.online('a', true); assert.deepEqual(a.w, b.w);
  for (const p of [a, b, c, d]) p.l.leave();
});

test('a whole live game plays out and the next one starts', async () => {
  const h = hub(), ps = [await h.join('a'), await h.join('b')]; await h.run(500);
  const g = ps[0].w.g; let n = 0, biggest = 0;
  while (!ps[0].w.b.ov && n++ < 600) {
    const s = A.unpack(ps[0].w.b), p = ps.find(p => p.me === s.turn);
    if (p) assert.ok(await p.l.send(choose(s, p.me))); else await h.run(1000);
    await h.flush(); biggest = Math.max(biggest, JSON.stringify(h.w).length);
  }
  assert.ok(ps[0].w.b.ov); assert.deepEqual(ps[0].w, ps[1].w); assert.ok(biggest < 8000, `shared state ${biggest}`);
  await h.run(N.LIVE.restMs + 500); assert.equal(ps[0].w.g, g + 1); assert.equal(ps[0].fresh, 2);
  for (const p of ps) p.l.leave();
});

test('the clock moves idle players on, and resigning ends a duel', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b'); await h.run(500);
  await h.run(N.LIVE.turnMs + 15000); assert.ok(a.w.b.r > 1 || a.w.b.u !== 0);
  assert.ok(await a.l.send([A.OP.RESIGN, 0, 0, 0])); await h.flush(); assert.equal(A.unpack(b.w.b).pl[0].out, 1);
  a.l.leave(); b.l.leave();
});
