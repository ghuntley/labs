// The packaged hub refereeing a press conference over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { LIVE, OP, EV, packHit } from '../../games/ask-the-ai/js/room.js';
import { blank } from '../../games/ask-the-ai/js/records.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/ask-the-ai');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: LIVE.mode });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const raw = state => s.send({ t: 'room.state', roomId, seq: ++seq, state });
  return {
    ...s, guest, view, id, roomId, raw,
    async put(...q) { n += q.length; const st = { k: view.shared.n, l: 1, n, q }; raw(st); await s.control('ping'); app.advance(200); return st; },
    leave: () => s.control('room.leave', { roomId }),
  };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared))).view.shared;
const row = (w, id) => w.pl.find(r => r[0] === id);

test('reporters share one Frank, follow up, spill over and leave', async t => {
  const app = await fixture(t);
  const a = await seat(app);
  assert.equal(a.view.shared.pl.length, LIVE.fill);
  const b = await seat(app);
  assert.equal(b.roomId, a.roomId);
  assert.deepEqual(b.view.shared.pl.filter(r => r[0] > 0).map(r => r[0]), [a.id, b.id]);
  for (let i = 0; i < 33; i++) app.advance(100);
  await until(a, w => w.ph === 1);

  // Stand-ins wait at least 1.5 s, so act as soon as the doors open.
  const sent = await a.put([OP.HIT, packHit(1, 2, 12)]);
  await until(b, w => row(w, a.id)[4] === 1 && w.op[0] === a.id);
  a.raw(sent); await a.control('ping');
  await b.put([OP.HIT, packHit(2, 1, 10)]);
  const w = await until(a, w => w.ev.some(e => e[1] === EV.FOLLOW));
  assert.equal(row(w, a.id)[4], 1);
  assert.equal(row(w, b.id)[3], 15);
  assert.ok(w.hp < w.max * 10);

  await b.put([OP.RESCUE, -1]);
  a.raw({ k: 0, l: 0, n: 99, q: [[OP.HIT, 99999]] });
  assert.equal((await a.next('error')).code, 'invalid');

  const c = await seat(app), d = await seat(app), e = await seat(app);
  assert.equal(d.roomId, a.roomId); assert.notEqual(e.roomId, a.roomId);
  for (let i = 0; i < 1700; i++) {
    app.advance(100);
    if (i % 100 === 0) for (const s of [a, b, c, d, e]) { await s.control('ping'); s.queue.length = 0; }
  }
  app.advance(200);
  await until(b, w => w.n >= 1);
  for (const s of [b, c, d]) await s.leave();
  await until(a, w => w.pl.length === LIVE.fill && w.pl.filter(r => r[0] < 0).length === LIVE.fill - 1);
  await a.leave(); await e.leave();
  assert.equal(app.hub.counts().rooms, 0);

  assert.equal((await a.guest.post('/boards/season-v1/scores', { runId: randomUUID(), score: 42000, stats: {} })).status, 200);
  assert.equal((await a.guest.post('/boards/press-v1/scores', { runId: randomUUID(), score: 9000, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...blank(), best: 42000, cleared: 5 } } })).status, 200);
});
