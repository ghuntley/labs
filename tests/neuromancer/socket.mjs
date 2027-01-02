// The packaged hub running the Link and a shared raid over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, N, blank } from '../../games/neuromancer/core/net.js';
import { blankState } from '../../games/neuromancer/core/raid.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/neuromancer');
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

test('cowboys share a link and a raid, fill a room and leave', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put({ z: 1 }); await b.put({ z: 1 });
  for (let i = 1; i <= 4; i++) await a.put({ l: i * 3 });
  const w = await until(b, w => w.surges === 1); assert.ok(w.surge > app.now());
  app.advance(N.surgeMs); await until(b, w => w.surge === 0 && w.link === 0);

  await a.put({ z: N.raidZone }); await b.put({ z: N.raidZone });
  const { raid } = await until(a, w => w.raid && w.seats.filter(s => s.raid).length === 2);
  await a.put({ r: raid.r }); await b.put({ r: raid.r });
  const [f, hp] = raid.foes[0];
  await a.put({ h: [f, 40] });
  await until(b, w => w.raid?.foes[0]?.[1] === hp - 40);
  await b.put({ h: [f, 40] });
  await a.put({ h: [raid.foes[1][0], 80] }, 2000);
  await until(b, w => w.raid?.foes.length === 0);
  for (let d = 400; d <= raid.max + 400; d += 400) await b.put({ d }, 2000);
  const after = await until(a, w => w.raid?.layer === 1);
  assert.ok(after.seats.every(s => s.score > 500));

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, e: 2 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.e, 2);
  await a.put({ f: 99 }); assert.equal((await a.next('error')).code, 'invalid');

  const rest = []; for (let i = 0; i < N.seats - 2; i++) rest.push(await seat(app));
  assert.equal(rest.at(-1).roomId, a.roomId); assert.equal(rest.at(-1).view.shared.seats.length, N.seats);
  await b.leave(); await a.put({ f: 0, z: 2 });
  await until(rest[0], w => w.raid === null);
  for (const s of [a, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  for (const board of ['chapter-v1', 'raid-v1']) assert.equal((await a.guest.post(`/boards/${board}/scores`, { runId: randomUUID(), score: 4200, stats: {} })).status, 200);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...blank(), ch: 5, sc: 2, done: 31 } } });
  assert.equal(sv.status, 200);
});
