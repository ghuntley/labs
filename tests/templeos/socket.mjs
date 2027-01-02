// The packaged hub hosting a shared temple over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import * as S from '../../games/templeos/core/save.js';
import { PROGRAMS, byId } from '../../games/templeos/core/catalog.js';

const MODE = 'temple-v1', TTT = byId.tictactoe.i + 1;
async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/templeos');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0;
  const me = {
    ...s, guest, view, id, roomId, st: { g: 0, p: [0, 0, 360, 314], f: 0, n: 0, pr: 0, o: 0, q: 0, w: [0, 0, 0], m: [0, 0, 0], j: 0 },
    async put(o = {}) { Object.assign(me.st, o); s.send({ t: 'room.state', roomId, seq: ++seq, state: me.st }); await s.control('ping'); app.advance(500); },
    leave: () => s.control('room.leave', { roomId }),
  };
  return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('pilgrims share a temple, a fire and a table, and fill up', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  await a.put(); await b.put();
  await a.put({ o: 10, q: 1, w: [1, 2, 3] });
  const w = await until(b, w => w.fire === 11);
  assert.deepEqual(w.words[0], [1, a.id, 1, 2, 3]);
  for (let i = 0; i < 5; i++) await b.put({ o: b.st.o + 10 });
  await until(a, w => w.blazes === 1);
  app.advance(16000); await until(a, w => w.blazes === 1 && w.fire === 0);

  await a.put({ g: TTT, j: 1 }); await b.put({ g: TTT, j: 1 });
  const { ttt } = await until(a, w => w.ttt.s[1] === b.id);
  let n = 0; const mv = (s, i) => s.put({ m: [++n, i, ttt.r] });
  await mv(a, 0); await mv(b, 3); await mv(a, 1); await mv(b, 4); await mv(a, 2);
  await until(b, w => w.ttt.w === 1);
  app.advance(4000); await until(b, w => w.ttt.r > ttt.r && !w.ttt.w);
  await b.put({ g: 0, j: 0 }); await until(a, w => w.ttt.s[0] === a.id && !w.ttt.s[1] && w.ttt.r > ttt.r + 1);

  await a.put({ f: 9 }); assert.equal((await a.next('error')).code, 'invalid');

  const more = []; for (let i = 0; i < 6; i++) more.push(await seat(app));
  assert.equal(more[5].roomId, a.roomId); assert.equal(more[5].view.members.length, 8);
  for (const s of [a, b, ...more]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  assert.equal((await a.guest.post(`/boards/${MODE}/scores`, { runId: randomUUID(), score: 1200, stats: {} })).status, 200);
  assert.equal((await a.guest.post(`/boards/${MODE}/scores`, { runId: randomUUID(), score: S.MAX_POINTS + 1, stats: {} })).status, 422);
  const d = S.blank(); for (const p of PROGRAMS) S.award(d, p.id, 3, 1e9);
  for (const k in S.TRACKS) S.mark(d, k, S.TRACKS[k] - 1);
  d.song = 'ab'.repeat(S.MAX_SONG);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: d } })).status, 200);
});
