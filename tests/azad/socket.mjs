// The hub refereeing a real table over websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { encode, unpack, QUICK, ROOM, HALL } from '../../games/azad/core/wire.js';
import { blank } from '../../games/azad/core/record.js';
import * as E from '../../games/azad/core/engine.js';

const path = '/realtime/v1/games/azad';
async function guest(app) {
  const g = await app.guest(path), s = await g.socket(); let seq = 0;
  return Object.assign(s, { g, async put(state) { s.send({ t: 'room.state', roomId: s.roomId, seq: ++seq, state }); await s.control('ping'); app.advance(120); } });
}
const snap = async (s, f) => (await s.next('room.snapshot', m => m.view.match?.g && f(m.view.match, m.view))).view;

test('quick match pairs two players and referees their orders', async t => {
  const app = await fixture(t), a = await guest(app), b = await guest(app);
  a.roomId = (await a.control('room.create', { mode: QUICK })).view.roomId; b.roomId = (await b.control('room.create', { mode: QUICK })).view.roomId;
  assert.equal(a.roomId, b.roomId);
  app.advance(900); app.advance(3100); await a.next('room.snapshot', m => m.view.phase === 'running');
  await a.put({ n: 0, pr: 1, b: 1 }); await b.put({ n: 0, pr: 4, b: 1 });
  const va = await snap(a, () => true), vb = await snap(b, () => true);
  assert.ok(va.members.every(m => m.state === null));
  const ga = unpack(va.match.g); assert.equal(ga.board, 1); assert.equal(ga.pl[vb.match.me].pr, 4); assert.equal(ga.pl[vb.match.me].hand.length, 0);
  const [first, second] = ga.cur === va.match.me ? [a, b] : [b, a];
  await first.put({ n: 1, a: encode({ t: 'end' }), x: 100, z: 200, r: 50 });
  const after = await snap(second, m => unpack(m.g).cur === m.me); assert.deepEqual(after.match.pos[ga.cur], [100, 200, 50]);
  a.send({ t: 'room.state', roomId: a.roomId, seq: 999, state: { n: 5, a: 'win' } }); assert.equal((await a.next('error')).code, 'invalid');
  await second.put({ n: 2, a: encode({ t: 'quit' }) });
  const end = await snap(first, (m, v) => v.phase === 'finished'); assert.equal(E.placings(unpack(end.match.g))[0], end.match.me);
});

test('a private table survives a reconnect and forfeits on leaving', async t => {
  const app = await fixture(t), a = await guest(app), b = await guest(app);
  const { view } = await a.control('room.create', { mode: ROOM }); a.roomId = b.roomId = view.roomId;
  await b.control('room.join', { mode: ROOM, code: view.code }); await a.control('room.start', { roomId: a.roomId }); app.advance(3100);
  await a.put({ n: 0, pr: 0 }); await b.put({ n: 0, pr: 2 });
  const me = (await snap(b, () => true)).match.me;
  b.ws.close(); await a.next('room.snapshot', m => m.view.members.some(x => !x.online));
  app.advance(5000); await a.put({ n: 0 });
  const b2 = await b.g.socket(); assert.equal((await b2.control('room.resume', { roomId: b.roomId })).view.match.me, me);
  await b2.control('room.leave', { roomId: b.roomId });
  const end = await snap(a, (m, v) => v.phase === 'finished'); assert.equal(end.match.g.why, 'left');
});

test('the open hall shares presence and gestures; records and scores are stored', async t => {
  const app = await fixture(t), a = await guest(app), b = await guest(app);
  a.roomId = (await a.control('live.join', { mode: HALL })).view.roomId; b.roomId = (await b.control('live.join', { mode: HALL })).view.roomId;
  assert.equal(a.roomId, b.roomId);
  await a.put({ x: 10, z: 20, r: 0, v: 2, m: 0, p: 900, g: 1, e: 0 });
  await b.next('room.snapshot', m => m.view.members.some(x => x.state?.p === 900));
  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, k: 2 } }); assert.equal((await b.next('live.event')).event.k, 2);
  const data = { ...blank(), done: 3, wins: 2, games: 4 };
  assert.equal((await a.g.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data } })).status, 200);
  assert.equal((await a.g.call('/saves/auto', { method: 'PUT', version: 1, body: { schemaVersion: 1, data: { ...data, at: 99 } } })).status, 422);
  assert.equal((await a.g.post('/boards/azad-v1/scores', { runId: randomUUID(), score: 5000, stats: {} })).status, 200);
});
