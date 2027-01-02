// The packaged hub running a shared world boss over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, BOARD, R, OP, EV, RAIDS, blank } from '../../games/ready-player-one/core/live.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/ready-player-one');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const me = {
    ...s, guest, view, id, roomId, z: RAIDS[0].zi,
    async put(q = [], o = {}) {
      n += q.length;
      const st = { p: [me.z, 0, 0, 0, 0, 0, 0], c: [1, 20, 10, 500, 0], n, q, ...o };
      s.send({ t: 'room.state', roomId, seq: ++seq, state: st }); await s.control('ping'); app.advance(150);
      return st;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
  return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('hunters share a world boss, fill an instance and clean up', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(b.roomId, a.roomId); assert.equal(a.view.shared.b.st, 0);
  await a.put([[OP.RALLY, 0, 0]]);
  const w = await until(b, w => w.b.st === 1);
  assert.equal(w.b.r, 0); assert.equal(w.b.max, R.bossHp + R.bossHpPer);
  const sent = await a.put([[OP.HIT, w.b.id, 40]]);
  await a.put([], { n: sent.n, q: sent.q });
  await b.put([[OP.HIT, w.b.id, 30]]);
  const after = await until(a, w => w.b.by.length === 2);
  assert.equal(after.b.hp, w.b.max - 70);

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, k: EV.SAY, v: 3, t: 0 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.v, 3);
  await a.put([], { c: [0, 0, 0, 0, 0] }); assert.equal((await a.next('error')).code, 'invalid');

  const rest = []; for (let i = 2; i < R.seats; i++) rest.push(await seat(app));
  assert.ok(rest.every(s => s.roomId === a.roomId));
  await until(a, w => w.on.length === R.seats);
  for (const s of [b, ...rest]) await s.leave();
  await until(a, w => w.on.length === 1);
  await a.leave();
  assert.equal(app.hub.counts().rooms, 0);

  const r = await a.guest.post(`/boards/${BOARD}/scores`, { runId: randomUUID(), score: 12000, stats: {} });
  assert.equal(r.status, 200);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...blank(), ch: 9, lvl: 10, sc: 10000 } } });
  assert.equal(sv.status, 200);
});
