// The packaged hub running the rescue network over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, NET } from '../../games/the-martian/core/net.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/the-martian');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find((m) => m.playerId === guest.playerId).seatId;
  let seq = 0;
  return {
    ...s, guest, view, id, roomId, c: 0,
    async put(o = {}) { s.send({ t: 'room.state', roomId, seq: ++seq, state: { b: 2, g: 10, p: [0, 100, 0, 0], a: 0, c: this.c, h: 0, ...o } }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }),
  };
}
const until = async (s, f) => (await s.next('room.snapshot', (m) => f(m.view.shared, m.view))).view;

test('crew share progress, earn a supply drop, spill over and dissolve', async (t) => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId); assert.equal(b.view.shared.m, 0);
  await a.put(); await b.put();
  await a.put({ c: ++a.c });
  const v = await until(b, (w) => w.m === NET.perBeat);
  assert.equal(v.members.find((m) => m.seatId === a.id).state.b, 2);
  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, k: 0, to: b.id } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.to, b.id);
  for (let i = 1; i < NET.goal / NET.perBeat; i++) { app.advance(2000); await (i % 2 ? b : a).put({ c: ++(i % 2 ? b : a).c }); }
  await until(a, (w) => w.d === 1);
  await a.put({ g: 500 }); assert.equal((await a.next('error')).code, 'invalid');
  const rest = []; for (let i = 2; i <= NET.seats; i++) rest.push(await seat(app));
  assert.equal(rest.at(-2).roomId, a.roomId); assert.notEqual(rest.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);
  const r = await a.guest.post(`/boards/${MODE}/scores`, { runId: randomUUID(), score: 4200, stats: {} });
  assert.equal(r.status, 200);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { at: 12, run: 300, best: Array(26).fill(0).fill(800, 0, 2), aid: 3 } } });
  assert.equal(sv.status, 200);
});
