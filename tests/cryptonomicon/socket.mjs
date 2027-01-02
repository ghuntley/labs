// The packaged hub running the Societas over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, R, OP, WHERE, CS, PH, blankSave, count } from '../../games/cryptonomicon/core/net.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/cryptonomicon');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const me = {
    ...s, guest, view, id, roomId, g: 0, w: WHERE.STORY,
    async put(q = [], o = {}) {
      n += q.length;
      const st = { w: me.w, c: 12, s: 3, p: [10, -20, 100], f: 0, g: me.g, n, q, ...o };
      s.send({ t: 'room.state', roomId, seq: ++seq, state: st }); await s.control('ping'); app.advance(200);
      return st;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
  return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('readers share presence, intel and a dig', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(b.roomId, a.roomId);
  await a.put([[OP.INTEL, 0]]);
  const w0 = await until(b, (w, v) => w.intel === 1 && v.members.find(m => m.seatId === a.id)?.state?.c === 12);
  assert.equal(w0.by, a.id); assert.equal(w0.ph, PH.IDLE);

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, k: 1, a: 7, b: 0 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.a, 7);
  await a.put([], { f: 999 }); assert.equal((await a.next('error')).code, 'invalid');

  a.w = b.w = WHERE.DIG; await a.put(); await b.put();
  const w1 = await until(a, w => w.ph === PH.PLAY && w.p.filter(p => p[0] > 0 && p[3] === WHERE.DIG).length === 2);
  assert.equal(w1.p.length, R.crew);
  a.g = b.g = w1.g;
  const sent = await a.put([[OP.DECODE, 0]]);
  await until(b, w => w.c[0]?.[0] === CS.FOUND);
  await a.put([], { n: sent.n, q: sent.q }); // a repeat changes nothing
  for (let i = 0; i < R.digNeed; i++) await (i % 2 ? a : b).put([[OP.DIG, 0]]);
  await until(a, w => w.c[0]?.[0] === CS.OPEN);
  await b.put([[OP.TAKE, 0]]);
  await until(a, w => w.c[0]?.[0] === CS.CARRIED && w.c[0]?.[2] === b.id);
  await b.put([[OP.BANK, 0]]);
  const w2 = await until(a, w => w.c[0]?.[0] === CS.BANKED);
  assert.equal(count(w2, CS.HIDDEN), R.caches - 1);
  assert.equal(w2.p.find(p => p[0] === b.id)[2], 1);

  for (let i = 0; i < 34; i++) { app.advance(10000); await a.control('ping'); await b.control('ping'); } app.advance(500);
  await until(a, w => w.g > w1.g);

  const c = await seat(app); assert.equal(c.roomId, a.roomId);
  await b.leave(); a.w = WHERE.STORY; await a.put();
  await until(c, w => w.ph === PH.IDLE);
  await a.leave(); await c.leave();
  assert.equal(app.hub.counts().rooms, 0);

  const r = await a.guest.post(`/boards/${MODE}/scores`, { runId: randomUUID(), score: 2400, stats: {} });
  assert.equal(r.status, 200);
  const data = { ...blankSave(), ch: 40, st: 5, done: '4'.repeat(R.chapters), notes: 'f'.repeat(256), score: 99999999, dig: 2400, digs: 3 };
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data } });
  assert.equal(sv.status, 200);
});
