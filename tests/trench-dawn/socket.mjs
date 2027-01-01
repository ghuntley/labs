// The packaged hub linking neighbouring posts over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { F, K } from '../../games/trench-dawn/js/front.js';
import { blank } from '../../games/trench-dawn/js/records.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/trench-dawn');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: 'line-v1' });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const put = async (o = {}) => { s.send({ t: 'room.state', roomId, seq: ++seq, state: { g: 1, c: 30, m: 50, s: 0, n, q: [], ...o } }); await s.control('ping'); app.advance(150); };
  return { ...s, guest, view, id, roomId, put, sig: (k, to = 0, a = 0) => put({ n: ++n, q: [[K[k], to, a]] }), leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('posts share a stretch of line, pass help, weather gas and a raid, spill over and dissolve', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put(); await b.put({ s: 1, m: 30 });
  await until(a, w => w.posts.some(p => p.id === b.id && p.s === 1 && p.m === 30));

  await a.sig('giveRounds', b.id);
  await until(b, w => w.log.some(e => e.f === a.id && e.t === b.id && e.k === K.giveRounds));

  for (let ms = 0; ms < F.raidFirstMs + 10000; ms += 10000) { app.advance(10000); await a.control('ping'); await b.control('ping'); }
  const w = await until(b, w => w.gas && w.raid);
  await a.sig('gaswarn');
  await until(b, w => w.gas?.warned === a.id);
  await a.sig('held', 0, w.raid.id); await b.sig('held', 0, w.raid.id);
  await until(a, w => w.raid?.st === 1);

  await a.put({ m: 500 });
  assert.equal((await a.next('error')).code, 'invalid');

  const rest = []; for (let i = 2; i < F.seats + 1; i++) rest.push(await seat(app));
  assert.equal(rest.at(-2).roomId, a.roomId); assert.notEqual(rest.at(-1).roomId, a.roomId);
  assert.equal(new Set(rest.at(-2).view.shared.posts.map(p => p.slot)).size, F.seats);
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  assert.equal((await a.guest.post('/boards/watch-v1/scores', { runId: randomUUID(), score: 6400, stats: {} })).status, 200);
  assert.notEqual((await a.guest.post('/boards/watch-v1/scores', { runId: randomUUID(), score: 99999, stats: {} })).status, 200);
  const saved = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...blank(), best: 6400, watches: 2, dawns: 1, saved: 1, longest: 240, fates: 129 } } });
  assert.equal(saved.status, 200);
});
