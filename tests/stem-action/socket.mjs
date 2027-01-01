// The packaged hub running a real squad over websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { OP, PH, isOpen, ALLY_ID } from '../../games/stem-action/js/world.js';
import { MODE, encodeCmd, encodePose, decodeWorld, blankMirror } from '../../games/stem-action/js/wire.js';
import { bestMove } from '../../games/stem-action/js/math.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/stem-action');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const me = { ...s, guest, view, id, roomId, at: { x: 0, z: 6, face: 0, hp: 100 }, downs: 0,
    raw(state) { s.send({ t: 'room.state', roomId, seq: ++seq, state }); },
    async put(cmds = []) { n += cmds.length; const st = { p: encodePose(me.at, me.downs, 0, 1, 0), n, q: cmds.map(encodeCmd) }; me.raw(st); await s.control('ping'); app.advance(100); return st; },
    leave: () => s.control('room.leave', { roomId }) };
  return me;
}
const until = async (app, s, f, tries = 400) => {
  for (let i = 0; i < tries; i++) {
    app.advance(100); await new Promise(r => setTimeout(r, 4));
    if (i % 100 === 99) await s.control('ping');
    const snaps = s.queue.filter(m => m.t === 'room.snapshot');
    for (let k = s.queue.length - 1; k >= 0; k--) if (s.queue[k].t === 'room.snapshot') s.queue.splice(k, 1);
    const last = snaps[snaps.length - 1]; if (last) { const m = decodeWorld(last.view.shared, blankMirror()); if (f(m, last.view.shared)) return m; }
  }
  throw new Error('condition never met');
};

test('a squad forms, shares an arena, credits answers, revives, spills over and dissolves', async t => {
  const app = await fixture(t);
  const a = await seat(app);
  assert.equal(a.view.shared.pl.length, 2); assert.equal(a.view.shared.pl[1][0], ALLY_ID);
  await a.put([[OP.CLAIM, 1, 0]]);
  await until(app, a, m => m.stage === 1);
  const b = await seat(app);
  assert.equal(b.roomId, a.roomId); assert.deepEqual(b.view.shared.pl.map(p => p[0]), [a.id, b.id]);

  let m = await until(app, a, m => m.phase === PH.FIGHT && m.foes.some(f => isOpen(f) && f.core.par === 1));
  const f = m.foes.find(f => isOpen(f) && f.core.par === 1);
  const sent = await a.put([[OP.FIRE, f.id, f.core.o.indexOf(bestMove(f.core)), f.core.v]]);
  a.raw(sent); // a repeated batch applies once
  m = await until(app, b, m => m.players.get(a.id).solves === 1);
  assert.ok(m.players.get(a.id).score > 0); assert.ok(!m.foes.some(o => o.id === f.id));

  b.downs = 1; b.at.hp = 0; await b.put();
  await until(app, a, m => m.players.get(b.id).down);
  await until(app, a, m => !m.players.get(b.id).down);
  m = await until(app, b, m => m.players.get(b.id).up === 1);

  a.raw({ p: [0, 0, 0, 0, 0, 0, 0, 0], n: 99, q: [[OP.HIT, 1, 100000]] });
  assert.equal((await a.next('error')).code, 'invalid');

  const c = await seat(app), d = await seat(app), e = await seat(app);
  assert.equal(d.roomId, a.roomId); assert.notEqual(e.roomId, a.roomId);
  for (const s of [b, c, d]) await s.leave();
  await until(app, a, m => m.players.size === 2 && m.players.has(ALLY_ID));
  await a.leave(); await e.leave();
  assert.equal(app.hub.counts().rooms, 0);

  assert.equal((await a.guest.post('/boards/stage-v1/scores', { runId: randomUUID(), score: 12000, stats: {} })).status, 200);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { best: 12000, squad: 0, solves: 9, runs: 1, bosses: 0, stars: '700000000000' } } });
  assert.equal(sv.status, 200);
});
