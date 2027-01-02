// A pack over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, BOARD, SIDE_BOARD, NET, encode, gesture, findId } from '../../games/the-hangover/js/core/wire.js';
import { blank, finish } from '../../games/the-hangover/js/core/save.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/the-hangover'), s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId, n = { h: [], d: 0, c: 0, k: 0 };
  const p = { scene: 96, place: 77, who: 'stu', pos: [1, 0, -3], heading: 1, act: 1 };
  let seq = 0;
  return { ...s, guest, view, id, roomId, n, p,
    async put(o = {}) { s.send({ t: 'room.state', roomId, seq: ++seq, state: { ...encode(p, n), ...o } }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('a pack over real sockets', async t => {
  const app = await fixture(t), a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put(); await b.put();
  a.n.h = [findId('wake-up/x/y')]; a.n.k++; a.n.d += 2; await a.put();
  const w = await until(b, w => w.backs === 1);
  assert.equal(w.backBy, a.id); assert.equal(w.pot, 4); assert.deepEqual(w.finds, [[96, a.n.h[0], a.id]]);
  b.send({ t: 'live.event', roomId: b.roomId, event: gesture(1, 1, [0, 0, 0]) });
  assert.equal((await a.next('live.event')).seatId, b.id);
  for (let i = 0; i < 10; i++) { app.advance(5000); await a.put(); await b.put(); }
  const bet = (await until(a, w => w.bet.live)).bet;
  for (let i = 0; i < bet.need; i += 2) { a.n.d++; b.n.d++; app.advance(1000); await a.put(); await b.put(); }
  assert.ok((await until(a, w => w.wins === 1)).bet.won);
  await a.put({ a: 99 }); assert.equal((await a.next('error')).code, 'invalid');
  const rest = []; for (let i = 2; i <= NET.seats; i++) rest.push(await seat(app));
  assert.equal(rest.at(-2).roomId, a.roomId); assert.notEqual(rest.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  for (const board of [BOARD, SIDE_BOARD]) assert.equal((await a.guest.post(`/boards/${board}/scores`, { runId: randomUUID(), score: 1500, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: finish(blank(), 3, { score: 1500 }) } })).status, 200);
});
