// The live contract over real sockets. Needs the hub's dependencies:
// pkg=$(nix build .#realtime --no-link --print-out-paths)
// REALTIME_ROOT="$pkg/lib/labs-realtime" "$pkg/bin/node" --test tests/coal-mine/socket.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import * as P from '../../games/coal-mine/js/pit.js';
import * as M from '../../games/coal-mine/js/mine.js';
import * as C from '../../games/coal-mine/js/coal.js';
import { fresh } from '../../games/coal-mine/js/career.js';

const path = '/realtime/v1/games/coal-mine';
const cm = (x, z) => ({ x: Math.round(x * 100), z: Math.round(z * 100) });
const face = cm(M.SLOTS[0].dx, M.SLOTS[0].dz), scale = cm(M.STATIONS.scale.x, M.STATIONS.scale.z);
const pose = (o) => ({ x: 0, z: 0, r: 0, a: 0, k: 0, l: 0, h: 0, n: 0, q: [], ...o });
const of = (w, id) => w.seats.find((p) => p.id === id);

async function seat(app) {
  const guest = await app.guest(path), s = await guest.socket();
  const { view } = await s.control('live.join', { mode: 'pit-v1' });
  const id = view.members.find((m) => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  return {
    ...s, guest, view, id,
    get n() { return n; },
    async put(at, ...q) {
      n += q.length;
      s.send({ t: 'room.state', roomId: view.roomId, seq: ++seq, state: pose({ ...at, n, q }) });
      await s.control('ping');
      app.advance(400);
    },
    until: async (fn) => (await s.next('room.snapshot', (m) => fn(m.view.shared, m.view))).view.shared,
    leave: () => s.control('room.leave', { roomId: view.roomId }),
  };
}

test('a crew cuts, claims and weighs together under the hub', async (t) => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(a.view.roomId, b.view.roomId);
  assert.notEqual(of(b.view.shared, a.id).coat, of(b.view.shared, b.id).coat);

  const hit = (d) => [P.OP.hit, 0, d];
  const total = a.view.shared.slots[0][1];
  await b.put(face, hit(20));
  await a.until((w) => w.slots[0][1] === total - 20);
  for (let left = total - 20; left > 0; left -= 120) await a.put(face, hit(60), hit(60));
  let w = await b.until((w) => w.drops.length === 1);
  assert.equal(w.drops[0][4], a.id);
  assert.ok(of(w, b.id).share > 0);
  const [drop, code] = w.drops[0];

  await b.put(face, [P.OP.take, drop, 0]);
  await a.put(face, [P.OP.take, drop, 0]);
  w = await a.until((w) => of(w, a.id).got.length === 1);
  assert.deepEqual(of(w, a.id).got[0], [a.n, code]);
  assert.equal(of(w, b.id).got.length, 0);

  // Weighing away from the scale counts for nothing.
  const big = C.encode({ shape: 27, grade: 4 });
  await a.put(face, [P.OP.weigh, big, 0]);
  await a.put(scale, [P.OP.weigh, code, 0]);
  await b.until((w) => w.kg === Math.round(C.lumpKg(code) * 10));
  for (let kg = C.lumpKg(code); kg < P.wagonGoal(0); kg += C.lumpKg(big)) await b.put(scale, [P.OP.weigh, big, 0]);
  w = await a.until((w) => w.wagons === 1);
  assert.ok(of(w, a.id).share > 0);

  b.send({ t: 'live.event', roomId: b.view.roomId, event: { n: 1, t: 2, v: a.id } });
  const ev = await a.next('live.event');
  assert.equal(ev.seatId, b.id);
  assert.equal(ev.event.v, a.id);

  // The seam recovers on the hub's clock, and a leaver's coal is anyone's.
  await b.put(face, [P.OP.drop, code, P.packOffset(0, 0)]);
  await a.until((w) => w.drops.length === 1);
  for (let i = 0; i < 7; i++) { app.advance(10000); await a.control('ping'); await b.control('ping'); }
  await a.until((w) => w.slots[0][2] === 1);
  await b.leave();
  await a.until((w) => w.seats.length === 1 && w.drops[0][4] === 0);
  await a.leave();
  assert.equal(app.hub.counts().rooms, 0);
});

test('bad input is refused, seats survive a drop, and eight colliers fit one pit', async (t) => {
  const app = await fixture(t);
  const a = await seat(app);
  for (const bad of [{ x: 1e7 }, { n: 1, q: [[P.OP.hit, 0, 9999]] }, { n: 5 }, { extra: 1 }]) {
    a.send({ t: 'room.state', roomId: a.view.roomId, seq: 50, state: pose(bad) });
    assert.equal((await a.next('error')).code, 'invalid');
    app.advance(500);
  }
  a.send({ t: 'live.event', roomId: a.view.roomId, event: { n: 1, t: 8, v: 0 } });
  assert.equal((await a.next('error')).code, 'invalid');

  const b = await seat(app);
  b.ws.close();
  await a.until((w) => of(w, b.id)?.on === false);
  const back = await b.guest.socket();
  const { view } = await back.control('room.resume', { roomId: b.view.roomId, seatId: b.id });
  assert.equal(of(view.shared, b.id).on, true);

  let last;
  for (let i = 0; i < 6; i++) last = await seat(app);
  assert.equal(last.view.roomId, a.view.roomId);
  assert.equal(new Set(last.view.shared.seats.map((s) => s.coat)).size, 8);
});

test('career and heaviest load are stored', async (t) => {
  const app = await fixture(t), g = await app.guest(path);
  const data = { ...fresh(), kg: 52, scrip: 30, best: 264, loads: 2, pick: 1 };
  assert.equal((await g.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data } })).status, 200);
  assert.deepEqual((await g.call('/saves/auto')).data, data);
  assert.equal((await g.call('/saves/auto', { method: 'PUT', version: 1, body: { schemaVersion: 1, data: { ...data, pick: 9 } } })).status, 422);
  assert.equal((await g.post('/boards/load-v1/scores', { runId: randomUUID(), score: 264, stats: {} })).status, 200);
});
