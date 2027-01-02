// The packaged hub running an expedition over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, BOARD, OP, EV, blankSave } from '../../games/house-of-leaves/core/net.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/house-of-leaves');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  return {
    ...s, guest, view, id, roomId,
    async put(q = [], o = {}) {
      n += q.length;
      const st = { s: 9, p: [10, 20, 0, 0, 0, 100, 0, 0], n, q, ...o };
      s.send({ t: 'room.state', roomId, seq: ++seq, state: st }); await s.control('ping'); app.advance(150);
      return st;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('an expedition shares a scene, spills over and dissolves', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(b.roomId, a.roomId);
  await b.put();
  await a.put([[OP.OBJ, 2], [OP.STEP, 1], [OP.HIT, 300, 25], [OP.FEED, 4]]);
  const w = await until(b, w => w.l[0]?.k === 1);
  assert.deepEqual(w.l[0].o, [2]); assert.deepEqual(w.l[0].d, [[300, a.id, 25]]); assert.equal(w.b, 4);
  await b.put([[OP.REVIVE, a.id]]);
  await until(a, w => w.r[0]?.[0] === a.id);

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, k: EV.PING, s: 9, x: 0, z: 0 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.k, EV.PING);
  await a.put([], { s: 9999 }); assert.equal((await a.next('error')).code, 'invalid');

  const c = await seat(app), d = await seat(app), e = await seat(app);
  assert.equal(d.roomId, a.roomId); assert.notEqual(e.roomId, a.roomId);
  for (const s of [a, b, c, d, e]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  const r = await a.guest.post(`/boards/${BOARD}/scores`, { runId: randomUUID(), score: 4200, stats: {} });
  assert.equal(r.status, 200);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...blankSave(), at: 3, done: '121', pages: 'f0a', mid: [2, 5, 120, 340, 80, 2, 900, 4, 1, 60, 1] } } });
  assert.equal(sv.status, 200);
});
