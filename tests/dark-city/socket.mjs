// Both live worlds over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { ECHO, SHIFT, R, enc, block } from '../../games/dark-city/js/core/rules.js';
import { blank, record } from '../../games/dark-city/js/app/save.js';

async function seat(app, mode = ECHO) {
  const guest = await app.guest('/realtime/v1/games/dark-city'), s = await guest.socket();
  const { view } = await s.control('live.join', { mode });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  const st = mode === ECHO ? { s: 4, i: 1, m: 0, ...enc([0, 0, 0], 0, 0), d: 0, c: 0, k: 0, o: 0 } : { n: view.shared.n, t: 0, ...enc([0, 0, 0], 0, 0), f: 0, g: 0 };
  let seq = 0;
  return { ...s, guest, view, id, roomId, st,
    async put(o = {}, wait = 150) { s.send({ t: 'room.state', roomId, seq: ++seq, state: { ...st, ...o } }); await s.control('ping'); app.advance(wait); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('strays share will over real sockets', async t => {
  const app = await fixture(t), a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put(); await b.put();
  a.st.k++; a.st.d += 3; await a.put();
  const w = await until(b, w => w.aids === 1); assert.equal(w.aidBy, a.id); assert.equal(w.will, 5);
  b.send({ t: 'live.event', roomId: b.roomId, event: { n: 1, k: 0, x: 0, z: 0 } });
  assert.equal((await a.next('live.event')).seatId, b.id);
  for (let i = 0; i < 11; i++) { app.advance(5000); await a.put(); await b.put(); }
  const tr = (await until(a, w => w.tremor.live)).tremor;
  b.st.o = tr.n; await b.put();
  assert.ok((await until(a, w => w.tremor.held)).tremor.held);
  await a.put({ a: 99 }); assert.equal((await a.next('error')).code, 'invalid');
  const rest = []; for (let i = 2; i <= R.seats; i++) rest.push(await seat(app));
  assert.equal(rest.at(-2).roomId, a.roomId); assert.notEqual(rest.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  assert.equal((await a.guest.post(`/boards/${ECHO}/scores`, { runId: randomUUID(), score: 1500, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: record(blank(), 3, 1500, 1, 5, 29) } })).status, 200);
});

test('a Midnight Shift over real sockets', async t => {
  const app = await fixture(t), a = await seat(app, SHIFT), b = await seat(app, SHIFT);
  assert.equal(a.roomId, b.roomId); assert.ok(a.view.shared.live);
  for (let i = 0; i < 8; i++) await a.put({}, 500);
  const i = (await until(a, w => w.st.includes(1))).st.indexOf(1), [x, z] = block(i);
  for (const p of [a, b]) Object.assign(p.st, { t: i + 1, ...enc([x * 0.6, 0, z * 0.6], 0, 3) });
  for (let k = 0; k < 16; k++) { await a.put({}, 125); await b.put({}, 125); }
  const w = await until(a, w => w.saved === 1);
  assert.equal(w.seats.find(p => p.id === b.id).held, 1);
  await a.leave(); await b.leave();
  assert.equal(app.hub.counts().rooms, 0);
});
