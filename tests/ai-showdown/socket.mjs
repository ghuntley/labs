// The packaged hub running a co-op arena over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { LIVE } from '../../games/ai-showdown/js/arena.js';
import { OP } from '../../games/ai-showdown/js/sim.js';
import { BASES, GPU } from '../../games/ai-showdown/js/rules.js';
import { blank } from '../../games/ai-showdown/js/records.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/ai-showdown');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: LIVE.mode });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const raw = state => s.send({ t: 'room.state', roomId, seq: ++seq, state });
  return {
    ...s, guest, view, id, roomId, raw,
    async put(x, y, q = []) {
      n += q.length;
      const st = { k: view.shared.n, x, y, f: 0, l: 1, n, q };
      raw(st); await s.control('ping'); app.advance(120);
      return st;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared))).view.shared;
const row = (w, id) => w.pl.find(r => r[0] === id);

test('crew forms, shares claims and score, spills over and dissolves', async t => {
  const app = await fixture(t);
  const a = await seat(app);
  assert.equal(a.view.shared.pl.length, 2, 'a bot keeps a lone founder company');
  const b = await seat(app);
  assert.equal(b.roomId, a.roomId);
  assert.deepEqual(b.view.shared.pl.map(r => r[0]), [a.id, b.id]);

  for (let i = 0; i < 40; i++) app.advance(100);
  const w = await until(a, w => w.t > 0);
  const [id, , x, y] = w.it.find(it => it[1] === GPU);
  const sent = await a.put(x, y, [[OP.GRAB, id]]);
  await until(b, w => row(w, a.id)[4] === 1 && !w.it.some(it => it[0] === id));
  a.raw(sent); await a.control('ping');
  await b.put(x, y, [[OP.GRAB, id]]);
  await a.put(BASES[0].x, BASES[0].y, [[OP.BANK, 0]]);
  const after = await until(b, w => w.s[0] > 0);
  assert.equal(after.s[0], 10);
  assert.equal(row(after, b.id)[4], 0);

  await a.put(5000, 0);
  assert.equal((await a.next('error')).code, 'invalid');

  const c = await seat(app), d = await seat(app), e = await seat(app);
  assert.equal(d.roomId, a.roomId);
  assert.notEqual(e.roomId, a.roomId);

  // The round plays out and the next venue opens.
  for (let i = 0; i < 1100; i++) {
    app.advance(100);
    if (i % 100 === 0) for (const s of [a, b, c, d, e]) { await s.control('ping'); s.queue.length = 0; }
  }
  app.advance(150);
  await until(b, w => w.n >= 1);

  for (const s of [b, c, d]) await s.leave();
  await until(a, w => w.pl.length === 2 && w.pl[1][0] < 0);
  await a.leave(); await e.leave();
  assert.equal(app.hub.counts().rooms, 0);

  assert.equal((await a.guest.post('/boards/cup-v1/scores', { runId: randomUUID(), score: 42000, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...blank(), best: 42000, cleared: 5 } } })).status, 200);
});
