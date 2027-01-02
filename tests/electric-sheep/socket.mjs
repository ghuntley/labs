// The packaged hub running a shared checkpoint over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import * as N from '../../games/electric-sheep/core/net.js';
import { respond } from '../../games/electric-sheep/core/vk.js';
import { sheetFor } from '../../games/electric-sheep/core/rpg.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/electric-sheep');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: N.MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0; const st = N.blankState();
  return { ...s, guest, view, id, roomId,
    async put(o) { Object.assign(st, o); s.send({ t: 'room.state', roomId, seq: ++seq, state: { ...st } }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;
const wait = (app, ms) => { for (let t = 0; t < ms; t += 250) app.advance(250); };

test('two hunters question one traveller and vote', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(b.roomId, a.roomId); assert.equal(a.view.shared.ph, 0);
  await a.put({ c: 4 });
  await until(b, (w, v) => v.members.some(m => m.state?.c === 4));
  await a.put({ c: 0, a: N.ACT.WEDGE }); await b.put({ a: N.ACT.WEDGE });
  let w = await until(a, w => w.ph === 1 && w.p.length === 2 && w.p.every(p => p[0] > 0));
  const c = N.caseFor(w), r = w.r;
  wait(app, 1750);
  for (let i = 0; i < 3; i++) {
    const who = i % 2 ? b : a;
    await who.put({ r, q: i + 2 });
    w = await until(a, w => w.qs.length === i + 1);
    wait(app, N.gapFor(c.questions[i + 1]) + 250);
  }
  const m = w.qs.map(([i]) => N.MARK_IDS.indexOf(respond(c, c.questions[i]).kind)).join(''), v = c.truth === 'human' ? 1 : 2;
  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, k: 2 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.k, 2);
  await a.put({ q: 0, m, v }); await b.put({ q: 0, m, v: 3 - v });
  w = await until(b, w => w.ph === 2);
  assert.equal(w.t, v); assert.ok(w.p.find(p => p[0] === a.id)[1] > 0); assert.equal(w.p.find(p => p[0] === b.id)[1], 0);
  wait(app, N.W.revealMs + 500);
  await until(a, w => w.r === r + 1 && w.ph === 1);
  await b.put({ v: 9 }); assert.equal((await b.next('error')).code, 'invalid');
  await a.leave();

  const res = await a.guest.post(`/boards/${N.MODE}/scores`, { runId: randomUUID(), score: 1200, stats: {} });
  assert.equal(res.status, 200);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: sheetFor(12) } });
  assert.equal(sv.status, 200);
});
