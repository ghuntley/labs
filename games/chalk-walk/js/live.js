import { T, chalk, clamp } from './tuning.js';
import { columns, fromId, ink, origin, span } from './walk.js';

// The SDK samples the *latest* state at 10 Hz. Include every edit since the
// last server acknowledgement, not just the paver under the last pointermove.
// Never change a prefix that might already be on the wire.
const batchSize = 24, windowSize = 2 * columns * T.historyRows;
export class Brush {
  ack = 0;
  pending = [];
  add(id, stamp) {
    const prior = this.pending.findIndex((m, i) => i >= batchSize && m.id === id);
    if (prior >= 0) this.pending.splice(prior, 1);
    if (this.pending.length >= batchSize + windowSize) this.pending.splice(batchSize, 1);
    this.pending.push({ id, stamp });
  }
  confirm(n) {
    if (n <= this.ack) return;
    this.pending.splice(0, n - this.ack);
    this.ack = n;
  }
  packet({ bricks, ink }, tip = null) {
    let base = this.pending[0]?.id ?? 0, high = base, count = 0;
    for (const { id } of this.pending) {
      if (count === batchSize || Math.max(id, high) - Math.min(id, base) >= windowSize) break;
      base = Math.min(base, id); high = Math.max(high, id); count++;
    }
    const p = this.pending.slice(0, count).map(m => (m.id - base) * 64 + m.stamp);
    return { n: this.ack + p.length, base, p, tip, bricks, ink };
  }
}

// Cursor coordinates are in 1/32 of a half-diagonal, independent of screen
// size and scroll. Quick taps may end between samples: use the last dab then.
function pointer(s, painted) {
  if (s.tip) {
    const [x, y, tool] = s.tip;
    return { x: x / 32, y: y / 32, colour: tool % chalk.length, down: tool >= chalk.length };
  }
  if (!painted || !s.p.length) return null;
  const word = s.p.at(-1), t = fromId(s.base + (word >> 6));
  const d = origin(word % 64) / Math.SQRT2;
  return { x: t.x + d, y: t.y + d * t.dir, colour: ink(word % 64), down: true };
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
    online = false; others.clear(); roster(others, false);
  }
  function send() {
    if (!online || !room) return;
    room.send(brush.packet(game(), tip));
    clearTimeout(resend);
    if (brush.pending.length) resend = setTimeout(send, T.resendMs);
  }
  function sync(view) {
    if (!wanted()) return;
    const { members, shared } = view;
    const here = members.filter(m => m.online);
    const me = here.find(m => m.playerId === client.playerId);
    if (!me) return clear();
    const baseline = !online;
    if (roomId !== view.roomId || seatId !== me.seatId) {
      const g = game(), newBrush = new Brush();
      // If the last seat left, the previous room no longer exists. Carry the
      // visible solo strip into the empty room, aligned to its row zero. A
      // populated street always wins over old local history on a hot join.
      if (!shared.front && /^\.+$/.test(shared.paint) && here.length === 1) {
        for (const [id, stamp] of g.marks) newBrush.add(id - g.front * columns, stamp);
      } else {
        for (const { id, stamp } of brush.pending) {
          const index = id - (shared.front - T.historyRows) * columns;
          if (shared.paint[index] === '.') newBrush.add(id, stamp);
        }
      }
      brush = newBrush; roomId = view.roomId; seatId = me.seatId;
    }
    const ack = me.state?.n ?? 0, advanced = ack > brush.ack;
    brush.confirm(ack);
    if (baseline || advanced || shared.front !== lastBoard.front || shared.paint !== lastBoard.paint) {
      const g = game(), before = g.camera;
      const changes = g.reconcile(shared, brush.pending, baseline);
      const shift = 2 * (before - g.camera);
      if (shift && tip) tip[1] = Math.round(tip[1] + shift * 32);
      apply(changes, baseline, shift);
      lastBoard = shared;
    }
    const next = new Map();
    for (const m of here) {
      if (m === me) continue;
      const prev = others.get(m.seatId);
      if (prev && m.state && m.seq > prev.seq) {
        const point = pointer(m.state, m.state.n > (prev.state?.n ?? 0));
        if (point) cursor(m.seatId, m.name, m.state.bricks, point);
        else if (prev.state?.tip) cursor(m.seatId, m.name, m.state.bricks, { ...pointer(prev.state), down: false });
      }
      next.set(m.seatId, m);
    }
    others = next; online = true;
    roster(others, true);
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
      const handle = await client.joinLive('pavement-v2', {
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
    else if (room.send(brush.packet(game(), tip))) sync(room.view);
  }
  window.addEventListener('online', resume);
  window.addEventListener('offline', clear);
  return {
    play() { active = true; join(); }, leave,
    paint(move) {
      brush.add(move.t.id, move.stamp);
      if (tip) tip[2] = move.colour + chalk.length;
      send();
    },
    point(p, down, colour, force = false) {
      const pos = p ? [Math.round(clamp(p.x, 0, span) * 32), Math.round(Math.min(40, p.y) * 32), colour + (down ? chalk.length : 0)] : null;
      if (!force && pos?.[0] === tip?.[0] && pos?.[1] === tip?.[1] && pos?.[2] === tip?.[2]) return;
      tip = pos; send();
    },
    close() {
      leave(); stop(); client.close();
      window.removeEventListener('online', resume); window.removeEventListener('offline', clear);
    },
  };
}
