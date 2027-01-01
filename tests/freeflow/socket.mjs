// The packaged hub refereeing Freeflow over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture, registry } from '../realtime/helpers.mjs';
import { NET, POSE, HIT, CUE, seatRef } from '../../games/freeflow/js/referee.js';
import { records, BOARDS, fold, MAX_SCORE } from '../../games/freeflow/js/records.js';

const path = '/realtime/v1/games/freeflow';
async function join(app, mode) {
  const g = await app.guest(path), s = await g.socket();
  const { view } = await s.control('live.join', { mode });
  let seq = 0, b = 0;
  const c = Object.assign(s, { g, roomId: view.roomId, seat: view.members.find(m => m.playerId === g.playerId).seatId, w: view.shared,
    async put(hits = [], r = c.w.round) {
      s.send({ t: 'room.state', roomId: c.roomId, seq: ++seq, state: { r, b: hits.length ? ++b : b, p: POSE.pack({ mv: -1, hp: 1 }), h: hits.map(h => HIT.pack({ mv: 0, force: 10, ...h })).join('') } });
      await s.control('ping'); app.advance(110);
    },
    async see(f = () => true) { c.w = (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared; return c.w; } });
  return c;
}

test('a live duel pairs two guests and applies hits', async t => {
  const app = await fixture(t);
  const a = await join(app, NET.duelMode); await a.put();
  assert.equal(a.w.phase, 'wait');
  const b = await join(app, NET.duelMode); assert.equal(b.roomId, a.roomId); await b.put();
  const c = await join(app, NET.duelMode); assert.notEqual(c.roomId, a.roomId, 'a third guest gets another arena');
  app.advance(NET.readyMs);
  await a.see(w => w.phase === 'fight');
  await a.put([{ to: seatRef(b.seat), amt: 120 }]);
  const w = await b.see(w => w.seats[b.seat]?.hp < NET.hp);
  assert.equal(w.seats[b.seat].hp, NET.hp - 120); assert.equal(w.log[0][1], b.seat);
  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, r: a.w.round, k: 'c', d: CUE.pack({ k: 0, from: seatRef(a.seat) }) } });
  assert.equal((await b.next('live.event')).seatId, a.seat);
  a.send({ t: 'room.state', roomId: a.roomId, seq: 99, state: { r: 1, b: 9, p: 'nope', h: '' } });
  assert.equal((await a.next('error')).code, 'invalid');
  await b.control('room.leave', { roomId: b.roomId });
  await a.see(w => w.phase === 'wait' && !w.seats[b.seat]);
});

test('co-op shares a wave and hands over leadership', async t => {
  const app = await fixture(t);
  const a = await join(app, NET.coopMode); await a.put();
  const b = await join(app, NET.coopMode); assert.equal(b.w.phase, 'fight'); await b.put();
  assert.equal(b.w.lead, a.seat);
  await b.put([{ to: 0, amt: 1000 }]);
  await a.see(w => w.foes[0] === 0);
  await a.control('room.leave', { roomId: a.roomId });
  const w = await b.see(w => w.lead === b.seat);
  await b.put(w.foes.map((_, to) => ({ to, amt: 1000 })));
  await b.see(w => w.phase === 'break');
  app.advance(NET.breakMs);
  await b.see(w => w.wave === 1 && w.phase === 'fight');
});

test('records and boards agree between browser and hub', async t => {
  const app = await fixture(t), g = await app.guest(path), rules = registry.get('freeflow');
  const data = fold(records.initial, { won: true, kos: 30, combo: 40, board: 'ginyu-v1', ranked: true, score: 42000 });
  assert.ok(records.valid(data) && rules.slots.auto[1](data));
  for (const k of Object.keys(data)) for (const v of [-1, 8, 1e5, 1e7, 1e8, 1e9, 1.5]) assert.equal(rules.slots.auto[1]({ ...data, [k]: v }), records.valid({ ...data, [k]: v }), `${k}=${v}`);
  assert.deepEqual(Object.keys(rules.boards).sort(), Object.keys(BOARDS).sort());
  assert.equal((await g.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data } })).status, 200);
  assert.equal((await g.post('/boards/ginyu-v1/scores', { runId: randomUUID(), score: 42000, stats: {} })).status, 200);
  assert.equal((await g.post('/boards/ginyu-v1/scores', { runId: randomUUID(), score: MAX_SCORE + 1, stats: {} })).status, 422);
});
