// The packaged hub refereeing a shared egg over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { R, OP, EV } from '../../games/you-are-the-pet/js/referee.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/you-are-the-pet');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: 'roomies-v1' });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const put = async (o = {}) => { s.send({ t: 'room.state', roomId, seq: ++seq, state: { r: view.shared.round, x: 500, y: 0, f: 0, s: 0, k: 0, c: 0, o: [], ...o } }); await s.control('ping'); app.advance(120); };
  return { ...s, guest, view, id, roomId, put, op: (op, arg = 0, o = {}) => put({ ...o, o: [[++n, op, arg]] }), leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('roommates share a human, contest snacks, spill over and clean up', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put({ s: 100 }); await b.put();
  await a.op(OP.hack, 0, { s: 100 });
  const w = await until(b, w => w.log.some(e => e[1] === EV.fire));
  const d = w.drops[0];
  for (let i = 0; i < 16; i++) app.advance(100);
  await b.op(OP.claim, d[0], { x: d[3] }); await a.op(OP.claim, d[0], { x: d[3], s: 100 });
  const got = await until(a, w => w.drops.some(q => q[0] === d[0] && q[5]));
  assert.equal(got.drops.find(q => q[0] === d[0])[5], b.id);

  await a.op(OP.shove, b.id, { x: d[3], s: 100 });
  await until(b, w => w.log.some(e => e[1] === EV.shove && e[2] === b.id && e[4] === a.id));

  await a.put({ x: 5000 });
  assert.equal((await a.next('error')).code, 'invalid');

  const rest = []; for (let i = 2; i < R.seats + 1; i++) rest.push(await seat(app));
  assert.equal(rest.at(-2).roomId, a.roomId); assert.notEqual(rest.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  assert.equal((await a.guest.post('/boards/life-v1/scores', { runId: randomUUID(), score: 4200, stats: {} })).status, 200);
});
