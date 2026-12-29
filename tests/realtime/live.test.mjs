import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { fixture, registry } from './helpers.mjs';

const path = '/realtime/v1/games/rambo';
const mode = 'yard-v2';
const join = async socket => {
  const reply = await socket.control('live.join', { mode });
  assert.equal(reply.t, 'room.snapshot', reply.code);
  return reply.view;
};
const player = async app => (await app.guest(path)).socket();
const start = { x: 0, z: 1200, yaw: 0, w: 0, hp: 100, k: 0, d: 0, s: 0, f: 0, p: 0, death: null, shield: 0, rev: false };
const kill = { by: 1, shot: 4, cm: 245, w: 1, head: true };
const dead = { ...start, hp: 0, d: 1, death: kill };

test('PLAY starts a live world immediately; late joins, first player leaving and long sessions do not end it', async t => {
  const app = await fixture(t);
  const a = await player(app);
  const first = await join(a);
  const { roomId } = first;
  assert.equal(first.phase, 'running');
  assert.equal(first.startsAt, app.now());
  assert.equal(first.endsAt, null);
  assert.ok(!('ownerId' in first) && !('code' in first));
  assert.equal(first.members.length, 1);
  assert.equal((await a.control('room.start', { roomId })).code, 'forbidden');
  a.send({ t: 'room.state', roomId, seq: 1, state: start });
  for (let i = 0; i < 11; i++) {
    await a.control('ping');
    app.advance(30_000);
  }
  const b = await player(app);
  const second = await join(b);
  assert.equal(second.roomId, roomId);
  assert.equal(second.phase, 'running');
  assert.equal(second.seed, first.seed);
  assert.deepEqual(second.members[0].state, start);
  assert.deepEqual(second.members.map(m => m.seatId), [1, 2]);
  assert.equal((await a.control('room.leave', { roomId })).t, 'ok');
  const alone = await b.next('room.snapshot', m => m.view.members.length === 1);
  assert.equal(alone.view.members[0].seatId, 2);
  assert.equal(alone.view.phase, 'running');
  const back = await join(a);
  assert.equal(back.roomId, roomId);
  assert.equal(back.members[1].seatId, 3);
  await b.control('room.leave', { roomId });
  await a.control('room.leave', { roomId });
  assert.equal(app.hub.counts().rooms, 0);
});

test('shared paint is ordered by the hub, survives the painter leaving and dies with the world', async t => {
  const app = await fixture(t);
  const enter = async () => {
    const socket = await (await app.guest('/realtime/v1/games/chalk-walk')).socket();
    const { view } = await socket.control('live.join', { mode: 'pavement-v2' });
    return { ...socket, view };
  };
  const a = await enter(), b = await enter(), { roomId } = a.view;
  const paint = async (socket, seq, n, p) => {
    socket.send({ t: 'room.state', roomId, seq, state: { n, base: 0, p, tip: null, bricks: 0, ink: '' } });
    await socket.control('ping');
  };
  await paint(a, 1, 2, [1, 64 + 2]);
  await paint(b, 1, 1, [3]);
  // A still hasn't seen an acknowledgement. Its repeated prefix cannot undo B.
  await paint(a, 2, 3, [1, 64 + 2, 128 + 4]);
  await a.control('room.leave', { roomId });
  const remaining = await b.next('room.snapshot', m => m.view.members.length === 1);
  assert.equal(remaining.view.shared.paint.slice(100, 103), 'DCE');
  const c = await enter();
  assert.deepEqual(c.view.shared, remaining.view.shared);
  await b.control('room.leave', { roomId });
  await c.control('room.leave', { roomId });
  const fresh = await enter();
  assert.notEqual(fresh.view.roomId, roomId);
  assert.deepEqual(fresh.view.shared, a.view.shared);
});

test('Chalk Walk v3: a live seat changes the rules; only the hub can award an intact triple', async t => {
  const app = await fixture(t), mode = 'pavement-v3';
  const join = async () => {
    const guest = await app.guest('/realtime/v1/games/chalk-walk');
    const socket = await guest.socket();
    const { view } = await socket.control('live.join', { mode });
    return { ...socket, guest, view, seq: 0 };
  };
  const a = await join(), { roomId } = a.view;
  const state = (socket, data) => socket.send({ t: 'room.state', roomId, seq: ++socket.seq, state: data });
  const paint = async (s, epoch, n, base, p) => {
    state(s, { epoch, n, base, p, tip: null });
    await s.control('ping');
    app.advance(300);
    const { view } = await a.next('room.snapshot', m => m.view.members.some(x => x.playerId === s.guest.playerId && x.seq === s.seq));
    return view.shared;
  };
  const row = [4, 128 + 13, 256 + 22, 384 + 31, 512 + 40];
  assert.equal((await paint(a, 0, 5, 0, row)).front, 1); // any five when alone
  const b = await join();
  const { epoch, players, match } = b.view.shared;
  assert.equal(epoch, 1);
  assert.deepEqual(players.map(p => p.colour), [0, 4]);
  assert.equal(match.log[0].type, 'start');
  // Neither a delayed palette stroke nor a client-supplied score is an attack.
  state(a, { epoch: 0, n: 10, base: 5, p: row, tip: null });
  for (const field of [{ score: 90 }, { seatId: 2 }, { match: { ward: true } }, { front: 8 }]) {
    state(b, { epoch, n: 0, base: 0, p: [], tip: null, ...field });
    assert.equal((await b.next('error')).code, 'invalid');
  }
  state(a, { epoch, n: 5, base: 5, p: row, tip: null });
  state(a, { epoch, n: 10, base: 10, p: row, tip: null }); // same unpublished burst
  await a.control('ping'); app.advance(300);
  const first = (await a.next('room.snapshot', m => m.view.members[0].state?.epoch === epoch)).view.shared;
  assert.equal(first.paint.slice(105, 110), '.....', 'even multiple packets cannot bypass the per-view budget');
  assert.equal(first.paint.slice(100, 105), 'EEEEE'); // ignores supplied hues
  assert.equal(first.front, 1);
  await paint(a, epoch, 10, 10, row);
  const cut = await paint(b, epoch, 1, 11, [4]);
  assert.equal(cut.match.log.at(-1).type, 'cut');
  assert.equal(cut.paint[106], 'o');
  const blocked = await paint(a, epoch, 15, 10, [...row, ...row.map(v => v + 5 * 128)]);
  assert.equal(blocked.front, 1, 'retransmitted prefix must not undo sabotage');
  assert.equal(blocked.players[0].score, 0);
  const push = await paint(a, epoch, 16, 11, [4]);
  assert.equal(push.front, 4);
  assert.equal(push.players[0].score, 1);
  assert.equal(push.match.log.at(-1).type, 'push');
  assert.deepEqual((await b.next('room.snapshot', m => m.view.shared.front === 4)).view.shared, push);
  await paint(a, epoch, 21, 20, row);
  b.ws.close();
  const alone = (await a.next('room.snapshot', m => !m.view.members[1]?.online && m.view.shared.epoch > epoch)).view;
  assert.equal(alone.shared.match, null, 'disconnect grace is not an active rival');
  assert.equal(alone.shared.front, 5, 'bank the full band on return to solo');
  const resumed = await b.guest.socket();
  const back = (await resumed.control('room.resume', { roomId, seatId: 2 })).view;
  assert.equal(back.shared.match.log[0].type, 'start');
  assert.equal(back.shared.players[0].score, 1);
  await resumed.control('room.leave', { roomId });
  assert.equal((await a.next('room.snapshot', m => m.view.members.length === 1 && m.view.shared.epoch > 2)).view.shared.match, null);
});

test('Chalk Walk v3: seat-bound loot and idle pigeon deadlines reach both sockets without client ticks', async t => {
  const app = await fixture(t), mode = 'pavement-v3';
  const enter = async () => {
    const s = await (await app.guest('/realtime/v1/games/chalk-walk')).socket();
    const { view } = await s.control('live.join', { mode });
    return { ...s, view };
  };
  const a = await enter(), b = await enter(), { roomId, shared } = b.view;
  const mark = (s, seq, base) => s.send({ t: 'room.state', seq, roomId,
    state: { epoch: shared.epoch, n: seq, p: [4], tip: null, base } });
  const event = async type => {
    const [one, two] = await Promise.all([a, b].map(s => s.next('room.snapshot', m => m.view.shared.match?.log.at(-1).type === type)));
    assert.deepEqual(one.view.shared, two.view.shared);
    return one.view.shared;
  };
  mark(a, 1, shared.match.engraving); await a.control('ping'); app.advance(100);
  const ward = await event('ward');
  mark(b, 1, shared.match.engraving); mark(b, 2, shared.match.mystery);
  await b.control('ping'); app.advance(100);
  const loot = await event('bucket');
  assert.equal(loot.paint[100 + shared.match.engraving], 'E');
  assert.equal(loot.paint.slice(120, 125), 'ooooo');
  app.advance(ward.match.ward.until - app.now()); await event('fade');
  app.advance(shared.match.visitAt - app.now());
  const bird = (await event('pigeon')).match.pigeon;
  app.advance(bird.at - app.now());
  assert.equal((await event('peck')).paint[100 + bird.id], '.');
});

test('eight live seats including grace, overflow, then fill a vacancy before allocating another world', async t => {
  const app = await fixture(t);
  const sockets = [];
  let first;
  for (let i = 0; i < 8; i++) {
    const s = await player(app);
    sockets.push(s);
    const view = await join(s);
    first ??= view.roomId;
    assert.equal(view.roomId, first);
    assert.equal(view.members.length, i + 1);
  }
  // Keep the real per-IP socket cap intact. A disconnected seat is still reserved.
  sockets[0].ws.close();
  await sockets[1].next('room.snapshot', m => !m.view.members[0].online);
  const overflow = await player(app);
  const other = await join(overflow);
  assert.notEqual(other.roomId, first);
  assert.equal(other.members.length, 1);
  assert.equal(app.hub.counts().rooms, 2);
  await sockets[1].control('room.leave', { roomId: first });
  sockets[1].ws.close();
  await once(sockets[1].ws, 'close');
  const refill = await join(await player(app));
  assert.equal(refill.roomId, first);
  assert.equal(refill.members.length, 8);
  assert.equal(refill.members.at(-1).seatId, 9);
  assert.equal(app.hub.counts().rooms, 2);
});

test('grace supports resume, fresh PLAY discards stale state, last disconnect is reaped', async t => {
  const app = await fixture(t);
  const guest = await app.guest(path);
  const a = await guest.socket(), b = await player(app);
  const { roomId } = await join(a);
  await join(b);
  a.send({ t: 'room.state', roomId, seq: 1, state: start });
  await a.control('ping');
  a.ws.close();
  await b.next('room.snapshot', m => !m.view.members[0].online);
  app.advance(29_000);
  const again = await guest.socket();
  const resumed = (await again.control('room.resume', { roomId, seatId: 1 })).view;
  assert.deepEqual(resumed.members[0].state, start);
  assert.equal(resumed.members[0].seatId, 1);
  const fresh = await guest.socket();
  assert.equal((await fresh.control('live.join', { mode })).code, 'already_seated');
  again.ws.close();
  await b.next('room.snapshot', m => m.view.rev > resumed.rev && !m.view.members[0].online);
  const view = await join(fresh);
  assert.equal(view.roomId, roomId);
  assert.equal(view.members.at(-1).state, null);
  assert.equal(view.members.at(-1).seatId, 3);
  const stale = await guest.socket();
  assert.equal((await stale.control('room.resume', { roomId, seatId: 1 })).code, 'room_gone');
  assert.equal((await stale.control('room.resume', { roomId })).code, 'room_gone');
  await b.control('room.leave', { roomId });
  fresh.ws.close();
  await once(fresh.ws, 'close');
  app.advance(29_999);
  assert.equal(app.hub.counts().rooms, 1);
  app.advance(1);
  assert.equal(app.hub.counts().rooms, 0);
  assert.equal(app.hub.seated('rambo', guest.playerId), false);
});

test('public admission is closed, mode/game scoped, never via invite or an arbitrary world ID', async t => {
  const rambo = registry.get('rambo');
  const games = new Map([...registry, ['other', { liveModes: { ...rambo.liveModes, alt: rambo.liveModes[mode] } }]]);
  const app = await fixture(t, { games });
  const a = await player(app);
  assert.equal((await a.control('live.join', { mode, code: 'abcd' })).code, 'invalid');
  assert.equal((await a.control('live.join', { mode: 'deathmatch-v1' })).code, 'not_found');
  assert.equal((await a.control('room.create', { mode })).code, 'not_found');
  const { roomId } = await join(a);
  const b = await (await app.guest('/realtime/v1/games/other')).socket();
  assert.equal((await b.control('room.resume', { roomId })).code, 'room_gone');
  const second = await join(b);
  assert.notEqual(second.roomId, roomId);
  const c = await (await app.guest('/realtime/v1/games/other')).socket();
  const third = (await c.control('live.join', { mode: 'alt' })).view;
  assert.notEqual(third.roomId, second.roomId);
  assert.equal(app.hub.counts().rooms, 3);
});

test('live snapshots and one-shot events reject forgery, replays, malformed or oversized payloads', async t => {
  const app = await fixture(t);
  const a = await player(app), b = await player(app);
  const { roomId } = await join(a);
  await join(b);
  const state = (seq, state) => a.send({ t: 'room.state', roomId, seq, state });
  const event = { shot: 4, w: 1, hits: [[2, 0, 100, 245, 1]] };
  const emit = (data, extra = {}) => a.send({ t: 'live.event', roomId, event: data, ...extra });
  state(1, start);
  state(1, start);
  state(2, { ...start, name: 'spoof' });
  state(2, { ...start, x: -2001 });
  state(2, { ...start, s: 'x'.repeat(257) });
  emit(event, { seatId: 2 });
  emit({ ...event, hits: [[2, 0, 101, 245, 1]] });
  emit(event);
  emit(event);
  for (let i = 0; i < 7; i++) assert.equal((await a.next('error')).code, 'invalid');
  const received = await b.next('live.event');
  assert.equal(received.seatId, 1);
  assert.deepEqual(received.event, event);
  app.advance(100);
  assert.deepEqual((await b.next('room.snapshot', m => m.view.members[0].seq === 1)).view.members[0].state, start);
  const late = await player(app);
  await join(late);
  assert.equal(late.queue.length, 0);
  assert.ok(!b.queue.some(m => m.t === 'live.event'));
});

test('transient events share state throttling and cannot cross instances or be injected in private games', async t => {
  const app = await fixture(t);
  const a = await player(app), b = await player(app);
  const { roomId } = await join(a);
  const privateId = (await b.control('room.create', { mode: 'deathmatch-v1' })).view.roomId;
  const event = { w: 0, shot: 1, hits: [[1, 0, 36, 200, 0]] };
  b.send({ t: 'live.event', roomId, event });
  assert.equal((await b.next('error')).code, 'room_gone');
  b.send({ t: 'live.event', roomId: privateId, event });
  assert.equal((await b.next('error')).code, 'invalid');
  for (let seq = 1; seq <= 10; seq++) {
    a.send({ t: 'room.state', roomId, seq, state: start });
    a.send({ t: 'live.event', roomId, event: { ...event, shot: seq } });
  }
  a.send({ t: 'live.event', roomId, event: { ...event, shot: 11 } });
  assert.equal((await a.next('error')).code, 'rate_limited');
  assert.ok(!b.queue.some(m => m.t === 'live.event'));
});

test('shielded drops, revs, sweeps and confirmed saw deaths survive the real live relay', async t => {
  const app = await fixture(t);
  const a = await player(app), b = await player(app);
  const { roomId } = await join(a);
  await join(b);
  const motion = async (from, to, seat, seq, state) => {
    from.send({ t: 'room.state', roomId, seq, state });
    await from.control('ping');
    app.advance(110);
    const m = await to.next('room.snapshot', m => m.view.members[seat].seq === seq);
    assert.deepEqual(m.view.members[seat].state, state);
  };
  await motion(a, b, 0, 1, { ...start, w: 2, shield: 2800 });
  await motion(a, b, 0, 2, { ...start, w: 2, f: 4, rev: true });
  const event = { w: 2, shot: 4, hits: [[2, 0, 28, 176, 0]] };
  a.send({ t: 'live.event', roomId, event });
  assert.deepEqual((await b.next('live.event')).event, event);
  const sawDeath = { ...dead, death: { ...kill, w: 2, head: false, cm: 176 } };
  await motion(b, a, 1, 1, sawDeath);
  await motion(b, a, 1, 2, { ...sawDeath, hp: 100, shield: 2780 });
});

test('v2 requires bounded shield and rev fields; no mid-life refresh, shielded attack or ranged saw', () => {
  const { validate, validateEvent } = registry.get('rambo').liveModes[mode];
  const { shield, rev, ...legacy } = start;
  assert.ok(registry.get('rambo').liveModes['yard-v1'].validate(legacy));
  assert.equal(validate(legacy), false);
  const spawn = { ...start, shield: 2800, w: 2 };
  assert.ok(validate(spawn) && validate({ ...spawn, shield: 1300 }, spawn));
  assert.equal(validate(spawn, start), false);
  assert.equal(validate(spawn, { ...spawn, shield: 2799 }), false);
  for (const patch of [{ shield: -1 }, { shield: 2801 }, { shield: true }, { shield: 1.5 }, { rev: 0 },
    { w: 3 }, { hp: 99 }, { f: 1 }, { rev: true }, { extra: 1 }]) assert.equal(validate({ ...spawn, ...patch }), false);
  assert.equal(validate({ ...start, rev: true, f: 1 }), false);
  const respawn = { ...dead, hp: 100, shield: 2500 };
  assert.ok(validate(respawn, dead));
  assert.equal(validate({ ...respawn, f: 1 }, respawn), false);
  const saw = { w: 2, shot: 1, hits: [[2, 1, 44, 225, 0], [4, 0, 28, 190, 0]] };
  assert.ok(validateEvent(saw));
  for (const patch of [{ w: 3 }, { hits: [[2, 1, 45, 225, 0]] }, { hits: [[2, 1, 44, 226, 0]] },
    { hits: [[2, 1, 44, 200, 1]] }]) assert.equal(validateEvent({ ...saw, ...patch }), false);
  for (const patch of [{ w: 3 }, { w: 2, head: false, cm: 226 }, { w: 2, head: true, cm: 99 }])
    assert.equal(validate({ ...dead, death: { ...kill, ...patch } }), false);
});

test('yard contracts: closed documents, forward counters, sticky kill credit and bounded shotgun fan-out', () => {
  const { validate, validateEvent } = registry.get('rambo').liveModes[mode];
  const max = 99_999_999;
  const shotgun = { w: 1, shot: max, hits: Array.from({ length: 7 }, (_, i) => [max - i, max, 100, 6000, 1]) };
  assert.ok(validateEvent(shotgun));
  assert.ok(Buffer.byteLength(JSON.stringify(shotgun)) <= 256);
  assert.ok(validate(start) && validate(dead, start) && validate({ ...dead, hp: 100 }, dead));
  for (const patch of [{ d: 0 }, { death: null }, { hp: 101 }, { death: { ...kill, by: 2 } },
    { death: { ...kill, shot: 0 } }, { death: { ...kill, extra: true } }, { yaw: -3143 }]) {
    assert.equal(validate({ ...dead, ...patch }, dead), false);
  }
  for (const key of ['k', 'd', 's', 'f', 'p']) assert.equal(validate(dead, { ...dead, [key]: 2 }), false);
  for (const hits of [[], {}, [null], [[2, 0, 1, 1]], [[2, 0, 1, 6001, 0]], [[2, 0, 1, 1, true]],
    [...shotgun.hits, [1, 0, 10, 2, 0]], [[1, 0, 1, 1, 0], [1, 0, 1, 1, 0]]]) {
    assert.equal(validateEvent({ ...shotgun, hits }), false);
  }
  assert.equal(validateEvent({ ...shotgun, w: 0 }), false);
  assert.equal(validateEvent(shotgun, shotgun), false);
});
