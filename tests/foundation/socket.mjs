// The packaged hub running a shared Galaxy over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { OP } from '../../games/foundation/core/convocation.js';
import { MODE, SEATS } from '../../games/foundation/core/net.js';
import { blank } from '../../games/foundation/core/save.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/foundation');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  return {
    ...s, guest, view, id, roomId,
    async put(q = [], o = {}) {
      n += q.length;
      const st = { m: 0, c: 0, s: 0, r: 1, n, q, ...o };
      s.send({ t: 'room.state', roomId, seq: ++seq, state: st }); await s.control('ping'); app.advance(150);
      return st;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared.g, m.view))).view.shared.g;
const year = g => g.s.k[1];

test('a Convocation runs, shares interventions, spills over and dissolves', async t => {
  const app = await fixture(t);
  const a = await seat(app);
  assert.equal(year(a.view.shared.g), 0);
  await a.put();
  for (let i = 0; i < 30; i++) app.advance(100);
  await until(a, g => year(g) > 5);
  const b = await seat(app);
  assert.equal(b.roomId, a.roomId); assert.ok(year(b.view.shared.g) > 5);
  const sent = await a.put([[OP.ACT, 0, 2]]);
  await until(b, g => g.l.some(l => l[1] === a.id && l[2] === OP.ACT));
  await a.put([], { n: sent.n, q: sent.q });
  await b.put([[OP.ACT, 1, 2]]);
  const g = await until(a, g => g.cc === 1);
  assert.equal(g.l.filter(l => l[1] === a.id).length, 1, 'repeats are not applied twice');
  assert.equal(g.free, 0);

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, i: 4 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.i, 4);
  await a.put([], { m: 7 }); assert.equal((await a.next('error')).code, 'invalid');

  const more = []; for (let i = 2; i <= SEATS; i++) more.push(await seat(app));
  assert.equal(more.at(-2).roomId, a.roomId); assert.notEqual(more.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...more]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  const r = await a.guest.post(`/boards/${MODE}/scores`, { runId: randomUUID(), score: 1200, stats: {} });
  assert.equal(r.status, 200);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...blank(), at: 3, pts: 500 } } });
  assert.equal(sv.status, 200);
});
