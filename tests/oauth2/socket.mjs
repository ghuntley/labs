// The packaged hub refereeing a plaza over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { R, OP, EV, seatOf } from '../../games/oauth2/js/rules.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/oauth2');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: 'plaza-v1' });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const raw = state => s.send({ t: 'room.state', roomId, seq: ++seq, state });
  return {
    ...s, guest, view, id, roomId, raw,
    async put(q = [], o = {}) {
      n += q.length;
      const state = { m: [400, 400, 1, 0, 0, 0, 0, 0, 0], s: 0, r: 1, n, q, f: [], ...o };
      raw(state); await s.control('ping'); app.advance(150);
      return state;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('plaza seats valets, settles the VIP, relays assists, runs raids and cleans up', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  assert.deepEqual(b.view.shared.p.map(p => p.c), [0, 1]);
  await a.put([[OP.START, 0, 0]]); await b.put([[OP.START, 0, 0]]);
  const wait = async ms => { for (let i = 0; i < ms; i += 5000) { app.advance(Math.min(5000, ms - i)); await a.control('ping'); await b.control('ping'); } };
  await wait(R.vipFirstMs + 200);
  const { vip } = await until(a, w => w.vip);
  await b.put([[OP.CLAIM, vip.id, 0]]); await a.put([[OP.CLAIM, vip.id, 0]]);
  await until(a, w => w.vip?.by === b.id);
  const sent = await b.put([[OP.DONE, vip.id, 0]], { s: 1200 });
  await b.put([], { n: sent.n, q: sent.q, s: 1200 });
  const w1 = await until(a, w => w.meter === 2);
  assert.equal(seatOf(w1, b.id).j, 1); assert.equal(seatOf(w1, b.id).s, 1200);

  await a.put([[OP.HELP, b.id, 77]]);
  await until(b, w => w.log.some(e => e[1] === EV.HELP && e[2] === a.id && e[3] === b.id && e[4] === 77));
  await a.put([], { m: [99999, 0, 0, 0, 0, 0, 0, 0, 0] });
  assert.equal((await a.next('error')).code, 'invalid');

  await wait(R.raidFirstMs - R.vipFirstMs);
  const { raid } = await until(a, w => w.raid);
  await wait(8000);
  for (let i = 0; i < raid.l.length; i++) await (i % 2 ? a : b).put([[OP.BONK, raid.id, i]]);
  await until(b, w => !w.raid && w.log.some(e => e[1] === EV.REPELLED));

  const c = await seat(app), d = await seat(app), e = await seat(app);
  assert.equal(d.roomId, a.roomId); assert.notEqual(e.roomId, a.roomId);
  for (const s of [a, b, c, d, e]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  assert.equal((await a.guest.post('/boards/rush-v1/scores', { runId: randomUUID(), score: 9000, stats: {} })).status, 200);
  const data = { stars: 3, best: 2000, rush: 9000, runs: 2, errands: 9, foiled: 1, exact: 8 };
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data } })).status, 200);
});
