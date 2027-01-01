// The packaged hub running Kesarabad's street events over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from '../realtime/helpers.mjs';
import * as R from '../../games/india-traffic/js/rules.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/india-traffic');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: R.MODE });
  const roomId = view.roomId, id = view.members.find((m) => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  return {
    ...s, view, id, roomId,
    async put(x, z, ops = [], o = {}) {
      n += ops.length;
      s.send({ t: 'room.state', roomId, seq: ++seq, state: { p: [Math.round(x * 100), Math.round(z * 100), 0, 0, 0], v: 1, c: 0, h: 0, f: 0, r: 0, n, o: ops, ...o } });
      await s.control('ping'); app.advance(120);
    },
    leave: () => s.control('room.leave', { roomId }),
  };
}
const until = async (s, f) => (await s.next('room.snapshot', (m) => f(m.view.shared, m.view))).view.shared;

test('two drivers share the city, an event and a honk', async (t) => {
  const app = await fixture(t);
  const a = await seat(app);
  assert.equal(a.view.shared.idle, true);
  await a.put(-115, 84);
  const b = await seat(app);
  assert.equal(b.roomId, a.roomId);
  assert.equal(b.view.shared.idle, false);
  await b.put(-115, 90);

  a.send({ t: 'live.event', roomId: a.roomId, event: { k: R.MSG.HORN, n: 1, a: 1, to: 0 } });
  const honk = await b.next('live.event');
  assert.equal(honk.seatId, a.id);

  app.advance(R.EV.meetWaitMs);
  const w = await until(a, (w) => w.phase === R.PHASE.LIVE);
  app.advance(500);
  const claim = (s, i) => {
    if (w.kind === R.KIND.MANGO) { const m = R.mangoAt(w, i); return s.put(m.x, m.z, [[R.OP.GRAB, w.ev, i]]); }
    if (w.kind === R.KIND.CHASE) { const q = R.chaseAt(w, app.now()); return s.put(q.x, q.z, [[R.OP.HIT, w.ev, 3]]); }
    const q = R.gateAt(w, 0); return s.put(q.x, q.z, [[R.OP.GATE, w.ev, 0]]);
  };
  await claim(a, 0); await claim(b, 1);
  const after = await until(b, (w) => w.board.length === 2);
  assert.deepEqual(after.board.map((r) => r.id).sort(), [a.id, b.id].sort());

  await a.put(0, 0, [], { v: 99 });
  assert.equal((await a.next('error')).code, 'invalid');

  // a late arrival sees the same event
  const c = await seat(app);
  assert.equal(c.view.shared.ev, w.ev);
  assert.equal(c.view.shared.board.length, 2);

  await b.leave(); await c.leave();
  await until(a, (w) => w.seats.length === 1);
  await a.leave();
  assert.equal(app.hub.counts().rooms, 0);
});
