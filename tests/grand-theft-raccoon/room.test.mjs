import assert from 'node:assert/strict';
import test from 'node:test';
import { registry } from '../../services/realtime/registry.mjs';
import { Game } from '../../games/grand-theft-raccoon/game.js';
import { packet, interpolate } from '../../games/grand-theft-raccoon/live.js';
import { KEY, plan } from '../../games/grand-theft-raccoon/rules.js';

const mode = 'keys-v1',
  name = 'grand-theft-raccoon';
const rules = registry.get(name).liveModes[mode];
const state = (x, z, n, ...q) => ({
  x: Math.round(x * 100),
  z: Math.round(z * 100),
  y: 13,
  a: 12,
  s: 0,
  v: 0,
  f: 0,
  n,
  q: q.map((k) => [k, 0, 0]),
});
test('closed pose and strictly bounded, coalescible operations; no client replacement of the ledger', () => {
  const game = new Game(0),
    s = packet(game, 0, [[1, 0, 0]]);
  assert.equal(rules.max, 6);
  assert.ok(rules.validate(s, null));
  for (const bad of [
    { ...s, cash: 9 },
    { ...s, seed: 987 },
    { ...s, z: NaN },
    { ...s, n: 2 },
    { ...s, n: 0 },
    { ...s, v: 5 },
    { ...s, f: 32 },
    { ...s, q: [[25, 0, 0]] },
    { ...s, q: [[-1, -2, 3]] },
    { ...s, q: 2 },
    { ...s, q: [[1.5, 0, 0]] },
  ])
    assert.equal(rules.validate(bad, null), false);
  Object.assign(game.p, { x: -1e12, z: 1e12, y: 4.1, speed: 30, ride: 4, yaw: -Math.PI });
  const limit = packet(game, 123456789, Array(3).fill([23, -200000000, -200000000]));
  assert.ok(Buffer.byteLength(JSON.stringify(limit)) <= 256);
  assert.ok(rules.validate(limit, { n: 123456789 }));
});

test('hub orders simultaneous looting, shared heat and vehicles, co-op heist handoff and a complete late snapshot', () => {
  const seed = 0x78534211,
    w = rules.shared.initial(seed),
    prev = new Map();
  const apply = (seatId, s) => {
    assert.ok(rules.validate(s, prev.get(seatId)));
    rules.shared.reduce(w, s, prev.get(seatId), { seatId, now: 5000 });
    prev.set(seatId, s);
  };
  const claim = state(7, 28, 1, 1);
  apply(1, claim);
  apply(1, claim);
  apply(2, claim);
  assert.equal(w.tips.length, 1);
  assert.equal(w.cash, 5);
  assert.equal(w.snacks, 3);
  assert.equal(w.heat, 1);
  apply(1, state(7, 28, 2, 1, 21));
  apply(2, state(7, 28, 2, 21));
  assert.equal(w.cars.length, 1);
  assert.equal(w.cars[0].owner, 1);
  apply(1, { ...state(8, 16, 3, 0), v: 2 });
  assert.equal(w.job.stage, 1);
  apply(2, state(7, 16, 3, KEY.honk));
  assert.equal(w.job.stage, 2);
  apply(2, state(7, 16, 4, 0));
  assert.equal(w.job.carrier, 2);
  assert.equal(w.heat, 3);
  const third = new Game(0);
  third.adopt(structuredClone(w), 3, 5000, true);
  assert.deepEqual(third.world, w);
  assert.equal(third.stream.seed, seed);
  assert.ok(third.tipped.has('0:0:1'));
  assert.deepEqual(third.stream.active.get('0,0').vault, plan(seed, 0, 0).vault);
  apply(1, state(8, -10, 4, KEY.deliver));
  assert.equal(w.jobs, 0);
  apply(2, state(8, -10, 5, KEY.deliver));
  assert.equal(w.jobs, 1);
  assert.equal(w.hot, 0);
  assert.equal(w.heat, 0);
  const paid = w.cash;
  apply(2, state(8, -10, 5, KEY.deliver));
  assert.equal(w.cash, paid);
  rules.shared.presence(w, [{ seatId: 2, online: true }], 6000);
  assert.equal(w.cars[0].owner, 0);
  rules.shared.tick(w, 120000);
  assert.equal(w.cars.length + w.tips.length, 0);
});

test('room ledger is bounded after 500 blocks of tips, and slotted interpolation freezes on stale packets', () => {
  const w = rules.shared.initial(123);
  for (let i = 0; i < 500; i++) {
    const o = plan(w.seed, i, -4).objects[1];
    rules.shared.reduce(w, { ...state(o.x, o.z, 1), q: [[1, i, -4]] }, null, { seatId: 1, now: 1 });
  }
  assert.equal(w.tips.length, 96);
  assert.equal(w.heat, 5);
  assert.equal(w.snacks, 1500);
  assert.equal(w.combo, 8);
  const peer = { from: { x: 0, z: 3, y: 0, yaw: -3.1, ms: 0 }, to: { x: 2, z: 3, y: 1, speed: 1, yaw: 3.1, ms: 100 } };
  interpolate(peer, 165, 0.01);
  assert.equal(peer.pose.x, 1);
  assert.ok(Math.abs(peer.pose.yaw) > 3);
  interpolate(peer, 550, 0.01);
  assert.equal(peer.pose.x, 2);
});

// In a dev shell, REALTIME_ROOT=$pkg/lib/labs-realtime runs the same assertions
// through real independent WebSockets (ws is intentionally not vendored here).
if (process.env.REALTIME_ROOT)
  test('packaged hub: seed, baseline, co-op crack, third-seat join, cleanup', async (t) => {
    const { fixture } = await import('../realtime/helpers.mjs');
    const app = await fixture(t);
    async function join() {
      const socket = await (await app.guest(`/realtime/v1/games/${name}`)).socket();
      const { view } = await socket.control('live.join', { mode });
      assert.equal(view.shared.seed, view.seed);
      return { ...socket, view };
    }
    const a = await join(),
      b = await join(),
      { roomId } = a.view;
    assert.equal(a.view.seed, b.view.seed);
    async function submit(peer, seq, data) {
      peer.send({ t: 'room.state', roomId, seq, state: data });
      await peer.control('ping');
      app.advance(120);
    }
    await submit(a, 1, state(7, 28, 1, 1));
    const tip = await b.next('room.snapshot', (m) => m.view.shared.tips.length === 1);
    assert.equal(tip.view.shared.heat, 1);
    assert.equal(tip.view.shared.snacks, 3);
    await submit(a, 2, state(7, 16, 2, 0));
    await submit(b, 1, state(8, 15, 1, KEY.honk));
    const c = await join();
    assert.equal(c.view.seed, a.view.seed);
    assert.equal(c.view.shared.job.stage, 2);
    assert.equal(c.view.members[0].state.x, 700);
    assert.equal(c.view.shared.tips.length, 1);
    await submit(c, 1, state(8, 15, 1, 0));
    await submit(c, 2, state(8, -10, 2, KEY.deliver));
    const result = await b.next('room.snapshot', (m) => m.view.shared.jobs === 1);
    assert.equal(result.view.shared.job, null);
    assert.ok(result.view.shared.cash >= 520);
    for (const s of [a, b, c]) await s.control('room.leave', { roomId });
    assert.equal(app.hub.counts().rooms, 0);
  });
