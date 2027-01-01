// The packaged hub refereeing a pack over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { K, OP, EV, MODE } from '../../games/barking-bestie/js/pack.js';
import { pack } from '../../games/barking-bestie/js/save.js';
import { stage } from '../../games/barking-bestie/js/stage.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/barking-bestie');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId; let seq = 0, n = 0;
  const put = async (o = {}) => { s.send({ t: 'room.state', roomId, seq: ++seq, state: { l: 3, z: 1, r: 10, m: 0, o: [], ...o } }); await s.control('ping'); app.advance(120); };
  return { ...s, guest, roomId, id, put, op: (op, arg = 0) => put({ o: [[++n, op, arg]] }), leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view;

test('a pack shares gifts, howls and a raid, fills up and cleans up', async t => {
  const app = await fixture(t), a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put(); await b.put();
  await a.op(OP.gift, b.id); await until(b, w => w.rows.some(r => r.id === b.id && r.got === 1));
  await b.op(OP.howl); await until(a, w => w.log.some(e => e[1] === EV.howl && e[2] === b.id));
  await a.op(OP.call); const v = await until(b, w => !!w.raid);
  for (let i = 0; i < 12; i++) { await a.op(OP.hit, 160); await b.op(OP.hit, 160); app.advance(1500); }
  const end = await until(a, w => w.last?.n === v.shared.raid.n);
  assert.equal(end.shared.last.won, 1); assert.equal(end.shared.last.by.length, 2);
  await a.put({ z: 999 }); assert.equal((await a.next('error')).code, 'invalid');
  const rest = []; for (let i = 2; i < K.seats; i++) rest.push(await seat(app));
  assert.ok(rest.every(s => s.roomId === a.roomId));
  await until(a, w => w.live.length === K.seats);
  await rest.pop().leave(); await until(a, w => w.live.length === K.seats - 1);
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  assert.equal((await a.guest.post('/boards/climb-v1/scores', { runId: randomUUID(), score: 42, stats: {} })).status, 200);
  const data = pack(stage('end').s);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data } })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 1, body: { schemaVersion: 1, data: { ...data, best: 1 } } })).status, 422);
});
