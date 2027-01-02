// Live skirmish link. Solo play starts at once and never waits on the network.
import { T, CID } from '../core/tuning.js';
import { MODE, OP, MAXHIT, Mirror, packPose, packFlags } from '../core/net.js';

const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden'];
export const peerName = n => String(n || 'Rider').replace(/^Guest-/, 'Rider ').slice(0, 14);

export function enqueue(queue, cmd, locked) {
  if (cmd[0] === OP.HIT || cmd[0] === OP.SELF) for (let i = queue.length - 1; i >= locked; i--) {
    const c = queue[i];
    if (c[0] === cmd[0] && c[1] === cmd[1] && c[2] + cmd[2] <= MAXHIT) { c[2] += cmd[2]; return; }
  }
  if (queue.length < 40) queue.push(cmd.slice());
}

export class Link {
  constructor(onStatus = () => {}) {
    this.onStatus = onStatus; this.client = null; this.room = null; this.game = null;
    this.epoch = 0; this.failures = 0; this.joining = false; this.stopped = false; this.status = 'off';
    this.queue = []; this.ack = 0; this.sent = 0; this.serial = 0; this.sendT = 0; this.seq = new Map(); this.names = {}; this.others = 0;
    addEventListener('online', () => { if (this.game && !this.room) this.join(); });
  }
  setClient(c) {
    this.client = c; this.unavailable = false;
    c.onStatus(s => {
      if (!this.game || this.stopped) return;
      if (s === 'retrying' || s === 'offline') this.drop('retrying');
      if (s === 'closed') { this.stopped = true; this.drop('off'); }
    });
    if (this.game) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.onStatus(s); } }
  attach(game) { this.leave(); this.game = game; this.stopped = false; this.failures = 0; this.join(); }
  leave() {
    this.epoch++; clearTimeout(this.timer);
    if (this.room) { this.flush(); const r = this.room; this.room = null; try { r.leave({ flush: true }); } catch { /* gone */ } }
    this.drop('off'); this.game = null; this.joining = false;
  }
  drop(status) {
    if (this.game?.mirror) this.game.detach();
    this.live = false; this.queue = []; this.sent = 0; this.seq.clear(); this.others = 0; this.set(status);
  }
  async join() {
    const g = this.game;
    if (!g || this.room || this.joining || this.stopped) return;
    if (!this.client) { this.set(this.unavailable ? 'off' : 'connecting'); return; }
    clearTimeout(this.timer); this.joining = true;
    const ep = this.epoch; let ended = false;
    const current = () => !ended && ep === this.epoch;
    const retry = (reason, wait = 0) => {
      if (!current()) return;
      ended = true; this.room = null;
      if (FATAL.includes(reason)) { this.stopped = true; this.drop('off'); return; }
      this.drop('retrying');
      const ms = Math.max(wait || 0, Math.min(T.retryMaxMs, T.retryMs * 2 ** this.failures++)) * (0.8 + Math.random() * 0.4);
      this.timer = setTimeout(() => this.join(), ms);
    };
    this.set('connecting');
    try {
      const h = await this.client.joinLive(MODE, { onView: v => { if (current()) this.sync(v); }, onClose: reason => retry(reason) });
      if (current()) { this.room = h; this.failures = 0; this.sync(h.view); this.flush(); }
      else if (!ended) h.leave();
    } catch (e) { retry(e?.code, e?.retryAfterMs); }
    finally { if (ep === this.epoch) this.joining = false; }
  }

  sync(v) {
    const g = this.game; if (!g || !v.shared) return;
    const me = v.members.find(m => m.playerId === this.client.playerId && m.online !== false);
    if (!me) return;
    const confirmed = me.state?.n ?? 0;
    if (!this.live || this.seat !== me.seatId || this.roomId !== v.roomId) {
      if (g.mirror) g.detach();
      this.queue = []; this.sent = 0; this.ack = confirmed; this.seq.clear(); this.seat = me.seatId; this.roomId = v.roomId; this.live = true; this.serial = 0;
    } else {
      const done = Math.max(0, confirmed - this.ack);
      this.queue.splice(0, done); this.sent = Math.max(0, this.sent - done); this.ack = confirmed;
    }
    this.set('live');
    const others = v.members.filter(m => m !== me && m.online);
    this.others = others.length;
    for (const m of v.members) this.names[m.seatId] = peerName(m.name);
    const w = v.shared.on ? v.shared.m : null;
    if (!w) { if (g.mirror) g.detach(); this.queue.length = this.sent; this.seq.clear(); return; }
    if (!g.mirror || g.m.serial !== w.g) {
      this.queue.length = this.sent; this.seq.clear();
      const m = new Mirror(w, me.seatId, c => this.push(m, c), this.names);
      if (!m.sim.me) return;
      g.attach(m);
    } else g.m.adopt(w);
    for (const o of others) if (o.state && o.seq !== this.seq.get(o.seatId)) { this.seq.set(o.seatId, o.seq); if (o.state.g === w.g) g.m.peer(o.seatId, o.state); }
  }
  push(m, c) {
    const g = this.game; if (!g || g.m !== m) return;
    if (this.serial !== m.serial) { if (this.sent) return; this.queue = []; this.serial = m.serial; }
    enqueue(this.queue, c, this.sent);
  }
  flush() {
    const g = this.game; if (!this.room || !this.live || !g) return;
    const m = g.mirror ? g.m : null, b = g.me;
    if (m && this.serial !== m.serial && !this.sent) { this.queue = []; this.serial = m.serial; }
    const n = this.sent || Math.min(T.maxCmds, this.queue.length);
    const st = { p: packPose(b), f: m ? packFlags(b) : 0, c: [Math.max(0, CID.indexOf(g.cls)), g.arenaI], g: this.serial, l: m && b.alive ? Math.max(0, Math.min(1e6, b.life)) : 0, n: this.ack + n, q: this.queue.slice(0, n) };
    if (this.room.send(st)) this.sent = n;
  }
  update(dt) {
    if (!this.live || !this.game) return;
    this.sendT -= dt;
    if (this.sendT <= 0) { this.sendT = 1 / (this.game.mirror ? T.sendHz : 2); this.flush(); }
  }
}
