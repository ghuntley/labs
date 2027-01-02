// The packaged hub running the shared charge and a co-op round over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, N, blank, blankState } from '../../games/adolescence-of-p1/core/net.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/adolescence-of-p1');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0;
  const me = {
    ...s, guest, view, id, roomId, st: blankState(),
    async put(o = {}, wait = 150) { me.st = { ...me.st, ...o }; s.send({ t: 'room.state', roomId, seq: ++seq, state: me.st }); await s.control('ping'); app.advance(wait); },
    leave: () => s.control('room.leave', { roomId }),
  };
  return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('players share a charge and a map, fill a room and leave', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put({ z: 1 }); await b.put({ z: 1 });
  for (let i = 1; i <= 4; i++) await a.put({ l: i * 3 });
  const w = await until(b, w => w.surges === 1); assert.ok(w.surge > app.now());
  app.advance(N.surgeMs); await until(b, w => w.surge === 0 && w.charge === 0);

  await a.put({ z: N.coopZone }); await b.put({ z: N.coopZone }, 2000);
  const { sys } = await until(a, w => w.sys && w.seats.filter(s => s.coop).length === 2);
  await a.put({ r: sys.r, n: 1, w: 60 });
  await until(b, w => w.sys?.work[1] === 60);
  for (let n = 80; n <= sys.need + 80; n += 80) await b.put({ r: sys.r, n: 1, w: n }, 1500);
  const after = await until(a, w => w.sys?.own[1] === 1);
  assert.equal(after.seats.find(s => s.id === b.id).score, 200);

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, e: 2 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.e, 2);
  await a.put({ f: 99 }); assert.equal((await a.next('error')).code, 'invalid');

  const rest = []; for (let i = 0; i < N.seats - 2; i++) rest.push(await seat(app));
  assert.equal(rest.at(-1).roomId, a.roomId); assert.equal(rest.at(-1).view.shared.seats.length, N.seats);
  await b.leave(); await a.put({ f: 0, z: 2 });
  await until(rest[0], w => w.sys === null);
  for (const s of [a, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  for (const board of ['chapter-v1', 'coop-v1']) assert.equal((await a.guest.post(`/boards/${board}/scores`, { runId: randomUUID(), score: 4200, stats: {} })).status, 200);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...blank(), ch: 25, sc: 2, done: 31, done2: 7 } } });
  assert.equal(sv.status, 200);
});
