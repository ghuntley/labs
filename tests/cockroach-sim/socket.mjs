// The real hub keeping a colony over websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, OP, packOp, toWire } from '../../games/cockroach-sim/js/colony.js';
import { habitat } from '../../games/cockroach-sim/js/layout.js';
import { T } from '../../games/cockroach-sim/js/tuning.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/cockroach-sim');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0;
  return { ...s, guest, view, id, roomId,
    async put(o) { s.send({ t: 'room.state', roomId, seq: ++seq, state: { g: 0, x: 0, y: 0, z: 0, a: 0, f: 0, s: 0, n: 0, o: [], ...o } }); await s.control('ping'); app.advance(120); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;
const at = p => ({ x: toWire(p.x), y: toWire(p.y || 0), z: toWire(p.z) });

test('a colony forms, shares its larder, spills over and dissolves', async t => {
  const app = await fixture(t);
  const a = await seat(app);
  assert.equal(a.view.shared.on, 0);
  await a.put({ s: 1000 });
  const b = await seat(app), w = b.view.shared, L = habitat(1);
  assert.equal(w.on, 1); assert.equal(w.st, 1);
  const g = w.g * 8 + 1, spot = L.spots[w.c[0]];
  await b.put({ g, ...at(spot), n: 1, o: [packOp(OP.take, 0)] });
  await b.put({ g, ...at(L.nest), n: 2, o: [packOp(OP.bank)] });
  const after = await until(a, w => w.k > 0);
  assert.equal(after.k, spot.v);
  await a.put({ g, x: 1e9 });
  assert.equal((await a.next('error')).code, 'invalid');

  const more = [];
  for (let i = 2; i < T.maxSeats; i++) more.push(await seat(app));
  const last = more.at(-1), extra = await seat(app);
  assert.equal(last.roomId, a.roomId); assert.notEqual(extra.roomId, a.roomId);
  assert.equal(new Set(last.view.shared.m.map(m => m[1])).size, T.maxSeats);
  for (const s of [b, ...more]) await s.leave();
  await until(a, w => w.on === 0);
  await a.leave(); await extra.leave();
  assert.equal(app.hub.counts().rooms, 0);
  const r = await a.guest.post('/boards/colony-v1/scores', { runId: randomUUID(), score: 4200, stats: {} });
  assert.equal(r.status, 200);
});
