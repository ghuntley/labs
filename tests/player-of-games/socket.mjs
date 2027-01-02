// The packaged hub refereeing a live game of Azad over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import * as A from '../../games/player-of-games/core/azad.js';
import { choose } from '../../games/player-of-games/core/ai.js';
import { MODE, LIVE } from '../../games/player-of-games/core/net.js';
import { blank } from '../../games/player-of-games/core/save.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/player-of-games');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const me = {
    ...s, guest, view, id, roomId, g: 0,
    async put(q, o = {}) {
      const st = { g: me.g, n: q ? ++n : n, d: 1, q: q ? [0, 1, 2, 3].map(i => q[i] || 0) : [0, 0, 0, 0], ...o };
      s.send({ t: 'room.state', roomId, seq: ++seq, state: st }); await s.control('ping'); app.advance(150);
      return st;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
  return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('the table opens, referees, spills over and closes', async t => {
  const app = await fixture(t);
  const a = await seat(app);
  assert.equal(a.view.shared.on, 0);
  await a.put();
  const b = await seat(app); assert.equal(b.roomId, a.roomId);
  await b.put(); for (let i = 0; i < 5; i++) app.advance(200);
  let w = await until(a, w => w.on === 1);
  a.g = b.g = w.g;
  assert.deepEqual(w.seats, [a.id, b.id, 0]);
  const s = A.unpack(w.b); assert.equal(s.pl[0].doc, 1);
  const sent = await a.put(choose(s, 0));
  w = await until(b, w => w.b?.q === s.seq + 1);
  await a.put(null, { n: sent.n, q: sent.q });
  await b.put([A.OP.END]);
  w = await until(a, w => w.ack.some(k => k[0] === b.id));
  assert.equal(w.ack.find(k => k[0] === b.id)[2], 0); assert.equal(w.b.q, s.seq + 1);

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, s: 2 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.s, 2);
  await a.put(null, { d: 99 }); assert.equal((await a.next('error')).code, 'invalid');

  const c = await seat(app), d = await seat(app), e = await seat(app);
  assert.equal(d.roomId, a.roomId); assert.notEqual(e.roomId, a.roomId);
  assert.equal(d.view.shared.seats[2], c.id);
  for (const x of [c, d]) await x.leave();
  await a.put([A.OP.RESIGN]);
  w = await until(b, w => w.b && A.unpack(w.b).pl[0].out === 1);
  await b.put([A.OP.RESIGN]);
  w = await until(a, w => w.b?.ov === 1);
  for (let i = 0; i < LIVE.restMs / 500 + 4; i++) app.advance(500);
  await until(a, w => w.g === a.g + 1);
  await b.leave(); await until(a, w => w.on === 0);
  await a.leave(); await e.leave();
  assert.equal(app.hub.counts().rooms, 0);

  const r = await a.guest.post(`/boards/${MODE}/scores`, { runId: randomUUID(), score: 1200, stats: {} });
  assert.equal(r.status, 200);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...blank(), ch: 3 } } });
  assert.equal(sv.status, 200);
});
