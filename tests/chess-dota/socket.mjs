// The packaged hub refereeing real matches over websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { LIVE_MODE, ROOM_MODE, OPT, withStage, POSE, encodeCmd, packPose, makeView, apply } from '../../games/chess-dota/core/wire.js';

const path = '/realtime/v1/games/chess-dota';
async function guest(app, pick = 0, opt = OPT.coop) {
  const g = await app.guest(path), s = await g.socket();
  let seq = 0;
  const c = Object.assign(s, {
    g, n: 0, seat: 0, v: makeView(), box: null,
    raw(state) { s.send({ t: 'room.state', roomId: c.roomId, seq: ++seq, state }); },
    me() { return c.v.heroes.find(h => h.seat === c.seat && !h.bot); },
    async put(cmds = [], at) {
      c.n += cmds.length; const h = c.me();
      c.raw({ r: Math.max(0, c.v.serial), h: pick, o: opt, n: c.n, p: packPose(at?.x ?? h?.x ?? 0, at?.z ?? h?.z ?? 0, 0, h?.epoch ?? 0, at ? POSE.moving : POSE.idle), c: cmds.map(encodeCmd) });
      await s.control('ping'); app.advance(110);
    },
    async see(f = () => true) {
      const m = await s.next('room.snapshot', m => { const b = m.view.shared || m.view.match; if (!b?.m) return false; return f(apply(makeView(), b.m), m.view); });
      c.box = m.view.shared || m.view.match; apply(c.v, c.box.m); return c.v;
    },
  });
  return c;
}
async function live(app, pick, opt) {
  const c = await guest(app, pick, opt);
  const { view } = await c.control('live.join', { mode: LIVE_MODE });
  c.roomId = view.roomId; c.seat = view.members.find(m => m.playerId === c.g.playerId).seatId;
  return c;
}
const humans = v => v.heroes.filter(h => !h.bot).length;

test('a public court seats allies and rivals, fills with bots and applies orders', async t => {
  const app = await fixture(t);
  const a = await live(app, 2, OPT.coop); await a.put();
  await a.see();
  assert.equal(a.me().type, 2); assert.equal(a.v.heroes.length, 6);
  assert.deepEqual(a.v.base, [180, 180]); assert.equal(a.v.inc, 2);
  const b = await live(app, 3, OPT.coop); assert.equal(b.roomId, a.roomId); await b.put();
  const c = await live(app, 1, OPT.versus); await c.put();
  await b.see(v => humans(v) === 3); await c.see(v => humans(v) === 3); await a.see(v => humans(v) === 3);
  assert.equal(a.me().team, b.me().team); assert.notEqual(a.me().team, c.me().team);
  assert.equal(b.me().type, 3); assert.equal(c.me().type, 1);

  // walking is relayed to the others
  const z0 = a.me().z;
  for (let i = 1; i <= 10; i++) await a.put([], { x: a.me().x, z: z0 - i * 0.3 });
  const seen = (await b.see(v => v.heroes[a.me().slot].z < z0 - 2.5)).heroes[a.me().slot];
  assert.ok(Math.abs(seen.x - a.me().x) < 0.2);
  // an order applies once even when repeated
  await a.put([{ t: 'buy', i: 1 }]); await a.put([{ t: 'cast', i: 0, x: a.me().x, z: a.me().z }]);
  await a.see(v => v.heroes[a.me().slot].ack === 2);
  assert.deepEqual(a.me().items, [1]); assert.ok(a.me().cds[0] > 0);
  for (let i = 0; i < 8; i++) app.advance(250);
  await b.see(v => v.clock[0] < 180 && v.clock[1] < 180);

  a.raw({ r: 1, h: 0, o: 0, n: 9, p: [0, 0, 0, 0, 0], c: [[99, 1]] });
  assert.equal((await a.next('error')).code, 'invalid');

  await c.control('room.leave', { roomId: c.roomId });
  await a.see(v => humans(v) === 2 && v.heroes[c.me().slot].bot);
  for (const p of [a, b]) await p.control('room.leave', { roomId: p.roomId });
  assert.equal(app.hub.counts().rooms, 0);
});

test('private courts need a code, honour the host’s sides and survive a reconnect', async t => {
  const app = await fixture(t), a = await guest(app, 0, OPT.versus), b = await guest(app, 4, 0);
  const { view } = await a.control('room.create', { mode: ROOM_MODE });
  a.roomId = b.roomId = view.roomId;
  assert.equal((await b.control('room.join', { mode: ROOM_MODE, code: view.code })).view.members.length, 2);
  await a.control('room.start', { roomId: a.roomId }); app.advance(3100);
  await a.put(); await b.put(); await a.put();
  await a.see(); a.seat = a.box.me; await b.see(); b.seat = b.box.me;
  assert.notEqual(a.me().team, b.me().team); assert.equal(b.me().type, 4);
  assert.ok((await a.next('room.snapshot', m => m.view.phase === 'running')).view.members.every(m => m.state === null));
  const k0 = a.v.tick;
  for (let i = 0; i < 10; i++) await a.put();
  await a.see(v => v.tick > k0 + 15);
  b.ws.close(); await a.next('room.snapshot', m => m.view.members.some(x => !x.online));
  for (let i = 0; i < 5; i++) { app.advance(1000); await a.put(); }
  await a.see(v => v.heroes[b.me().slot].pilot);
  const b2 = await b.g.socket();
  const back = await b2.control('room.resume', { roomId: b.roomId });
  assert.equal(back.view.match.me, b.seat);
  await b2.control('room.leave', { roomId: b.roomId });
  await a.put();
  await a.see(v => humans(v) === 1);
});

test('a private court can challenge a ladder rival together', async t => {
  const app = await fixture(t), a = await guest(app, 0, withStage(0, 6)), b = await guest(app, 1, 0);
  const { view } = await a.control('room.create', { mode: ROOM_MODE });
  a.roomId = b.roomId = view.roomId;
  await b.control('room.join', { mode: ROOM_MODE, code: view.code });
  await a.control('room.start', { roomId: a.roomId }); app.advance(3100);
  await a.put(); await b.put(); await a.put();
  await b.see(); b.seat = b.box.me;
  assert.equal(b.v.stage, 6); assert.equal(b.v.inc, 1); assert.equal(b.me().team, 0);
});

test('records, ladder progress and blitz scores are stored', async t => {
  const app = await fixture(t), g = await app.guest(path);
  const data = { best: 9000, wins: 2, games: 3, live: 1, kills: 30, mates: 5 };
  assert.equal((await g.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data } })).status, 200);
  assert.equal((await g.call('/saves/auto', { method: 'PUT', version: 1, body: { schemaVersion: 1, data: { ...data, wins: 9 } } })).status, 422);
  const next = { ...data, best: 0, rung: 2, stars: [3, 1, 0, 0, 0, 0, 0, 0], rating: 1224, rated: 1 };
  assert.equal((await g.call('/saves/auto', { method: 'PUT', version: 1, body: { schemaVersion: 2, data: { ...next, rung: 3 } } })).status, 422);
  assert.equal((await g.call('/saves/auto', { method: 'PUT', version: 1, body: { schemaVersion: 2, data: next } })).status, 200);
  assert.equal((await g.post('/boards/ladder-v1/scores', { runId: randomUUID(), score: 9000, stats: {} })).status, 200);
  assert.equal((await g.post('/boards/mate-v1/scores', { runId: randomUUID(), score: 9000, stats: {} })).status, 200);
  assert.equal((await g.post('/boards/mate-v1/scores', { runId: randomUUID(), score: 100001, stats: {} })).status, 422);
});
