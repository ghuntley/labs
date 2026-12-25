import { clamp, floorAt, mix } from './course.js';

const scaled = ['x', 's', 'y', 'lean', 'air', 'charge', 'age', 'impact'];
export function encode(r, run) {
  const data = { run, style: r.style, count: r.count, state: r.state };
  for (const k of scaled) data[k] = Math.round(r[k] * 100);
  // basin-v1 carries clearance, not world height. Grounded stays zero
  // even at the low lip of a bank, where the actual y is negative.
  data.y = r.state === 'air' ? Math.round((r.y - floorAt(r.count, r.x, r.s)) * 100) : 0;
  return data;
}
// Interpolate a tenth of a second behind, then freeze. Never tween back up
// the basin or replay an old splash on a new seat, reconnect or instant retry.
export class Peer {
  constructor(name) {
    this.name = name;
    this.frames = [];
  }
  push({ state, seq }, now) {
    if (!state || seq === this.seq) return;
    this.seq = seq;
    const pose = { ...state };
    for (const k of scaled) pose[k] /= 100;
    const last = this.frames.at(-1)?.pose;
    // basin-v1 has no velocity fields. Recover dx/ds between samples instead
    // of pointing a remote board down the pad or across a retry.
    if (last?.run !== pose.run || last.state === 'ready') this.frames.length = 0;
    pose.heading = this.frames.length && pose.s > last.s ? (pose.x - last.x) / (pose.s - last.s) : 0;
    this.frames.push({ pose, now });
    if (this.frames.length > 5) this.frames.shift();
  }
  sample(now) {
    now -= 110;
    while (this.frames.length > 1 && this.frames[1].now <= now) this.frames.shift();
    const [a, b] = this.frames;
    if (!a) return null;
    const r = { ...a.pose };
    if (b) {
      const t = clamp((now - a.now) / Math.max(1, b.now - a.now));
      for (const k of scaled) r[k] = mix(a.pose[k], b.pose[k], t);
      r.heading = mix(a.pose.heading, b.pose.heading, t);
      if (r.state === 'roll' && b.pose.state === 'air' && t > 0) r.state = 'air';
      if (r.state === 'air' && b.pose.state !== 'air') r.air = mix(a.pose.air, 1, t);
    }
    r.y += floorAt(r.count, r.x, r.s);
    return r;
  }
}

export function basin(client, presence) {
  const peers = new Map();
  let active = false,
    pending = false,
    room,
    timer,
    own,
    stopped = false,
    epoch = 0,
    backoff = 750;
  // navigator.onLine is a retry hint, not reachability (e.g. loopback-only
  // or a LAN). Let the initial SDK handshake decide whether we have a seat.
  const wanted = () => active && !document.hidden && !stopped;
  const clear = () => {
    own = null;
    peers.clear();
    presence(0);
  };
  function retry(code, min = 0) {
    if (['policy', 'player_changed', 'replaced', 'closed', 'unauthorized', 'forbidden'].includes(code)) stopped = true;
    if (!wanted() || !navigator.onLine) return;
    clearTimeout(timer);
    timer = setTimeout(join, Math.max(min, backoff + Math.random() * 300));
    backoff = Math.min(backoff * 2, 15000);
  }
  async function join() {
    if (pending || room || !wanted()) return;
    clearTimeout(timer);
    pending = true;
    const id = epoch;
    let closed = false;
    try {
      const handle = await client.joinLive('basin-v1', {
        onView({ members }) {
          if (closed || id !== epoch || !wanted()) return;
          const online = members.filter(m => m.online);
          const self = online.find(m => m.playerId === client.playerId);
          if (!self) return clear();
          own = self.state;
          for (const seat of peers.keys()) if (!online.some(m => m.seatId === seat)) peers.delete(seat);
          for (const m of online) {
            if (m.playerId === client.playerId) continue;
            if (!peers.has(m.seatId)) peers.set(m.seatId, new Peer(m.name));
            peers.get(m.seatId).push(m, performance.now());
          }
          presence(online.length);
        },
        onClose(reason) {
          if (id !== epoch || closed) return;
          closed = true;
          room = null;
          clear();
          if (reason !== 'left') retry(reason);
        },
      });
      if (!closed && id === epoch && wanted()) {
        room = handle;
        backoff = 750;
      } else if (!closed) handle.leave();
    } catch (e) {
      if (id === epoch && !closed) retry(e.code, e.retryAfterMs);
    } finally {
      pending = false;
      if (id !== epoch) join();
    }
  }
  client.onStatus(s => {
    if (s === 'retrying' || s === 'offline') clear();
  });
  window.addEventListener('offline', clear);
  window.addEventListener('online', join);
  return {
    peers,
    enter() {
      active = true;
      join();
    },
    send(r, run) {
      // No redundant traffic once the server has echoed a stationary pose.
      if (!room || !wanted()) return;
      if (own?.run === run && (r.state === 'ready' || (r.age && own.age === Math.round(r.age * 100)))) return;
      room.send(encode(r, run));
    },
    leave() {
      active = false;
      epoch++;
      clearTimeout(timer);
      room?.leave();
      room = null;
      clear();
    },
  };
}
