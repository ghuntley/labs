// The packaged hub refereeing a Circle over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { C, seedFor } from '../../games/nd-journey/js/circle.js';
import { blank, addLeg } from '../../games/nd-journey/js/records.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/nd-journey');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: 'circle-v1' });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0;
  const me = { ...s, guest, view, id, roomId, w: view.shared,
    async put(o = {}) { s.send({ t: 'room.state', roomId, seq: ++seq, state: { r: me.w.round, p: Array(me.w.n).fill(10), f: 3, s: 0, g: 100, k: 0, c: 0, d: 0, m: 0, o: 0, b: 0, ...o } }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }) };
  return me;
}
const until = async (s, f) => (s.w = (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared);

test('rivals share a course, a pie, the haze and the podium; overflow spills to a new room', async t => {
  const app = await fixture(t);
  const a = await seat(app);
  await a.put({ r: 0, p: [4242, 500, 1] });
  await until(a, w => w.course === seedFor(4242, 1));
  assert.equal(a.w.n, 5);
  const b = await seat(app); assert.equal(a.roomId, b.roomId); assert.equal(b.w.course, a.w.course);
  await b.put();
  await a.put({ k: 1, g: 300 });
  await until(b, (w, v) => w.heat > 0 && v.members.some(m => m.seatId === a.id && m.state?.g === 300));
  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, e: 3 } });
  const em = await b.next('live.event'); assert.equal(em.seatId, a.id); assert.equal(em.event.e, 3);

  for (let i = 0; i < 12; i++) { app.advance(1000); await a.put({ k: 2 + i, c: 1 }); }
  await until(b, w => w.pie === a.id && w.hots === 1 && w.hot > 0);
  await b.put({ c: 1, m: 1, o: a.id, d: 1 });
  await until(a, w => w.first === b.id && w.pie === a.id && w.players.find(p => p.id === a.id).sh === 1);
  await a.put({ k: 13, d: 1 });
  app.advance(C.closeMs + 200);
  const w = await until(b, w => w.phase === 'tally');
  assert.deepEqual(w.players.map(p => p.place).sort(), [1, 2]);
  app.advance(C.tallyMs + 200);
  await until(a, w => w.round === 2 && w.n === 6 && w.phase === 'run');

  await a.put({ g: 5000 }); assert.equal((await a.next('error')).code, 'invalid');
  const rest = []; for (let i = 2; i <= C.seats; i++) rest.push(await seat(app));
  assert.equal(rest.at(-2).roomId, a.roomId); assert.notEqual(rest.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  assert.equal((await a.guest.post('/boards/drift-v1/scores', { runId: randomUUID(), score: 12345, stats: {} })).status, 200);
  assert.notEqual((await a.guest.post('/boards/drift-v1/scores', { runId: randomUUID(), score: 1e9, stats: {} })).status, 200);
  const saved = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: addLeg(blank(), 0, { stars: 3, time: 20, score: 4000 }) } });
  assert.equal(saved.status, 200);
});
