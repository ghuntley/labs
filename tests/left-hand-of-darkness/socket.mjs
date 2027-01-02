// The hub running a shared crossing over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, NET, BOARDS, encode } from '../../games/left-hand-of-darkness/js/net.js';
import { Game } from '../../games/left-hand-of-darkness/js/sim.js';
import { CROSSING } from '../../games/left-hand-of-darkness/js/journey.js';
import { blank, record } from '../../games/left-hand-of-darkness/js/campaign.js';

const game = new Game(CROSSING, { ch: 18 });
async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/left-hand-of-darkness'), s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId, n = { d: 0, c: 0, k: 0, p: 0, u: 0, o: 0 };
  let seq = 0;
  return { ...s, guest, view, id, roomId, n,
    async put(o = {}) { s.send({ t: 'room.state', roomId, seq: ++seq, state: { ...encode(game, NET.crossing, n), ...o } }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('a shared crossing over real sockets', async t => {
  const app = await fixture(t), a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put(); await b.put();
  a.n.k++; a.n.d += 3; a.n.p++; await a.put();
  const w = await until(b, w => w.shares === 1); assert.equal(w.shareBy, a.id); assert.equal(w.hearth, 7); assert.equal(w.cache, 3);
  b.n.u++; await b.put(); assert.equal((await until(a, w => w.seats.some(s => s.got))).seats.find(s => s.seatId === b.id).got, 1);
  b.send({ t: 'live.event', roomId: b.roomId, event: { n: 1, k: 1 } });
  const ev = await a.next('live.event'); assert.equal(ev.seatId, b.id);
  for (let i = 0; i < 8; i++) { app.advance(5000); await a.put(); await b.put(); }
  const o = (await until(a, w => w.storm.live)).storm;
  b.n.o = o.n; await b.put();
  assert.equal((await until(a, w => w.held === 1)).storm.held, true);
  await a.put({ a: 99 }); assert.equal((await a.next('error')).code, 'invalid');
  const rest = []; for (let i = 2; i <= NET.seats; i++) rest.push(await seat(app));
  assert.equal(rest.at(-2).roomId, a.roomId); assert.notEqual(rest.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  assert.equal((await a.guest.post(`/boards/${BOARDS.cross}/scores`, { runId: randomUUID(), score: 1500, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: record(blank(), 3, 1500) } })).status, 200);
});
