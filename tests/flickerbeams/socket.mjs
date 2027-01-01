// The packaged hub running a real shared crossing over websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, OP, SEATS } from '../../games/flickerbeams/js/wire.js';
import { decode } from '../../games/flickerbeams/js/realm.js';
import { blankSave } from '../../games/flickerbeams/js/save.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/flickerbeams');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const raw = state => s.send({ t: 'room.state', roomId, seq: ++seq, state });
  const me = {
    ...s, guest, view, id, roomId, raw, gen: view.shared.gen, p: [3000, 3200, 0, 0, 5, 5, 0, 0, 0],
    async put(q = [], o = {}) {
      n += q.length;
      const st = { g: me.gen, n, q, p: me.p, ...o };
      raw(st); await s.control('ping'); app.advance(150);
      return st;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
  return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;
const run = (app, ms) => { for (let t = 0; t < ms; t += 50) app.advance(50); };

test('a crossing forms, shares a fight, relays flourishes, spills over and dissolves', async t => {
  const app = await fixture(t);
  const a = await seat(app);
  assert.equal(a.view.shared.on, 0);
  await a.put([[OP.LEDGER, 0, 0, 0, 1, 0]]);
  const b = await seat(app);
  assert.equal(b.roomId, a.roomId);
  assert.equal(b.view.shared.on, 1); assert.equal(b.view.shared.own, a.id);
  a.gen = b.gen;
  await b.put();
  run(app, 2500);
  const w = decode(await until(b, w => w.on && decode(w).foes.some(f => f.enc === 0 && f.st !== 'spawn')));
  const f = w.foes.find(f => f.enc === 0);
  const sent = await a.put([[OP.HIT, f.id, 50, 0, 0, 0]]);
  await a.put([], { n: sent.n, q: sent.q }); // a repeated batch applies once
  const hp = decode(await until(b, w => decode(w).foes.find(q => q.id === f.id)?.hp < f.hp)).foes.find(q => q.id === f.id).hp;
  assert.equal(hp, f.hp - 5);
  await b.put([[OP.HIT, f.id, 600, 0, 0, 0]]);
  const kill = (await until(a, w => w.on && w.e.some(e => e.type === 'kill'))).e.find(e => e.type === 'kill');
  assert.equal(kill.by, b.id); assert.deepEqual([...kill.c].sort(), [a.id, b.id]);

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, e: [0, 3000, 3200, 10, 1] } });
  const ev = await b.next('live.event');
  assert.equal(ev.seatId, a.id); assert.equal(ev.event.e[4], 1);

  await a.put([], { p: [99999, 0, 0, 0, 5, 5, 0, 0, 0] });
  assert.equal((await a.next('error')).code, 'invalid');

  const c = await seat(app), d = await seat(app), e = await seat(app);
  assert.equal(d.roomId, a.roomId); assert.notEqual(e.roomId, a.roomId);
  assert.equal(new Set(d.view.shared.crew.map(q => q[1])).size, SEATS);

  for (const s of [b, c, d]) await s.leave();
  run(app, 300);
  const solo = await until(a, w => !w.on && w.gen > a.gen);
  assert.equal(solo.led[3], 1);
  await a.leave(); await e.leave();
  assert.equal(app.hub.counts().rooms, 0);

  const r = await a.guest.post('/boards/radiance-v1/scores', { runId: randomUUID(), score: 42000, stats: {} });
  assert.equal(r.status, 200);
  const bad = await a.guest.post('/boards/radiance-v1/scores', { runId: randomUUID(), score: 42001, stats: {} });
  assert.equal(bad.status, 422);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...blankSave(), gun: 1, clr: 1, got: 1, best: 42000 } } });
  assert.equal(sv.status, 200);
});
