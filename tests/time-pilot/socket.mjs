// The packaged hub flying a real squadron over websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, OP, packOp, packProgress } from '../../games/time-pilot/js/squad.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/time-pilot');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0;
  return { ...s, guest, view, id, roomId,
    async put(o) { s.send({ t: 'room.state', roomId, seq: ++seq, state: { g: 0, x: 0, y: 0, a: 0, f: 1, s: 0, n: 0, o: [], ...o } }); await s.control('ping'); app.advance(120); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('squadron forms, shares a kill, spills over at four and dissolves', async t => {
  const app = await fixture(t);
  const a = await seat(app);
  assert.equal(a.view.shared.on, 0);
  await a.put({ s: packProgress(1, 0.25) });
  const b = await seat(app);
  const w = b.view.shared;
  assert.equal(w.on, 1); assert.equal(w.st, 1);
  for (let i = 0; i < 40; i++) app.advance(100);
  const live = await until(b, w => w.e?.length >= 7);
  const target = live.e[0];
  await b.put({ g: w.g, n: 1, o: [packOp(OP.hit, target, 20)] });
  const after = await until(a, w => w.crew?.some(c => c[0] === b.id && c[2] > 0));
  assert.ok(after.k > w.k);

  await a.put({ g: w.g, x: 1e12 });
  assert.equal((await a.next('error')).code, 'invalid');

  const c = await seat(app), d = await seat(app), e = await seat(app);
  assert.equal(d.roomId, a.roomId); assert.notEqual(e.roomId, a.roomId);
  assert.equal(new Set(d.view.shared.crew.map(c => c[1])).size, 4);
  for (const s of [b, c, d]) await s.leave();
  await until(a, w => w.on === 0 && w.crew.length === 1);
  await a.leave(); await e.leave();
  assert.equal(app.hub.counts().rooms, 0);

  const r = await a.guest.post('/boards/solo-v1/scores', { runId: randomUUID(), score: 4200, stats: {} });
  assert.equal(r.status, 200);
});
