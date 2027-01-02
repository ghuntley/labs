// The hub running both live modes over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { DRIFT, PAGE, BOARD_STORY, BOARD_PAGE, NET } from '../../games/slaughterhouse-five/core/net.js';
import { blank, record } from '../../games/slaughterhouse-five/core/save.js';

async function seat(app, mode) {
  const guest = await app.guest('/realtime/v1/games/slaughterhouse-five'), s = await guest.socket();
  const { view } = await s.control('live.join', { mode });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0;
  return { ...s, guest, view, id, roomId,
    async put(state) { s.send({ t: 'room.state', roomId, seq: ++seq, state: { p: [10, 20, 30], ...state } }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('travellers unstuck together over real sockets', async t => {
  const app = await fixture(t), a = await seat(app, DRIFT), b = await seat(app, DRIFT);
  assert.equal(a.roomId, b.roomId);
  const st = (d = 0, l = 0) => ({ m: 4, f: 0, d, l });
  await a.put(st()); await b.put(st());
  await a.put(st(3, 1));
  const w = await until(b, w => w.lights === 1); assert.equal(w.by, a.id); assert.equal(w.glow, 8);
  b.send({ t: 'live.event', roomId: b.roomId, event: { n: 1, k: 1 } });
  assert.equal((await a.next('live.event')).seatId, b.id);
  await b.put(st(12)); await until(a, w => w.windows === 1);
  app.advance(NET.windowMs + 500); await a.put(st(3, 1)); await until(b, w => w.until === 0 && w.windows === 1);
  await a.put(st(0)); assert.equal((await a.next('error')).code, 'invalid');
  const rest = []; for (let i = 2; i < NET.seats; i++) rest.push(await seat(app, DRIFT));
  assert.equal(rest.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  for (const board of [BOARD_STORY, BOARD_PAGE]) assert.equal((await a.guest.post(`/boards/${board}/scores`, { runId: randomUUID(), score: 1500, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: record(blank(), 3, { score: 150 }) } })).status, 200);
});

test('All at Once over real sockets', async t => {
  const app = await fixture(t), a = await seat(app, PAGE);
  assert.equal(a.view.shared.r, 0);
  await a.put({ r: 0, k: 0, h: 0 });
  const b = await seat(app, PAGE), { r } = await until(a, w => w.r === 1);
  await a.put({ r, k: 1023, h: 11 }); await b.put({ r, k: 0, h: 11 });
  await a.put({ r, k: 0, h: 12 }); await b.put({ r, k: 0, h: 12 });
  const w = await until(a, w => w.read === 1); assert.equal(w.ph, 1); assert.ok(w.crew[b.id].s > 2 * NET.twinPts);
  app.advance(NET.gapMs + 500); await b.put({ r, k: 0, h: 0 });
  assert.equal((await until(a, w => w.r === 2)).page, 2);
  await a.leave(); await b.leave(); assert.equal(app.hub.counts().rooms, 0);
});
