import { PHASES, mix, clamp, track } from './physics.js';

const fields = ['s', 'x', 'y', 'd', 'a', 'v', 'lean', 'tuck', 'flip', 'spin', 'grab', 'slam'];
export function encode(r, record = { best: 0, peak: 0 }) {
  const lane = Number(r.phase === 'lane'), { game } = r;
  const data = { run: r.run, tier: r.tier, phase: lane ? 2 : PHASES.indexOf(r.phase), lane, best: record.best,
    peak: Math.max(record.peak, Math.round(r.peak)), score: game.score, frame: r.frame,
    strikes: game.strikes, pins: game.pins + (r.result ? 0 : r.down) };
  for (const k of fields) data[k] = Math.round(r[k] * 100);
  return data;
}
export function decode(data) {
  const pose = { ...data, phase: data.lane ? 'lane' : PHASES[data.phase] };
  for (const k of fields) pose[k] /= 100;
  return pose;
}
export function interpolate(a, b, t) {
  if (a.run !== b.run || a.tier !== b.tier || b.s - a.s > 13) return { ...b };
  const r = { ...a };
  for (const k of fields) {
    let end = b[k];
    if (['flip', 'spin', 'grab'].includes(k) && a[k] > end) end++;
    r[k] = mix(a[k], end, t);
  }
  if (b.phase === 'plunge') Object.assign(r, track(r.s, r.tier));
  return r;
}
class Peer {
  constructor(member, color) {
    this.name = member.name;
    this.color = color;
    this.seat = member.seatId;
    this.samples = [];
  }
  push(m) {
    if (!m.state || this.seq === m.seq) return;
    this.seq = m.seq;
    this.latest = decode(m.state);
    if (this.samples.at(-1)?.r.run !== this.latest.run) this.baseline = this.latest.pins;
    this.samples.push({ now: performance.now(), r: this.latest });
    if (this.samples.length > 6) this.samples.shift();
  }
  sample(now, burst) {
    const time = now - 115, frames = this.samples;
    while (frames.length > 1 && frames[1].now <= time) frames.shift();
    const [a, b] = frames;
    if (!a) return [];
    const r = b ? interpolate(a.r, b.r, clamp((time - a.now) / Math.max(1, b.now - a.now))) : { ...a.r };
    if (r.phase === 'impact' && r.pins > this.baseline && this.hit !== r.run) {
      this.hit = r.run;
      burst(r);
    }
    return [{ ...r, seat: this.seat, name: this.name, color: this.color }];
  }
}

// The SDK resumes an admitted seat. Only retry *admission* here. Invalidate
// outstanding promises and callbacks when the page leaves or pauses.
export function multiplayer(client, presence) {
  const peers = new Map();
  let active = false, stopped = false, joining = false, room, retry, epoch = 0, failures = 0;
  const clear = () => { peers.clear(); presence(null, []); };
  const wanted = () => active && !stopped && !document.hidden && navigator.onLine;
  function backoff({ code, retryAfterMs = 0 }) {
    if (['replaced', 'closed', 'player_changed', 'policy', 'forbidden', 'unauthorized'].includes(code)) stopped = true;
    if (!wanted()) return;
    clearTimeout(retry);
    retry = setTimeout(join, Math.max(retryAfterMs, Math.min(30000, 950 * 2 ** failures++) + Math.random() * 400));
  }
  function receive(view) {
    const all = view.members.filter(m => m.online), self = all.find(m => m.playerId === client.playerId);
    if (!self) return clear();
    const others = all.filter(m => m !== self);
    for (const id of peers.keys()) if (!others.some(m => m.seatId === id)) peers.delete(id);
    for (const m of others) {
      if (!peers.has(m.seatId)) {
        const colors = new Set(Array.from(peers.values(), p => p.color));
        let color = 1;
        while (colors.has(color)) color++;
        peers.set(m.seatId, new Peer(m, color));
      }
      peers.get(m.seatId).push(m);
    }
    presence(self, Array.from(peers.values()));
  }
  async function join() {
    if (!wanted() || room || joining) return;
    clearTimeout(retry);
    joining = true;
    const token = epoch;
    let closed = false;
    try {
      const handle = await client.joinLive('ramp-v1', {
        onView(view) { if (token === epoch && !closed && wanted()) receive(view); },
        onClose(code) {
          if (token !== epoch || closed) return;
          closed = true;
          room = null;
          clear();
          if (code !== 'left') backoff({ code });
        },
      });
      if (token === epoch && !closed && wanted()) { room = handle; failures = 0; }
      else if (!closed) handle.leave();
    } catch (error) {
      if (token === epoch && !closed) backoff(error);
    } finally {
      joining = false;
      if (epoch !== token) join();
    }
  }
  client.onStatus(status => {
    if (status === 'offline' || status === 'retrying') clear();
  });
  window.addEventListener('online', join);
  window.addEventListener('offline', clear);
  return {
    play() { active = true; join(); },
    leave() {
      active = false;
      epoch++;
      clearTimeout(retry);
      const old = room;
      room = null;
      old?.leave();
      clear();
    },
    send(r, record) { if (wanted()) room?.send(encode(r, record)); },
    sample(now, burst) { return Array.from(peers.values()).flatMap(p => p.sample(now, burst)); },
  };
}
