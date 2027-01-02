// The packaged hub running both live modes over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { CIC, RUN, BOARD_RUN, BOARD_STORY, NET, COURSES, blankSave, packPose } from '../../games/snow-crash/core/net.js';

async function seat(app, mode) {
  const guest = await app.guest('/realtime/v1/games/snow-crash'), s = await guest.socket();
  const { view } = await s.control('live.join', { mode });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId; let seq = 0;
  return { ...s, guest, view, id, roomId,
    async put(state) { s.send({ t: 'room.state', roomId, seq: ++seq, state }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;
const wait = (app, ms) => { for (let t = 0; t < ms; t += 500) app.advance(500); };

test('CIC network shares a surge, relays signals, and dissolves', async t => {
  const app = await fixture(t), st = o => ({ b: 3, p: [0, 0, 0, 0, 0], f: 0, g: 0, c: 0, d: 0, ...o });
  const a = await seat(app, CIC), b = await seat(app, CIC);
  assert.equal(a.roomId, b.roomId); assert.equal(b.view.shared.goal, NET.chargeBase + NET.chargePerSeat);
  await a.put(st()); await b.put(st());
  await a.put(st({ c: 30, d: 50 })); await b.put(st({ c: 30 }));
  await until(a, w => w.charge === 60 && w.hits[a.id]?.[1] === 50);
  wait(app, 5000); await a.put(st({ c: 60, d: 50 }));
  const w = await until(b, w => w.surges === 1); assert.equal(w.by, a.id);
  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, k: 2 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.k, 2);
  await a.put(st({ c: 1 })); assert.equal((await a.next('error')).code, 'invalid');
  await b.leave(); await until(a, w => w.goal === NET.chargeBase && !w.hits[b.id]); await a.leave();
  assert.equal(app.hub.counts().rooms, 0);
  for (const board of [BOARD_STORY, BOARD_RUN]) assert.equal((await a.guest.post(`/boards/${board}/scores`, { runId: randomUUID(), score: 4200, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: blankSave() } })).status, 200);
});

test('Street Run starts together, settles drops and ranks finishers', async t => {
  const app = await fixture(t), st = o => ({ r: 1, p: [0, 0, 0, 0, 0], f: 0, k: 0, s: 0, e: 0, ...o });
  const a = await seat(app, RUN), b = await seat(app, RUN);
  await a.put(st({ r: 0 })); await until(b, w => w.r === 1); await a.put(st()); await b.put(st());
  wait(app, NET.gridMs); const w = await until(b, w => w.ph === 1);
  await b.put(st({ k: 1 })); await a.put(st({ k: 1 })); await until(a, w => w.drops[0] === b.id);
  wait(app, 3000); const end = packPose([COURSES[w.c].len, 0, 0, 0, 0]);
  await a.put(st({ p: end, e: 1 })); await b.put(st({ p: end, e: 1 }));
  app.advance(100); const done = await until(a, w => w.ph === 2);
  assert.equal(done.crew[a.id].place, 1); assert.equal(done.crew[b.id].place, 2);
  wait(app, NET.resultsMs); await until(b, w => w.r === 2 && w.c === 1);
  await a.leave(); await b.leave();
});
