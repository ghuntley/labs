// The hub running all three live modes over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import * as N from '../../games/shrek-the-third/core/net.js';

const p = N.packPose([100, 0, -200, 50, 30, 0, 0, 1, 0]);
async function seat(app, mode, was) {
  const guest = was?.guest || await app.guest('/realtime/v1/games/shrek-the-third'), s = was?.sock || await guest.socket();
  const { view } = await s.control('live.join', { mode });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId; let seq = 0;
  return { ...s, sock: s, guest, id, roomId, async put(state) { s.send({ t: 'room.state', roomId, seq: ++seq, state }); await s.control('ping'); app.advance(400); }, leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => m.view.roomId === s.roomId && f(m.view.shared, m.view))).view.shared;

test('party, brawl and rush over real sockets', async t => {
  const app = await fixture(t);
  let a = await seat(app, N.PARTY), b = await seat(app, N.PARTY);
  assert.equal(a.roomId, b.roomId);
  const st = c => ({ k: 33, m: 9, p, f: 0, c, o: 0 });
  await a.put(st(0)); await b.put(st(0)); await a.put(st(20));
  assert.equal((await until(b, w => w.spirit === 20)).goal, N.spiritGoal(2));
  b.send({ t: 'live.event', roomId: b.roomId, event: { n: 1, k: 2 } });
  assert.equal((await a.next('live.event')).seatId, b.id);
  await a.put(st(5)); assert.equal((await a.next('error')).code, 'invalid');
  await a.leave(); await b.leave();

  a = await seat(app, N.BRAWL, a); b = await seat(app, N.BRAWL, b);
  let n = 0; const hit = (r, h) => ({ r, p, f: 0, n: ++n, h });
  await a.put(hit(0, []));
  let w = await until(b, w => w.ph === 1); assert.equal(w.foes.length, N.waveSize(0, 2));
  await b.put(hit(w.r, []));
  for (let i = 0; i < w.foes.length; i++) { await (i % 2 ? b : a).put(hit(w.r, [i, 1000])); app.advance(500); }
  w = await until(a, w => w.ph === 2); assert.ok(w.seats[a.id].kos > 0 && w.seats[b.id].kos > 0);
  app.advance(N.NET.breakMs + 500); w = await until(b, w => w.wave === 1);
  const more = [await seat(app, N.BRAWL), await seat(app, N.BRAWL), await seat(app, N.BRAWL)];
  assert.equal(more[1].roomId, a.roomId); assert.notEqual(more[2].roomId, a.roomId);
  for (const s of [a, b, ...more]) await s.leave();

  a = await seat(app, N.RUSH, a); b = await seat(app, N.RUSH, b);
  const grab = (r, g) => ({ r, p, f: 0, n: ++n, g });
  await a.put(grab(0, [])); w = await until(b, w => w.ph === 1); await b.put(grab(w.r, []));
  app.advance(N.NET.rushReadyMs + 500); w = await until(a, w => w.ph === 2);
  await a.put(grab(w.r, [0, 0])); await b.put(grab(w.r, [0, 0, 1, 0]));
  w = await until(a, w => w.gen[1] === 1); assert.ok(w.seats[a.id].s > 0 && w.seats[b.id].s > 0);
  for (let ms = 0; ms <= N.NET.rushMs; ms += 10000) { await a.control('ping'); await b.control('ping'); app.advance(10000); } w = await until(b, w => w.ph === 3); assert.ok(w.win);
  await a.leave(); await b.leave();
  assert.equal(app.hub.counts().rooms, 0);
  for (const board of Object.values(N.BOARDS)) assert.equal((await a.guest.post(`/boards/${board}/scores`, { runId: randomUUID(), score: 1500, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: N.blankSave() } })).status, 200);
});
