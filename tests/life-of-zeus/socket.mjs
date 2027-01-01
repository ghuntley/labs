// The packaged hub refereeing a shared defence over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { R, OP, EV, FLAG } from '../../games/life-of-zeus/js/referee.js';
import { blank } from '../../games/life-of-zeus/js/records.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/life-of-zeus');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: 'pantheon-v1' });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0; const me = { ...s, guest, view, id, roomId, r: view.shared.round };
  me.put = async (o = {}) => { s.send({ t: 'room.state', roomId, seq: ++seq, state: { r: me.r, x: 800, y: 0, f: 0, g: id % 6, h: 6, o: [], ...o } }); await s.control('ping'); app.advance(120); };
  me.op = (op, a, b = 0, o = {}) => me.put({ ...o, o: [[++n, op, a, b]] });
  me.leave = () => s.control('room.leave', { roomId });
  return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;
const pass = (app, ms) => { for (let t = 0; t < ms; t += 100) app.advance(100); };

test('two gods share a battle, combine blows, revive, spill over and clean up', async t => {
  const app = await fixture(t);
  const a = await seat(app); pass(app, 3000);
  const b = await seat(app); assert.equal(a.roomId, b.roomId);
  a.r = b.r = b.view.shared.round; assert.ok(b.view.shared.on);
  await a.put(); await b.put(); pass(app, 5000);
  const w = await until(a, w => w.foes.length > 0), f = w.foes[0];
  await a.op(OP.hit, f[0], 10); await b.op(OP.hit, f[0], 10);
  await until(a, w => w.log.some(e => e[1] === EV.concord));
  await b.op(OP.hit, f[0], 400);
  const after = await until(a, w => w.log.some(e => e[1] === EV.kill && e[2] === f[0]));
  assert.ok(after.rows.every(r => r.s > 0));

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, x: 800, y: 90, a: 0, k: 0 } });
  assert.equal((await b.next('live.event')).seatId, a.id);

  await b.put({ f: FLAG.down, h: 0 }); await a.op(OP.revive, b.id);
  await until(b, w => w.rows.find(r => r.id === b.id)?.rv === 1);

  await a.put({ x: 9999 }); assert.equal((await a.next('error')).code, 'invalid');

  const rest = []; for (let i = 2; i <= R.seats; i++) rest.push(await seat(app));
  assert.equal(rest.at(-2).roomId, a.roomId); assert.notEqual(rest.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  assert.equal((await a.guest.post('/boards/life-v1/scores', { runId: randomUUID(), score: 61000, stats: {} })).status, 200);
  assert.notEqual((await a.guest.post('/boards/pantheon-v1/scores', { runId: randomUUID(), score: R.maxScore + 1, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...blank(), reached: 2 } } })).status, 200);
});
