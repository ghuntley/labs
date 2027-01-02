// The packaged hub refereeing a live crew over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { ai, turn } from '../../games/project-hail-mary/core/play/index.js';
import { mission } from '../../games/project-hail-mary/core/missions.js';
import { MODE, LIVE, SKIP } from '../../games/project-hail-mary/core/net.js';
import { blank } from '../../games/project-hail-mary/core/save.js';

async function seat(app, r = 0) {
  const guest = await app.guest('/realtime/v1/games/project-hail-mary');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const me = {
    ...s, guest, view, id, roomId, g: 0,
    async put(q, o = {}) {
      const st = { g: me.g, n: q ? ++n : n, r, q: q ? [0, 1, 2].map(i => q[i] || 0) : [0, 0, 0], ...o };
      s.send({ t: 'room.state', roomId, seq: ++seq, state: st }); await s.control('ping'); app.advance(150);
      return st;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
  return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('a crew forms, solves a problem together, spills over and closes', async t => {
  const app = await fixture(t);
  const a = await seat(app, 1);
  assert.equal(a.view.shared.on, 0);
  await a.put();
  const b = await seat(app, 0); assert.equal(b.roomId, a.roomId);
  await b.put(); for (let i = 0; i < 5; i++) app.advance(200);
  let w = await until(a, w => w.on === 1);
  a.g = b.g = w.g;
  assert.deepEqual(w.seats, [b.id, a.id]);
  const by = [b, a], d = mission(w.seed, w.i);
  let first = turn(w.s, d)[0];
  // the wrong seat is refused
  await by[1 - first].put([1, 0, 0]);
  w = await until(a, w => w.ack.some(k => k[0] === by[1 - first].id));
  assert.equal(w.ack.find(k => k[0] === by[1 - first].id)[2], 0); assert.equal(w.s.n, 0);
  while (!w.over) {
    const r = turn(w.s, d)[0], n = w.s.n, sent = await by[r].put(ai(w.s, d, r));
    if (n === 0) await by[r].put(null, { n: sent.n, q: sent.q }); // a repeat changes nothing
    w = await until(by[1 - r], w => w.s?.n === n + 1);
  }
  assert.equal(w.over, 1); assert.ok(w.score > 0);

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, s: 2 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.s, 2);
  const c = await seat(app); assert.notEqual(c.roomId, a.roomId);

  for (let i = 0; i < LIVE.restMs / 500 + 4; i++) app.advance(500);
  w = await until(a, w => w.g === a.g + 1); a.g = w.g;
  await a.put([SKIP, 0, 0]);
  await until(b, w => w.over === 2);
  await a.put(null, { r: 9 }); assert.equal((await a.next('error')).code, 'invalid');
  await b.leave(); await until(a, w => w.on === 0);
  await a.leave(); await c.leave();
  assert.equal(app.hub.counts().rooms, 0);

  const r = await a.guest.post(`/boards/${MODE}/scores`, { runId: randomUUID(), score: 1200, stats: {} });
  assert.equal(r.status, 200);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...blank(), ch: 3 } } });
  assert.equal(sv.status, 200);
});
