// Real sockets against the packaged service. Needs REALTIME_ROOT (or local node_modules).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from '../realtime/helpers.mjs';
import { Game } from '../../games/fire-season/src/sim.js';
import { Link, MODE } from '../../games/fire-season/src/link.js';

async function seat(app, run) {
  const guest = await app.guest('/realtime/v1/games/fire-season');
  const s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const g = new Game({ seed: run }); g.hr = null;
  const link = new Link(g, run);
  link.apply(view, guest.playerId);
  let seq = 0;
  const me = {
    ...s, g, link, view, guest,
    raw(state) { s.send({ t: 'room.state', roomId: view.roomId, seq: ++seq, state }); },
    async push() { me.raw(link.packet()); await s.control('ping'); app.advance(150); },
    async until(fn) { const m = await s.next('room.snapshot', m => fn(m.view)); link.apply(m.view, guest.playerId); return m.view; },
  };
  return me;
}

test('two shires meet, trade aid and spill over at capacity', async t => {
  const app = await fixture(t);
  const a = await seat(app, 1), b = await seat(app, 2);
  assert.equal(a.view.roomId, b.view.roomId);
  for (const s of [a, b]) { s.g.startDay(); await s.push(); }
  await a.until(v => v.shared.links.length === 1 && v.members.every(m => m.state));
  await b.until(v => v.shared.links.length === 1 && v.members.every(m => m.state));
  const k = a.g.sides.findIndex(s => s.live);
  assert.ok(a.g.sendAid(k, 0).ok);
  a.link.sendAid(k, 0);
  await a.push();
  await b.until(v => v.shared.aid.length === 1);
  assert.equal(b.g.stats.aidIn, 1);
  app.advance(100); app.advance(6500);
  const v = await a.until(v => v.shared.fronts.length === 1);
  assert.ok(a.link.joint, JSON.stringify(v.shared.fronts));
  a.raw({ ...a.link.packet(), cash: 1e9 });
  assert.equal((await a.next('error')).code, 'invalid');
  await seat(app, 3); await seat(app, 4);
  const e = await seat(app, 5);
  assert.notEqual(e.view.roomId, a.view.roomId);
  await b.control('room.leave', { roomId: b.view.roomId });
  await a.until(v => v.members.length === 3);
});
