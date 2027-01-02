// The hub running both live worlds over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, RUN, NET, encode, encodeRun, door, quota } from '../../games/children-of-men/js/net.js';
import { blank, record } from '../../games/children-of-men/js/campaign.js';

async function seat(app, mode = MODE) {
  const guest = await app.guest('/realtime/v1/games/children-of-men'), s = await guest.socket();
  const { view } = await s.control('live.join', { mode });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId, n = { d: 0, c: 0, k: 0, o: 0, l: 0, u: 0, v: 0 };
  const g = { scene: 4, step: 1, mask: 0, round: view.shared.n || 0, b: { x: 0, y: 0, z: -90, ry: 0 }, act: 0 };
  let seq = 0;
  return { ...s, guest, view, id, roomId, n, g,
    async put(o = {}) { s.send({ t: 'room.state', roomId, seq: ++seq, state: { ...(mode === RUN ? encodeRun : encode)(g, n), ...o } }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('a shared company over real sockets', async t => {
  const app = await fixture(t), a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put(); await b.put();
  a.n.k++; a.n.d += 3; await a.put();
  const w = await until(b, w => w.aids === 1); assert.equal(w.aidBy, a.id); assert.equal(w.resolve, 5);
  b.send({ t: 'live.event', roomId: b.roomId, event: { n: 1, k: 0, x: 0, z: 0 } });
  const ev = await a.next('live.event'); assert.equal(ev.seatId, b.id);
  for (let i = 0; i < 10; i++) { app.advance(5000); await a.put(); await b.put(); }
  const o = (await until(a, w => w.sweep.live)).sweep;
  b.n.o = o.n; await b.put();
  assert.equal((await until(a, w => w.held === 1)).sweep.held, true);
  await a.put({ a: 99 }); assert.equal((await a.next('error')).code, 'invalid');
  const rest = []; for (let i = 2; i <= NET.seats; i++) rest.push(await seat(app));
  assert.equal(rest.at(-2).roomId, a.roomId); assert.notEqual(rest.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  assert.equal((await a.guest.post(`/boards/${MODE}/scores`, { runId: randomUUID(), score: 1500, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: record(blank(), 3, 1500) } })).status, 200);
});

test('a leaflet round over real sockets', async t => {
  const app = await fixture(t), a = await seat(app, RUN), b = await seat(app, RUN);
  assert.equal(a.roomId, b.roomId); assert.ok(a.view.shared.live);
  await a.put(); await b.put();
  for (let i = 0; i < quota(2); i++) { const p = i % 2 ? b : a; Object.assign(p.g.b, door(i)); p.g.mask |= 1 << i; await p.put(); }
  const w = await until(a, w => !w.live);
  assert.ok(w.won); assert.equal(w.got, quota(2)); assert.equal(w.seats.find(s => s.seatId === a.id).got, quota(2) / 2);
  for (let i = 0; i < 3; i++) { app.advance(4000); await a.put(); await b.put(); }
  assert.equal((await until(b, w => w.live && w.n === 2)).got, 0);
  await a.leave(); await b.leave();
  assert.equal(app.hub.counts().rooms, 0);
});
