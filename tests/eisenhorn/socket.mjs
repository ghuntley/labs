// The packaged hub running the Conclave over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, BOARD, PURGE_BOARD, N, EV } from '../../games/eisenhorn/core/net.js';
import { fresh, encode } from '../../games/eisenhorn/core/save.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/eisenhorn');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const me = {
    ...s, guest, view, id, roomId, d: 0, scene: N.purge,
    async put(w = 0, q = [], o = {}) {
      n += q.length;
      const st = { s: me.scene, p: [10, 20, 0], a: 0, h: 100, r: 30, d: me.d, w, n, q, ...o };
      s.send({ t: 'room.state', roomId, seq: ++seq, state: st }); await s.control('ping'); app.advance(150);
      return st;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
  return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('the Conclave shares a Purge, relays events, spills over and dissolves', async t => {
  const app = await fixture(t);
  const a = await seat(app);
  assert.equal(a.view.shared.wave, 0);
  await a.put();
  const w = await until(a, w => w.wave === 1);
  const b = await seat(app);
  assert.equal(b.roomId, a.roomId); assert.equal(b.view.shared.seed, w.seed);
  await b.put();
  const sent = await a.put(1, [[0, 10]]);
  await until(b, x => x.hp[0] === w.hp[0] - 10);
  await a.put(1, [], { n: sent.n, q: sent.q });
  await b.put(1, w.hp.slice(0, 4).map((_, i) => [i, 400]));
  const done = await until(a, x => x.next > 0);
  assert.equal(done.kills, w.hp.length);
  for (let i = 0; i < 50; i++) app.advance(100);
  const next = await until(a, x => x.wave === 2);
  assert.equal(next.crew, 2);
  for (let i = 0; i < 8; i++) { a.d += 6; await a.put(2); }
  await until(b, x => x.sanc === 1 && x.until > 0);

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, k: EV.PING, s: 0, i: 0, v: 0 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.k, EV.PING);
  await a.put(2, [], { h: 999 }); assert.equal((await a.next('error')).code, 'invalid');

  const more = [];
  for (let i = 2; i <= N.seats; i++) more.push(await seat(app));
  assert.equal(more.at(-2).roomId, a.roomId); assert.notEqual(more.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...more]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  for (const board of [BOARD, PURGE_BOARD]) assert.equal((await a.guest.post(`/boards/${board}/scores`, { runId: randomUUID(), score: 12000, stats: {} })).status, 200);
  const save = fresh(); save.ch = 78; for (let i = 0; i < 79; i++) save.done.add(i);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: encode(save) } });
  assert.equal(sv.status, 200);
});
