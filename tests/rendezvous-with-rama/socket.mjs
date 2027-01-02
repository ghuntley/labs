// The hub running a shared expedition over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, SURVEY_BOARD, NET, encode } from '../../games/rendezvous-with-rama/js/net.js';
import { Game } from '../../games/rendezvous-with-rama/js/sim.js';
import { BEATS, blank, record } from '../../games/rendezvous-with-rama/js/campaign.js';

const game = new Game(BEATS[1]);
async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/rendezvous-with-rama'), s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId, n = { d: 0, c: 0, k: 0, o: 0, n: 0 };
  let seq = 0;
  return { ...s, guest, view, id, roomId, n,
    async put(o = {}) { s.send({ t: 'room.state', roomId, seq: ++seq, state: { ...encode(game, n), ...o } }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('a shared expedition over real sockets', async t => {
  const app = await fixture(t), a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put(); await b.put();
  a.n.k++; a.n.d += 3; await a.put();
  const w = await until(b, w => w.flares === 1); assert.equal(w.flareBy, a.id); assert.equal(w.chart, 4);
  await b.put({ s: NET.survey, n: 1, m: 5 });
  assert.equal((await until(a, w => w.survey.mask === 5)).survey.by, b.id);
  for (let i = 0; i < 8; i++) { app.advance(5000); await a.put(); await b.put(); }
  const c = (await until(a, w => w.call.live)).call;
  b.n.o = c.n; await b.put();
  assert.equal((await until(a, w => w.held === 1)).call.held, true);
  await a.put({ a: 99 }); assert.equal((await a.next('error')).code, 'invalid');
  const rest = []; for (let i = 2; i <= NET.seats; i++) rest.push(await seat(app));
  assert.equal(rest.at(-2).roomId, a.roomId); assert.notEqual(rest.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  for (const board of [MODE, SURVEY_BOARD]) assert.equal((await a.guest.post(`/boards/${board}/scores`, { runId: randomUUID(), score: 1500, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: record(blank(), 3, 1500) } })).status, 200);
});
