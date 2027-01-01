// The packaged hub refereeing a real cove over websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { CMD } from '../../games/monkey-island/js/cove.js';
import { COVE } from '../../games/monkey-island/js/tuning.js';
import { fresh } from '../../games/monkey-island/js/state.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/monkey-island');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: 'cove-v1' });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const raw = o => s.send({ t: 'room.state', roomId, seq: ++seq, state: { r: 0, x: 500, y: 800, d: 1, a: 0, p: 2, g: 2, k: 3, n, c: [0, 0, 0, 0], ...o } });
  return { ...s, guest, view, id, roomId, raw,
    async cmd(c, x = 0, y = 0, z = 0) { raw({ n: ++n, c: [CMD[c], x, y, z] }); await s.control('ping'); app.advance(120); },
    leave: () => s.control('room.leave', { roomId }) };
}
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared, m.view))).view.shared;

test('two guests meet, duel, trade a hint and part', async t => {
  const app = await fixture(t), a = await seat(app), b = await seat(app), by = { [a.id]: a, [b.id]: b };
  assert.equal(a.roomId, b.roomId);
  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, e: 1 } });
  assert.deepEqual((await b.next('live.event')).event, { n: 1, e: 1 });
  await a.cmd('bottle', 1);
  const w = await until(b, w => w.bottles.length === 1);
  await b.cmd('thank', w.bottles[0].id);
  await until(a, w => w.players[0].thanks === 1);

  await a.cmd('invite', b.id); await b.cmd('accept', a.id);
  app.advance(COVE.introMs);
  let d = (await until(a, w => w.duels[0]?.phase === 'attack')).duels[0];
  while (d.phase !== 'done') {
    const att = by[d.p[d.att]], def = by[d.p[1 - d.att]], turn = d.turn;
    await att.cmd('pick', d.id, turn, d.opts[0]);
    d = (await until(def, w => w.duels[0]?.turn > turn)).duels[0];
    await def.cmd('pick', d.id, d.turn, def === a ? d.jab : d.opts.find(i => i !== d.jab));
    app.advance(COVE.revealMs);
    d = (await until(a, w => w.duels[0]?.turn > turn + 1 && w.duels[0].phase !== 'reveal')).duels[0];
  }
  assert.equal(d.p[d.win], a.id);
  await a.cmd('invite', b.id); await b.cmd('accept', a.id);
  await b.leave();
  await until(a, w => w.players.length === 1 && w.duels[0].why === 'left');
  a.raw({ n: 99, c: [1, 2, 3], text: 'no' });
  assert.equal((await a.next('error')).code, 'invalid');
  await a.leave();
  assert.equal(app.hub.counts().rooms, 0);

  assert.equal((await a.guest.post('/boards/renown-v1/scores', { runId: randomUUID(), score: 4300, stats: {} })).status, 200);
  const save = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { best: 4300, run: { ...fresh(), f: [0xffffffff, 3] }, wins: 1 } } });
  assert.equal(save.status, 200);
});

test('eight pirates share one cove, each in their own colours', async t => {
  const app = await fixture(t), all = [];
  for (let i = 0; i < 8; i++) all.push(await seat(app));
  assert.equal(new Set(all.slice(0, 8).map(s => s.roomId)).size, 1);
  assert.equal(new Set(all[7].view.shared.players.map(p => p.look)).size, 8);
});
