// The shared firm over real sockets. Run with REALTIME_ROOT pointing at the packaged hub.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from '../realtime/helpers.mjs';
import { CMD, LOG, truthOf } from '../../games/tax-advisor/src/firm.js';
import { F } from '../../games/tax-advisor/src/tuning.js';

async function seat(app) {
  const guest = await app.guest('/realtime/v1/games/tax-advisor');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: 'firm-v1' });
  const me = view.members.find(m => m.playerId === guest.playerId).seatId;
  let n = 0, seq = 0; const q = [];
  return { ...s, me, view, roomId: view.roomId,
    async cmd(...c) {
      q.push(c); n++; if (q.length > F.queueSize) q.shift();
      s.send({ t: 'room.state', roomId: view.roomId, seq: ++seq, state: { n, q, t: 5, d: 0, a: 1 } });
      await s.control('ping'); app.advance(800);
    },
    until: async f => (await s.next('room.snapshot', m => f(m.view.shared))).view.shared };
}
const say = c => (truthOf(c) ? 1 : 0);

test('two advisors share damage, passes and surges; a fifth spills over', async t => {
  const app = await fixture(t);
  const a = await seat(app), b = await seat(app);
  assert.equal(a.roomId, b.roomId);
  const hp = b.view.shared.hp;
  assert.equal(hp, F.waveHp + F.waveHpPerSeat);
  await a.cmd(CMD.VERDICT, 0, say(0));
  await b.until(w => w.hp === hp - 1);
  await a.cmd(CMD.VERDICT, 1, 1 - say(1));
  await b.until(w => w.log.some(l => l[1] === LOG.MISS));
  await a.cmd(CMD.PASS, 7, 0);
  const w = await b.until(w => w.passes.length === 1);
  assert.equal(w.passes[0].to, b.me);
  await b.cmd(CMD.RESOLVE, w.passes[0].id, say(7));
  await a.until(w => w.log.some(l => l[1] === LOG.ASSIST && l[3] === a.me));
  for (let i = 0; i < 4; i++) { app.advance(5000); await a.control('ping'); await b.control('ping'); }
  await a.until(w => w.surgeEnd > 0);
  b.send({ t: 'room.state', roomId: b.roomId, seq: 99, state: { n: 99, q: [], t: 5, d: 0, a: 1, hp: 0 } });
  assert.equal((await b.next('error')).code, 'invalid');
  await seat(app); await seat(app);
  const e = await seat(app);
  assert.notEqual(e.roomId, a.roomId);
  await b.control('room.leave', { roomId: b.roomId });
  await a.until(w => w.players.length === 3);
});
