import { clamp, mix } from './course.js';

const fields = ['s', 'x', 'v', 'air', 'lean', 'pitch', 'crash', 'steer', 'dust'];
// Safe integer centimetres along the endless ridge; absolute altitude is
// track(s).y + rise + air on every peer. Never transmit a rebased coordinate.
export function encode(r, run) {
  const state = { run, drift: r.drift, tuck: r.tuck };
  for (const key of fields) state[key] = Math.round(r[key] * 100);
  if (state.air && r.trick) {
    state.trick = r.trick;
    state.phase = Math.round(r.phase * 1000);
  }
  return state;
}
export function decode(state) {
  const r = { run: state.run, drift: state.drift, tuck: state.tuck, trick: state.trick || '', phase: (state.phase || 0) / 1000 };
  for (const key of fields) r[key] = state[key] / 100;
  return r;
}
export function interpolate(a, b, t) {
  if (a.run !== b.run || b.s - a.s > 12 || !!a.crash !== !!b.crash) return { ...b };
  const r = { ...b };
  t = clamp(t);
  for (const key of fields) r[key] = mix(a[key], b[key], t);
  if (a.trick === b.trick && a.phase <= b.phase) r.phase = mix(a.phase, b.phase, t);
  else {
    // Interpolate through upright at a chain boundary, including successive
    // identical flips. Never rewind a rotation to get to the next snapshot.
    const phase = mix(a.trick ? a.phase - 1 : 0, b.phase, t);
    r.trick = phase < 0 ? a.trick : b.trick;
    r.phase = phase < 0 ? phase + 1 : phase;
  }
  return r;
}
export class Peer {
  constructor(name, color) {
    this.name = name;
    this.color = color;
    this.samples = [];
  }
  push(member, now) {
    if (!member.state || member.seq === this.seq) return;
    this.seq = member.seq;
    const pose = decode(member.state);
    this.samples.push({ now, pose });
    if (this.samples.length > 6) this.samples.shift();
  }
  sample(now) {
    const frames = this.samples, time = now - 110;
    while (frames.length > 1 && frames[1].now <= time) frames.shift();
    const [a, b] = frames;
    if (!a) return;
    const r = b ? interpolate(a.pose, b.pose, (time - a.now) / Math.max(1, b.now - a.now)) : { ...a.pose };
    // Coast through a single dropped snapshot, then freeze, not a catch-up burst.
    if (!b) r.s += r.v * clamp(time - a.now, 0, 110) / 1000;
    return Object.assign(r, { name: this.name, color: this.color, live: true });
  }
}

// One ongoing public instance. The SDK owns transport recovery; we retry
// admission only. Epochs fence views and late handles after pause or teardown.
export function liveRidge(client, receive, clear) {
  let room, timer, active = false, joining = false, stopped = false, generation = 0, attempts = 0;
  const wanted = () => active && !stopped && !document.hidden && navigator.onLine;
  function retry({ code, retryAfterMs = 0 }) {
    if (['policy', 'player_changed', 'replaced', 'closed', 'unauthorized', 'forbidden'].includes(code)) stopped = true;
    if (!wanted()) return;
    clearTimeout(timer);
    const delay = Math.min(15000, 750 * 2 ** Math.min(5, attempts++) + Math.random() * 350);
    timer = setTimeout(join, Math.max(retryAfterMs, delay));
  }
  async function join() {
    if (!wanted() || joining || room) return;
    clearTimeout(timer);
    const epoch = generation;
    let closed = false;
    const current = () => !closed && epoch === generation && wanted();
    joining = true;
    try {
      const handle = await client.joinLive('ridge-v1', {
        onView(view) {
          if (!current()) return;
          const members = view.members.filter(m => m.online);
          const self = members.find(m => m.playerId === client.playerId);
          if (self) receive(members.filter(m => m.seatId !== self.seatId));
          else clear();
        },
        onClose(reason) {
          if (closed || epoch !== generation) return;
          closed = true;
          room = null;
          clear();
          if (reason !== 'left') retry({ code: reason });
        },
      });
      if (current()) { room = handle; attempts = 0; }
      else if (!closed) handle.leave();
    } catch (error) {
      if (!closed && epoch === generation) { closed = true; retry(error); }
    } finally {
      joining = false;
      if (epoch !== generation && wanted()) join();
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
      generation++;
      clearTimeout(timer);
      const old = room;
      room = null;
      clear();
      old?.leave();
    },
    send: state => wanted() && room?.send(state),
  };
}
