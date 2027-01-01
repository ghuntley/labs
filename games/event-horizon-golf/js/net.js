// Connection management around /sdk/labs.js. Never blocks local play.
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];

export class Uplink {
  constructor(client, on) {
    this.client = client; this.on = on; this.room = null; this.want = false; this.epoch = 0; this.tries = 0; this.ev = 0;
    client.onStatus(s => {
      this.status = s;
      if (s === 'offline' || s === 'retrying' || s === 'closed') { if (this.room && this.kind === 'live') this.on.lost(s); }
      this.on.status?.(s);
    });
  }
  now() { return this.client.now(); }

  // ---- public drop-in
  join() { this.want = true; this.kind = 'live'; this.attempt(); }
  async attempt() {
    if (!this.want || this.room || this.joining || this.stopped || document.hidden) return;
    clearTimeout(this.timer); this.timer = null;
    this.joining = true;
    const ep = ++this.epoch;
    let again = false;
    const fail = (reason, after = 0) => {
      if (ep !== this.epoch) return;
      this.epoch++; this.room = null; this.on.lost(reason);
      if (FATAL.includes(reason)) { this.stopped = true; return; }
      if (this.want) this.timer = setTimeout(() => this.attempt(), Math.max(after, Math.min(20000, 1000 * 2 ** this.tries++)) + Math.random() * 400);
    };
    try {
      const room = await this.client.joinLive('open-v1', {
        onView: v => { if (ep === this.epoch && this.want) this.view(v); },
        onClose: reason => fail(reason),
        onEvent: (e, seat) => { if (ep === this.epoch) this.on.emote(seat, e.k); },
      });
      if (ep !== this.epoch || !this.want) { room.leave(); again = true; }
      else { this.room = room; this.tries = 0; this.ev = 0; this.view(room.view); }
    } catch (e) { if (ep !== this.epoch) again = true; fail(e.code, e.retryAfterMs); }
    finally { this.joining = false; if (again && this.want) this.attempt(); }
  }
  view(v) {
    const self = v.members.find(m => m.playerId === this.client.playerId);
    if (!self || !v.shared || !this.room) return;
    const names = new Map(v.members.map(m => [m.seatId, m.name]));
    this.on.world(v.shared, self.seatId, names, v.members.filter(m => m.online).map(m => [m.seatId, m.state]), 'live');
  }
  send(st) { return !!this.room && this.room.send(st); }
  emote(k) { this.room?.emit?.({ n: ++this.ev, k }); }
  leave() {
    this.want = false; this.epoch++; clearTimeout(this.timer); this.timer = null; clearInterval(this.beat);
    const r = this.room; this.room = null; this.kind = null;
    r?.leave({ flush: true });
  }

  // ---- private match
  async open(code) {
    this.leave();
    const ep = ++this.epoch; this.kind = 'match'; this.last = null;
    const opts = {
      mode: 'club-v1',
      onView: v => { if (ep === this.epoch) this.matchView(v); },
      onClose: reason => { if (ep !== this.epoch) return; this.room = null; clearInterval(this.beat); this.on.closed(reason); },
    };
    const room = code ? await this.client.joinRoom({ ...opts, code }) : await this.client.createRoom(opts);
    if (ep !== this.epoch) { room.leave(); return null; }
    this.room = room;
    this.beat = setInterval(() => { if (this.room?.view.phase === 'running' && this.kind === 'match') this.room.send(this.last || idle()); }, 1000);
    this.matchView(room.view);
    return room;
  }
  matchView(v) {
    this.on.lobby(v, this.client.playerId);
    const m = v.match;
    if (!m) return;
    if (!m.world && !m.dead) { this.room?.send(idle()); return; }
    const names = new Map(v.members.map(p => [m.seats[p.playerId], p.name]));
    const states = Object.entries(m.states).map(([k, s]) => [Number(k), s]);
    if (m.world) this.on.world(m.world, m.me, names, states, 'match');
    if (v.phase === 'finished') { clearInterval(this.beat); this.on.over(m); }
  }
  sendMatch(st) { this.last = st; return !!this.room && this.room.send(st); } // the heartbeat resends after a dropout
  start() { return this.room?.start(); }
}
const idle = () => ({ r: 999999999, n: 0, h: [0, 0, 0, 0, 0, 0, 0, -1], o: 0, e: [0, 0], s: 0, f: 0, b: 0, c: 0, d: 0, w: 0, x: 0 });
