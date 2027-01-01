// The packaged hub running a real shared cove over websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import * as Tide from '../../games/html-fishgame/js/tide.js';
import { blankSave } from '../../games/html-fishgame/js/save.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/html-fishgame');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: Tide.MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0;
  const raw = state => s.send({ t: 'room.state', roomId, seq: ++seq, state });
  const me = {
    ...s, guest, view, id, roomId, raw, st: { p: [0, 200, 10, 0, 0, 100, 0, 0, 0, 0, 0], f: [], n: 0, h: [], a: 0 },
    async put(o = {}) {
      me.st = { ...me.st, ...o, ...(o.h ? { n: me.st.n + 1 } : {}) };
      raw(me.st); await s.control('ping'); app.advance(150); return me.st;
    },
    leave: () => s.control('room.leave', { roomId }),
  };
  return me;
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;
const run = (app, ms) => { for (let t = 0; t < ms; t += 50) app.advance(50); };

test('a cove forms, shares fights and King Krab, relays flourishes, spills over and dissolves', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(b.roomId, a.roomId); assert.equal(a.view.shared.tide, 0);
  const key = a.id * 4;
  await a.put({ f: [5, 1, 0, 180, 0, 4] });
  const hit = await b.put({ h: [key, 5, 300] });
  b.raw(hit); await b.control('ping'); app.advance(150); // a repeated batch applies once
  assert.equal((await until(a, w => w.foes[key]?.[1] < 1000)).foes[key][1], 700);
  await a.put({ h: [key, 5, 800] });
  const w = await until(b, w => w.kills.length);
  assert.deepEqual(w.kills[0].slice(1), [key, 5, 1, a.id, [b.id, a.id]]);

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, k: 1, d: [2] } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.d[0], 2);

  for (let i = 1; i <= Tide.TIDE_MAX / 3; i++) await a.put({ a: i * 3 });
  const raid = (await until(b, w => w.raid)).raid;
  run(app, Tide.RAID_WARN_MS + 200);
  for (let i = 0; i < 6; i++) { await b.put({ h: [0, raid.id, 400] }); run(app, 200); }
  const done = await until(a, w => w.last);
  assert.equal(done.last.won, 1); assert.deepEqual(done.last.by, [b.id]);

  await a.put({ p: [99999, 0, 0, 0, 0, 100, 0, 0, 0, 0, 0] });
  assert.equal((await a.next('error')).code, 'invalid');

  const more = []; for (let i = 2; i <= Tide.SEATS; i++) more.push(await seat(app));
  assert.equal(more.at(-2).roomId, a.roomId); assert.notEqual(more.at(-1).roomId, a.roomId);
  for (const s of [a, b, ...more]) await s.leave();
  assert.equal(app.hub.counts().rooms, 0);

  const r = await a.guest.post('/boards/haul-v1/scores', { runId: randomUUID(), score: 4200, stats: {} });
  assert.equal(r.status, 200);
  const bad = await a.guest.post('/boards/haul-v1/scores', { runId: randomUUID(), score: -1, stats: {} });
  assert.ok(bad.status >= 400);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...blankSave(), c: 50, e: 80, r: 80 } } });
  assert.equal(sv.status, 200);
  const no = await a.guest.call('/saves/auto', { method: 'PUT', version: 1, body: { schemaVersion: 1, data: { ...blankSave(), c: 500 } } });
  assert.ok(no.status >= 400);
});
