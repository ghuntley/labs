// The league reducer on the real hub. bash tests/big-lebowski/tools/live.sh --test tests/big-lebowski/lanes/league-socket.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../../realtime/helpers.mjs';
import { MODE, encode } from '../../../games/big-lebowski/js/bowl/net.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/big-lebowski'), s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId; let seq = 0;
  return { ...s, guest, view, id, roomId,
    async put(o, raw) { s.send({ t: 'room.state', roomId, seq: ++seq, state: raw || encode({ g: 1, f: 0, s: 1, ...o }) }); await s.control('ping'); app.advance(600); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared))).view.shared;

test('a league round over real sockets', async t => {
  const app = await fixture(t), a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put({ rolls: [10], t: [0, 100, 800, 300, 40], m: 1023, k: 0 }); await b.put({ rolls: [4] });
  const w = await until(b, w => w.seats.every(p => p.r));
  assert.equal(w.ph, 1); assert.deepEqual(w.seats[0].t, [0, 100, 800, 300, 40]);
  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, k: 1 } });
  assert.equal((await b.next('live.event')).seatId, a.id);
  await a.put({}, { ...encode({ g: 1 }), r: '99' }); assert.equal((await a.next('error')).code, 'invalid');
  await a.put({ rolls: [10, 10, 10] }); await b.put({ rolls: [4, 4, 10, 10] });
  assert.equal((await until(a, w => w.ph === 2)).win, a.id);
  await a.put({ s: 3 }); await b.put({ s: 3 }); await until(a, w => w.g === 2);
  assert.equal((await a.guest.post(`/boards/${MODE}/scores`, { runId: randomUUID(), score: 180, stats: {} })).status, 200);
  await a.leave(); await b.leave(); assert.equal(app.hub.counts().rooms, 0);
});
