// The packaged hub running a real shared battle over websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, SEATS, encodeOp, encodePose, encodeShot, decodeMan, unpackEvent, N_MEN } from '../../games/medieval-battlebit/core/wire.js';
import { OP, AT, ALIVE } from '../../games/medieval-battlebit/core/sim.js';
import { WID } from '../../games/medieval-battlebit/core/data.js';
import { T } from '../../games/medieval-battlebit/core/tuning.js';
import { blankSave } from '../../games/medieval-battlebit/core/save.js';

async function seat(app, side = 0) {
  const guest = await app.guest('/realtime/v1/games/medieval-battlebit');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const raw = state => s.send({ t: 'room.state', roomId, seq: ++seq, state });
  const me = {
    ...s, guest, view, id, roomId, raw, pose: { life: 40, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, flags: 0, act: 0, actN: 0, side },
    async put(q = [], o = {}) {
      n += q.length;
      const st = { r: 1, n, q, p: encodePose(me.pose), ...o };
      raw(st); await s.control('ping'); app.advance(150);
      return st;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
  return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;
const run = (app, ms) => { for (let t = 0; t < ms; t += 50) app.advance(50); };
const row = (w, s) => w.h?.find(h => h[0] === s.id);
const body = (w, s) => { const h = row(w, s); return h && { ...decodeMan(w.m, h[1], {}), i: h[1], y: h[3] }; };

test('a battle forms, shares a fight, relays shots, fills up and dissolves', async t => {
  const app = await fixture(t);
  const a = await seat(app, 2);
  assert.equal(a.view.shared.on, 1); assert.equal(a.view.shared.m.length, N_MEN * 11);
  await a.put([encodeOp(OP.SPAWN, 4, AT.base)]);
  const b = await seat(app, 3);
  assert.equal(b.roomId, a.roomId);
  await b.put([encodeOp(OP.SPAWN, 3, AT.base)]);
  let w = await until(a, w => body(w, b)?.st === ALIVE);
  const A = body(w, a), B = body(w, b);
  assert.ok(A.i < N_MEN / 2 && B.i >= N_MEN / 2);

  // walk both toward the middle in legal strides while shields wear off
  const walk = async (s, from, x) => {
    Object.assign(s.pose, { life: from.life, x: from.x, y: 6, z: 0 });
    while (Math.abs(s.pose.x - x) > 0.1) { s.pose.x += Math.max(-10, Math.min(10, x - s.pose.x)); await s.put(); }
  };
  await walk(a, A, -20); await walk(b, B, 20); run(app, 3000);
  await until(b, w => Math.abs(body(w, a).x + 20) < 0.2);

  const sent = await a.put([encodeOp(OP.HIT, B.i, B.life, WID.longbow, 40, 0)]);
  await a.put([], { n: sent.n, q: sent.q }); // a repeated batch applies once
  w = await until(b, w => row(w, b)[2] < 140);
  assert.equal(row(w, b)[2], 100);
  await a.put([encodeOp(OP.HIT, B.i, B.life, WID.longbow, 120, 0)]);
  w = await until(b, w => w.e.some(e => unpackEvent(e).type === 'kill' && unpackEvent(e).s === B.i));
  assert.equal(w.e.map(unpackEvent).find(e => e.type === 'kill' && e.s === B.i).by, A.i);
  assert.ok(row(w, a)[6] >= 100);

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, e: encodeShot({ w: WID.longbow, x: 0, y: 5, z: 0, vx: 100, vy: 0, vz: 0 }) } });
  const ev = await b.next('live.event');
  assert.equal(ev.seatId, a.id); assert.equal(ev.event.e[4], 1000);

  await a.put([], { p: [99999, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
  assert.equal((await a.next('error')).code, 'invalid');

  const rest = [];
  for (let i = 2; i < SEATS; i++) rest.push(await seat(app));
  assert.ok(rest.every(s => s.roomId === a.roomId)); assert.equal(rest.at(-1).view.members.length, SEATS);

  await b.leave(); run(app, 300);
  await until(a, w => w.on && !row(w, b));
  for (const s of [a, ...rest]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  const r = await a.guest.post('/boards/valor-v1/scores', { runId: randomUUID(), score: 12000, stats: {} });
  assert.equal(r.status, 200);
  const bad = await a.guest.post('/boards/valor-v1/scores', { runId: randomUUID(), score: T.maxScore + 1, stats: {} });
  assert.equal(bad.status, 422);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...blankSave(), xp: 3000, battles: 2, wins: 1 } } });
  assert.equal(sv.status, 200);
});
