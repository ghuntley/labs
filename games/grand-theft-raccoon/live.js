import { T, wrap, clamp, dist } from './tuning.js';
import { act, KEY } from './rules.js';

const cm = (m) => Math.round(m * 100);
export function packet(game, ack, commands) {
  const p = game.p,
    q = commands.slice(0, 3);
  return {
    x: cm(p.x),
    z: cm(p.z),
    y: cm(p.y),
    a: Math.round(wrap(p.yaw) * 1000),
    s: cm(p.speed),
    v: p.ride,
    f: +game.seen | (!!game.hidden << 1) | (!p.ground << 2) | ((p.reach > 0) << 3) | ((p.shield > 0) << 4),
    n: ack + q.length,
    q,
  };
}
function read(s) {
  return {
    x: s.x / 100,
    y: s.y / 100,
    z: s.z / 100,
    yaw: s.a / 1000,
    speed: s.s / 100,
    ride: s.v,
    ground: !(s.f & 4),
    reach: s.f & 8 ? T.reachSec * 0.5 : 0,
    shield: s.f & 16 ? 1 : 0,
    hidden: !!(s.f & 2),
    lean: 0,
    idle: 0,
    squash: 0,
  };
}
export function interpolate(peer, now, dt) {
  const { from, to } = peer;
  if (!to) return;
  const mix = clamp((now - T.peerLagMs - from.ms) / Math.max(1, to.ms - from.ms), 0, 1);
  const p = (peer.pose = { ...to, stride: (peer.pose?.stride || 0) + (dt * to.speed) / T.footStepM });
  if (dist(from, to) < 12) {
    for (const k of ['x', 'y', 'z']) p[k] = from[k] + (to[k] - from[k]) * mix;
    p.yaw = from.yaw + wrap(to.yaw - from.yaw) * mix;
  }
}
export function connect(game) {
  let client,
    loading,
    room,
    pending = [],
    ack = 0,
    playing = false,
    joined = false,
    joining = false,
    stopped = false;
  let epoch = 0,
    failures = 0,
    timer,
    lastRoom,
    startsAt = 0,
    sample = 0,
    pausedSolo = false;
  const active = () => playing && !stopped && !document.hidden && navigator.onLine;
  function offline() {
    joined = false;
    game.online = false;
    game.peers.clear();
    game.submit = null;
    pending = [];
  }
  function send() {
    if (!joined || !room) return;
    // Keep a contact's location stable across SDK coalescing. In particular a
    // busted player is already at the hideout by the next position sample.
    const first = pending[0];
    const group = [];
    for (const item of pending) {
      if (group.length === 3 || dist(first, item) > 1 || (group.length && item.cmd[0] === KEY.busted)) break;
      group.push(item.cmd);
    }
    const state = packet(game, ack, group);
    if (first) {
      state.x = cm(first.x);
      state.z = cm(first.z);
    }
    room.send(state);
  }
  function sync(view) {
    if (!active()) return;
    const members = view.members.filter((s) => s.online),
      me = members.find((s) => s.playerId === client.playerId);
    if (!me) return offline();
    const baseline = !joined || lastRoom !== view.roomId || game.seat !== me.seatId;
    if (baseline) {
      // Personal earnings survive a room rollover; never upload them into a
      // different crew. A resume in the same world already includes its bank.
      if (lastRoom !== view.roomId) {
        game.progress.bank += game.world.cash;
        game.progress.meals += game.world.snacks;
      }
      lastRoom = view.roomId;
      pending = [];
      ack = me.state?.n ?? 0;
      startsAt = view.startsAt;
    }
    const confirmed = me.state?.n ?? 0;
    pending.splice(0, Math.max(0, confirmed - ack));
    ack = confirmed;
    const w = structuredClone(view.shared);
    for (const op of pending) act(w, me.seatId, op, op.cmd, view.serverMs);
    game.adopt(w, me.seatId, view.serverMs, baseline);
    const peers = new Map();
    for (const m of members) {
      if (m === me) continue;
      const peer = game.peers.get(m.seatId) || { name: m.name, seq: -1 };
      if (m.state && m.seq > peer.seq) {
        const pose = { ...read(m.state), ms: view.serverMs };
        peer.from = peer.to || pose;
        peer.to = pose;
        peer.seq = m.seq;
      }
      peers.set(m.seatId, peer);
    }
    game.peers = peers;
    joined = game.online = true;
    game.submit = (cmd) => {
      if (pending.length < 24) pending.push({ cmd, x: game.p.x, z: game.p.z });
      send();
    };
    if (pending.length) send();
  }
  async function join() {
    if (!active() || joining || room) return;
    clearTimeout(timer);
    // Don't tear down a solo getaway on a network or menu transition. Join
    // after banking it rather than replaying a job into an unrelated room.
    if (game.world.job && (pausedSolo || !lastRoom)) {
      timer = setTimeout(join, T.retryMs);
      return;
    }
    joining = true;
    const start = epoch;
    let ended = false;
    const current = () => !ended && start === epoch;
    function retry(reason, wait = 0) {
      if (!current()) return;
      ended = true;
      room = null;
      offline();
      if (['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'already_seated'].includes(reason))
        stopped = true;
      if (active())
        timer = setTimeout(
          join,
          Math.max(wait, Math.min(T.retryLimitMs, T.retryMs * 2 ** failures++) + T.retryJitterMs * Math.random())
        );
    }
    try {
      if (!client) {
        loading ??= import('/sdk/labs.js');
        const { createLabs } = await loading;
        if (!current() || !active()) return;
        client = createLabs({ game: 'grand-theft-raccoon' });
        client.onStatus((status) => {
          if (['retrying', 'offline', 'closed'].includes(status)) offline();
        });
      }
      const handle = await client.joinLive('keys-v1', {
        onView: (view) => {
          if (current()) sync(view);
        },
        onClose: retry,
      });
      if (current() && active()) {
        room = handle;
        failures = 0;
        send();
      } else if (!ended) handle.leave();
    } catch (e) {
      retry(e.code, e.retryAfterMs);
    } finally {
      joining = false;
      if (epoch !== start) join();
    }
  }
  function leave() {
    pausedSolo = !game.peers.size;
    playing = false;
    epoch++;
    clearTimeout(timer);
    send();
    room?.leave({ flush: true });
    room = null;
    offline();
  }
  function resume() {
    if (!room) join();
    else if (active() && room.send(packet(game, ack, []))) sync(room.view);
  }
  window.addEventListener('offline', offline);
  window.addEventListener('online', resume);
  return {
    play() {
      playing = true;
      join();
    },
    leave,
    update(dt) {
      if (!joined) {
        game.daySec = (game.daySec ?? 0) + dt;
        return;
      }
      const now = client.now();
      game.daySec = (now - startsAt) / 1000;
      for (const peer of game.peers.values()) interpolate(peer, now, dt);
      sample -= dt;
      if (sample <= 0) {
        sample = T.sendSec;
        send();
      }
    },
    close() {
      leave();
      client?.close();
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', resume);
    },
  };
}
