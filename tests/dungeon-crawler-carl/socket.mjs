// The packaged hub running a shared crawl over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, R, EV } from '../../games/dungeon-crawler-carl/core/net.js';
import { SAVE0 } from '../../games/dungeon-crawler-carl/core/state.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/dungeon-crawler-carl');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0; const st = { c: 12, m: 1, l: 6, p: [10, 20, 0], f: 1, h: 100, d: 0, y: 0, k: 0 };
  return {
    ...s, guest, view, id, roomId,
    async put(d = 0, y = 0, o = {}) { st.d += d; st.y += y; s.send({ t: 'room.state', roomId, seq: ++seq, state: { ...st, ...o } }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }),
  };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('crawlers share ratings, a world boss and gifts', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(b.roomId, a.roomId);
  await a.put(); await b.put();
  for (let i = 0; i < 2; i++) { await a.put(0, 60); await b.put(0, 60); }
  await until(a, w => w.rounds === 1);
  for (let i = 0; i < R.raidFirstMs / 500; i++) app.advance(500);
  await until(a, w => w.raid.live);
  for (let i = 0; i < 8; i++) { app.advance(1000); await a.put(120); app.advance(1000); await b.put(120); }
  const w = await until(a, w => w.raid.won);
  assert.deepEqual([...w.raid.by].sort(), [a.id, b.id].sort());

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, e: EV.GIFT, v: 0 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.e, EV.GIFT);
  await a.put(0, 0, { h: 500 }); assert.equal((await a.next('error')).code, 'invalid');
  await b.leave(); await until(a, w => w.seats.length === 1); await a.leave();
  assert.equal(app.hub.counts().rooms, 0);

  const r = await a.guest.post(`/boards/${MODE}/scores`, { runId: randomUUID(), score: 12000, stats: {} });
  assert.equal(r.status, 200);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...SAVE0, ch: 12, top: 12 } } });
  assert.equal(sv.status, 200);
});
