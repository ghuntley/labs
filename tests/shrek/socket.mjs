// The packaged hub running Shrek's live modes over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import * as W from '../../games/shrek/engine/wire.js';
import { blank, complete } from '../../games/shrek/engine/save.js';

const body = (o = {}) => W.packBody({ x: 0, y: 0, z: 0, yaw: 0, speed: 0, hp: 1, ...o });
async function seat(app, mode) {
  const guest = await app.guest('/realtime/v1/games/shrek'), s = await guest.socket();
  const { view } = await s.control('live.join', { mode }); const roomId = view.roomId; let seq = 0;
  return { ...s, guest, view, roomId, id: view.members.find(m => m.playerId === guest.playerId).seatId,
    async put(state) { s.send({ t: 'room.state', roomId, seq: ++seq, state }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('companions share a road, a wave and a pot of deeds', async t => {
  const app = await fixture(t), a = await seat(app, W.ROAD), b = await seat(app, W.ROAD);
  assert.equal(a.roomId, b.roomId);
  const st = d => ({ c: 2, s: 1, w: 77, b: body({ x: 3 }), d });
  await a.put(st(0)); await a.put(st(5));
  assert.equal((await until(b, w => w.pot === 5)).boons, 0);
  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, k: W.EV.EMOTE, w: 77, i: 1, v: 0 } });
  assert.equal((await b.next('live.event')).seatId, a.id);
  await a.put(st(2)); assert.equal((await a.next('error')).code, 'invalid');
  const more = [await seat(app, W.ROAD), await seat(app, W.ROAD), await seat(app, W.ROAD)];
  assert.equal(more[1].roomId, a.roomId); assert.notEqual(more[2].roomId, a.roomId);
  for (const s of [a, b, ...more]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  assert.equal((await a.guest.post(`/boards/${W.BOARDS.story}/scores`, { runId: randomUUID(), score: 1500, stats: {} })).status, 200);
  assert.equal((await a.guest.post(`/boards/${W.BOARDS.story}/scores`, { runId: randomUUID(), score: 1e9, stats: {} })).status, 422);
  const data = complete(blank(), 0, 3, 1500, { found: ['storybook/a'] }, 27);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data } })).status, 200);
});

test('the hub referees the tournament', async t => {
  const app = await fixture(t), a = await seat(app, W.ARENA), b = await seat(app, W.ARENA);
  const st = (o = {}) => ({ g: 1, b: body(), n: 0, q: [], ...o });
  await a.put(st()); await b.put(st());
  for (let i = 0; i < 50; i++) app.advance(100);
  const w = await until(b, w => w.ph === W.PH.FIGHT && w.foes.length);
  const f = w.foes[0];
  await a.put(st({ b: body({ x: f[2] / 10, z: f[3] / 10 }), n: 2, q: [[1, f[0], 80], [0, f[0], 80]] }));
  const after = await until(b, w => w.kos === 1);
  assert.equal(after.seats[a.id].k, 1);
  await a.leave(); await b.leave(); assert.equal(app.hub.counts().rooms, 0);
});
