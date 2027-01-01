// The packaged hub: shared world, linked battle, saves and the raid board.
// Run with REALTIME_ROOT pointing at a built .#realtime.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, OP } from '../../games/chrono-fantasy/js/coop.js';
import { FIGHT } from '../../games/chrono-fantasy/js/data.js';
import { newGame } from '../../games/chrono-fantasy/js/state.js';

async function seat(app, hero) {
  const guest = await app.guest('/realtime/v1/games/chrono-fantasy');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const me = {
    ...s, guest, id,
    async cmd(op = 0, a = 0, b = 0, c = 0, d = 0) {
      s.send({ t: 'room.state', roomId: view.roomId, seq: ++seq, state: { p: [2, 400, 400, 0, 0, hero, 6, 0], k: [0, 0, 0, 1, 3, 4, 0], c: [++n, op, a, b, c, d] } });
      await s.control('ping'); app.advance(150);
    },
    until: async f => (await s.next('room.snapshot', m => f(m.view.shared))).view.shared,
    raw: state => s.send({ t: 'room.state', roomId: view.roomId, seq: ++seq, state }),
    leave: () => s.control('room.leave', { roomId: view.roomId }),
  };
  await me.cmd();
  return me;
}

test('two travellers link and fight on the hub', async t => {
  const app = await fixture(t);
  const a = await seat(app, 0), b = await seat(app, 1);
  await b.cmd(OP.ask, a.id);
  await a.until(w => w.asks.length === 1);
  await a.cmd(OP.accept, b.id, 1);
  await b.until(w => w.seats[b.id].g);
  await a.cmd(OP.fight, FIGHT.v2.i);
  const w = await b.until(w => w.fights.length === 1);
  const f = w.fights[0];
  assert.deepEqual(f.seats, [a.id, b.id]);
  await a.cmd(OP.cmd, 5, 1, 0, f.id); await b.cmd(OP.cmd, (1 << 4) | 5, 1, 0, f.id);
  for (let i = 0; i < 400; i++) { app.advance(100); if (i % 50 === 0) { await a.control('ping'); await b.control('ping'); } }
  await b.until(w => w.fights[0]?.b.o === 1);
  app.advance(2000); b.raw({ p: [99], k: [], c: [] });
  assert.equal((await b.next('error')).code, 'invalid');
  await a.leave();
  await b.until(w => !w.seats[a.id] && !w.seats[b.id].g);
});

test('saves and raid scores are validated', async t => {
  const app = await fixture(t);
  const g = await app.guest('/realtime/v1/games/chrono-fantasy');
  const put = data => g.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data } });
  assert.notEqual((await put({ ...newGame(), gold: -5 })).status, 200);
  assert.equal((await put(newGame())).status, 200);
  assert.equal((await g.post('/boards/raid-v1/scores', { runId: randomUUID(), score: 4200, stats: {} })).status, 200);
  assert.notEqual((await g.post('/boards/raid-v1/scores', { runId: randomUUID(), score: 10 ** 7, stats: {} })).status, 200);
});
