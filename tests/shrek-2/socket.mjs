// The packaged hub running the party over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, BOARD, RUMBLE_BOARD, N, EV } from '../../games/shrek-2/core/net.js';
import { encodeState } from '../../games/shrek-2/app/live.js';
import { fresh, encode, complete } from '../../games/shrek-2/core/save.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/shrek-2');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0;
  const me = { ...s, guest, view, id, roomId, c: { d: 0, k: 0, w: 0, h: [] },
    async put(o = {}, raw) {
      const state = raw || encodeState({ ch: N.rumble, scene: 0, stage: 12, look: 1, pos: [1, 0, 2], ...o }, me.c);
      s.send({ t: 'room.state', roomId, seq: ++seq, state }); await s.control('ping'); app.advance(150); return state;
    },
    leave: () => s.control('room.leave', { roomId }) };
  return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;
const wait = (app, ms) => { for (let t = 0; t < ms; t += 100) app.advance(100); };

test('the party shares a rumble, relays events, spills over and dissolves', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(b.roomId, a.roomId); assert.equal(a.view.shared.r.phase, 0);
  await a.put(); await b.put(); wait(app, N.gatherMs + 200);
  const w = (await until(a, w => w.r.phase === 2)).r; assert.equal(w.crew, 2);
  Object.assign(a.c, { w: w.round, h: [10] }); await a.put();
  await until(b, x => x.r.hp[0] === w.hp[0] - 10);
  Object.assign(b.c, { w: w.round, h: w.hp.map(v => v) }); await b.put();
  const done = await until(a, x => x.r.phase === 3); assert.equal(done.r.kos[0][0], b.id);
  wait(app, N.gapMs + 200); await until(a, x => x.r.wave === 1);
  for (let i = 0; i < 8; i++) { a.c.d += 6; await a.put(); }
  await until(b, x => x.dust === 1 && x.until > 0);
  a.c.k++; await a.put(); await until(b, x => x.cheers === 1 && x.by === a.id);

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, k: EV.EMOTE, s: 0, i: 0, v: 0 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id);
  await a.put({}, { ...(await a.put()), d: -1 }); assert.equal((await a.next('error')).code, 'invalid');

  const more = []; for (let i = 2; i <= N.seats; i++) more.push(await seat(app));
  assert.equal(more.at(-2).roomId, a.roomId); assert.notEqual(more.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...more]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  for (const board of [BOARD, RUMBLE_BOARD]) assert.equal((await a.guest.post(`/boards/${board}/scores`, { runId: randomUUID(), score: 12000, stats: {} })).status, 200);
  const save = fresh(); for (let i = 0; i < 29; i++) complete(save, i, { score: 5000, fails: 0, perfect: 1 }, { choice: 'left', n: 3 });
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: encode(save) } });
  assert.equal(sv.status, 200);
});
