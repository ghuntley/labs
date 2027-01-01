// The packaged hub running a real shared pit over websockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { MODE, SEATS, Mirror, seedOps, packPose } from '../../games/orc-gladiators/js/wire.js';
import { Arena, OP } from '../../games/orc-gladiators/js/sim.js';
import { blankSave, captureRun } from '../../games/orc-gladiators/js/save.js';

async function seat(app, c = 0) {
  const guest = await app.guest('/realtime/v1/games/orc-gladiators');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const roomId = view.roomId, id = view.members.find(m => m.playerId === guest.playerId).seatId;
  let seq = 0, n = 0;
  const raw = state => s.send({ t: 'room.state', roomId, seq: ++seq, state });
  const me = {
    ...s, guest, view, id, roomId, raw, gen: view.shared.gen, p: [0, 0, 0, 0, 1, 0],
    async put(q = [], o = {}) { n += q.length; const st = { g: me.gen, c, p: me.p, n, q, ...o }; raw(st); await s.control('ping'); app.advance(150); return st; },
    leave: () => s.control('room.leave', { roomId }),
  };
  return me;
}
const mirror = w => { const m = new Mirror(); m.apply(w); return m; };
const until = async (s, f) => (await s.next('room.snapshot', m => f(m.view.shared.on ? mirror(m.view.shared) : null, m.view.shared))).view.shared;
const run = (app, ms) => { for (let t = 0; t < ms; t += 50) app.advance(50); };

test('a warband forms, fights together, cheers, spills over and dissolves', async t => {
  const app = await fixture(t);
  const local = new Arena({ seed: 1, wave: 3 }), lh = local.addHero(2); lh.gold = 300;
  const a = await seat(app, 2);
  assert.equal(a.view.shared.on, 0);
  await a.put(seedOps(local, lh));
  const b = await seat(app, 0);
  assert.equal(b.roomId, a.roomId);
  await b.put();
  const w = await until(a, m => m); a.gen = b.gen = w.gen;
  let m = mirror(w);
  assert.equal(m.wave, 3); assert.equal(m.heroes.length, 4);
  const ha = m.heroes.find(h => h.owner === a.id), hb = m.heroes.find(h => h.owner === b.id);
  assert.equal(ha.cls, 2); assert.equal(hb.cls, 0); assert.equal(ha.gold, 300);

  const sent = await a.put([[OP.BUY, 2, 0]]);
  await a.put([], { n: sent.n, q: sent.q });
  m = mirror(await until(b, m => m?.unit(ha.id).draught > ha.draught));
  assert.equal(m.unit(ha.id).draught, ha.draught + 1);

  await a.put([[OP.READY, 1]]); await b.put([[OP.READY, 1]]);
  run(app, 3000);
  m = mirror(await until(a, m => m?.phase === 'fight' && m.foes.length > 1));
  const f = m.foes[0];
  a.p = packPose({ x: f.x * 0.6, z: f.z * 0.6, face: 0, warp: ha.warp });
  await a.put([[OP.USE, 0, f.id]]);
  run(app, 800);
  m = mirror(await until(b, m => m?.unit(ha.id).meter.dmg > 0));

  a.send({ t: 'live.event', roomId: a.roomId, event: { n: 1, k: 1 } });
  const ev = await b.next('live.event'); assert.equal(ev.seatId, a.id); assert.equal(ev.event.k, 1);

  await a.put([], { p: [99999, 0, 0, 0, 0, 0] });
  assert.equal((await a.next('error')).code, 'invalid');

  const more = []; for (let i = 2; i < SEATS; i++) { const s = await seat(app, i % 4); await s.put(); more.push(s); }
  m = mirror(await until(a, m => m?.heroes.filter(h => !h.bot).length === SEATS));
  const extra = await seat(app); assert.notEqual(extra.roomId, a.roomId);

  for (const s of [b, ...more]) await s.leave();
  run(app, 300);
  await until(a, (m, w) => !w.on && w.gen > a.gen);
  await a.leave(); await extra.leave();
  assert.equal(app.hub.counts().rooms, 0);

  assert.equal((await a.guest.post('/boards/glory-v1/scores', { runId: randomUUID(), score: 42000, stats: {} })).status, 200);
  assert.equal((await a.guest.post('/boards/glory-v1/scores', { runId: randomUUID(), score: 42001, stats: {} })).status, 422);
  const sv = await a.guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { ...blankSave(), far: 3, best: 42000, run: captureRun(local, lh) } } });
  assert.equal(sv.status, 200);
});
