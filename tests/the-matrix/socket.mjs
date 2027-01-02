// The packaged hub running all three live modes over real websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { LINK, SPAR, SIEGE, BOARD_STORY, BOARD_SIEGE, NET, blankSave, packPose, waveSize } from '../../games/the-matrix/core/net.js';

async function seat(app, mode) {
  const guest = await app.guest('/realtime/v1/games/the-matrix'), s = await guest.socket();
  const { view } = await s.control('live.join', { mode });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId; let seq = 0;
  return { ...s, guest, view, id, roomId,
    async put(state) { s.send({ t: 'room.state', roomId, seq: ++seq, state }); await s.control('ping'); app.advance(150); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;
const wait = (app, ms) => { for (let t = 0; t < ms; t += 500) app.advance(500); };
const p = packPose([0, 0, 0, 0, 0, 0, 0, 1, 0]);

test('broadcast shares charge and damage, relays signals, dissolves', async t => {
  const app = await fixture(t), st = o => ({ k: 40, m: 9, p, f: 0, c: 0, n: 0, h: [], ...o });
  const a = await seat(app, LINK), b = await seat(app, LINK);
  assert.equal(a.roomId, b.roomId); assert.equal(b.view.shared.goal, NET.chargeBase + NET.chargePerSeat);
  await a.put(st()); await b.put(st());
  await a.put(st({ c: 40, n: 1, h: [2, 300] })); await b.put(st({ c: 40 }));
  await until(a, w => w.charge === 80 && w.seats[a.id].d[2] === 300);
  wait(app, 6000); await a.put(st({ c: 80, n: 1 }));
  assert.equal((await until(b, w => w.surges === 1)).by, a.id);
  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, k: 2 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id);
  await a.put(st({ c: 1 })); assert.equal((await a.next('error')).code, 'invalid');
  await b.leave(); await until(a, w => w.goal === NET.chargeBase && !w.seats[b.id]); await a.leave();
  assert.equal(app.hub.counts().rooms, 0);
  for (const board of [BOARD_STORY, BOARD_SIEGE]) assert.equal((await a.guest.post(`/boards/${board}/scores`, { runId: randomUUID(), score: 4200, stats: {} })).status, 200);
  assert.equal((await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: blankSave() } })).status, 200);
});

test('sparring pairs two players and referees a round', async t => {
  const app = await fixture(t), st = o => ({ r: 0, p, f: 0, n: 0, h: [], ...o });
  const a = await seat(app, SPAR), b = await seat(app, SPAR);
  await a.put(st()); await b.put(st());
  const w = await until(a, w => w.ph === 1); wait(app, NET.readyMs); await until(a, w => w.ph === 2);
  for (let n = 1; n <= 12; n++) { await a.put(st({ r: w.r, n, h: [0, 160] })); wait(app, 2000); }
  const end = await until(b, w => w.ph === 3); assert.equal(end.win, a.id); assert.equal(end.seats[b.id].hp, 0);
  await b.leave(); await until(a, w => w.ph === 0); await a.leave();
});

test('siege shares a wave', async t => {
  const app = await fixture(t), st = o => ({ r: 0, p, f: 0, n: 0, h: [], ...o });
  const a = await seat(app, SIEGE), b = await seat(app, SIEGE);
  await a.put(st()); await b.put(st());
  const w = await until(b, w => w.ph === 1); assert.equal(w.foes.length, waveSize(0, 2));
  const all = w.foes.map((_, i) => [i, 1000]);
  await a.put(st({ r: w.r, n: 1, h: all.slice(0, 4).flat() })); await b.put(st({ r: w.r, n: 1, h: all.slice(4).flat() }));
  await until(a, w => w.ph === 2); wait(app, NET.breakMs); await until(b, w => w.wave === 1 && w.ph === 1);
  await a.leave(); await b.leave();
});
