// The packaged hub running a shared city over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import * as L from '../../games/skate-1997/js/rules.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/skate-1997');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: L.LIVE_MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0;
  return {
    ...s, guest, view, id, roomId,
    raw: state => s.send({ t: 'room.state', roomId, seq: ++seq, state }),
    async put(o) { this.raw(L.encode({ x: 0, y: 0, z: 0, yaw: 0, speed: 5, mode: 'ride', ...o })); await s.control('ping'); app.advance(150); },
    until: f => s.next('room.snapshot', m => f(m.view)).then(m => m.view),
  };
}

test('two skaters share a city, an event and its result', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId); assert.notEqual(a.id, b.id);
  await a.put({ x: 10, z: 20, heat: 2 });
  const v = await b.until(v => v.members.find(m => m.seatId === a.id)?.state);
  assert.equal(L.decode(v.members.find(m => m.seatId === a.id).state).x, 10);

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, k: L.EV.emote, a: 1 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.a, 1);

  app.advance(L.TIMING.firstMs); await a.until(v => v.shared.phase === 'gather');
  app.advance(L.TIMING.gatherMs); const { shared: w } = await a.until(v => v.shared.phase === 'play');
  const kind = L.KINDS[w.kind];
  if (kind === 'rush') { const [x, z] = L.canSpot(w, 0); await b.put({ x, z, e: w.n, v: 1 }); await a.put({ x, z, e: w.n, v: 1 }); }
  else if (kind === 'sprint') { const [x, z] = L.SPRINTS[w.venue].gates[0]; await b.put({ x, z, e: w.n, v: 1 }); }
  else { const { x, z } = L.VENUES[w.venue]; await b.put({ x, z, e: w.n, v: w.goal }); }
  const scored = await a.until(v => v.shared.scores[b.id] > 0);
  assert.equal(scored.shared.scores[a.id], undefined);
  for (let ms = 0; ms < L.TIMING.sprintMs; ms += 20000) { await a.control('ping'); await b.control('ping'); app.advance(20000); }
  const end = await a.until(v => v.shared.phase === 'result'); assert.equal(end.shared.winner, b.id);

  // a late joiner sees the shared state; leaving empties the room
  const c = await seat(app); assert.equal(c.view.shared.n, w.n);
  b.raw({ x: 'nope' }); assert.equal((await b.next('error')).code, 'invalid');
  for (const s of [a, b, c]) await s.control('room.leave', { roomId: s.roomId });
  assert.equal(app.hub.counts().rooms, 0);
});

test('eight skaters fill one city; saves and scores persist', async t => {
  const app = await fixture(t);
  const seats = []; for (let i = 0; i < 8; i++) seats.push(await seat(app));
  assert.equal(new Set(seats.map(s => s.roomId)).size, 1);
  const g = seats[0].guest;
  assert.equal((await g.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...L.SAVE0, cash: 50, done: 1 } } })).status, 200);
  assert.equal((await g.post(`/boards/${L.BOARD}/scores`, { runId: randomUUID(), score: 12340, stats: {} })).status < 300, true);
});
