// The packaged hub running a real sortie over websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import * as L from '../../games/afterburner/js/rules.js';

const { OP, R } = L;
async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/afterburner');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: 'sortie-v1' });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0, k = view.shared.n;
  const raw = state => s.send({ t: 'room.state', roomId, seq: ++seq, state });
  const base = { x: 0, y: 0, z: 0, r: 0, f: 0, g: 0, s: 0 };
  return {
    ...s, guest, view, id, roomId, raw,
    async put(q = [], o = {}) {
      if (q[0]?.[0] === OP.CLAIM) k = q[0][1];
      n += q.length;
      const st = { ...base, k, n, q, ...o };
      raw(st); await s.control('ping'); app.advance(150);
      return st;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;
const pilot = (w, id) => w.p.find(p => p.s === id);

test('sortie forms, shares damage and credit, relays salvos, spills over and dissolves', async t => {
  const app = await fixture(t);
  const a = await seat(app);
  assert.equal(a.view.shared.p.length, 3);
  assert.equal(a.view.shared.fresh, 1);
  await a.put([[OP.CLAIM, 1, 60]]);
  await until(a, w => w.n === 1);
  const b = await seat(app);
  assert.equal(b.roomId, a.roomId);
  const w = b.view.shared;
  assert.deepEqual(w.p.map(p => p.s), [a.id, b.id]);

  const list = L.schedule(w.seed, w.n), now = (app.now() - w.t0) / 1000;
  const e = list.find(e => e.t < now && e.t + e.life > now + 3);
  const sent = await a.put([[OP.HIT, e.id, 10]]);
  await until(b, w => L.find(w, e.id));
  await a.put([], { n: sent.n, q: sent.q }); // a repeated batch applies once
  await b.put([[OP.HIT, e.id, 200]]);
  const after = await until(a, w => pilot(w, b.id).k === 1);
  assert.equal(pilot(after, a.id).a, 1);
  assert.equal(pilot(after, b.id).x, 1);
  assert.equal(after.down, 1);

  await a.put([[OP.SAVE, 0, pilot(after, b.id).c]]);
  await until(b, w => pilot(w, b.id).r === 1);

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, m: [e.id] } });
  const ev = await b.next('live.event');
  assert.equal(ev.seatId, a.id);
  assert.deepEqual(ev.event.m, [e.id]);

  await a.put([], { x: 99999 });
  assert.equal((await a.next('error')).code, 'invalid');

  const c = await seat(app), d = await seat(app), f = await seat(app);
  assert.equal(d.roomId, a.roomId);
  assert.notEqual(f.roomId, a.roomId);
  assert.equal(new Set(d.view.shared.p.map(p => p.c)).size, R.seats);

  for (let i = 0; i < 8; i++) { app.advance(10000); for (const s of [a, b, c, d, f]) await s.control('ping'); }
  await until(b, w => w.n === 2);

  for (const s of [b, c, d]) await s.leave();
  await until(a, w => w.p.length === 3 && w.p[1].s < 0);
  await a.leave(); await f.leave();
  assert.equal(app.hub.counts().rooms, 0);

  const r = await a.guest.post('/boards/sortie-v1/scores', { runId: randomUUID(), score: 42000, stats: {} });
  assert.equal(r.status, 200);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { best: 42000, unlocked: 2, kills: 80, sorties: 1, wins: 0 } } });
  assert.equal(sv.status, 200);
});
