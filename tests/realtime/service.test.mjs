import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { backup } from 'node:sqlite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { base, board, checkpoint, fixture, openDatabase, prune, registry, score, slot, WebSocket } from './helpers.mjs';

const day = 86_400_000;
const mode = 'dash-v1';
const boards = `${board}/scores`;
const watch = { board: 'steps-v1', period: 'daily', limit: 1 };
const games = new Map([...registry, ['other', registry.get('realtime-demo')]]);
const other = '/realtime/v1/games/other';

test('canonical Host and exact TLS Origin even on first visit; secure path-scoped cookie', async t => {
  const app = await fixture(t, { local: false });
  function post(host, origin) {
    const req = request(`${app.origin}${base}/session`, { method: 'POST', headers: { host, origin, 'content-type': 'application/json' } });
    const result = once(req, 'response').then(([res]) => { res.resume(); return res; });
    req.end('{}');
    return result;
  }
  const host = 'labs.ghuntley.com', origin = `https://${host}`;
  assert.equal((await post('localhost', origin)).statusCode, 403);
  assert.equal((await post(host, 'http://' + host)).statusCode, 403);
  const result = await post(host, origin);
  assert.equal(result.statusCode, 200);
  assert.match(result.headers['set-cookie'][0], /^__Secure-labs-realtime-demo=[a-f0-9]{64}; Path=\/realtime\/v1\/games\/realtime-demo\/; Secure; HttpOnly; SameSite=Strict; Max-Age=31536000$/);
});

test('guest reuse, renewal, expiry, protocol errors, limits, no cacheable private responses', async t => {
  const a = await fixture(t);
  const g = await a.guest();
  const first = await g.post('/session');
  assert.equal(first.playerId, g.playerId);
  assert.ok(!first.headers.has('set-cookie'));
  assert.ok(!a.db.prepare('SELECT tokenHash FROM sessions').get().tokenHash.includes(g.cookie.split('=')[1]));
  a.advance(day);
  assert.equal((await g.post('/session')).expiresAt, first.expiresAt + day);
  for (const [path, args, status] of [
    ['/session', { method: 'POST', raw: '{' }, 400], ['/session', { method: 'POST', body: { user: 'no' } }, 422],
    ['/session', { method: 'POST', body: {}, headers: { 'content-type': 'text/plain' } }, 415],
    ['/session', { method: 'POST', raw: ' '.repeat(4097) }, 413], ['/session', {}, 405],
    ['/saves', { headers: { origin: 'https://elsewhere.invalid' } }, 403],
    ['/saves', { headers: { cookie: '' } }, 401], ['/saves?user=x', {}, 400], ['/ws', {}, 426],
    ['/saves/no', {}, 404], ['/saves/auto/extra', {}, 404], ['/boards/constructor', {}, 404],
    [`${board}?limit=26`, {}, 422], [`${board}?period=daily&period=weekly`, {}, 400],
  ]) {
    const result = await g.call(path, args);
    assert.equal(result.status, status, path);
    assert.equal(result.headers.get('cache-control'), 'no-store');
    assert.equal(result.headers.get('cloudflare-cdn-cache-control'), 'no-store');
  }
  await assert.rejects(g.socket({ origin: 'http://evil.invalid' }), /403/);
  await assert.rejects(g.socket({ cookie: '' }), /401/);
  await assert.rejects(g.socket({}, '/ws?token=x'), /404/);
  a.advance(day * 365);
  assert.equal((await g.call('/saves')).status, 401);
  const old = g.playerId;
  assert.notEqual((await g.post('/session')).playerId, old);
  for (let i = 0; i < 9; i++) await a.guest();
  g.cookie = '';
  const limited = await g.post('/session');
  assert.equal(limited.status, 429);
  assert.ok(limited.error.retryAfterMs && limited.headers.has('retry-after'));
});

test('versioned CRUD isolated by game and authenticated owner, stale writers cannot resurrect a deletion', async t => {
  const a = await fixture(t, { games });
  const alice = await a.guest(), bob = await a.guest(), second = await a.guest(other);
  const blank = { slot: 'auto', data: null, schemaVersion: null, version: 0, updatedAt: null };
  const initial = await alice.call(slot);
  for (const [k, v] of Object.entries(blank)) assert.equal(initial[k], v);
  assert.equal((await alice.del()).status, 428);
  assert.equal((await alice.put(-1, 2)).status, 400);
  for (const body of [checkpoint(6), checkpoint(1.5), { ...checkpoint(2), schemaVersion: 2 }, { ...checkpoint(1), x: 1 },
    { schemaVersion: 1, data: [] }, { schemaVersion: 1, data: { highestUnlocked: 1, unexpected: true } }]) {
    assert.equal((await alice.call(slot, { method: 'PUT', body, version: 0 })).status, 422);
  }
  assert.equal((await alice.put(0, '🪁'.repeat(800))).status, 413);
  for (let v = 0; v < 7; v++) assert.equal((await alice.put(v, 2)).version, v + 1);
  a.advance();
  for (const g of [bob, second]) {
    assert.equal((await g.call(slot)).version, 0);
    assert.equal((await g.call('/saves')).slots[0].version, 0);
    for (const method of ['GET', 'PUT', 'DELETE']) {
      const result = await g.call(slot, { method, version: 7, body: method === 'PUT' ? checkpoint(4) : undefined,
        headers: { 'x-labs-player': alice.playerId } });
      assert.equal(result.error.code, 'player_changed');
      assert.equal(result.current, undefined);
    }
  }
  const meta = (await alice.call('/saves')).slots[0];
  assert.equal(meta.version, 7);
  assert.ok(!('data' in meta));
  const writes = await Promise.all([alice.put(7, 3), alice.put(7, 5)]);
  const winner = writes.find(r => r.status === 200), loser = writes.find(r => r.status === 409);
  assert.equal(winner.version, 8);
  assert.deepEqual(loser.current.data, winner.data);
  const tombstone = await alice.del(8);
  assert.equal(tombstone.version, 9);
  assert.equal(tombstone.schemaVersion, null);
  assert.equal((await alice.put(8, 4)).current.data, null);
  assert.equal((await alice.put(9, 4)).status, 429);
  a.advance(3000);
  assert.equal((await alice.put(9, 4)).version, 10);
});

test('transfer rotation, expiry, single winner, no switching an occupied destination; linked rank and seat', async t => {
  const a = await fixture(t, { games });
  const src = await a.guest(), dst = await a.guest(), dst2 = await a.guest(), otherGame = await a.guest(other);
  const issue = () => src.post('/device-codes');
  const claim = (g, code) => g.post('/device-codes/claim', { code });
  const old = await issue(), fresh = await issue();
  assert.equal((await claim(dst, old.code)).error.code, 'invalid_code');
  assert.equal((await claim(otherGame, fresh.code)).error.code, 'invalid_code');
  a.advance(600000);
  assert.equal((await claim(dst, fresh.code)).error.code, 'invalid_code');
  const { code } = await issue();
  const occupied = await a.guest();
  await occupied.put(0, 2);
  assert.equal((await claim(occupied, code)).error.code, 'target_in_use');
  const sockets = [await dst.socket(), await dst2.socket()];
  const results = await Promise.all([claim(dst, code), claim(dst2, code)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 422]);
  const i = results.findIndex(r => r.status === 200);
  const linked = [dst, dst2][i];
  assert.equal(linked.playerId, src.playerId);
  if (sockets[i].ws.readyState !== 3) await once(sockets[i].ws, 'close');
  assert.equal((await claim(occupied, code)).error.code, 'invalid_code');
  await src.put(0, 3);
  assert.equal((await linked.call(slot)).data.highestUnlocked, 3);
  await src.post(boards, score(42));
  assert.equal((await linked.call(board)).me.score, 42);
  const host = await src.socket(), replacement = await linked.socket();
  const { view } = await host.control('room.create', { mode });
  assert.equal((await replacement.control('room.join', { mode, code: view.code })).code, 'already_seated');
  assert.equal((await replacement.control('room.resume', { roomId: view.roomId })).view.members.length, 1);
  assert.equal((await host.next('room.closed')).reason, 'replaced');
  host.ws.close();
  assert.equal((await replacement.control('room.leave', { roomId: view.roomId })).t, 'ok');
});

test('one-use recovery survives last cookie, expires; cleanup retains saves for any remaining credential', async t => {
  const a = await fixture(t);
  const g = await a.guest();
  await g.put(0, 3);
  await g.post(boards, score(50));
  a.advance(day);
  const old = await g.post('/recovery-codes'), fresh = await g.post('/recovery-codes');
  assert.equal(a.db.prepare('SELECT count(*) n FROM device_codes').get().n, 1);
  assert.notEqual(a.db.prepare('SELECT codeHash FROM device_codes').get().codeHash, fresh.code);
  a.advance(day * 364);
  prune(a.db, a.now());
  const dest = await a.guest();
  const redeem = (g, code) => g.post('/recovery-codes/claim', { code });
  assert.equal((await redeem(dest, old.code)).status, 422);
  assert.equal((await redeem(dest, fresh.code)).playerId, g.playerId);
  assert.equal((await dest.call(slot)).version, 1);
  assert.equal((await redeem(await a.guest(), fresh.code)).status, 422);
  a.advance(day);
  const next = await dest.post('/recovery-codes');
  a.advance(day * 365);
  prune(a.db, a.now());
  assert.equal((await redeem(await a.guest(), next.code)).status, 422);
  assert.equal(a.db.prepare('SELECT count(*) n FROM saves').get().n, 0);
  assert.equal(a.db.prepare('SELECT count(*) n FROM best').get().n, 1);
});

test('UTC bests: deterministic ties, watch outside N, dedup across Monday, only committed scores push', async t => {
  const a = await fixture(t);
  const g = await a.guest(), b = await a.guest(), c = await a.guest();
  const w = await c.socket();
  const first = await w.control('board.watch', watch);
  assert.equal(first.view.bucket, '2026-02-01');
  const run = score(7);
  const dup = await Promise.all([c.post(boards, run), c.post(boards, { ...run, stats: { right: 3, left: 4 } })]);
  assert.deepEqual(dup[0].improved, ['all-time', 'daily', 'weekly']);
  assert.equal(dup[0].acceptedAt, dup[1].acceptedAt);
  assert.equal((await c.post(boards, { ...score(8), runId: run.runId })).status, 409);
  await g.post(boards, score(13));
  await b.post(boards, score(13));
  a.advance();
  const { view } = await w.next('board.snapshot');
  assert.equal(view.me.rank, 3);
  assert.equal(view.rows.length, 1);
  assert.equal(view.rows[0].playerId, [g.playerId, b.playerId].sort()[0]);
  assert.deepEqual((await g.post(boards, score(13))).improved, []);
  assert.equal((await g.call(board)).me.achievedAt, view.rows[0].achievedAt);
  for (const invalid of [score(101), { ...score(4), stats: { left: 4, right: 0 } }, { ...score(4), runId: 'x' }]) {
    assert.equal((await b.post(boards, invalid)).status, 422);
  }
  a.db.exec(`CREATE TRIGGER broken BEFORE INSERT ON receipts BEGIN SELECT RAISE(ABORT, 'fail'); END`);
  assert.equal((await c.post(boards, score(50))).status, 503);
  a.db.exec('DROP TRIGGER broken');
  a.advance();
  assert.equal((await c.call(board)).me.score, 7);
  a.advance(28000);
  const rolled = (await w.next('board.snapshot')).view;
  assert.equal(rolled.bucket, '2026-02-02');
  assert.equal(rolled.me, null);
  assert.equal((await c.post(boards, run)).acceptedAt, dup[0].acceptedAt);
  assert.deepEqual((await c.post(boards, score(3))).improved, ['daily', 'weekly']);
  assert.equal((await c.call(`${board}?period=weekly`)).bucket, '2026-02-02');
  assert.equal((await c.call(board)).me.score, 7);
  assert.equal((await w.control('board.unwatch', { watchId: first.watchId })).t, 'ok');
});

test('room timing, owner and capacity, state monotonicity, disconnect grace and cleanup', async t => {
  const a = await fixture(t, { games });
  const guests = await Promise.all(Array.from({ length: 5 }, () => a.guest()));
  const [host, peer, third, fourth, extra] = await Promise.all(guests.map(g => g.socket()));
  const { view } = await host.control('room.create', { mode });
  const { roomId, code } = view;
  assert.equal((await host.control('room.start', { roomId })).code, 'wrong_phase');
  const alien = await (await a.guest(other)).socket();
  assert.equal((await alien.control('room.join', { mode, code })).code, 'not_found');
  assert.equal((await extra.control('room.join', { mode, code: 'WRONG' })).code, 'not_found');
  for (const p of [peer, third, fourth]) assert.ok((await p.control('room.join', { mode, code })).view);
  assert.equal((await extra.control('room.join', { mode, code })).code, 'full');
  assert.equal((await peer.control('room.start', { roomId })).code, 'forbidden');
  const round = (await host.control('room.start', { roomId })).view;
  assert.equal(round.startsAt, a.now() + 3000);
  assert.equal(round.endsAt, a.now() + 13000);
  const state = (seq, steps) => peer.send({ t: 'room.state', roomId, seq, state: { steps } });
  state(1, 1);
  assert.equal((await peer.next('error')).code, 'wrong_phase');
  a.advance(3000);
  state(1, 3); state(1, 4); state(2, 2); state(2, 101);
  for (let i = 0; i < 3; i++) assert.equal((await peer.next('error')).code, 'invalid');
  a.advance(100);
  const current = await host.next('room.snapshot', m => m.view.members[1].seq === 1);
  assert.equal(current.view.members[1].state.steps, 3);
  peer.ws.close();
  await host.next('room.snapshot', m => m.view.members[1]?.online === false);
  const back = await guests[1].socket();
  assert.equal((await back.control('room.resume', { roomId })).view.members[1].seq, 1);
  a.advance(9900);
  assert.equal((await back.next('room.closed')).reason, 'finished');
  assert.equal(a.hub.counts().rooms, 0);
  const lobby = (await host.control('room.create', { mode })).view;
  await back.control('room.join', { mode, code: lobby.code });
  back.ws.close();
  await host.next('room.snapshot', m => m.view.roomId === lobby.roomId && m.view.members[1]?.online === false);
  a.advance(20000);
  await host.control('ping');
  a.advance(10000);
  assert.equal(a.hub.seated('realtime-demo', guests[1].playerId), false);
  a.advance(270000);
  assert.equal(a.hub.counts().rooms, 0);
});

test('slow subscribers get the newest view on drain or a 1013; control throttling echoes its id', async t => {
  const a = await fixture(t);
  const g = await a.guest();
  const client = await g.socket();
  await client.control('board.watch', watch);
  for (let i = 0; i < 4; i++) await client.control('ping');
  assert.equal((await client.control('ping')).code, 'rate_limited');
  let queued = 65537;
  t.mock.getter(WebSocket.prototype, 'bufferedAmount', () => queued);
  await g.post(boards, score(10));
  a.advance();
  await g.post(boards, score(20));
  a.advance();
  queued = 0;
  a.advance();
  assert.equal((await client.next('board.snapshot')).view.me.score, 20);
  queued = 65537;
  const closed = once(client.ws, 'close');
  a.advance();
  a.advance(5000);
  assert.equal((await closed)[0], 1013);
});

test('expiring one device and one-time link does not purge a still-linked checkpoint', async t => {
  const a = await fixture(t);
  const g = await a.guest();
  await g.put(0, 2);
  a.advance(2 * day);
  const dest = await a.guest();
  const { code } = await g.post('/device-codes');
  await dest.post('/device-codes/claim', { code });
  await g.post('/device-codes');
  a.advance(363 * day);
  prune(a.db, a.now());
  assert.equal((await g.call(slot)).status, 401);
  assert.equal((await dest.call(slot)).version, 1);
});

test('WebSocket frame limits and planned restart', async t => {
  const a = await fixture(t);
  const g = await a.guest();
  for (const [message, expected] of [[Buffer.from('binary'), 1003], ['x'.repeat(1025), 1009]]) {
    const { ws } = await g.socket();
    ws.send(message);
    assert.equal((await once(ws, 'close'))[0], expected);
  }
  const { ws } = await g.socket();
  const closed = once(ws, 'close');
  await a.close();
  assert.equal((await closed)[0], 1012);
});

test('disk failure rolls back, SQLite backup/restore and restart preserve receipts, cookies and saves, not rooms', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'labs-realtime-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'test.db'), copy = join(dir, 'backup.db');
  const a = await fixture(t, { path });
  const g = await a.guest();
  const run = score(33);
  await g.post(boards, run);
  await g.put(0, 4);
  const { view } = await (await g.socket()).control('room.create', { mode });
  a.db.exec('PRAGMA query_only=ON');
  assert.equal((await g.del(1)).status, 503);
  a.db.exec('PRAGMA query_only=OFF');
  await backup(a.db, copy);
  await a.close();
  for (const file of [path, copy]) {
    const b = await fixture(t, { path: file });
    const restored = await b.guest(base, g.cookie);
    assert.equal((await restored.call(slot)).data.highestUnlocked, 4);
    assert.equal((await restored.call(board)).me.score, 33);
    assert.equal((await restored.post(boards, { ...score(6), runId: run.runId })).status, 409);
    assert.equal((await (await restored.socket()).control('room.resume', { roomId: view.roomId })).code, 'room_gone');
    b.db.exec('PRAGMA user_version=2');
    await b.close();
    assert.throws(() => openDatabase(file), /Unsupported/);
  }
});
