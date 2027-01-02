// The hub running a shared trail and a pursuit over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, BOARD, RUN_BOARD, N, PH } from '../../games/diaspora/js/net.js';
import { Game } from '../../games/diaspora/js/sim.js';
import { loadScene, blank, record } from '../../games/diaspora/js/campaign.js';

globalThis.addEventListener ??= () => {};
const { encode } = await import('../../games/diaspora/js/live.js');
const game = new Game(await loadScene(1));
async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/diaspora'), s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId, n = { d: 0, c: 0, k: 0, l: 0, m: 0, o: 0 };
  let seq = 0, scene = 1;
  return { ...s, guest, view, id, roomId, n, go(i) { scene = i; },
    async put(o = {}) { s.send({ t: 'room.state', roomId, seq: ++seq, state: { ...encode(game, scene, n), ...o } }); await s.control('ping'); app.advance(400); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('a shared trail and pursuit over real sockets', async t => {
  const app = await fixture(t), a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put(); await b.put();
  a.n.k++; a.n.d += 3; await a.put();
  const w = await until(b, w => w.gifts === 1); assert.equal(w.giftBy, a.id); assert.equal(w.light, 5);
  b.send({ t: 'live.event', roomId: b.roomId, event: { n: 1, k: 1 } });
  const ev = await a.next('live.event'); assert.equal(ev.seatId, b.id);

  a.go(N.run); b.go(N.run); await a.put(); await b.put();
  let r = (await until(a, w => w.run && w.seats.filter(s => s.run).length === 2)).run;
  assert.ok(r.need >= N.need + N.needPer);
  a.n.l = b.n.l = r.id;
  for (let i = 0; i < r.need; i++) {
    const p = i % 2 ? b : a; p.n.m = r.marks[0][0]; await p.put();
    r = (await until(a, w => w.run?.got === i + 1)).run;
  }
  assert.equal(r.ph, PH.gate);
  a.n.o = b.n.o = r.id; await a.put(); await b.put();
  r = (await until(b, w => w.run?.ph === PH.rest)).run; assert.equal(r.held, 1);

  await a.put({ a: 99 }); assert.equal((await a.next('error')).code, 'invalid');
  const rest = []; for (let i = 2; i <= N.seats; i++) rest.push(await seat(app));
  assert.equal(rest.at(-2).roomId, a.roomId); assert.notEqual(rest.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  assert.equal((await a.guest.post(`/boards/${BOARD}/scores`, { runId: randomUUID(), score: 1500, stats: {} })).status, 200);
  assert.equal((await a.guest.post(`/boards/${RUN_BOARD}/scores`, { runId: randomUUID(), score: 9000, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: record(blank(), 3, 1500) } })).status, 200);
});
