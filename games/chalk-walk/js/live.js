import { T, teams, clamp } from './tuning.js';
import { columns, fromId, origin, span } from './walk.js';

// The SDK samples the *latest* state at 10 Hz. Include every edit since the
// last server acknowledgement, not just the paver under the last pointermove.
// Never change a prefix that might already be on the wire.
const batchSize = 24, windowSize = 2 * columns * T.historyRows;
export class Brush {
  ack = 0;
  pending = [];
  constructor(epoch = 0, competing = false) {
    this.epoch = epoch;
    this.limit = competing ? columns : batchSize;
  }
  add(id, stamp) {
    const prior = this.pending.findIndex((m, i) => i >= this.limit && m.id === id);
    if (prior >= 0) this.pending.splice(prior, 1);
    if (this.pending.length >= this.limit + windowSize) this.pending.splice(this.limit, 1);
    this.pending.push({ id, stamp });
  }
  confirm(n) {
    if (n <= this.ack) return;
    this.pending.splice(0, n - this.ack);
    this.ack = n;
  }
  packet(tip = null) {
    let base = this.pending[0]?.id ?? 0, high = base, count = 0;
    for (const { id } of this.pending) {
      if (count === this.limit || Math.max(id, high) - Math.min(id, base) >= windowSize) break;
      base = Math.min(base, id); high = Math.max(high, id); count++;
    }
    const p = this.pending.slice(0, count).map(m => (m.id - base) * 128 + m.stamp);
    return { epoch: this.epoch, n: this.ack + p.length, base, p, tip };
  }
}

// Cursor coordinates are in 1/32 of a half-diagonal, independent of screen
// size and scroll. Quick taps may end between samples: use the last dab then.
function pointer(s, painted) {
  if (s.tip) {
    const [x, y, tool] = s.tip;
    return { x: x / 32, y: y / 32, down: tool >= teams.length };
  }
  if (!painted || !s.p.length) return null;
  const word = s.p.at(-1), t = fromId(s.base + (word >> 7));
  const d = origin(word % 128) / Math.SQRT2;
  return { x: t.x + d, y: t.y + d * t.dir, down: true };
}

export function live(client, game, roster, cursor, apply) {
  let room, active = false, joining = false, stopped = false, ticket = 0;
  let failures = 0, timer, resend, online = false, others = new Map();
  let brush = new Brush(), tip = null, lastBoard, roomId, seatId;
  // The SDK is lazy: the first swipe can finish before its import does.
  for (const [id, stamp] of game().marks) brush.add(id, stamp);
  const wanted = () => active && !stopped && !document.hidden && navigator.onLine;
  function clear() {
    clearTimeout(resend);
    if (game().match) {
      game().solo();
      brush = new Brush(); tip = null;
    }
    online = false; others.clear(); roster(others, false, []);
  }
  function send() {
    if (!online || !room) return;
    room.send(brush.packet(tip));
    clearTimeout(resend);
    if (brush.pending.length) resend = setTimeout(send, T.resendMs);
  }
  function sync(view) {
    if (!wanted()) return;
    const { members, shared } = view;
    const here = members.filter(m => m.online);
    const me = here.find(m => m.playerId === client.playerId);
    if (!me) return clear();
    const g = game(), { epoch, match, players } = shared;
    const newSeat = roomId !== view.roomId || seatId !== me.seatId;
    const baseline = !online || newSeat;
    const switched = brush.epoch !== epoch;
    if (newSeat || switched || (baseline && match)) {
      const fresh = new Brush(epoch, !!match);
      // A new, empty solo room can pick up the visible walk. Never replay
      // offline or pre-join artwork as attacks on another player's street.
      if (newSeat && !match && !shared.front && /^\.+$/.test(shared.paint)) {
        for (const [id, stamp] of g.marks) fresh.add(id - g.front * columns, stamp);
      }
      brush = fresh; tip = null; roomId = view.roomId; seatId = me.seatId;
    }
    const ack = me.state?.epoch === epoch ? me.state.n : 0, advanced = ack > brush.ack;
    brush.confirm(ack);
    const events = !baseline && match ? match.log.filter(e => e.seq > (lastBoard.match?.seq ?? 0)) : [];
    if (baseline || switched || advanced || events.length || shared.front !== lastBoard.front || shared.paint !== lastBoard.paint) {
      const before = g.camera;
      const changes = g.reconcile(shared, brush.pending, baseline, seatId);
      const shift = 2 * (before - g.camera);
      if (shift && tip) tip[1] = Math.round(tip[1] + shift * 32);
      apply(changes, baseline, shift);
    }
    lastBoard = shared;
    const next = new Map();
    for (const m of here) {
      if (m === me) continue;
      const prev = others.get(m.seatId), player = players.find(p => p.seatId === m.seatId);
      if (prev && m.state?.epoch === epoch && m.seq > prev.seq) {
        const painted = prev.state?.epoch !== epoch ? m.state.n > 0 : m.state.n > prev.state.n;
        let point = pointer(m.state, painted);
        if (!point && prev.state?.epoch === epoch && prev.state.tip) point = { ...pointer(prev.state), down: false };
        if (point) cursor(m.seatId, m.name, player.score, { ...point, colour: player.colour });
      }
      next.set(m.seatId, { ...m, ...player });
    }
    others = next; online = true;
    roster(others, true, events);
    if (!brush.pending.length) clearTimeout(resend);
    if (baseline || (advanced && brush.pending.length)) send();
  }
  async function join() {
    if (!wanted() || joining || room) return;
    clearTimeout(timer); joining = true;
    const start = ticket;
    let ended = false;
    const current = () => !ended && start === ticket;
    function retry(code, after = 0) {
      if (!current()) return;
      ended = true; room = null; clear();
      if (['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'].includes(code)) stopped = true;
      if (!wanted()) return;
      const delay = Math.min(T.maxRetryMs, T.retryMs * 2 ** failures++) + Math.random() * T.jitterMs;
      timer = setTimeout(join, Math.max(after, delay));
    }
    try {
      const handle = await client.joinLive('pavement-v3', {
        onView: view => { if (current()) sync(view); }, onClose: retry,
      });
      if (current() && wanted()) { room = handle; failures = 0; send(); }
      else if (!ended) handle.leave();
    } catch (err) { retry(err.code, err.retryAfterMs); }
    finally {
      joining = false;
      if (ticket !== start) join();
    }
  }
  function leave() {
    active = false; ticket++; clearTimeout(timer); clear();
    room?.leave({ flush: true }); room = null; tip = null;
    brush = new Brush();
  }
  const stop = client.onStatus(state => {
    if (['offline', 'retrying', 'closed'].includes(state)) clear();
  });
  function resume() {
    if (!room) join();
    else if (room.send(brush.packet(tip))) sync(room.view);
  }
  window.addEventListener('online', resume);
  window.addEventListener('offline', clear);
  return {
    play() { active = true; join(); }, leave,
    now: () => client.now(),
    paint(move) {
      brush.add(move.t.id, move.stamp);
      if (tip) tip[2] = move.colour + teams.length;
      send();
    },
    point(p, down, colour, force = false) {
      const pos = p ? [Math.round(clamp(p.x, 0, span) * 32), Math.round(Math.min(40, p.y) * 32), colour + (down ? teams.length : 0)] : null;
      if (!force && pos?.[0] === tip?.[0] && pos?.[1] === tip?.[1] && pos?.[2] === tip?.[2]) return;
      tip = pos; send();
    },
    close() {
      leave(); stop(); client.close();
      window.removeEventListener('online', resume); window.removeEventListener('offline', clear);
    },
  };
}
