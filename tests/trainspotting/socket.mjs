// The packaged hub running both live worlds over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, LIVE, NET, CMD, encodeCrew, encodeFives } from '../../games/trainspotting/js/play/wire.js';
import { restore, slotOf } from '../../games/trainspotting/js/play/fives-rules.js';

async function seat(app, mode = MODE) {
  const guest = await app.guest('/realtime/v1/games/trainspotting'), s = await guest.socket();
  const { view } = await s.control('live.join', { mode });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId; let seq = 0;
  return { ...s, guest, view, id, roomId, n: { d: 0, f: 0, k: 0, o: 0 },
    async put(state) { s.send({ t: 'room.state', roomId, seq: ++seq, state }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;
const G = { ch: 2, sc: 1, set: 77, x: 1, y: 0, z: 2, ry: 0, act: 1 };

test('a crew over real sockets', async t => {
  const app = await fixture(t), a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put(encodeCrew(G, a.n)); await b.put(encodeCrew(G, b.n));
  a.n.k++; a.n.d += 2; await a.put(encodeCrew(G, a.n));
  const w = await until(b, w => w.aids === 1); assert.equal(w.aidBy, a.id); assert.equal(w.kitty, 4);
  b.send({ t: 'live.event', roomId: b.roomId, event: { n: 1, k: 0 } });
  assert.equal((await a.next('live.event')).seatId, b.id);
  for (let i = 0; i < 12; i++) { app.advance(5000); await a.put(encodeCrew(G, a.n)); await b.put(encodeCrew(G, b.n)); }
  const sh = (await until(a, w => w.shout.live)).shout;
  b.n.o = sh.n; await b.put(encodeCrew(G, b.n));
  assert.ok((await until(a, w => w.rounds === 1)).shout.won);
  await a.put({ ...encodeCrew(G, a.n), a: 99 }); assert.equal((await a.next('error')).code, 'invalid');
  const rest = []; for (let i = 2; i <= NET.crew; i++) rest.push(await seat(app));
  assert.equal(rest.at(-2).roomId, a.roomId); assert.notEqual(rest.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  assert.equal((await a.guest.post(`/boards/${MODE}/scores`, { runId: randomUUID(), score: 1500, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ch: 3, sc: 1, done: 7, total: 3000, best: 1500, live: 0, started: 1 } } })).status, 200);
});

test('a five-a-side match over real sockets', async t => {
  const app = await fixture(t), a = await seat(app, LIVE), b = await seat(app, LIVE);
  assert.equal(a.roomId, b.roomId);
  const m = restore(b.view.shared), pa = slotOf(m, a.id), pb = slotOf(m, b.id);
  assert.notEqual(pa.team, pb.team);
  await a.put(encodeFives({ x: pa.x + 1, z: pa.z, ry: 0, speed: 3, warp: pa.warp }, 1, { k: CMD.kick, kx: 0, kz: -1, power: 0.8 }));
  app.advance(150); app.advance(150);
  await until(b, w => slotOf(restore(w), a.id).actN > pa.actN);
  await b.leave();
  await until(a, w => !slotOf(restore(w), b.id));
  await a.leave(); assert.equal(app.hub.counts().rooms, 0);
});
