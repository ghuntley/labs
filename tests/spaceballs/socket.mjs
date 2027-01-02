// The packaged hub seating a live studio audience over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, BOARD, encode } from '../../games/spaceballs/js/core/net.js';
import { blank, finish } from '../../games/spaceballs/js/core/save.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/spaceballs'), s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId, n = { j: 0, w: 0, h: 0, b: 0, o: 0 };
  const g = { ch: { i: 4 }, setId: 'bridge', set: {}, player: { x: 1, y: 0, z: 2, yaw: 0, visible: true, speed: 0 } };
  let seq = 0;
  return { ...s, guest, view, id, roomId, n, g,
    async put(o = {}) { s.send({ t: 'room.state', roomId, seq: ++seq, state: { ...encode(g, n), ...o } }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('a live audience over real sockets', async t => {
  const app = await fixture(t), a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put(); await b.put();
  a.n.h++; await a.put();
  const w = await until(b, w => w.cheers === 1); assert.equal(w.cheerBy, a.id); assert.equal(w.laughs, 1);
  b.send({ t: 'live.event', roomId: b.roomId, event: { n: 1, k: 0 } });
  assert.equal((await a.next('live.event')).seatId, b.id);
  for (let i = 0; i < 8; i++) { b.n.j += 4; await b.put(); }
  assert.ok((await until(a, w => w.ovations === 1)).until > 0);
  for (let i = 0; i < 9; i++) { app.advance(5000); await a.put(); await b.put(); }
  const call = (await until(a, w => w.call.live)).call;
  a.n.o = call.n; await a.put();
  assert.equal((await until(b, w => w.won === 1)).call.won, true);
  await a.put({ a: 99 }); assert.equal((await a.next('error')).code, 'invalid');
  for (const s of [a, b]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  assert.equal((await a.guest.post(`/boards/${BOARD}/scores`, { runId: randomUUID(), score: 9000, stats: {} })).status, 200);
  const data = finish(blank(), 3, 9000, { merch: 1, perfect: 4 });
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data } })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 1, body: { schemaVersion: 1, data: { ...data, ch: 99 } } })).status, 422);
});
