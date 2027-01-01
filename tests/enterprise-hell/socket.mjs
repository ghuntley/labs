// The packaged hub running the shared office over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { O, OP, EV } from '../../games/enterprise-hell/js/office.js';

async function seat(app, d = 0) {
  const guest = await app.guest('/realtime/v1/games/enterprise-hell');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: 'office-v1' });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId; let seq = 0, n = 0;
  const put = async (o = {}) => { s.send({ t: 'room.state', roomId, seq: ++seq, state: { x: 500, f: 2, a: 0, d, r: 1, l: 0, s: 0, o: [], ...o } }); await s.control('ping'); app.advance(120); };
  return { ...s, guest, roomId, id, put, op: (op, arg = 0, o = {}) => put({ ...o, o: [[++n, op, arg]] }), leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view;

test('coworkers share an office, unblock each other, spill over and clean up', async t => {
  const app = await fixture(t), a = await seat(app, 0), b = await seat(app, 3);
  assert.equal(a.roomId, b.roomId);
  await a.put({ x: 900 }); await b.put({ f: 5 });
  await a.op(OP.ask, 3);
  await until(b, w => w.rows.some(r => r.id === a.id && r.ask === 3));
  await b.op(OP.give, a.id, { f: 5 });
  const v = await until(a, w => w.log.some(e => e[1] === EV.give && e[3] === a.id));
  assert.equal(v.shared.okr, 3);
  await b.op(OP.kudos, a.id); await until(a, w => w.rows.some(r => r.id === a.id && r.k === 1));
  await a.put({ x: 99999 }); assert.equal((await a.next('error')).code, 'invalid');
  const rest = []; for (let i = 2; i <= O.seats; i++) rest.push(await seat(app));
  assert.equal(rest.at(-2).roomId, a.roomId); assert.notEqual(rest.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  assert.equal((await a.guest.post('/boards/career-v1/scores', { runId: randomUUID(), score: 4200, stats: {} })).status, 200);
});
