// The hub running all three live worlds over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, MODES, NET, encode, encodeMatch, encodeJeesh, packBot, packGroup } from '../../games/enders-game/js/net.js';
import { Game } from '../../games/enders-game/js/sim.js';
import { loadScene, blank, record } from '../../games/enders-game/js/campaign.js';

const game = new Game(await loadScene(1));
const soldier = { me: { x: 1, y: 2, z: 3, hp: 0 }, yaw: 0, pitch: 0 };
async function seat(app, mode = MODE) {
  const guest = await app.guest('/realtime/v1/games/enders-game'), s = await guest.socket();
  const { view } = await s.control('live.join', { mode });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId, n = { d: 0, c: 0, k: 0, o: 0, m: 1, i: 0, j: 0, n: 0 };
  const state = () => (mode === MODE ? encode(game, 1, n) : mode === MODES.skirmish ? encodeMatch(soldier, n) : encodeJeesh(n));
  let seq = 0;
  return { ...s, guest, view, id, roomId, n,
    async put(o = {}) { s.send({ t: 'room.state', roomId, seq: ++seq, state: { ...state(), ...o } }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;
const post = (s, mode) => s.guest.post(`/boards/${mode}/scores`, { runId: randomUUID(), score: 1500, stats: {} });

test('a shared school over real sockets', async t => {
  const app = await fixture(t), a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put(); await b.put();
  a.n.k++; a.n.d += 3; await a.put();
  const w = await until(b, w => w.gifts === 1); assert.equal(w.giftBy, a.id); assert.equal(w.light, 5);
  b.send({ t: 'live.event', roomId: b.roomId, event: { n: 1, k: 1 } });
  const ev = await a.next('live.event'); assert.equal(ev.seatId, b.id);
  for (let i = 0; i < 10; i++) { app.advance(5000); await a.put(); await b.put(); }
  const o = (await until(a, w => w.drill.live)).drill;
  b.n.o = o.n; await b.put();
  assert.equal((await until(a, w => w.held === 1)).drill.held, true);
  await a.put({ a: 99 }); assert.equal((await a.next('error')).code, 'invalid');
  const rest = []; for (let i = 2; i < NET.seats; i++) rest.push(await seat(app));
  assert.ok(rest.every(s => s.roomId === a.roomId));
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  assert.equal((await post(a, MODE)).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: record(blank(), 3, 1500) } })).status, 200);
});

test('a skirmish over real sockets', async t => {
  const app = await fixture(t), a = await seat(app, MODES.skirmish), b = await seat(app, MODES.skirmish);
  assert.equal(a.roomId, b.roomId);
  assert.deepEqual(b.view.shared.seats.map(p => p.side), [0, 1]); assert.equal(b.view.shared.host, a.id);
  a.n.o = Array.from({ length: 6 }, (_, i) => packBot(19, 19, 29, 6, 10 + i));
  await a.put(); await b.put();
  b.n.d++; b.n.b = a.id; await b.put();
  const w = await until(a, w => w.score[0] === 1); assert.equal(w.seats[0].kills, 1);
  for (let i = 0; i < 12; i++) { a.n.i += 2; await a.put(); }
  assert.ok((await until(b, w => w.over > 0)).score[0] === NET.toWin);
  for (let i = 0; i < 3; i++) { app.advance(4000); await a.put(); await b.put(); }
  assert.deepEqual((await until(b, w => w.round === 2)).score, [0, 0]);
  await a.leave(); await until(b, w => w.host === b.id);
  await b.put({ o: [1, 2, 3, 4, 5, 6, 7, 8, 9] }); assert.equal((await b.next('error')).code, 'invalid');
  await b.leave();
  assert.equal((await post(a, MODES.skirmish)).status, 200);
});

test('a shared fleet over real sockets', async t => {
  const app = await fixture(t), all = [];
  for (let i = 0; i < 4; i++) all.push(await seat(app, MODES.jeesh));
  const [a, b] = all;
  assert.deepEqual(all[3].view.shared.seats.map(p => p.q), [0, 1, 2, 3]);
  a.n.o = Array.from({ length: 10 }, (_, i) => packGroup(60, 60, 60, 15, 50 + i));
  await a.put(); await b.put();
  b.n.w = 1; await b.put(); // only the host reports waves
  a.n.w = 1; await a.put(); await until(b, w => w.wave === 1);
  app.advance(5000); a.n.w = 2; await a.put(); await until(b, w => w.wave === 2);
  a.n.e = 2; await a.put();
  const w = await until(b, w => w.over > 0); assert.equal(w.won, false); assert.equal(w.best, 1);
  await a.leave(); await until(b, w => w.host === b.id);
  for (const s of all.slice(1)) await s.leave();
  assert.equal((await post(b, MODES.jeesh)).status, 200);
});
