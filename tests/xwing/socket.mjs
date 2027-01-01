// The packaged hub running a shared battle over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { OP, R, ST } from '../../games/xwing/core/battle.js';
import { MODE } from '../../games/xwing/core/net.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/xwing');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const me = {
    ...s, guest, view, id, roomId, g: 0, c: [0, 0, 0],
    async put(q = [], o = {}) {
      n += q.length;
      const st = { p: [0, 100, 1500, 0, 0, 0, 150], f: 0, t: 0, c: me.c, g: me.g, n, q, ...o };
      s.send({ t: 'room.state', roomId, seq: ++seq, state: st }); await s.control('ping'); app.advance(150);
      return st;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
  return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;
const row = (w, id) => w.b.p.find(p => p[0] === id);

test('squadron wakes, shares a battle, spills over and dissolves', async t => {
  const app = await fixture(t);
  const a = await seat(app);
  assert.equal(a.view.shared.on, 0);
  a.c = [1, 0, 3]; await a.put();
  const b = await seat(app);
  assert.equal(b.roomId, a.roomId);
  assert.equal(b.view.shared.on, 1); assert.equal(b.view.shared.b.n, 1); assert.equal(b.view.shared.b.pr, 3);
  a.g = b.g = b.view.shared.b.g;
  for (let i = 0; i < 60; i++) app.advance(100);
  const w = await until(a, w => w.b?.st === ST.FIGHT && w.b.e.length > 0);
  const id = w.b.e[0][0];
  const sent = await a.put([[OP.HIT, id, 10]]);
  await until(b, w => w.b.e.find(e => e[0] === id)?.[9] < 100);
  await a.put([], { n: sent.n, q: sent.q });
  await b.put([[OP.HIT, id, 400]]);
  const after = await until(a, w => w.b && row(w, b.id)?.[4] === 1);
  assert.equal(row(after, a.id)[5], 1); assert.equal(after.b.pr, 4);

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, m: id } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.m, id);
  await a.put([], { f: 999 }); assert.equal((await a.next('error')).code, 'invalid');

  const c = await seat(app), d = await seat(app), e = await seat(app);
  assert.equal(d.roomId, a.roomId); assert.notEqual(e.roomId, a.roomId);
  assert.equal(new Set(d.view.shared.b.p.map(p => p[1])).size, R.seats);
  for (const s of [b, c, d]) await s.leave();
  await until(a, w => w.on === 0);
  await a.leave(); await e.leave();
  assert.equal(app.hub.counts().rooms, 0);

  const r = await a.guest.post(`/boards/${MODE}/scores`, { runId: randomUUID(), score: 12000, stats: {} });
  assert.equal(r.status, 200);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { best: 12000, cleared: 1, kills: 30, battles: 1, wins: 1 } } });
  assert.equal(sv.status, 200);
});
