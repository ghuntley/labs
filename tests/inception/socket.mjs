// The packaged hub running a real shared heist over websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, OP, SEATS, Mirror, packBody, qx } from '../../games/inception/js/wire.js';
import { World } from '../../games/inception/js/sim.js';
import { blankSave } from '../../games/inception/js/save.js';
import { T } from '../../games/inception/js/tuning.js';

const view = w => { const M = new Mirror(() => {}); M.apply(w.s, -1); return M; };

async function seat(app, role = 0) {
  const guest = await app.guest('/realtime/v1/games/inception');
  const s = await guest.socket();
  const { view: v } = await s.control('live.join', { mode: MODE });
  const roomId = v.roomId, id = v.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const me = {
    ...s, guest, view: v, id, roomId, gen: v.shared.gen, b: { x: 2, y: 0.85, g: 0, face: 1, st: 'move', act: 0, actN: 0, hp: 100, maxHp: 100, warp: 0 },
    async put(q = [], o = {}) {
      n += q.length;
      const st = { g: me.gen, r: [role, 0, 0], n, q, p: packBody(me.b), ...o };
      s.send({ t: 'room.state', roomId, seq: ++seq, state: st }); await s.control('ping'); app.advance(150);
      return st;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
  return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;
const run = (app, ms) => { for (let t = 0; t < ms; t += 50) app.advance(50); };

test('a heist forms, shares gravity across levels, relays signals, spills over and dissolves', async t => {
  const app = await fixture(t);
  const W = new World({ contract: 1 }); W.front = 1; W.team = 1200;
  const room = W.levels[1].L.rooms[0];
  const a = await seat(app, 1);
  assert.equal(a.view.shared.on, 0);
  await a.put([[OP.LEDGER, ...W.ledger(), 1, qx(room.x0 + 6)]]);
  const b = await seat(app, 1);
  assert.equal(b.roomId, a.roomId);
  await b.put();
  const w0 = await until(a, w => w.on);
  a.gen = b.gen = w0.gen;
  const M = view(w0);
  assert.equal(M.contract, 1); assert.equal(M.front, 1); assert.equal(M.team, 1200);
  const ma = M.crew.find(m => m.owner === a.id), mb = M.crew.find(m => m.owner === b.id);
  assert.equal(ma.role, 1); assert.notEqual(mb.role, 1);
  Object.assign(a.b, { x: room.x0 + 6, y: 0.85, warp: ma.warp });
  Object.assign(b.b, { x: 2.5, y: 0.85, warp: mb.warp });

  // b goes back up to hold the van
  await b.put(); await b.put([[OP.USE, W.levels[1].L.objs.find(o => o.type === 'lift').id]]);
  run(app, 1200);
  const up = view(await until(b, w => w.on && view(w).crew[mb.slot].lvl === 0)).crew[mb.slot];
  Object.assign(b.b, { x: up.x, y: up.y, warp: up.warp });

  const sent = await a.put([[OP.CALL, 1]]);
  await a.put([], { n: sent.n, q: sent.q }); // a repeated batch applies once
  run(app, 1000);
  const rolled = view(await until(b, w => w.on && view(w).levels[1].rooms[0] === 1));
  assert.equal(rolled.stats.calls, 1);
  assert.equal(rolled.crew[mb.slot].score, T.score.assist);
  await b.put([[OP.CALL, 0]]);
  await until(a, w => w.on && w.s.e.some(e => e.type === 'steady' && e.s === mb.slot));

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, k: 0 } });
  const ev = await b.next('live.event');
  assert.equal(ev.seatId, a.id); assert.equal(ev.event.k, 0);

  await a.put([], { p: [99999, 0, 0, 0, 0, 0, 0, 1, 1, 0] });
  assert.equal((await a.next('error')).code, 'invalid');

  const c = await seat(app), d = await seat(app), e = await seat(app);
  assert.equal(d.roomId, a.roomId); assert.notEqual(e.roomId, a.roomId);
  await c.put(); await d.put();
  const full = await until(d, w => w.crew.length === SEATS);
  assert.equal(new Set(full.crew.map(q => q[1])).size, SEATS);

  for (const s of [b, c, d]) await s.leave();
  run(app, 300);
  const solo = await until(a, w => !w.on && w.gen > a.gen);
  assert.equal(solo.own, a.id);
  await a.leave(); await e.leave();
  assert.equal(app.hub.counts().rooms, 0);

  const r = await a.guest.post('/boards/varga-v1/scores', { runId: randomUUID(), score: 14200, stats: {} });
  assert.equal(r.status, 200);
  const bad = await a.guest.post('/boards/varga-v1/scores', { runId: randomUUID(), score: 14201, stats: {} });
  assert.equal(bad.status, 422);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...blankSave(), wins: 1, runs: 1, b0: 14200, r0: 4 } } });
  assert.equal(sv.status, 200);
});
