// Real sockets against the service. Needs REALTIME_ROOT or local node_modules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../realtime/helpers.mjs';
import { Game } from '../../games/music-tycoon/js/sim.js';
import { Link, MODE } from '../../games/music-tycoon/js/link.js';
import { encode } from '../../games/music-tycoon/js/save.js';
import { autoplay } from '../../games/music-tycoon/js/bot.js';

const path = '/realtime/v1/games/music-tycoon';
async function seat(app, seed) {
  const guest = await app.guest(path), s = await guest.socket();
  const { view } = await s.control('live.join', { mode: MODE });
  const g = autoplay(new Game({ seed, act: seed }), 30);
  const link = new Link(g); link.attach(view, guest.playerId);
  let seq = 0;
  const me = { ...s, g, link, view, guest,
    raw(state) { s.send({ t: 'room.state', roomId: view.roomId, seq: ++seq, state }); },
    async push() { me.raw(link.packet()); await s.control('ping'); app.advance(150); await me.sync(); },
    async sync() { app.advance(150); await s.control('ping'); let v = (await s.next('room.snapshot')).view; while (s.queue.some(q => q.t === 'room.snapshot')) v = (await s.next('room.snapshot')).view; link.attach(v, guest.playerId); return v; },
  };
  return me;
}

test('two careers share a chart, hype and feature each other', async t => {
  const app = await fixture(t);
  const a = await seat(app, 1), b = await seat(app, 2);
  assert.equal(a.view.roomId, b.view.roomId);
  for (const p of [a, b]) { await p.push(); await p.push(); }
  await a.sync();
  assert.equal(a.link.humans, 1);
  const song = { ...a.g.s.songs.at(-1), score: 96, seed: 4242 };
  const cashB = b.g.s.cash;
  a.link.release(song, { id: b.link.me, name: 2 });
  await a.push(); await b.sync();
  const e = b.link.chart.find(e => e.by === a.link.me);
  assert.equal(e.s[2], 4242); assert.equal(e.fn, 2);
  assert.ok(b.g.s.cash > cashB, 'feature royalty arrived');
  assert.ok(b.link.hype(e.n).ok); await b.push(); await a.sync();
  assert.ok(a.link.events.some(e => e.type === 'pay' && e.kind === 'hyped'));
  a.raw({ ...a.link.state(), a: 'free text' });
  assert.equal((await a.next('error')).code, 'invalid');
  for (let i = 3; i <= 6; i++) await seat(app, i);
  const spill = await seat(app, 7);
  assert.notEqual(spill.view.roomId, a.view.roomId);
});

test('career checkpoints and legacy scores are accepted', async t => {
  const app = await fixture(t), guest = await app.guest(path);
  const g = autoplay(new Game({ seed: 5 }), 400);
  const put = await guest.call('/saves/auto', { method: 'PUT', version: 0, body: { schemaVersion: 1, data: { best: g.legacy, careers: 1, run: encode(g.s) } } });
  assert.equal(put.status, 200);
  const bad = await guest.call('/saves/auto', { method: 'PUT', version: 1, body: { schemaVersion: 1, data: { best: 1, careers: 1, run: 'nope!' } } });
  assert.equal(bad.status, 422);
  const res = await guest.post('/boards/legacy-v1/scores', { runId: randomUUID(), score: g.legacy, stats: {} });
  assert.equal(res.status, 200);
});
