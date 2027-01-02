// The packaged hub running both live modes over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { PH, OP, unpack, correctSlot } from '../../games/anathem/core/arena.js';
import { ARENA } from '../../games/anathem/core/field.js';
import { ARENA_MODE, ROAD_MODE, BOARDS } from '../../games/anathem/core/net.js';
import { blank, withResult } from '../../games/anathem/core/save.js';

async function seat(app, mode) {
  const guest = await app.guest('/realtime/v1/games/anathem');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const me = { ...s, guest, view, id, roomId, g: view.shared.a?.r ?? 0, p: [0, 100, 0, 0],
    async raw(state) { s.send({ t: 'room.state', roomId, seq: ++seq, state }); await s.control('ping'); app.advance(150); },
    put(q = [], o = {}) { n += q.length; return me.raw({ p: me.p, f: 0, g: me.g, n, q, ...o }); },
    leave: () => s.control('room.leave', { roomId }) };
  return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;
const arena = async (s, f) => unpack((await until(s, w => f(unpack(w.a)))).a);

test('the Periklyne referees a shared round', async t => {
  const app = await fixture(t);
  const a = await seat(app, ARENA_MODE), b = await seat(app, ARENA_MODE);
  assert.equal(a.roomId, b.roomId);
  await a.put([], { f: 1 }); await b.put([], { f: 2 });
  for (let i = 0; i < 60; i++) app.advance(100);
  let v = await arena(a, v => v.ph === PH.STUDY);
  const [x, z] = ARENA[v.cards[0].at]; a.p = [Math.round(x * 10), Math.round(z * 10), 0, 0];
  await a.put([[OP.CLAIM, 0]], { f: 1 });
  v = await arena(b, v => v.cards[0].owner === a.id); assert.equal(v.cards[0].f, 1);
  for (let i = 0; i < 102; i++) { app.advance(500); if (i % 20 === 0) { await a.control('ping'); await b.control('ping'); } }
  v = await arena(b, v => v.ph === PH.ASK);
  await b.put([[OP.ANSWER, correctSlot(v)]], { f: 2 });
  v = await arena(a, v => v.players.find(p => p.id === b.id)?.right === 1);
  await a.put([], { f: 9 }); assert.equal((await a.next('error')).code, 'invalid');
  await b.leave(); await arena(a, v => !v.players.some(p => p.id === b.id));
  await a.leave(); assert.equal(app.hub.counts().rooms, 0);

  const r = await a.guest.post(`/boards/${BOARDS.chapter}/scores`, { runId: randomUUID(), score: 1500, stats: {} }); assert.equal(r.status, 200);
  const data = withResult(blank(), 40, { grade: 2, score: 1500, lore: 5, f: 1 });
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data } }); assert.equal(sv.status, 200);
});

test('the road shares claims, tally and signals', async t => {
  const app = await fixture(t);
  const a = await seat(app, ROAD_MODE), b = await seat(app, ROAD_MODE);
  const st = { p: [10, 20, 0, 0], c: 40, f: 2, m: 0, k: 0, s: 1 };
  await a.raw(st); await b.raw(st); await a.raw({ ...st, m: 4, k: 1 });
  const w = await until(b, w => w.o.length === 1); assert.deepEqual(w.o[0], [40, 2, a.id, 2]); assert.equal(w.t[2], 1);
  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, e: 2 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id);
  await a.leave(); await until(b, w => w.o.length === 0); await b.leave();
});
