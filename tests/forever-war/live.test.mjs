import test from 'node:test';
import assert from 'node:assert/strict';
import { foreverWar, GOAL as HUB_GOAL } from '../../services/realtime/forever-war.mjs';
import { exact, integer } from '../../services/realtime/registry.mjs';
import { Link, MODE, BOARD, GOAL, encode, decode } from '../../games/forever-war/js/live.js';
import * as C from '../../games/forever-war/js/campaign.js';

const def = foreverWar(exact, integer), mode = def.liveModes[MODE];

// An in-memory stand-in for the hub and the SDK.
function hub() {
  const h = { now: 10000, w: mode.shared.initial(), seats: [], n: 0 };
  const presence = () => { mode.shared.presence(h.w, h.seats, h.now); h.push(); };
  h.view = () => structuredClone({ roomId: 'r', shared: h.w, members: h.seats.map(({ seatId, playerId, name, seq, state }) => ({ seatId, playerId, name, seq, state, online: true })) });
  h.push = () => { for (const s of h.seats) s.onView(h.view()); };
  h.client = id => ({
    playerId: id, onStatus() {},
    async joinLive(m, o) {
      assert.equal(m, MODE);
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, seq: 0, state: null }; h.seats.push(s); presence();
      return { view: h.view(),
        send(st) { st = structuredClone(st); assert.ok(mode.validate(st, s.state), JSON.stringify(st)); h.w = mode.shared.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; s.seq++; return true; },
        emit(e) { assert.ok(mode.validateEvent(e, s.ev)); s.ev = e; for (const o of h.seats) if (o !== s) o.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    },
  });
  h.join = async (id, at = {}) => {
    const p = { at: { ch: 2, map: 3, x: 0, y: 0, z: 0, yaw: 0, f: 0, ...at }, got: [] };
    p.l = new Link({ dispatch: m => p.got.push(['d', m.kind, m.ch, m.mine]), supply: () => p.got.push(['supply']), event: (q, k, a) => p.got.push(['e', k, a.x]) });
    p.l.attach(() => p.at); p.l.dispatch(0, p.at.ch); p.l.setClient(h.client(id));
    await null; await null; return p;
  };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; for (const p of ps) p.l.update(0.1); h.push(); } };
  return h;
}

test('poses round-trip inside the wire limits', () => {
  const s = encode({ ch: 99, map: 500, x: 1e9, y: -1e9, z: NaN, yaw: 100, f: 99 }, 5e9, [1e9, 7, 31]);
  assert.ok(mode.validate(s, null)); assert.ok(JSON.stringify(s).length <= 256);
  const r = decode(encode({ ch: 4, map: 9, x: 12.3, y: 1, z: -40.5, yaw: 1, f: 3 }, 0, [0, 0, 0]));
  assert.deepEqual(r, { ch: 4, map: 9, x: 12.3, y: 1, z: -40.5, yaw: 1, f: 3 });
  assert.equal(GOAL, HUB_GOAL);
});

test('malformed states, events, scores and saves are refused', () => {
  const s = encode({ ch: 1, map: 1, x: 0, y: 0, z: 0, yaw: 0, f: 0 }, 10, [2, 1, 1]);
  for (const bad of [null, [], {}, { ...s, x: 1 }, { ...s, p: [0] }, { ...s, c: 5 }, { ...s, d: [1, 0, 0] }, { ...s, d: [3, 8, 0] }, { ...s, p: [40, 0, 0, 0, 0, 0, 0] }]) assert.ok(!mode.validate(bad, s), JSON.stringify(bad));
  assert.ok(!mode.validateEvent({ n: 1, e: 0, a: [0, 0, 0, 0] }, { n: 1 }) && !mode.validateEvent({ n: 2, e: 9, a: [0, 0, 0, 0] }, null));
  assert.ok(def.boards[BOARD]({ score: 2000, stats: {} }) && !def.boards[BOARD]({ score: -1, stats: {} }));
  const save = C.fresh(); C.markDone(save, 20); C.addDrift(save, -1);
  assert.ok(def.slots.auto[1](save) && !def.slots.auto[1]({ ...save, bond: 101 }));
});

test('soldiers in different centuries share dispatches, fire and resupply', async () => {
  const h = hub(), a = await h.join('a', { ch: 1 }), b = await h.join('b', { ch: 20 });
  h.run([a, b], 1);
  assert.equal(a.l.status, 'live'); assert.equal([...a.l.peers.values()][0].ch, 20);
  assert.ok(a.got.some(g => g[0] === 'd' && g[1] === 0 && g[2] === 20 && !g[3]), 'arrival sent before joining still arrives');
  b.at.x = 10; h.run([a, b], 1); assert.ok(Math.abs([...a.l.peers.values()][0].x - 10) < 0.1);
  a.l.emit(0, 3, { x: 5, y: 0, z: 0 }); assert.deepEqual(b.got.at(-1), ['e', 0, 5]);
  a.l.contribute(30); h.run([a, b], 0.5); a.l.contribute(1000); h.run([a, b], 0.5); assert.ok(h.w.m <= 45, 'contributions are rate limited');
  for (let i = 0; i < 20; i++) { b.l.contribute(6); h.run([a, b], 1.5); }
  for (const p of [a, b]) assert.ok(p.got.some(g => g[0] === 'supply'));
  b.l.leave(); assert.equal(a.l.peers.size, 0); assert.equal(Object.keys(h.w.seats).length, 1);
  a.l.leave(); assert.equal(a.l.status, 'off');
});

test('without a client the link waits and never throws', () => {
  const l = new Link(); l.attach(() => ({})); assert.equal(l.status, 'connecting');
  l.contribute(5); l.dispatch(1, 2); l.emit(0, 1, { x: 0, y: 0, z: 0 }); l.update(1); l.leave();
  assert.equal(l.status, 'off');
});
