// The packaged hub running the regiment net and a joint operation over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, N, blank, blankState } from '../../games/hammers-slammers/core/net.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/hammers-slammers');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0;
  const me = {
    ...s, guest, view, id, roomId, st: blankState(),
    async put(o = {}, wait = 250) { me.st = { ...me.st, ...o }; s.send({ t: 'room.state', roomId, seq: ++seq, state: me.st }); await s.control('ping'); app.advance(wait); },
    leave: () => s.control('room.leave', { roomId }),
  };
  return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('commanders share a net and an operation, fill a room and leave', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put({ z: 1, f: 1 }); await b.put({ z: 1, f: 1 });
  for (let i = 1; i <= N.goal / N.cap; i++) await a.put({ k: i * N.cap });
  const w = await until(b, w => w.surges === 1); assert.ok(w.surge > app.now());
  app.advance(N.surgeMs); await until(b, w => w.surge === 0 && w.net === 0);

  await a.put({ z: N.opZone }); await b.put({ z: N.opZone });
  const { op } = await until(a, w => w.op && w.seats.filter(s => s.op).length === 2);
  await a.put({ r: op.r }, 4000); await b.put({ r: op.r });
  const [f, , hp] = (await until(a, w => w.op?.foes.length > 0)).op.foes[0];
  await a.put({ h: [f, 40, 0, 0, 0, 0] });
  await until(b, w => w.op?.foes[0]?.[2] === hp - 40);
  await b.put({ h: [f, hp, 0, 0, 0, 0] });
  const after = await until(a, w => w.nid > f && !w.op.foes.some(q => q[0] === f));
  assert.ok(after.seats.every(s => s.score > 0)); assert.equal(after.net, 1);

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, e: 2, t: [1, 2, 3] } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.deepEqual(ev.event.t, [1, 2, 3]);
  await a.put({ f: 99 }); assert.equal((await a.next('error')).code, 'invalid');

  const rest = []; for (let i = 0; i < N.seats - 2; i++) rest.push(await seat(app));
  assert.equal(rest.at(-1).roomId, a.roomId); assert.equal(rest.at(-1).view.shared.seats.length, N.seats);
  await b.leave(); await a.put({ f: 0, z: 2 });
  await until(rest[0], w => w.op === null);
  for (const s of [a, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  for (const board of ['chapter-v1', 'contract-v1', 'op-v1']) assert.equal((await a.guest.post(`/boards/${board}/scores`, { runId: randomUUID(), score: 4200, stats: {} })).status, 200);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...blank(), ch: 5, step: 2, d0: 31 } } });
  assert.equal(sv.status, 200);
});
