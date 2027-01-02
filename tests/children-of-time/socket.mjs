// The packaged hub running the Shared Weave over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, W, encode, withBest, blankSave } from '../../games/children-of-time/js/net.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/children-of-time');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0;
  const me = {
    ...s, guest, view, id, roomId, k: 0,
    async put(o = {}, raw) {
      s.send({ t: 'room.state', roomId, seq: ++seq, state: raw ?? encode({ c: 2, b: 1, x: 3, active: true, k: me.k, ...o }) }); await s.control('ping'); app.advance(150);
    },
    leave: () => s.control('room.leave', { roomId }),
  };
  return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view;

test('travellers share kinship, a signal and events', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put(); await b.put();
  a.k = 100; await a.put(); await until(b, w => w.kin === W.maxStep);
  for (let i = 0; i < 30; i++) app.advance(1000);
  const open = (await until(b, w => w.open)).shared;
  await b.put({ s: open.sig }); await a.put({ s: open.sig });
  await until(a, w => !w.open && w.by === b.id && w.kin === W.maxStep + W.worth);
  for (let i = 0; i < 4; i++) { b.k += 8; await b.put(); }
  await until(a, w => w.boons === 1 && w.until > 0);
  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, t: 0, c: 2, b: 1 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id);
  await a.put({}, { ...encode({ c: 0, b: 0 }), c: 500 }); assert.equal((await a.next('error')).code, 'invalid');
  await a.leave(); await b.leave();
  assert.equal(app.hub.counts().rooms, 0);
  assert.equal((await a.guest.post(`/boards/${MODE}/scores`, { runId: randomUUID(), score: 4200, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: withBest(blankSave(), 0, 4200) } })).status, 200);
});
