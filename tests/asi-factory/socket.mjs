// The hub refereeing a real Concord over websockets.
// pkg=$(nix build .#realtime --no-link --print-out-paths); REALTIME_ROOT="$pkg/lib/labs-realtime" node --test tests/asi-factory/socket.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { C, MODE, NEWS } from '../../games/asi-factory/js/concord.js';
import { TIME_BOARD } from '../../games/asi-factory/js/record.js';
import { SCENES } from '../../games/asi-factory/js/scenes.js';

const path = '/realtime/v1/games/asi-factory';
async function seat(app) {
  const guest = await app.guest(path), s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, st = { e: 1, t: 4, s: 0, p: 3, l: 0, a: 0, to: 0, n: 0, k: 0 };
  const raw = state => s.send({ t: 'room.state', roomId, seq: ++seq, state });
  const me = {
    ...s, guest, view, id, roomId, raw,
    async put(o = {}) { st = { ...st, ...o }; raw(st); await s.control('ping'); app.advance(100); },
    strike: () => me.put({ l: st.l + 1 }),
    until: async f => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared,
    leave: () => s.control('room.leave', { roomId }),
  };
  await me.put();
  return me;
}
const mem = (w, id) => w.m.find(q => q.id === id) || {};

test('minds share a Concord, trade aid, fight a Harbinger, spill over and leave', async t => {
  const app = await fixture(t);
  const a = await seat(app);
  assert.equal(a.view.shared.m.length, C.fill);
  const b = await seat(app);
  assert.equal(b.roomId, a.roomId);
  await a.put({ a: 1, to: b.id });
  await b.until(w => mem(w, b.id).got === 1);
  await b.put({ n: 1, k: NEWS.awake * 100, e: 3 });
  await a.until(w => mem(w, b.id).e === 3 && w.log.some(e => e[1] === 'news' && e[2] === b.id));

  for (let i = 0; i <= C.firstCalmMs / 1000; i++) app.advance(1000);
  await a.until(w => w.phase === 'siege');
  await a.strike(); await b.strike();
  const w = await a.until(w => mem(w, a.id).dmg > 0 && mem(w, b.id).dmg > 0 && w.log.some(e => e[2] === b.id && /lance|sync/.test(e[1])));
  assert.ok(w.hp < w.max);

  a.raw({ e: 9 });
  assert.equal((await a.next('error')).code, 'invalid');

  const rest = [];
  for (let i = 2; i < C.seats; i++) rest.push(await seat(app));
  assert.ok(rest.every(s => s.roomId === a.roomId));
  assert.equal(rest.at(-1).view.shared.m.filter(q => q.bot >= 0).length, 0);
  const spill = await seat(app);
  assert.notEqual(spill.roomId, a.roomId);

  for (let i = 0; i <= C.siegeMs / 1000; i++) { app.advance(1000); if (i % 10 === 0) for (const s of [a, b, spill, ...rest]) await s.control('ping'); }
  await b.until(w => w.phase === 'calm' && w.round === 1);

  for (const s of [b, ...rest]) await s.leave();
  await a.until(w => w.m.length === C.fill && w.m.filter(q => q.bot >= 0).length === C.fill - 1);
  await a.leave(); await spill.leave();
  assert.equal(app.hub.counts().rooms, 0);
});

test('a whole factory is stored and a dominion time is ranked', async t => {
  const app = await fixture(t), g = await app.guest(path);
  const data = SCENES.late;
  assert.equal((await g.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data } })).status, 200);
  assert.deepEqual((await g.call('/saves/auto')).data, data);
  assert.equal((await g.call('/saves/auto', { method: 'PUT', version: 1, body: { schemaVersion: 1, data: { ...data, map: '!!' } } })).status, 422);
  const post = score => g.post('/boards/dominion-v1/scores', { runId: randomUUID(), score, stats: {} });
  assert.equal((await post(TIME_BOARD - 1100)).status, 200);
  assert.equal((await post(TIME_BOARD - 10)).status, 422);
});
