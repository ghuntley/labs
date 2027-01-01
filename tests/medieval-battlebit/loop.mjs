// An in-process stand-in for the hub and SDK, so whole clients can be tested without sockets.
import * as W from '../../games/medieval-battlebit/core/wire.js';
import { Link } from '../../games/medieval-battlebit/js/net.js';

export function loopHub(opts = {}) {
  const hub = { now: 1000, w: W.initial(opts.seed ?? 77, { maxLive: 99, ...opts }), seats: new Map(), next: 1, bytes: 0, maxBytes: 0, maxPacket: 0 };
  const view = () => ({ roomId: 'room', seed: 77, members: [...hub.seats.values()].map(s => ({ playerId: s.pid, seatId: s.id, name: 'Guest-' + s.pid, online: s.online, seq: s.seq, state: s.state })), shared: JSON.parse(JSON.stringify(hub.w)) });
  hub.presence = () => { W.presence(hub.w, [...hub.seats.values()].map(s => ({ seatId: s.id, online: s.online })), hub.now); hub.cast(); };
  hub.cast = () => {
    const str = JSON.stringify(view()); hub.bytes = str.length; hub.maxBytes = Math.max(hub.maxBytes, str.length);
    for (const s of hub.seats.values()) if (s.online) s.opts.onView(JSON.parse(str));
  };
  hub.advance = ms => { for (let t = 0; t < ms; t += 50) { hub.now += 50; if (W.tick(hub.w, hub.now)) hub.cast(); else if (hub.dirty) hub.cast(); hub.dirty = false; } };
  hub.sim = () => W.hostOf(hub.w).sim;
  hub.client = pid => {
    const subs = [];
    const c = {
      playerId: pid, onStatus(f) { subs.push(f); f('online'); return () => {}; }, status(s) { subs.forEach(f => f(s)); },
      async joinLive(mode, o) {
        if (c.fail) throw Object.assign(new Error(c.fail), { code: c.fail });
        const s = { pid, id: hub.next++, online: true, seq: 0, state: null, opts: o, last: null };
        hub.seats.set(s.id, s); c.seat = s; c.joins = (c.joins || 0) + 1;
        W.presence(hub.w, [...hub.seats.values()].map(q => ({ seatId: q.id, online: q.online })), hub.now);
        const first = view(); hub.cast();
        return {
          view: first, seatId: s.id,
          send(pkt) {
            if (!s.online || !hub.seats.has(s.id)) return false;
            const str = JSON.stringify(pkt); hub.maxPacket = Math.max(hub.maxPacket, str.length);
            const st = JSON.parse(str);
            if (str.length > 256 || !W.validPacket(st, s.state)) throw new Error('invalid packet ' + str);
            W.reduce(hub.w, st, s.state, { seatId: s.id, now: hub.now }); s.state = st; s.seq++; hub.dirty = true; return true;
          },
          emit(e) {
            if (!W.validEvent(e, s.last)) throw new Error('invalid event ' + JSON.stringify(e));
            s.last = e; for (const q of hub.seats.values()) if (q !== s && q.online) q.opts.onEvent(e, s.id); return true;
          },
          leave() { if (hub.seats.delete(s.id) && hub.seats.size) hub.presence(); o.onClose('left'); },
        };
      },
    };
    return c;
  };
  return hub;
}

export async function seatClient(hub, pid, game, side = 0, hooks = {}) {
  const link = new Link(hooks), client = hub.client(pid);
  link.setClient(client); link.attach(game, side);
  await new Promise(r => setTimeout(r, 0));
  return { link, client, game, events: [], input: null };
}
// Run hub and clients together for `sec` seconds.
export function run(hub, cs, sec, each) {
  const dt = 1 / 20;
  for (let i = 0; i < Math.round(sec * 20); i++) {
    for (const c of cs) { const inp = c.input ? c.input(c.game, dt) : undefined; c.game.update(dt, inp); const ev = c.game.take(); c.events.push(...ev); c.link.observe(ev); c.link.update(dt); }
    hub.advance(50); each?.(i);
  }
}
