// The packaged hub running shared kitchens over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { LIVE, prefs } from '../../games/overcooked-duo/core/live.js';
import { Kitchen, OP } from '../../games/overcooked-duo/core/sim.js';
import { blank, boardId } from '../../games/overcooked-duo/core/records.js';

async function guest(app) {
  const g = await app.guest('/realtime/v1/games/overcooked-duo'), s = await g.socket();
  let seq = 0, n = 0;
  const raw = state => s.send({ t: 'room.state', roomId: s.roomId, seq: ++seq, state });
  return Object.assign(s, {
    g, raw,
    async put(o = {}, q = []) {
      n += q.length;
      raw({ k: 0, x: 0, z: 0, f: 0, b: 0, w: 0, p: 0, ...o, n, q });
      await s.control('ping'); app.advance(220);
    },
    async live() {
      const { view } = await s.control('live.join', { mode: LIVE.mode });
      s.roomId = view.roomId; s.id = view.members.find(m => m.playerId === g.playerId).seatId;
      return view.shared;
    },
    leave: () => s.control('room.leave', { roomId: s.roomId }),
  });
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared))).view.shared;
const row = (w, id) => w.ch.find(r => r[10] === id);

test('a public kitchen pairs two chefs, shares actions and spills over', async t => {
  const app = await fixture(t), a = await guest(app), b = await guest(app), c = await guest(app);
  const w0 = await a.live();
  assert.equal(w0.ch.filter(r => r[6] & 4).length, 1, 'an autopilot partner keeps a lone chef company');
  await a.put({ p: prefs(1, 2, 0) });
  await b.live();
  assert.equal(b.roomId, a.roomId);
  await c.live();
  assert.notEqual(c.roomId, a.roomId);

  for (let i = 0; i < 40; i++) app.advance(100);
  const w = await until(a, w => w.t > 0);
  assert.equal(w.ch[1][10], a.id); assert.equal(w.ch[1][11], 2);
  const K = new Kitchen({ level: 0 }), crate = K.crates[0];
  const at = { k: w.n, x: crate.x * 100 + 50, z: 140, w: row(w, a.id)[9], p: prefs(1, 2, 0), b: 4 };
  await a.put(at, [[OP.GRAB, crate.i, 0]]);
  const seen = await until(b, w => !!row(w, a.id)?.[3]);
  assert.equal(row(seen, a.id)[3][2], crate.ing);

  await a.put({ x: 9000 });
  assert.equal((await a.next('error')).code, 'invalid');

  for (let i = 0; i < 1700; i++) {
    app.advance(100);
    if (i % 100 === 0) for (const s of [a, b, c]) { await s.control('ping'); s.queue.length = 0; }
  }
  app.advance(150);
  await until(b, w => w.n > w0.n && w.l === 1);

  await b.leave();
  await until(a, w => w.ch.filter(r => r[10]).length === 1 && (w.ch[0][6] & 4));
  await a.leave(); await c.leave();
  assert.equal(app.hub.counts().rooms, 0);
});

test('a private kitchen opens on the host’s choice and ends when a friend leaves', async t => {
  const app = await fixture(t), a = await guest(app), b = await guest(app), c = await guest(app);
  const { view } = await a.control('room.create', { mode: LIVE.room });
  a.roomId = b.roomId = view.roomId;
  assert.match(view.code, /^[A-Z2-9]{8}$/);
  assert.equal((await b.control('room.join', { mode: LIVE.room, code: view.code })).view.members.length, 2);
  assert.equal((await c.control('room.join', { mode: LIVE.room, code: view.code })).code, 'full');
  await a.control('room.start', { roomId: a.roomId }); app.advance(3100);
  await b.put({ p: prefs(0, 0, 0) }); await a.put({ p: prefs(1, 0, 4) }); await b.put();
  const snap = async (s, f) => (await s.next('room.snapshot', m => m.view.match?.w && f(m.view.match.w, m.view))).view;
  const v = await snap(b, w => w.l === 4);
  assert.equal(v.match.me, 2); assert.equal(v.match.w.ch[1][10], 1);
  for (let i = 0; i < 16; i++) await a.put({ k: v.match.w.n, w: row(v.match.w, 1)[9], x: 350, z: 350, b: 4 });
  await snap(b, w => w.t > 0);
  await b.leave();
  await snap(a, (w, v) => v.phase === 'finished');
});

test('records and scores are stored', async t => {
  const app = await fixture(t), g = await app.guest('/realtime/v1/games/overcooked-duo');
  const data = { ...blank(), shifts: 3, served: 20 };
  assert.equal((await g.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data } })).status, 200);
  assert.equal((await g.call('/saves/auto', { method: 'PUT', version: 1, body: { schemaVersion: 1, data: { ...data, cheat: 1 } } })).status, 422);
  for (const id of [boardId(0), boardId(5), 'live-v1']) assert.equal((await g.post(`/boards/${id}/scores`, { runId: randomUUID(), score: 480, stats: {} })).status, 200);
});
