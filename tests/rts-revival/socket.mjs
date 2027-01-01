// The packaged hub refereeing real duels over websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { encodeCmd, makeView, applySnap } from '../../games/rts-revival/core/wire.js';

const path = '/realtime/v1/games/rts-revival';
async function guest(app) {
  const g = await app.guest(path), s = await g.socket();
  let seq = 0;
  return Object.assign(s, { g, async put(n, cmds = [], f = 0) { s.send({ t: 'room.state', roomId: s.roomId, seq: ++seq, state: { n, f, s: 1, c: cmds.map(encodeCmd).join(',') } }); await s.control('ping'); app.advance(120); } });
}
const snap = async (s, f) => (await s.next('room.snapshot', m => m.view.match?.g && f(m.view.match, m.view))).view;

test('quick match pairs two commanders, hides fog and settles a surrender', async t => {
  const app = await fixture(t), a = await guest(app), b = await guest(app);
  a.roomId = (await a.control('room.create', { mode: 'quick-v1' })).view.roomId;
  b.roomId = (await b.control('room.create', { mode: 'quick-v1' })).view.roomId;
  assert.equal(a.roomId, b.roomId);
  app.advance(600); app.advance(3100);
  await a.next('room.snapshot', m => m.view.phase === 'running');
  await a.put(0, [], 1); await b.put(0, [], 2); await a.put(0, [], 1);
  const va = await snap(a, () => true), vb = await snap(b, () => true);
  assert.equal(va.match.g.f[va.match.me], 1); assert.equal(vb.match.g.f[vb.match.me], 2);
  assert.ok(va.members.every(m => m.state === null));
  const mine = applySnap(makeView(), va.match.g);
  const units = [...mine.units.values()];
  assert.ok(units.length > 5 && units.every(u => u.side === mine.me));
  const u = units.find(x => x.role === 2);
  await a.put(1, [{ t: 'move', u: [u.slot], x: 48, z: 48 }]);
  for (let i = 0; i < 10; i++) { app.advance(200); await a.put(1); }
  const later = applySnap(makeView(), (await snap(a, m => m.ack === 1 && m.g.k > 15)).match.g);
  const moved = later.units.get(u.id);
  assert.ok(Math.hypot(moved.x - u.x, moved.z - u.z) > 3);
  a.send({ t: 'room.state', roomId: a.roomId, seq: 999, state: { n: 5, f: 0, s: 0, c: 'gold.9999' } });
  assert.equal((await a.next('error')).code, 'invalid');
  await b.put(1, [{ t: 'surrender' }]);
  const end = await snap(a, (m, v) => v.phase === 'finished');
  assert.equal(end.match.g.w, end.match.me); assert.equal(end.match.g.why, 'surrender');
});

test('private duels need the code, survive a reconnect and forfeit on leaving', async t => {
  const app = await fixture(t), a = await guest(app), b = await guest(app), c = await guest(app);
  const { view } = await a.control('room.create', { mode: 'duel-v1' });
  a.roomId = b.roomId = view.roomId;
  assert.equal((await b.control('room.join', { mode: 'duel-v1', code: view.code })).view.members.length, 2);
  assert.equal((await c.control('room.join', { mode: 'duel-v1', code: view.code })).code, 'full');
  await a.control('room.start', { roomId: a.roomId }); app.advance(3100);
  await a.put(0); await b.put(0);
  const me = (await snap(b, () => true)).match.me;
  b.ws.close(); await a.next('room.snapshot', m => m.view.members.some(x => !x.online));
  app.advance(5000); await a.put(0);
  const b2 = await b.g.socket();
  const back = await b2.control('room.resume', { roomId: b.roomId });
  assert.equal(back.view.match.me, me);
  await b2.control('room.leave', { roomId: b.roomId });
  const end = await snap(a, (m, v) => v.phase === 'finished');
  assert.equal(end.match.g.w, 1 - me);
});

test('records and conquest scores are stored', async t => {
  const app = await fixture(t), g = await app.guest(path);
  const data = { best: 9000, wins: 2, games: 3, pvp: 1, ladder: 2, kills: 300 };
  assert.equal((await g.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data } })).status, 200);
  assert.equal((await g.call('/saves/auto', { method: 'PUT', version: 1, body: { schemaVersion: 1, data: { ...data, wins: 9 } } })).status, 422);
  assert.equal((await g.post('/boards/conquest-v1/scores', { runId: randomUUID(), score: 9000, stats: {} })).status, 200);
});
