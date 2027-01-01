// The packaged hub running a shared expedition over websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { encode, MODE } from '../../games/earth/js/live.js';
import { R, A, records, stamp, entry } from '../../games/earth/js/rules.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/earth');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find((m) => m.playerId === guest.playerId).seatId;
  let seq = 0;
  return { ...s, guest, view, id, roomId,
    async raw(state) { s.send({ t: 'room.state', roomId, seq: ++seq, state }); await s.control('ping'); app.advance(120); },
    put(o) { return this.raw(encode([7e6, 0, 0], [0, 1, 0], { r: 0, g: 0, p: 0, q: 0, ms: 0, a: A.fly, s: -1, ...o })); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', (m) => f(m.view.shared, m.view))).view.shared;

test('a crew shares claims, finishes a survey and moves on', async (t) => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put({ a: A.approach, s: 7 });
  assert.equal((await until(b, (w) => w.crew.length === 1)).site, 7);
  await a.put({ g: 1, p: 1 });
  await b.put({ g: 3 });
  const w = await until(a, (w) => entry(w, b.id)?.[1] === 3);
  assert.equal(entry(w, a.id)[5], 1); assert.equal(entry(w, b.id)[5], 2);

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, k: 0, la: 4600000, lo: 760000, d: 900 } });
  assert.equal((await b.next('live.event')).seatId, a.id);

  await a.raw({ ...encode([7e6, 0, 0], [0, 1, 0], null), q: 500 });
  assert.equal((await a.next('error')).code, 'invalid');

  await a.put({ g: 1023, q: 90, ms: 35000, a: A.done });
  await b.put({ g: 255, q: 70, ms: 40000, a: A.done });
  assert.equal((await until(a, (w) => w.crewDone === 1)).charted, 1);
  for (let i = 0; i < 16; i++) app.advance(1000);
  assert.equal((await until(b, (w) => w.round === 1)).crew.length, 0);
  assert.ok(R.lingerMs < 16000);

  const more = [];
  for (let i = 0; i < 6; i++) more.push(await seat(app));
  assert.ok(more.every((s) => s.roomId === a.roomId));
  assert.equal(more[5].view.shared.present.length, 8);
  await b.leave();
  assert.equal((await until(a, (w) => w.present.length === 7)).round, 1);
  for (const s of [a, ...more]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  assert.equal((await a.guest.post('/boards/descent-v1/scores', { runId: randomUUID(), score: 2400, stats: {} })).status, 200);
  assert.notEqual((await a.guest.post('/boards/descent-v1/scores', { runId: randomUUID(), score: 9000, stats: {} })).status, 200);
  const save = await a.guest.call('/saves/auto', { method: 'PUT', body: { schemaVersion: 1, data: stamp(records.initial, 2, 3, 2400) }, version: 0 });
  assert.equal(save.status, 200);
});
