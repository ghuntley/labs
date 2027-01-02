// The packaged hub running a Strike Force over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, BOARD, encode } from '../../games/forever-war/js/live.js';
import { fresh } from '../../games/forever-war/js/campaign.js';

async function seat(app, ch) {
  const guest = await app.guest('/realtime/v1/games/forever-war'), s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId; let seq = 0;
  const me = { ...s, guest, view, id, roomId, c: 0, d: [0, 0, 0],
    async put(o) { s.send({ t: 'room.state', roomId, seq: ++seq, state: { ...encode({ ch, map: 4, x: 1, y: 0, z: 2, yaw: 0, f: 0 }, me.c, me.d), ...o } }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }) };
  await me.put(); return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('a Strike Force shares effort, dispatches and fire and dissolves', async t => {
  const app = await fixture(t);
  const a = await seat(app, 1), b = await seat(app, 22);
  assert.equal(a.roomId, b.roomId);
  await until(a, (w, v) => v.members.some(m => m.state?.p[0] === 22));
  a.d = [1, 3, 1]; a.c = 30; await a.put(); b.c = 30; await b.put();
  const w = await until(b, w => w.m === 60);
  assert.deepEqual(w.log[0].slice(1), [a.id, 3, 1]);
  for (let i = 0; i < 16; i++) app.advance(500);
  a.c = 60; await a.put(); b.c = 60; await b.put();
  const full = await until(a, w => w.n === 1); assert.equal(full.log.at(-1)[2], 7);

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, e: 1, a: [4, 10, 0, 20] } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.e, 1);
  await a.put({ c: -1 }); assert.equal((await a.next('error')).code, 'invalid');

  const c = await seat(app, 9); assert.equal(c.roomId, a.roomId);
  for (const s of [b, c]) await s.leave();
  await until(a, w => Object.keys(w.seats).length === 1);
  await a.leave(); assert.equal(app.hub.counts().rooms, 0);

  assert.equal((await a.guest.post(`/boards/${BOARD}/scores`, { runId: randomUUID(), score: 2400, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: fresh() } })).status, 200);
});
