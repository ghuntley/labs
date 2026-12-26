import { clamp, laneX, mix } from './race.js';

// Centiradians and centimetres. Grip flags interpolate the wrist between
// planted and free; the secure bar (and therefore rope status) never blends.
const factors = { p: 100, a: 100, pitch: 100, armL: 100, armR: 100, legL: 100, legR: 100,
  left: 1, right: 1, length: 100, lift: 100, sway: 100, drop: 100, drift: 100 };
export function packet(p) {
  const s = { bar: p.bar };
  for (const k in factors) s[k] = Math.round(p[k] * factors[k]);
  return s;
}
export class Field {
  constructor() { this.seats = new Map(); }
  update(members, now) {
    const replacement = new Map();
    for (const { seatId, name, seq, online, state } of members) {
      if (!online) continue;
      const samples = this.seats.get(seatId) ?? [];
      const last = samples[samples.length - 1];
      if (state && seq !== last?.seq) {
        const p = { bar: state.bar, name, seatId };
        for (const k in factors) p[k] = state[k] / factors[k];
        if (now - last?.now > 500) samples.length = 0;
        samples.push({ seq, now, p });
        if (samples.length > 6) samples.shift();
      }
      replacement.set(seatId, samples);
    }
    this.seats = replacement;
  }
  sample(now) {
    const peers = [], at = now - 110;
    for (const frames of this.seats.values()) {
      while (frames.length > 1 && frames[1].now <= at) frames.shift();
      const [a, b] = frames;
      if (!a) continue;
      const pose = { ...a.p };
      if (b) {
        const t = clamp((at - a.now) / Math.max(1, b.now - a.now));
        for (const key in factors) pose[key] = mix(a.p[key], b.p[key], t);
      }
      peers.push(pose);
    }
    // Everyone gets the outside view. Lane is cosmetic; rank and geometry
    // along the arch only depend on the shared absolute rung coordinates.
    return peers.sort((a, b) => a.seatId - b.seatId).map((p, i) => ({ ...p, x: laneX(i + 1) }));
  }
}

export function live(client) {
  const field = new Field();
  let active = false, joined = false, joining = false, blocked = false;
  let room, timer, startsAt, epoch = 0, attempts = 0;
  const wanted = () => active && !blocked && !document.hidden && navigator.onLine;
  const clear = () => { joined = false; field.seats.clear(); };
  function retry({ code, retryAfterMs = 0 }) {
    if (['player_changed', 'replaced', 'closed', 'policy', 'forbidden', 'unauthorized'].includes(code)) blocked = true;
    if (!wanted()) return;
    clearTimeout(timer);
    const delay = Math.min(20000, 850 * 2 ** Math.min(5, attempts++) + Math.random() * 400);
    timer = setTimeout(join, Math.max(retryAfterMs, delay));
  }
  async function join() {
    if (!wanted() || joining || room) return;
    joining = true;
    clearTimeout(timer);
    const ticket = epoch;
    let closed = false;
    const current = () => !closed && ticket === epoch;
    try {
      const handle = await client.joinLive('crossing-v3', {
        onView(view) {
          if (!current() || !wanted()) return;
          const me = view.members.find(m => m.playerId === client.playerId && m.online);
          if (!me) return clear();
          joined = true; startsAt = view.startsAt;
          field.update(view.members.filter(m => m.seatId !== me.seatId), performance.now());
        },
        onClose(reason) {
          if (!current()) return;
          closed = true; room = null; clear();
          if (reason !== 'left') retry({ code: reason });
        },
      });
      if (current() && wanted()) { room = handle; attempts = 0; }
      else if (!closed) handle.leave();
    } catch (error) {
      if (current()) { closed = true; clear(); retry(error); }
    } finally {
      joining = false;
      if (ticket !== epoch && wanted()) join();
    }
  }
  const stop = client.onStatus(status => { if (['retrying', 'offline', 'closed'].includes(status)) clear(); });
  window.addEventListener('online', join);
  window.addEventListener('offline', clear);
  function leave() {
    active = false; epoch++; clearTimeout(timer);
    const old = room;
    room = null; clear(); old?.leave();
  }
  return {
    play() { active = true; join(); }, leave,
    send: pose => joined && room?.send(packet(pose)),
    peers: now => field.sample(now),
    // Same crosswind phase for hot joins and resumed seats. No clock data
    // in motion packets; disconnected climbers keep their local pendulum.
    windTime: () => joined ? (client.now() - startsAt) / 1000 : undefined,
    get count() { return joined ? field.seats.size + 1 : 0; },
    close() {
      leave(); stop(); client.close();
      window.removeEventListener('online', join); window.removeEventListener('offline', clear);
    },
  };
}
