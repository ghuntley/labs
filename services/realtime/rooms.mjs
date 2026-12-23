import { randomInt } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { check, fail, limiter, lookup, name, Problem, random } from './protocol.mjs';
import { exact, integer } from './registry.mjs';
import { selection, views } from './boards.mjs';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const invite = () => Array.from({ length: 8 }, () => alphabet[randomInt(32)]).join('');
const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id);
const sameBoard = (a, b) => a.game === b.game && a.board === b.board && a.period === b.period;

export function createHub({ now, db, take, report }) {
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 1024 });
  const clients = new Set(), rooms = new Map(), codes = new Map(), seats = new Map();
  const key = c => `${c.game}:${c.playerId}`;

  function blocked(c) {
    if (c.ws.readyState !== 1) return true;
    if (c.ws.bufferedAmount > 65536) {
      c.stalled ??= now();
      if (now() - c.stalled >= 5000) c.ws.close(1013);
      return true;
    }
    c.stalled = null;
    return false;
  }
  function send(c, message) {
    if (c?.ws.readyState === 1) c.ws.send(JSON.stringify(message));
  }
  function pushBoard(group) {
    const view = views(db, now(), group[0].watch, group.map(c => c.playerId));
    for (const c of group) {
      const { watch } = c;
      const snapshot = view(c.playerId, watch.limit);
      send(c, { t: 'board.snapshot', watchId: watch.id, view: snapshot });
      watch.endsAt = snapshot.endsAt;
      watch.dirty = false;
    }
  }
  function snapshot(room, caller, id) {
    const { roomId, mode, code, ownerId, phase, rev, seed, startsAt, endsAt } = room;
    const members = [...room.members.values()].map(({ playerId, client, seq, state }) =>
      ({ playerId, name: name(playerId), online: !!client, seq, state }));
    const view = { roomId, mode, code, ownerId, phase, rev, seed, startsAt, endsAt, members, serverMs: now() };
    for (const { client } of room.members.values()) {
      if (!client) continue;
      client.dirty = blocked(client);
      if (!client.dirty) send(client, { t: 'room.snapshot', id: client === caller ? id : undefined, view });
    }
    room.sent = rev;
    room.lastPush = now();
  }
  function release(seat) {
    seats.delete(key(seat));
    seat.room.members.delete(seat.playerId);
    if (seat.client) seat.client.seat = null;
  }
  function close(room, reason) {
    rooms.delete(room.roomId);
    codes.delete(room.code);
    for (const seat of room.members.values()) {
      send(seat.client, { t: 'room.closed', roomId: room.roomId, reason });
      release(seat);
    }
  }
  function leave(seat) {
    const { room, playerId } = seat;
    release(seat);
    if (room.phase === 'lobby' && room.ownerId === playerId) return close(room, 'owner_left');
    if (room.phase !== 'lobby' && room.members.size < room.rules.min) return close(room, 'too_few');
    room.rev++;
    snapshot(room);
  }
  function detach(c) {
    clients.delete(c);
    c.watch = null;
    if (c.seat?.client !== c) return;
    const { room } = c.seat;
    c.seat.client = null;
    c.seat.until = now() + 30_000;
    c.seat = null;
    room.rev++;
    snapshot(room);
  }
  function advance(room) {
    const time = now();
    if (room.phase === 'lobby') {
      if (time >= room.expires) return close(room, 'expired');
    } else if (time >= room.endsAt) return close(room, 'finished');
    else if (room.phase === 'countdown' && time >= room.startsAt) {
      room.phase = 'running';
      room.rev++;
      snapshot(room);
    }
    for (const seat of room.members.values()) if (!seat.client && time >= seat.until) leave(seat);
  }
  function enter(c, m) {
    const { t, id, mode, code } = m;
    const create = t === 'room.create';
    take(`invite:${c.ip}`, 10);
    take(`invite-player:${key(c)}`, 10);
    check(create ? exact(m, 't', 'id', 'mode') : exact(m, 't', 'id', 'mode', 'code'));
    const rules = lookup(c.rules.modes, mode);
    check(!seats.has(key(c)), 409, 'already_seated');
    let room;
    if (create) {
      check(rooms.size < 16, 503, 'busy');
      let code;
      do { code = invite(); } while (codes.has(code));
      room = { game: c.game, roomId: random(), rules, mode, code, ownerId: c.playerId, phase: 'lobby',
        rev: 0, seed: randomInt(2 ** 32), startsAt: null, endsAt: null, expires: now() + 300_000, members: new Map() };
      rooms.set(room.roomId, room);
      codes.set(code, room);
    } else {
      room = codes.get(code);
      if (room) advance(room);
      check(room && rooms.has(room.roomId) && room.game === c.game && room.mode === mode, 404, 'not_found');
      check(room.phase === 'lobby', 409, 'wrong_phase');
      check(room.members.size < rules.max, 409, 'full');
    }
    c.seat = { room, playerId: c.playerId, game: c.game, client: c, seq: 0, state: null };
    room.members.set(c.playerId, c.seat);
    seats.set(key(c), c.seat);
    room.rev++;
    snapshot(room, c, id);
  }
  function control(c, m) {
    const { t, id, roomId } = m;
    const fields = (...keys) => check(exact(m, 't', 'id', ...keys));
    if (t === 'ping') {
      fields();
      c.ping = now();
      return send(c, { t: 'pong', id, serverMs: c.ping });
    }
    if (t === 'board.watch') {
      fields('board', 'period', 'limit');
      c.watch = { id, ...selection(c, m.board, m.period, m.limit) };
      return pushBoard([c]);
    }
    if (t === 'board.unwatch') {
      fields('watchId');
      check(validId(m.watchId));
      if (c.watch?.id === m.watchId) c.watch = null;
      return send(c, { t: 'ok', id });
    }
    if (t === 'room.create' || t === 'room.join') return enter(c, m);
    if (t === 'room.state') check(exact(m, 't', 'roomId', 'seq', 'state'));
    else {
      check(['room.start', 'room.resume', 'room.leave'].includes(t));
      fields('roomId');
    }
    const room = rooms.get(roomId);
    if (room) advance(room);
    const seat = seats.get(key(c));
    check(seat && seat.room === room, 404, 'room_gone');
    if (t === 'room.resume') {
      if (seat.client && seat.client !== c) {
        seat.client.seat = null;
        send(seat.client, { t: 'room.closed', roomId, reason: 'replaced' });
      }
      seat.client = c;
      c.seat = seat;
    } else {
      check(c === seat.client, 403, 'forbidden');
      if (t === 'room.leave') {
        leave(seat);
        return send(c, { t: 'ok', id });
      }
      if (t === 'room.state') {
        check(room.phase === 'running', 409, 'wrong_phase');
        check(integer(m.seq, seat.seq + 1) && Buffer.byteLength(JSON.stringify(m.state)) <= 256 && room.rules.validate(m.state, seat.state));
        seat.seq = m.seq;
        seat.state = m.state;
        room.rev++;
        return;
      }
      check(c.playerId === room.ownerId, 403, 'forbidden');
      check(room.phase === 'lobby' && room.members.size >= room.rules.min && [...room.members.values()].every(s => s.client), 409, 'wrong_phase');
      room.phase = 'countdown';
      room.startsAt = now() + 3000;
      room.endsAt = room.startsAt + room.rules.durationMs;
    }
    room.rev++;
    snapshot(room, c, id);
  }
  function connect(ws, { ip, game, rules, playerId, tokenHash, expiresAt }) {
    const c = { ws, ip, game, rules, playerId, tokenHash, expiresAt, ping: now(), violations: 0 };
    const rate = limiter(now);
    clients.add(c);
    ws.on('close', () => detach(c));
    ws.on('error', () => detach(c));
    ws.on('message', (data, binary) => {
      if (binary) return ws.close(1003);
      if (!clients.has(c) || blocked(c)) return;
      let id;
      try {
        const m = JSON.parse(data.toString());
        if (m?.t === 'room.state') rate('state', 20, 1000);
        else {
          if (validId(m?.id)) id = m.id;
          rate('control', 5, 1000);
          check(id);
        }
        control(c, m);
      } catch (err) {
        const known = err instanceof Problem;
        if (!known && !(err instanceof SyntaxError)) report(err);
        const code = known ? err.code : err instanceof SyntaxError ? 'invalid' : 'busy';
        send(c, { t: 'error', id, code, retryAfterMs: err.retryAfterMs });
        if (['rate_limited', 'invalid', 'forbidden'].includes(code) && ++c.violations >= 8) ws.close(1008);
      }
    });
    send(c, { t: 'welcome', v: 1, playerId, serverMs: now() });
  }
  let lastBoards = 0;
  function tick() {
    const time = now();
    for (const c of clients) {
      if (time - c.ping >= 35_000) { c.ws.terminate(); detach(c); continue; }
      if (time >= c.expiresAt) {
        const session = db.prepare('SELECT expiresAt FROM sessions WHERE game=? AND tokenHash=? AND expiresAt>?').get(c.game, c.tokenHash, time);
        if (!session) { c.ws.close(1008); detach(c); continue; }
        c.expiresAt = session.expiresAt;
      }
      if (!blocked(c) && c.dirty && c.seat) snapshot(c.seat.room);
    }
    for (const room of rooms.values()) {
      advance(room);
      if (room.sent !== room.rev && time - room.lastPush >= 100) snapshot(room);
    }
    if (time - lastBoards < 250) return;
    lastBoards = time;
    const groups = [];
    for (const c of clients) {
      const w = c.watch;
      if (!w || (!w.dirty && !(w.endsAt && time >= w.endsAt)) || blocked(c)) continue;
      const group = groups.find(g => sameBoard(g[0].watch, w));
      if (group) group.push(c); else groups.push([c]);
    }
    groups.forEach(pushBoard);
  }
  return {
    tick,
    seated: (game, id) => seats.has(`${game}:${id}`),
    invalidate(tokenHash) {
      for (const c of clients) if (c.tokenHash === tokenHash) { c.ws.close(1008); detach(c); }
    },
    changed(game, board, periods) {
      for (const c of clients) if (c.watch?.game === game && c.watch.board === board && periods.includes(c.watch.period)) c.watch.dirty = true;
    },
    upgrade(req, socket, head, ctx) {
      take(`upgrade:${ctx.ip}`, 20);
      if (wss.clients.size >= 64 || [...clients].filter(c => c.ip === ctx.ip).length >= 8) fail(503, 'busy');
      wss.handleUpgrade(req, socket, head, ws => connect(ws, ctx));
    },
    counts: () => ({ sockets: clients.size, rooms: rooms.size }),
    shutdown() { for (const ws of wss.clients) ws.close(1012); },
    terminate() { for (const ws of wss.clients) ws.terminate(); },
  };
}
