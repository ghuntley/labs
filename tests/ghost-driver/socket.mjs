// The packaged hub running a real heat over websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import * as L from '../../games/ghost-driver/js/rules.js';

const { OP, R } = L;
async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/ghost-driver');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: 'pack-v1' });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const raw = state => s.send({ t: 'room.state', roomId, seq: ++seq, state });
  return {
    ...s, guest, view, id, roomId,
    async put(q = [], o = {}) {
      n += q.length;
      const st = { h: view.shared.h, o: 0, x: 0, v: 720, f: 0, s: 0, k: 0, c: [], n, q, ...o };
      raw(st); await s.control('ping'); app.advance(150);
      return st;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;
const row = (w, id) => w.rows.find(r => r.id === id);

test('a heat forms, shares relics and the Enforcer, spills over and dissolves', async t => {
  const app = await fixture(t);
  const a = await seat(app);
  assert.equal(a.view.shared.fresh, 1);
  const seed = 4242, e = L.enforcer(seed, 0);
  await a.put([[OP.CLAIM, seed, e.ms + 1000]]);
  const w = await until(a, w => w.seed === seed);
  const b = await seat(app);
  assert.equal(b.roomId, a.roomId);
  await b.put([], { s: 100 });

  const ri = [...Array(R.relics).keys()].find(i => Math.abs(L.relic(seed, i).ms - (app.now() - w.t0)) < 1500);
  await a.put([[OP.RELIC, ri, 0]]);
  await until(b, w => w.rel[ri] === a.id);

  const sent = await a.put([[OP.HIT, 0, 0]]);
  await until(b, w => w.enf[0].max > 0);
  app.advance(R.hitGapMs);
  await a.put([], { n: sent.n, q: sent.q }); // a repeated batch applies once
  for (let i = 1; i < L.enforcerHp(b.view.shared); i++) { await b.put([[OP.HIT, 0, 0]]); app.advance(R.hitGapMs); }
  const after = await until(a, w => w.enf[0].dead === b.id);
  assert.equal(row(after, a.id).b, R.relicScore + R.enforcerHit + R.enforcerAssist);

  await b.put([[OP.COVER, a.id, 0]]);
  await until(a, w => row(w, b.id)?.cov === 1);
  await a.put([], { x: 99999 });
  assert.equal((await a.next('error')).code, 'invalid');

  const rest = [];
  for (let i = 0; i < 5; i++) rest.push(await seat(app));
  assert.equal(rest[3].roomId, a.roomId);
  assert.notEqual(rest[4].roomId, a.roomId);
  const all = [a, b, ...rest];
  for (let i = 0; i < 12; i++) { app.advance(10000); for (const s of all) await s.control('ping'); }
  await until(b, w => w.h === 2);
  for (const s of all) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  const r = await a.guest.post('/boards/escape-v1/scores', { runId: randomUUID(), score: 420000, stats: {} });
  assert.equal(r.status, 200);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { best: 420000, heat: 0, unlocked: 4, takedowns: 40, runs: 1, escapes: 1, wins: 0 } } });
  assert.equal(sv.status, 200);
});
