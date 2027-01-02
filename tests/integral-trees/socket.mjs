// The packaged hub running a shared skirmish over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, OP, Mirror, packPose } from '../../games/integral-trees/core/net.js';
import { T } from '../../games/integral-trees/core/tuning.js';
import { blank, finishChapter, LIMITS, BOARDS } from '../../games/integral-trees/core/save.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/integral-trees');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const me = {
    ...s, guest, view, id, roomId, m: null,
    join(w) { me.m = new Mirror(w.m, id, () => {}); return me.m; },
    async put(q = [], o = {}) {
      n = o.n ?? n + q.length; const b = me.m?.sim.me;
      const st = { p: b ? packPose(b) : [0, 0, 0, 0, 0, 0, 0, 0, 0, 100], f: 0, c: [1, 1], g: me.m?.serial || 0, l: b ? b.life : 0, n, q, ...o };
      s.send({ t: 'room.state', roomId, seq: ++seq, state: st }); await s.control('ping'); for (let i = 0; i < 6; i++) app.advance(50);
      return st;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
  return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;
const run = async (app, ms) => { for (let t = 0; t < ms; t += 50) { app.advance(50); if (t % 500 === 0) await new Promise(r => setTimeout(r, 5)); } };
const row = (w, seat) => w.m?.b.find(r => r[1] === seat);

test('a skirmish wakes for two riders, shares hits and orders, fills, and sleeps again', async t => {
  const app = await fixture(t);
  const a = await seat(app);
  assert.equal(a.view.shared.on, 0);
  await a.put();
  const b = await seat(app);
  assert.equal(b.roomId, a.roomId); assert.equal(b.view.shared.on, 1); assert.equal(b.view.shared.m.a, 1);
  const A = a.join(b.view.shared), B = b.join(b.view.shared);
  assert.notEqual(A.sim.me.team, B.sim.me.team); assert.equal(A.players.length, 10);

  await run(app, T.spawnShieldS * 1000 + 300);
  A.sim.me.p[1] += 10;
  const sent = await a.put([[OP.HIT, B.sim.me.id, 30]]);
  await a.put(sent.q, { n: sent.n }); // a repeated batch applies once
  await a.put([[OP.CALL, 1, 0]]);
  const w = await until(b, w => w.m?.e.some(e => e[1] === 4));
  assert.equal(row(w, b.id)[3], B.sim.me.max - 30);
  assert.ok(Math.abs(row(w, a.id)[12] / 10 - A.sim.me.p[1]) < 1);
  await a.put([[OP.HIT, B.sim.me.id, 150]]);
  const k = await until(b, w => row(w, a.id)?.[5] === 1);
  B.adopt(k.m); assert.ok(!B.sim.me.alive); assert.ok(B.sim.events.some(e => e.k === 'kill' && e.by === A.sim.me.id));
  await run(app, T.respawnS * 1000 + 500);
  await until(b, w => row(w, b.id)?.[2] & 8);

  await b.put([], { f: 999 }); assert.equal((await b.next('error')).code, 'invalid');

  const rest = []; for (let i = 0; i < T.seats - 2; i++) rest.push(await seat(app));
  const full = rest.at(-1); assert.equal(full.roomId, a.roomId);
  assert.equal(full.view.shared.m.b.filter(r => r[1]).length, T.seats);
  assert.deepEqual([0, 1].map(t => full.view.shared.m.b.filter(r => (r[2] & 1) === t).length), [5, 5]);

  for (const s of [b, ...rest]) await s.leave();
  await run(app, 300);
  await until(a, w => w.on === 0);
  await a.leave();
  assert.equal(app.hub.counts().rooms, 0);

  for (const board of Object.values(BOARDS)) {
    assert.equal((await a.guest.post(`/boards/${board}/scores`, { runId: randomUUID(), score: 4200, stats: {} })).status, 200);
    assert.equal((await a.guest.post(`/boards/${board}/scores`, { runId: randomUUID(), score: LIMITS.score + 1, stats: {} })).status, 422);
  }
  const data = finishChapter(blank(), 0, 900, 1);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data } })).status, 200);
});
