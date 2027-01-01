// The packaged hub running a real shared valley over websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { LIVE, OP, unpackEvent } from '../../games/bending-sim/js/arena.js';
import { Mirror } from '../../games/bending-sim/js/mirror.js';
import { blank, bank, LIMITS } from '../../games/bending-sim/js/records.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/bending-sim');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: LIVE.mode });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const raw = state => s.send({ t: 'room.state', roomId, seq: ++seq, state });
  const me = {
    ...s, guest, view, id, roomId, raw,
    async put(q = [], o = {}) {
      n += q.length;
      const st = { r: view.shared.n, x: 100, y: 80, n, q, ...o };
      raw(st); await s.control('ping'); app.advance(150);
      return st;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
  return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;
const run = (app, ms) => { for (let t = 0; t < ms; t += 50) app.advance(50); };
const events = w => w.ev.map(([, ...e]) => unpackEvent(e));

test('a valley forms, shares strokes and resonance, spills over and dissolves', async t => {
  const app = await fixture(t);
  const a = await seat(app);
  assert.equal(a.view.shared.pl.length, 2, 'an AI ally fills in');
  assert.equal(a.view.shared.pl.filter(p => p[1] === 0).length, 1);
  await a.put();
  const b = await seat(app);
  assert.equal(b.roomId, a.roomId);
  assert.deepEqual(b.view.shared.pl.map(p => p[1]).sort(), [a.id, b.id].sort());
  const m = new Mirror(b.id); m.apply(b.view.shared);
  const X = Math.round((m.b.temple.x + 12) * 2), Y = Math.round(m.b.temple.y * 2);

  const sent = await a.put([[2, X, Y]]);
  await a.put([], { n: sent.n, q: sent.q }); // a repeated batch applies once
  await a.put([[OP.MOVE, X, Y + 10]]);
  const w1 = await until(b, w => w.in.some(e => e[2] === OP.MOVE));
  assert.equal(w1.in.filter(e => e[2] === 2).length, 1);
  m.apply(w1);
  await b.put([[1, X + 4, Y + 10], [OP.PING, X, Y]]);
  run(app, 600);
  const w2 = await until(a, w => events(w).some(e => e.k === 'link'));
  assert.ok(events(w2).some(e => e.k === 'ping'));
  assert.ok(w2.sc >= 100);
  await a.put([[OP.UP, X, Y + 10]]); await b.put([[OP.UP, X, Y]]);
  run(app, 1500);
  await until(b, w => { m.apply(w); return w.k > 50 && w.pl.every(p => p[8] === -1); });
  assert.ok(m.b.score >= 100);

  await a.put([], { x: 9999 });
  assert.equal((await a.next('error')).code, 'invalid');

  const c = await seat(app), d = await seat(app), e = await seat(app);
  assert.equal(d.roomId, a.roomId); assert.notEqual(e.roomId, a.roomId);
  assert.equal(new Set(d.view.shared.pl.map(p => p[0])).size, LIVE.seats);

  for (const s of [b, c, d]) await s.leave();
  run(app, 300);
  const solo = await until(a, w => w.k > 50 && w.pl.length === 2 && w.pl.some(p => p[1] === 0));
  assert.ok(solo.sc >= 100);
  await a.leave(); await e.leave();
  assert.equal(app.hub.counts().rooms, 0);

  for (const board of ['confluence-v1', 'concord-v1']) {
    assert.equal((await a.guest.post(`/boards/${board}/scores`, { runId: randomUUID(), score: 12345, stats: {} })).status, 200);
    assert.equal((await a.guest.post(`/boards/${board}/scores`, { runId: randomUUID(), score: LIMITS.score + 1, stats: {} })).status, 422);
  }
  const data = bank(blank(), { level: 0, won: true, stars: 3, score: 12345, kills: 40, seen: [1, 2, 22] });
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data } })).status, 200);
});
