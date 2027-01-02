// The hub running a shared system over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, FREE_BOARD, FREE, NET, encode } from '../../games/live-free-or-die/js/net.js';
import { createMission } from '../../games/live-free-or-die/js/sim/index.js';
import { blank, record, award } from '../../games/live-free-or-die/js/campaign.js';

const game = createMission('free');
async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/live-free-or-die'), s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId, n = { d: 0, c: 0, k: 0, o: 0 };
  let seq = 0;
  return { ...s, guest, view, id, roomId, n,
    async put(o = {}) { s.send({ t: 'room.state', roomId, seq: ++seq, state: { ...encode(game, FREE, n), ...o } }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('a shared system over real sockets', async t => {
  const app = await fixture(t), a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put(); await b.put();
  a.n.k++; a.n.d += 3; await a.put();
  const w = await until(b, w => w.aids === 1); assert.equal(w.aidBy, a.id); assert.equal(w.work, 5);
  b.send({ t: 'live.event', roomId: b.roomId, event: { n: 1, k: 1 } });
  const ev = await a.next('live.event'); assert.equal(ev.seatId, b.id);
  for (let i = 0; i < 11; i++) { app.advance(5000); await a.put(); await b.put(); }
  const o = (await until(a, w => w.raid.live)).raid;
  b.n.o = o.n; await b.put();
  assert.equal((await until(a, w => w.held === 1)).raid.held, true);
  await a.put({ g: 999 }); assert.equal((await a.next('error')).code, 'invalid');
  const rest = []; for (let i = 2; i <= NET.seats; i++) rest.push(await seat(app));
  assert.equal(rest.at(-2).roomId, a.roomId); assert.notEqual(rest.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  assert.equal((await a.guest.post(`/boards/${MODE}/scores`, { runId: randomUUID(), score: 2500, stats: {} })).status, 200);
  assert.equal((await a.guest.post(`/boards/${FREE_BOARD}/scores`, { runId: randomUUID(), score: 45000, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: record(award(blank(), 'skywatch', 3, 2500), 3) } })).status, 200);
});
