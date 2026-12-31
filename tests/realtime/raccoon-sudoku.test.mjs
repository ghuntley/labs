import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers.mjs';
import { solve } from '../../games/raccoon-sudoku/js/sudoku.js';
import { rules } from '../../games/raccoon-sudoku/js/tuning.js';

const path = '/realtime/v1/games/raccoon-sudoku';
const queue = { mode: 'quick-v1' };
const invite = { mode: 'battle-v1' };

test('queue pairs only searching guests; hostless countdown seals at eight and fresh queues expire', async t => {
  const app = await fixture(t);
  const sockets = [];
  for (let i = 0; i < 8; i++) {
    const s = await (await app.guest(path)).socket();
    const { view } = await s.control('room.create', queue);
    assert.equal(view.members.length, i + 1);
    assert.equal(view.code, undefined);
    assert.equal(view.ownerId, undefined);
    assert.equal(view.match, undefined);
    sockets.push(s);
  }
  app.advance(rules.gatherMs - 1);
  assert.equal(sockets[7].queue.length, 0);
  app.advance(1);
  const { view } = await sockets[7].next('room.snapshot', m => m.view.phase === 'countdown');
  assert.ok(!view.match);
  app.advance(3000);
  const starts = await Promise.all(sockets.map(socket => socket.next('room.snapshot', m => m.view.phase === 'running')));
  assert.deepEqual(starts.map(s => s.view.match.me), [0,1,2,3,4,5,6,7]);
  for (const { view } of starts) {
    assert.equal(view.match.players.length, 8);
    assert.ok(view.match.players.every(p => p.radar === null || p.radar === '?'.repeat(81)));
    assert.ok(solve([...view.match.grid].map(Number)));
  }
  await sockets[0].control('room.leave', { roomId: view.roomId });
  const fresh = await sockets[0].control('room.create', queue);
  assert.notEqual(fresh.view.roomId, view.roomId);
  app.advance(rules.searchMs);
  assert.equal((await sockets[0].next('room.closed')).reason, 'expired');
});

test('invite: private projections, ordered commands, corruption rejected, resume, forfeit and result', async t => {
  const app = await fixture(t);
  const a = await (await app.guest(path)).socket(), guest = await app.guest(path), b = await guest.socket();
  const { view: { roomId, code } } = await a.control('room.create', invite);
  const c = await (await app.guest(path)).socket();
  const quick = await c.control('room.create', queue);
  assert.notEqual(quick.view.roomId, roomId);
  assert.equal((await b.control('room.join', { ...invite, code })).view.members.length, 2);
  assert.equal((await b.control('room.start', { roomId })).code, 'forbidden');
  await a.control('room.start', { roomId });
  app.advance(3000);
  const started = s => s.next('room.snapshot', m => !!m.view.match).then(m => m.view.match);
  const [own, other] = await Promise.all([started(a), started(b)]);
  assert.notEqual(own.grid, other.grid);
  const cell = own.grid.indexOf('0'), digit = solve([...own.grid].map(Number))[cell];
  const packet = { t: 'room.state', roomId, seq: 1, state: { kind: 'place', cell, digit } };
  a.send({ ...packet, state: { ...packet.state, hp: 10 } });
  assert.equal((await a.next('error')).code, 'invalid');
  a.send(packet); a.send(packet);
  assert.equal((await a.next('error')).code, 'invalid');
  app.advance(100);
  const { view } = await b.next('room.snapshot', m => m.view.members[0].seq === 1);
  assert.equal(view.match.players[0].solved, 1);
  assert.equal(view.members[0].state, null);
  assert.ok(!JSON.stringify(view).includes(own.grid));
  assert.equal(view.match.receipt, null);
  assert.equal(view.match.players[0].radar, '?'.repeat(81));
  b.ws.close();
  const away = await a.next('room.snapshot', m => !m.view.members[1]?.online);
  assert.equal(away.view.match.winner, null);
  app.advance(29_999);
  await a.control('ping');
  const resumed = await guest.socket();
  const back = await resumed.control('room.resume', { roomId });
  assert.equal(back.view.match.grid, other.grid);
  resumed.ws.close();
  await a.next('room.snapshot', m => m.view.rev > back.view.rev);
  app.advance(30_000);
  const final = await a.next('room.snapshot', m => m.view.phase === 'finished');
  assert.equal(final.view.match.winner, 0);
  assert.equal(final.view.match.reason, 'standing');
  a.send({ ...packet, seq: 2 });
  assert.equal((await a.next('error')).code, 'wrong_phase');
  app.advance(30_000);
  assert.equal(app.hub.counts().rooms, 0);
});
