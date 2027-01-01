// The packaged hub running a live quartet over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { Q, F } from '../../games/violin-hero/js/quartet.js';
import { blank } from '../../games/violin-hero/js/records.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/violin-hero');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: 'quartet-v1' });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0; const base = { r: view.shared.round, k: view.shared.song, s: 0, c: 0, n: 0, h: 0, l: 0, f: 0, d: 1, a: 0, x: 0, e: 0 };
  return { ...s, guest, view, id, roomId,
    async put(o = {}) { Object.assign(base, o); s.send({ t: 'room.state', roomId, seq: ++seq, state: { ...base } }); await s.control('ping'); app.advance(120); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('quartet shares a clock, lifts, reaches tutti, crowns a winner and cleans up', async t => {
  const app = await fixture(t);
  const a = await seat(app);
  assert.equal(a.view.shared.fresh, true);
  await a.put({ k: 1, e: 100000 });
  await until(a, w => w.song === 1 && !w.fresh);
  const b = await seat(app);
  assert.equal(b.roomId, a.roomId); assert.equal(b.view.shared.song, 1);
  await b.put();
  app.advance(10000);
  await b.put({ f: F.WAVER, n: 2, s: 300 });
  await a.put({ x: 1, n: 10, c: 10, s: 4000 });
  const w = await until(b, w => w.lifts.length === 1);
  assert.deepEqual(w.lifts[0].to, [b.id]); assert.equal(w.rows.find(r => r.id === a.id).s, 4000 + Q.liftPts);
  let n = 10;
  for (let i = 0; i < 12; i++) { app.advance(1500); n += 12; await a.put({ n, c: n, e: 0 }); await b.put({ n, c: n, f: 0 }); }
  await until(a, w => w.tuttis >= 1);
  await a.put({ l: 9 }); assert.equal((await a.next('error')).code, 'invalid');
  const c = await seat(app), d = await seat(app), e = await seat(app);
  assert.equal(d.roomId, a.roomId); assert.notEqual(e.roomId, a.roomId);
  for (let i = 0; i < 9; i++) { app.advance(10000); for (const s of [a, b, c, d, e]) await s.control('ping'); }
  const done = await until(b, w => w.done || w.round > 1);
  assert.ok(done.crowns.some(k => k.id === a.id));
  for (const s of [a, b, c, d, e]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  assert.equal((await a.guest.post('/boards/tango-hard-v1/scores', { runId: randomUUID(), score: 42000, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...blank(), plays: 1 } } })).status, 200);
});
