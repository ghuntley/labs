// The hub running a shared observatory over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, NET, encode, vote } from '../../games/three-body-problem/js/net.js';
import { Game } from '../../games/three-body-problem/js/sim.js';
import { SCENES, blank, record } from '../../games/three-body-problem/js/campaign.js';
import { layoutOf } from '../../games/three-body-problem/js/world/sets.js';

const game = new Game(SCENES[1], layoutOf(SCENES[1]));
async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/three-body-problem'), s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId, n = { d: 0, c: 0, k: 0, o: 0, v: 0 };
  let seq = 0;
  return { ...s, guest, view, id, roomId, n,
    async put(o = {}) { s.send({ t: 'room.state', roomId, seq: ++seq, state: { ...encode(game, 1, n), ...o } }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('a shared observatory over real sockets', async t => {
  const app = await fixture(t), a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put(); await b.put();
  a.n.k++; a.n.d += 3; a.n.v = vote(2, 1); await a.put();
  const w = await until(b, w => w.signals === 1); assert.equal(w.signalBy, a.id); assert.equal(w.data, 6); assert.deepEqual(w.votes, [[a.id, vote(2, 1)]]);
  b.send({ t: 'live.event', roomId: b.roomId, event: { n: 1, s: 1, k: 1 } });
  const ev = await a.next('live.event'); assert.equal(ev.seatId, b.id);
  for (let i = 0; i < 10; i++) { app.advance(5000); await a.put(); await b.put(); }
  const o = (await until(a, w => w.chaos.live)).chaos;
  b.n.o = o.n; await b.put();
  assert.equal((await until(a, w => w.held === 1)).chaos.held, true);
  await a.put({ a: 99 }); assert.equal((await a.next('error')).code, 'invalid');
  const rest = []; for (let i = 2; i < NET.seats; i++) rest.push(await seat(app));
  assert.ok(rest.every(s => s.roomId === a.roomId), 'a full observatory fits in one room');
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  assert.equal((await a.guest.post(`/boards/${MODE}/scores`, { runId: randomUUID(), score: 1500, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: record(blank(), 3, 1500, 4, '12') } })).status, 200);
});
