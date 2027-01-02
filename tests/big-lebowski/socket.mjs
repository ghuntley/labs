// The hub running the shared story world over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, NET, encode } from '../../games/big-lebowski/js/core/net.js';
import { blank, record } from '../../games/big-lebowski/js/core/save.js';

async function seat(app, mode = MODE) {
  const guest = await app.guest('/realtime/v1/games/big-lebowski'), s = await guest.socket();
  const { view } = await s.control('live.join', { mode });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId, n = { d: 0, c: 0, k: 0, o: 0 };
  const g = { ch: { i: 3 }, si: 1, markAt: 0, mode: 'play', free: true, used: 0, me: { b: { x: 0, y: 0, z: 0, ry: 0, speed: 0 } } };
  let seq = 0;
  return { ...s, guest, view, id, roomId, n,
    async put(o = {}) { s.send({ t: 'room.state', roomId, seq: ++seq, state: { ...encode(g, n), ...o } }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('shared good vibes over real sockets', async t => {
  const app = await fixture(t), a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put(); await b.put();
  a.n.k++; await a.put();
  const w = await until(b, w => w.rounds === 1); assert.equal(w.by, a.id); assert.equal(w.vibes, 2);
  b.send({ t: 'live.event', roomId: b.roomId, event: { n: 1, k: 0 } });
  assert.equal((await a.next('live.event')).seatId, b.id);
  for (let i = 0; i < 11; i++) { app.advance(5000); await a.put(); await b.put(); }
  const o = (await until(a, w => w.toast.live)).toast;
  a.n.o = b.n.o = o.n; await a.put(); await b.put();
  assert.equal((await until(a, w => w.cheers === 1)).toast.ok, true);
  await a.put({ a: 99 }); assert.equal((await a.next('error')).code, 'invalid');
  const rest = []; for (let i = 2; i <= NET.seats; i++) rest.push(await seat(app));
  assert.equal(rest.at(-2).roomId, a.roomId); assert.notEqual(rest.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  assert.equal((await a.guest.post(`/boards/${MODE}/scores`, { runId: randomUUID(), score: 1500, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: record(blank(), 3, 1500) } })).status, 200);
});

test('league night seats bowlers together', async t => {
  const app = await fixture(t), a = await seat(app, 'league-v1'), b = await seat(app, 'league-v1');
  assert.equal(a.roomId, b.roomId);
  await a.leave(); await b.leave(); assert.equal(app.hub.counts().rooms, 0);
});
