// The real hub relaying rival duels and ranking kills.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, BOARD, encode, toScore, merge, records } from '../../games/golem-duel/js/wire.js';

const n = (o = {}) => ({ state: 'playing', health: 1500, phase: 1, pips: 4, ms: 0, ...o });
async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/golem-duel');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find((m) => m.playerId === guest.playerId).seatId;
  let seq = 0;
  return { ...s, guest, roomId, id,
    async put(state) { s.send({ t: 'room.state', roomId, seq: ++seq, state }); await s.control('ping'); app.advance(150); },
    sees: (other, f) => s.next('room.snapshot', (m) => m.view.members.some((x) => x.seatId === other.id && x.state && f(x.state))),
    leave: () => s.control('room.leave', { roomId }) };
}

test('rivals share a ring and see each other progress', async (t) => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put(encode(n({ health: 1200, ms: 9000 }), 1));
  await b.sees(a, (s) => s.h === 1200);
  await a.put(encode(n({ health: 1400, ms: 9500 }), 1));
  assert.equal((await a.next('error')).code, 'invalid');
  await a.put(encode(n({ state: 'won', phase: 2, health: 0, ms: 61000 }), 1));
  await b.sees(a, (s) => s.s === 1 && s.t === 61000);
  for (const s of [a, b]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
});

test('the fastest kill leads the board and records save', async (t) => {
  const app = await fixture(t);
  const [a, b] = [await app.guest('/realtime/v1/games/golem-duel'), await app.guest('/realtime/v1/games/golem-duel')];
  const post = (g, score) => g.post(`/boards/${BOARD}/scores`, { runId: randomUUID(), score, stats: {} });
  assert.equal((await post(a, toScore(80000))).status, 200);
  assert.equal((await post(b, toScore(55000))).status, 200);
  assert.notEqual((await post(a, toScore(3000))).status, 200);
  const view = await a.call(`/boards/${BOARD}`);
  assert.equal(view.rows[0].playerId, b.playerId);
  const data = merge(records.initial, { won: true, ms: 80000, hits: 0, health: 0 });
  assert.equal((await a.call('/saves/auto', { method: 'PUT', body: { schemaVersion: 1, data }, version: 0 })).status, 200);
});
