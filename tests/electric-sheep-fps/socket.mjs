// The packaged hub running Fusion and a shared sweep over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, N, EV_FOES, blank, packFoes } from '../../games/electric-sheep-fps/core/net.js';
import { blankState } from '../../games/electric-sheep-fps/core/sweep.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/electric-sheep-fps');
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

test('hunters fuse, sweep together, fill a room and leave', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put({ z: 1 }); await b.put({ z: 1 });
  for (let i = 1; i <= 4; i++) await a.put({ l: i * 3 });
  const w = await until(b, w => w.fusions === 1); assert.ok(w.fused > app.now());
  app.advance(N.fuseMs); await until(b, w => w.fused === 0 && w.fuse === 0);

  await a.put({ z: N.sweepZone }); await b.put({ z: N.sweepZone });
  const { sweep } = await until(a, w => w.sweep && w.seats.filter(s => s.sweep).length === 2);
  assert.equal(sweep.lead, a.id);
  await a.put({ r: sweep.r }); await b.put({ r: sweep.r });
  app.advance(N.leadMs); app.advance(100);
  const [id, , hp] = (await until(b, w => w.sweep?.foes.length)).sweep.foes[0];
  await a.put({ h: [id, 40] });
  await until(b, w => w.sweep?.foes[0]?.[2] === hp - 40);
  await b.put({ h: [id, 400] });
  const after = await until(a, w => w.sweep?.last === id);
  assert.equal(after.sweep.by, b.id); assert.ok(after.seats.every(s => s.score > 0));

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, e: 2 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.e, 2);
  const d = packFoes(Array.from({ length: N.maxFoes }, (_, i) => ({ id: i + 1, x: i, z: -i, yaw: 1, st: 'move' })));
  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 2, e: EV_FOES, d } });
  assert.equal((await b.next('live.event')).event.d, d);
  await a.put({ f: 99 }); assert.equal((await a.next('error')).code, 'invalid');

  const rest = []; for (let i = 0; i < N.seats - 2; i++) rest.push(await seat(app));
  assert.equal(rest.at(-1).roomId, a.roomId); assert.equal(rest.at(-1).view.shared.seats.length, N.seats);
  await a.leave(); await until(b, w => w.sweep?.lead === b.id);
  await b.put({ z: 2 }); await until(rest[0], w => w.sweep === null);
  for (const s of [b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  for (const board of ['chapter-v1', 'sweep-v1']) assert.equal((await a.guest.post(`/boards/${board}/scores`, { runId: randomUUID(), score: 4200, stats: {} })).status, 200);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...blank(), ch: 5, sc: 2, done: 31 } } });
  assert.equal(sv.status, 200);
});
