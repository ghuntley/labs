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
    const members = [...room.members.values()].map(({ playerId, seatId, client, seq, state }) =>
      ({ playerId, seatId, name: name(playerId), online: !!client, seq, state }));
    const view = { roomId, mode, code, ownerId, phase, rev, seed, startsAt, endsAt, members, serverMs: now() };
    if (room.shared !== undefined) view.shared = room.shared;
    for (const seat of room.members.values()) {
      const { client } = seat;
      if (!client) continue;
      client.dirty = blocked(client);
      if (client.dirty) continue;
      // Private matches project a new view per recipient. Neither raw inputs
      // nor the referee's internal state belong in the common snapshot.
      const personal = room.match ? { ...view, match: room.rules.match.view(room.match, seat.playerId) } : view;
      send(client, { t: 'room.snapshot', id: client === caller ? id : undefined, view: personal });
      if (room.shared !== undefined) seat.published = seat.state;
    }
    room.sent = rev;
    room.lastPush = now();
  }
  function ready(room) {
    return room.members.size >= room.rules.min && [...room.members.values()].every(s => s.client);
  }
  function countdown(room) {
    room.phase = 'countdown';
    room.startsAt = now() + 3000;
    room.endsAt = room.startsAt + room.rules.durationMs;
  }
  function settle(room) {
    if (room.phase === 'running' && room.rules.match.finished(room.match)) {
      room.phase = 'finished';
      room.endsAt = now() + 30_000; // allow a disconnected player to resume into the result
    }
  }
  // Membership changes are inputs too. A reserved seat isn't an active player.
  function presence(room, caller, id) {
    if (room.phase === 'lobby' && room.rules.matchmaking) {
      if (ready(room)) room.gatherAt ??= now() + room.rules.matchmaking.gatherMs;
      else room.gatherAt = null;
    }
    if (room.live && room.rules.shared?.presence) {
      const seats = [...room.members.values()].map(s => ({ seatId: s.seatId, online: !!s.client }));
      room.rules.shared.presence(room.shared, seats, now());
    }
    room.rev++;
    snapshot(room, caller, id);
  }
  function release(seat) {
    seats.delete(key(seat));
    seat.room.members.delete(seat.playerId);
    if (seat.client) seat.client.seat = null;
  }
  function close(room, reason) {
    rooms.delete(room.roomId);
    if (room.code) codes.delete(room.code);
    for (const seat of room.members.values()) {
      send(seat.client, { t: 'room.closed', roomId: room.roomId, reason });
      release(seat);
    }
  }
  function leave(seat) {
    const { room, playerId } = seat;
    release(seat);
    if (room.phase === 'lobby' && room.ownerId === playerId) return close(room, 'owner_left');
    if (!room.members.size) return close(room, 'empty');
    if (room.match) {
      room.rules.match.forfeit(room.match, playerId);
      settle(room);
    } else if (!room.live && room.phase !== 'lobby' && room.members.size < room.rules.min) return close(room, 'too_few');
    presence(room);
  }
  function detach(c) {
    clients.delete(c);
    c.watch = null;
    if (c.seat?.client !== c) return;
    const { room } = c.seat;
    c.seat.client = null;
    c.seat.until = now() + 30_000;
    c.seat = null;
    presence(room);
  }
  function advance(room) {
    const time = now();
    if (room.phase === 'lobby') {
      if (room.gatherAt != null) {
        if (time >= room.gatherAt) {
          countdown(room);
          room.rev++;
          snapshot(room);
        }
      } else if (time >= room.expires) return close(room, 'expired');
    } else if (!room.live && time >= room.endsAt) return close(room, 'finished');
    else if (room.phase === 'countdown' && time >= room.startsAt) {
      room.match = room.rules.match?.initial([...room.members.keys()]);
      room.phase = 'running';
      room.rev++;
      snapshot(room);
    }
    for (const seat of room.members.values()) if (!seat.client && time >= seat.until) leave(seat);
    if (room.live && room.rules.shared?.tick?.(room.shared, time)) room.rev++;
  }
  function liveWorld(c, mode, rules) {
    // Prefer occupied worlds to ones entirely in disconnect grace. Reservations
    // still count towards capacity; only their authenticated owner can reclaim one.
    let best, online = -1;
    for (const room of rooms.values()) {
      if (!room.live || room.game !== c.game || room.mode !== mode) continue;
      advance(room);
      if (!rooms.has(room.roomId) || room.members.size >= rules.max) continue;
      const present = [...room.members.values()].filter(s => s.client).length;
      if (present > online) { best = room; online = present; }
    }
    if (best) return best;
    check(rooms.size < 16, 503, 'busy');
    const seed = randomInt(2 ** 32);
    const room = { game: c.game, roomId: random(), rules, mode, live: true, phase: 'running', rev: 0,
      seed, startsAt: now(), endsAt: null, members: new Map(), nextSeat: 1,
      shared: rules.shared?.initial(seed) };
    rooms.set(room.roomId, room);
    return room;
  }
  function enter(c, m) {
    const { t, id, mode, code } = m;
    const live = t === 'live.join';
    take(`invite:${c.ip}`, 10);
    take(`invite-player:${key(c)}`, 10);
    check(t === 'room.join' ? exact(m, 't', 'id', 'mode', 'code') : exact(m, 't', 'id', 'mode'));
    const rules = lookup(live ? c.rules.liveModes : c.rules.modes, mode);
    const previous = seats.get(key(c));
    if (live && previous?.room.live && previous.room.mode === mode && !previous.client) {
      // Fresh PLAY after a reload is not a resume. Retire the old state and
      // seat ID so in-flight events cannot hit this new incarnation.
      leave(previous);
    }
    check(!seats.has(key(c)), 409, 'already_seated');
    let room;
    if (live) {
      room = liveWorld(c, mode, rules);
    } else if (t === 'room.create' && rules.matchmaking) {
      // Only a queue of the same game and mode can be matched. Invite lobbies
      // are never discoverable. No owner, start permission or code here.
      for (const candidate of rooms.values()) {
        if (candidate.game !== c.game || candidate.mode !== mode || candidate.live) continue;
        advance(candidate);
        if (rooms.has(candidate.roomId) && candidate.phase === 'lobby' && candidate.members.size < rules.max &&
            [...candidate.members.values()].every(s => s.client)) { room = candidate; break; }
      }
      if (!room) {
        check(rooms.size < 16, 503, 'busy');
        room = { game: c.game, roomId: random(), rules, mode, phase: 'lobby', rev: 0,
          seed: randomInt(2 ** 32), startsAt: null, endsAt: null, expires: now() + rules.matchmaking.waitMs, members: new Map() };
        rooms.set(room.roomId, room);
      }
    } else if (t === 'room.create') {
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
    if (live) c.seat.seatId = room.nextSeat++;
    room.members.set(c.playerId, c.seat);
    seats.set(key(c), c.seat);
    presence(room, c, id);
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
    if (t === 'room.create' || t === 'room.join' || t === 'live.join') return enter(c, m);
    if (t === 'live.event') check(exact(m, 't', 'roomId', 'event'));
    else if (t === 'room.resume' && m.seatId !== undefined) fields('roomId', 'seatId');
    else if (t === 'room.state') check(exact(m, 't', 'roomId', 'seq', 'state'));
    else {
      check(['room.start', 'room.resume', 'room.leave'].includes(t));
      fields('roomId');
    }
    const room = rooms.get(roomId);
    if (room) advance(room);
    const seat = seats.get(key(c));
    check(seat && seat.room === room, 404, 'room_gone');
    if (t === 'room.resume') {
      // An old tab must not reclaim a fresh PLAY in the same ongoing world.
      // Invite seats have no incarnation field on either side.
      check(seat.seatId === m.seatId, 404, 'room_gone');
      if (seat.client && seat.client !== c) {
        seat.client.seat = null;
        send(seat.client, { t: 'room.closed', roomId, reason: 'replaced' });
      }
      seat.client = c;
      c.seat = seat;
      return presence(room, c, id);
    } else {
      check(c === seat.client, 403, 'forbidden');
      if (t === 'room.leave') {
        leave(seat);
        return send(c, { t: 'ok', id });
      }
      if (t === 'live.event') {
        // Transient actions must not be coalesced like motion or replayed to
        // late joiners. Only the hub stamps the authenticated sender.
        check(room.live && Buffer.byteLength(JSON.stringify(m.event)) <= 256 &&
          room.rules.validateEvent?.(m.event, seat.lastEvent));
        seat.lastEvent = m.event;
        for (const { client } of room.members.values()) {
          if (client && client !== c && !blocked(client)) send(client, { t, roomId, seatId: seat.seatId, event: m.event });
        }
        return;
      }
      if (t === 'room.state') {
        check(room.phase === 'running', 409, 'wrong_phase');
        check(integer(m.seq, seat.seq + 1) && Buffer.byteLength(JSON.stringify(m.state)) <= 256 && room.rules.validate(m.state, seat.state));
        // Opt-in live reducers own their bounded world, not the sending seat.
        // Fold validated input in hub receive order, before snapshot coalescing.
        if (room.live && room.rules.shared) {
          const next = room.rules.shared.reduce(room.shared, m.state, seat.state,
            { seatId: seat.seatId, now: now(), published: seat.published });
          if (next === null) return; // Dropped input: don't advance the acknowledgement.
          room.shared = next;
        }
        if (room.match) {
          room.rules.match.act(room.match, seat.playerId, m.state, now());
          settle(room);
        } else seat.state = m.state;
        seat.seq = m.seq;
        room.rev++;
        return;
      }
      check(c.playerId === room.ownerId, 403, 'forbidden');
      check(room.phase === 'lobby' && ready(room), 409, 'wrong_phase');
      countdown(room);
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
        if (m?.t === 'room.state' || m?.t === 'live.event') rate('state', 20, 1000);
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
