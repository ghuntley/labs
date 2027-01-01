// Runs against the packaged service: REALTIME_ROOT=... node --test tests/rocket-factory/socket.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { Sim } from '../../games/rocket-factory/js/sim.js';
import { suggest } from '../../games/rocket-factory/js/planner.js';
import { encodeOp, toSave, TIME_BOARD } from '../../games/rocket-factory/js/save.js';

const path = '/realtime/v1/games/rocket-factory';
async function join(app) {
  const guest = await app.guest(path), s = await guest.socket();
  const { view } = await s.control('live.join', { mode: 'yard-v1' });
  let seq = 0, n = 0;
  return {
    ...s, guest, view,
    async order(...ops) {
      n += ops.length;
      s.send({ t: 'room.state', roomId: view.roomId, seq: ++seq, state: { x: 80, z: 80, k: 1, e: 0, n, q: ops.map(encodeOp) } });
      await s.control('ping');
      app.advance(200);
    },
    until: async (fn) => (await s.next('room.snapshot', (m) => fn(m.view))).view,
  };
}

test('crew shares a yard, spills over at four, and the hub runs production', async (t) => {
  const app = await fixture(t);
  const a = await join(app), b = await join(app);
  assert.equal(a.view.roomId, b.view.roomId);
  const plan = suggest(new Sim(a.view.shared.site)).plan;
  await a.order(plan[0], plan[1]);
  await b.order(...plan.slice(2));
  const v = await a.until((v) => v.shared.crew.every((c) => c[2] === 2));
  assert.ok(v.shared.map.length > 10);
  for (let i = 0; i < 40; i++) { app.advance(1000); if (i % 10 === 0) { await a.control('ping'); await b.control('ping'); } }
  await b.until((v) => v.shared.p === 1);
  const c = await join(app), d = await join(app), e = await join(app);
  assert.equal(c.view.roomId, a.view.roomId); assert.equal(d.view.roomId, a.view.roomId);
  assert.equal(c.view.shared.p, 1);
  assert.notEqual(e.view.roomId, a.view.roomId);
  a.send({ t: 'room.state', roomId: a.view.roomId, seq: 99, state: { x: 0, z: 0, k: 0, e: 0, n: 3, q: ['hack!'] } });
  assert.equal((await a.next('error')).code, 'invalid');
});

test('checkpoint and launch time are stored', async (t) => {
  const app = await fixture(t), g = await app.guest(path);
  const sim = new Sim(0);
  for (const o of suggest(sim).plan) sim.apply(o);
  sim.run(100);
  const data = toSave(sim);
  assert.equal((await g.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data } })).status, 200);
  assert.deepEqual((await g.call('/saves/auto')).data, data);
  assert.equal((await g.call('/saves/auto', { method: 'PUT', version: 1, body: { schemaVersion: 1, data: { ...data, extra: 1 } } })).status, 422);
  assert.equal((await g.post('/boards/launch-v1/scores', { runId: randomUUID(), score: TIME_BOARD - 800, stats: {} })).status, 200);
});
