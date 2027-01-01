// Drives the real hub over websockets: REALTIME_ROOT=... node --test tests/atomic-bomberman/socket.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from '../realtime/helpers.mjs';
import { LIVE_MODE, ROOM_MODE, packAction, packConfig, A_BOMB } from '../../games/atomic-bomberman/core/wire.js';

const path = '/realtime/v1/games/atomic-bomberman';
async function client(app) {
  const guest = await app.guest(path), s = await guest.socket();
  let seq = 0, n = 0;
  const c = { ...s, guest,
    async enter(t, o) { const r = await s.control(t, o); assert.ok(r.view, JSON.stringify(r)); c.view = r.view; return r.view; },
    send(state) { s.send({ t: 'room.state', roomId: c.view.roomId, seq: ++seq, state }); },
    async pump(ms, pick) { await s.control('ping'); for (let t = 0; t < ms; t += 100) { app.advance(100); if (pick) c.send(pick()); await new Promise(r => setTimeout(r, 4)); } app.advance(250); await s.control('ping'); app.advance(250); },
    last(get) { const all = s.queue.filter(m => m.t === 'room.snapshot'); return get(all.at(-1)?.view ?? c.view); },
    act(v, i, kind) { const row = v.p[i]; const cell = Math.round(row[1] / 100) * 15 + Math.round(row[0] / 100);
      return { r: v.s, e: row[10], x: row[0], y: row[1], f: 1, n: kind === undefined ? n : ++n, a: kind === undefined ? [] : [packAction(kind, cell, 1)] }; },
  };
  return c;
}
const idle = { r: 0, e: 0, x: 0, y: 0, f: 0, n: 0, a: [] };

test('live arena: waits alone, starts for two, shares bombs, rejects junk', async t => {
  const app = await fixture(t);
  const a = await client(app), b = await client(app);
  const va = await a.enter('live.join', { mode: LIVE_MODE });
  assert.equal(va.shared.m, null);
  const vb = await b.enter('live.join', { mode: LIVE_MODE });
  assert.equal(vb.roomId, va.roomId); assert.equal(vb.shared.m.p.length, 10);
  await a.pump(2000);
  const get = v => v.shared.m;
  let v = a.last(get); assert.equal(v.ph, 1);
  a.send(a.act(v, 0, A_BOMB)); await a.pump(300);
  v = b.last(get); assert.ok(v.b.some(row => row[1] === 0), 'peer sees the bomb');
  a.send({ ...idle, n: 5, score: 99 }); assert.equal((await a.next('error')).code, 'invalid');
  await a.pump(3000);
  v = b.last(get); assert.notEqual((v.p[0][2] >> 2) & 3, 0, 'standing on your bomb is fatal');
  await b.control('room.leave', { roomId: vb.roomId });
  await a.pump(200);
  assert.ok(a.last(get).p[1][3] & 512, 'a bot takes the empty seat');
  await a.control('room.leave', { roomId: va.roomId });
  assert.equal(app.hub.counts().rooms, 0);
});

test('private room: host config, refereed play, forfeit', async t => {
  const app = await fixture(t);
  const a = await client(app), b = await client(app);
  const va = await a.enter('room.create', { mode: ROOM_MODE });
  await b.enter('room.join', { mode: ROOM_MODE, code: va.code });
  await a.control('room.start', { roomId: va.roomId });
  app.advance(3100);
  await a.next('room.snapshot', m => m.view.phase === 'running');
  a.send(packConfig({ arena: 4, scheme: 0, wins: 1, roundSec: 60, walls: 3, ghosts: true, revive: true, teams: false, level: 0, seats: 4 }));
  await a.pump(2200, () => idle);
  const get = v => v.match;
  let v = b.last(get); assert.equal(v.me, 2); assert.equal(v.m.ar, 4); assert.equal(v.m.p.length, 4);
  b.send(b.act(v.m, 1, A_BOMB)); await b.control('ping'); await a.pump(300, () => idle);
  assert.ok(a.last(get).m.b.some(row => row[1] === 1));
  await b.control('room.leave', { roomId: va.roomId });
  await a.pump(200, () => idle);
  assert.ok(a.last(get).m.p[1][3] & 512);
});
