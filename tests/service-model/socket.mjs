// The packaged hub running a shared duty rota over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, BOARD, OP, R, NOTE, blankSave, withResult } from '../../games/service-model/js/rules.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/service-model');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  return {
    ...s, guest, view, id, roomId,
    async put(q = [], o = {}) {
      n += q.length;
      const st = { p: [10, 0, 20, 100, 30, 0], c: 4, d: 1, s: 3, k: 2, f: 0, n, q, ...o };
      s.send({ t: 'room.state', roomId, seq: ++seq, state: st }); await s.control('ping'); app.advance(150);
      return st;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('the rota shares aid, rests jobs, commends, spills over and dissolves', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(b.roomId, a.roomId);
  const sent = await a.put([[OP.JOB, 1, 2]]);
  await until(b, (w, v) => w.aid === R.aidJob && v.members.some(m => m.state?.c === 4));
  await a.put([], { n: sent.n, q: sent.q }); // a repeat counts once
  await b.put([[OP.JOB, 1, 2], [OP.HELP, a.id, 0]]);
  const w = await until(a, w => w.log.some(l => l[1] === NOTE.HELP));
  assert.equal(w.aid, R.aidJob + R.aidHelp);

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, e: 3 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.e, 3);
  await a.put([], { c: 99 }); assert.equal((await a.next('error')).code, 'invalid');

  for (let i = 0; i < 14; i++) { app.advance(R.gapMs); await a.put([[OP.TASK, 4, 0]]); }
  const c = await until(b, w => w.rounds === 1);
  assert.ok(c.until > app.now());
  for (let t = 0; t <= R.commendMs; t += 5000) { app.advance(5000); await a.control('ping'); await b.control('ping'); }
  await until(b, w => w.rounds === 1 && w.until === 0);

  const more = []; for (let i = 2; i <= R.seats; i++) more.push(await seat(app));
  assert.equal(more.at(-2).roomId, a.roomId); assert.notEqual(more.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...more]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  assert.equal((await a.guest.post(`/boards/${BOARD}/scores`, { runId: randomUUID(), score: 4200, stats: {} })).status, 200);
  const save = data => a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data } });
  assert.notEqual((await save({ ...blankSave(), ch: 500 })).status, 200);
  assert.equal((await save(withResult(blankSave(), 0, 4200, 5, true))).status, 200);
});
