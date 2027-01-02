// The packaged hub running both of Gravity's Rainbow's live modes over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { R, spotOf } from '../../games/gravitys-rainbow/js/core/rules.js';
import { blank, record, bookmark, clearScene } from '../../games/gravitys-rainbow/js/core/campaign.js';

async function seat(app, mode) {
  const guest = await app.guest('/realtime/v1/games/gravitys-rainbow'), s = await guest.socket();
  const { view } = await s.control('live.join', { mode });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0;
  return { ...s, guest, view, id, roomId,
    async put(state) { s.send({ t: 'room.state', roomId, seq: ++seq, state }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('shared help over real sockets', async t => {
  const app = await fixture(t), a = await seat(app, 'story-v1'), b = await seat(app, 'story-v1');
  assert.equal(a.roomId, b.roomId);
  const st = { s: 12, x: 40, z: -20, a: 100, f: 0, g: 10, d: 0, c: 0, k: 0 };
  await a.put(st); await b.put(st);
  await a.put({ ...st, k: 1 });
  assert.equal((await until(b, w => w.aids === 1)).aidBy, a.id);
  for (let d = 4; d <= R.goal + 4; d += 4) await a.put({ ...st, k: 1, d });
  assert.ok((await until(b, w => w.surges === 1)).until > 0);
  b.send({ t: 'live.event', roomId: b.roomId, event: { n: 1, k: 2 } });
  assert.equal((await a.next('live.event')).seatId, b.id);
  await a.put({ ...st, f: 99 }); assert.equal((await a.next('error')).code, 'invalid');
  const rest = []; for (let i = 2; i <= R.seats; i++) rest.push(await seat(app, 'story-v1'));
  assert.equal(rest.at(-2).roomId, a.roomId); assert.notEqual(rest.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  assert.equal((await a.guest.post('/boards/story-v1/scores', { runId: randomUUID(), score: 1500, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: bookmark(record(clearScene(blank(), 3), 1500, 2), 4, 6) } })).status, 200);
});

test('a round of the We-System refereed over real sockets', async t => {
  const app = await fixture(t), a = await seat(app, 'wesystem-v1'), b = await seat(app, 'wesystem-v1');
  assert.equal(a.roomId, b.roomId);
  const w = b.view.shared, P = spotOf(w, 0);
  const at = ([x, z], o = {}) => ({ r: w.r, x: Math.round(x * 10), z: Math.round(z * 10), a: 0, f: 0, o: 0, n: 0, v: 0, h: 0, ...o });
  await a.put(at(P, { o: 1 }));
  await until(b, w => w.st[0] === 1);
  await b.put(at(P, { n: 1 }));
  await until(a, w => w.seats.some(p => p.id === b.id && p.w === 1));
  app.advance(2000);
  await b.put(at(P, { n: 1, v: 1 }));
  const done = await until(a, w => w.st[0] === 2);
  assert.equal(done.seats.find(p => p.id === b.id).n, 1); assert.equal(done.bots.length, 1);
  for (let k = 0; k < 9; k++) { app.advance(5000); await a.put(at(P)); await b.put(at(P, { v: 1 })); }
  await until(a, w => w.total > 1 && w.wave > 0);
  await a.leave(); await b.leave();
  assert.equal(app.hub.counts().rooms, 0);
  assert.equal((await a.guest.post('/boards/wesystem-v1/scores', { runId: randomUUID(), score: 2500, stats: {} })).status, 200);
});
