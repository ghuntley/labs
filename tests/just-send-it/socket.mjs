// The packaged hub running a live race over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { CUP } from '../../games/just-send-it/js/cup.js';
import { fresh } from '../../games/just-send-it/js/records.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/just-send-it');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: 'cup-v1' });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0;
  const put = async (o = {}) => { s.send({ t: 'room.state', roomId, seq: ++seq, state: { r: 1, d: 0, x: 0, y: 0, v: 200, a: 0, n: 0, p: 0, k: 0, g: 0, b: 0, f: 0, o: 4242, e: 0, ...o } }); await s.control('ping'); app.advance(150); };
  return { ...s, guest, view, id, roomId, put, leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view;

test('racers share a round, contest crowns, cheer and finish together', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put({ r: 0, e: -1000 }); await b.put({ r: 0, o: 9, e: -2000 });
  await until(b, w => w.seed === 4242 && w.rows.length === 2);
  for (let i = 0; i < 2; i++) { app.advance(10000); await a.control('ping'); await b.control('ping'); }
  const d = CUP.crowns[0] * 10;
  await b.put({ d, g: 1, p: 300, n: 2 }); await a.put({ d, g: 1, p: 200, n: 1 });
  const v = await until(a, w => w.crowns[0] && w.rows.every(r => r.p > 0));
  assert.equal(v.shared.crowns[0], b.id);
  assert.equal(v.members.find(m => m.seatId === b.id).state.d, d);
  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, k: 1 } });
  assert.equal((await b.next('live.event')).seatId, a.id);
  await a.put({ d, p: 100, n: 1 });
  assert.equal((await a.next('error')).code, 'invalid');
  for (let i = 0; i < 9; i++) { app.advance(10000); await a.control('ping'); await b.control('ping'); }
  await a.put({ d: CUP.finishM * 10, p: 9000, n: 30, f: 1 }); await b.put({ d: CUP.finishM * 10, p: 8000, n: 30, f: 1 });
  app.advance(2000);
  const end = await until(b, w => w.closed);
  assert.deepEqual(end.shared.rows.map(r => r.f), [1, 2]);

  const c = await seat(app);
  assert.equal(c.roomId, a.roomId);
  for (const s of [a, b, c]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  assert.equal((await a.guest.post('/boards/glory-v1/scores', { runId: randomUUID(), score: 9000, stats: {} })).status, 200);
  assert.notEqual((await a.guest.post('/boards/glory-v1/scores', { runId: randomUUID(), score: CUP.maxScore + 1, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...fresh(), best: 9000, races: 1, wins: 1, medals: 7 } } })).status, 200);
});
