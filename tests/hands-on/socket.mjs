// The packaged hub seating a real table over websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';

const base = { a: 0, n: 0, k: 0, v: 0, b: 0, f: 0, c: 4, i: [0, 0, 0, 0, 0, 0], d: [0, 2, 38], s: 0, g: 0, p: 0, w: 0, t: 0 };

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/hands-on');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: 'table-v1' });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0;
  return { ...s, guest, view, id, roomId,
    async put(o) { s.send({ t: 'room.state', roomId, seq: ++seq, state: { ...base, ...o } }); await s.control('ping'); app.advance(120); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view;

test('three seats share actions, glow and one star; a fourth gets a new table', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  assert.deepEqual(b.view.shared.chairs.map(c => c.chair), [0, 1]);
  await a.put({}); await b.put({});
  await a.put({ a: 5, n: 1, f: 1, p: 3 });
  const v = await until(b, w => w.glow === 3);
  assert.equal(v.members.find(m => m.seatId === a.id).state.a, 5);

  await a.put({ a: 9, n: 1, p: 3 });
  assert.equal((await a.next('error')).code, 'invalid');

  for (let i = 0; i < 8; i++) app.advance(1000);
  const star = (await until(a, w => w.star.live)).shared.star;
  await b.put({ a: 1, n: 1, w: star.n });
  await a.put({ a: 1, n: 2, p: 3, w: star.n });
  assert.equal((await until(a, w => !w.star.live && w.star.n === star.n)).shared.star.by, b.id);

  for (let p = 9; p <= 33; p += 6) await a.put({ a: 1, n: 2, p, w: star.n });
  assert.ok((await until(b, w => w.rounds === 1)).shared.until > app.now());

  const c = await seat(app), d = await seat(app);
  assert.equal(c.roomId, a.roomId); assert.notEqual(d.roomId, a.roomId);
  await b.leave();
  await until(a, w => w.chairs.length === 2);
  for (const s of [a, c, d]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  const r = await a.guest.post('/boards/evening-v1/scores', { runId: randomUUID(), score: 2400, stats: {} });
  assert.equal(r.status, 200);
});
