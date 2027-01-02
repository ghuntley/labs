// The packaged hub running the shared Oathbound world over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, NET, OP, zoneOf } from '../../games/stormlight/core/shared.js';
import { newSave, setDone } from '../../games/stormlight/core/rpg.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/stormlight');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  return {
    ...s, guest, view, id, roomId,
    async put(q = [], o = {}) {
      n += q.length; const st = { p: [0, 0, 60, 0, 0, 100, 0], h: 0, z: zoneOf(5, 0), n, q, ...o };
      s.send({ t: 'room.state', roomId, seq: ++seq, state: st }); await s.control('ping'); app.advance(150); return st;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('travellers share Unity, lend Light and hold the Oathgate together', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(b.roomId, a.roomId);
  const sent = await a.put([[OP.DEED, 0, 0], [OP.AID, 0, 0]]);
  const w = await until(b, w => w.unity > 0);
  assert.equal(w.unity, NET.deed + NET.aid); assert.deepEqual(w.log[0].slice(1, 3), [1, a.id]);
  await a.put([], { n: sent.n, q: sent.q });
  await b.put([[OP.KILL, 0, 0]]);
  assert.equal((await until(a, w => w.unity > NET.deed + NET.aid)).unity, NET.deed + NET.aid + NET.kill, 'repeated samples are not applied twice');

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, k: 0, v: 3 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.v, 3);

  await a.put([], { z: NET.arena }); await b.put([], { z: NET.arena });
  for (let i = 0; i < 60; i++) app.advance(100);
  const ar = (await until(a, w => w.arena.foes.length > 0)).arena, id = ar.foes[0][0];
  await b.put([[OP.HIT, id, 400]], { z: NET.arena });
  const after = await until(a, w => w.arena.score.length > 0);
  assert.equal(after.arena.score[0][0], b.id); assert.ok(!after.arena.foes.some(f => f[0] === id));

  await a.put([], { z: -5 }); assert.equal((await a.next('error')).code, 'invalid');

  const rest = [await seat(app)]; assert.equal(rest[0].roomId, a.roomId); assert.equal(rest[0].view.shared.arena.on, 1);
  await a.leave(); await b.leave(); app.advance(200); app.advance(200);
  await until(rest[0], w => w.arena.on === 0);
  for (const s of rest) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  const r = await a.guest.post('/boards/oathgate-v1/scores', { runId: randomUUID(), score: 12000, stats: {} });
  assert.equal(r.status, 200);
  const d = newSave(); setDone(d, 400);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: d } });
  assert.equal(sv.status, 200);
});
