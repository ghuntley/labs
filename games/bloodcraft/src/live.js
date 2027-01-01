// Drop-in link to the live Vale. Local play never waits for it.
import { T } from './tuning.js';
import * as R from './realm.js';
import { heroName, EMOTES } from './data.js';
import { LocalRealm } from './game.js';

export const MODE = 'vale-v2';
const FATAL = ['closed', 'replaced', 'policy', 'player_changed', 'unauthorized', 'forbidden', 'already_seated', 'not_found'];

export function packPose(s, name) {
  const yaw = ((Math.round((s.yaw / (Math.PI * 2)) * 256) % 256) + 256) % 256;
  return [R.clamp(Math.round(s.x * 10), R.BOUNDS.minX * 10, R.BOUNDS.maxX * 10), R.clamp(Math.round(s.z * 10), R.BOUNDS.minZ * 10, R.BOUNDS.maxZ * 10),
    yaw, s.cls | (s.lvl << 2), R.clamp(Math.round(s.hp), 0, 1000), s.target, s.flags & 15, s.look & 31, name & 63, ((s.act & 63) << 3) | (s.anim & 7)];
}
export function unpackPose(id, p) {
  const [x, z, yaw, cl, hp, target, flags, look, name, act] = p;
  return { id, x: x / 10, z: z / 10, yaw: (yaw / 256) * Math.PI * 2, cls: cl & 3, lvl: cl >> 2, hp, target, flags, look, name: heroName(cl & 3, name), actSeq: act >> 3, act: act & 7 };
}
export function packCmd(op, a = 0, b = 0, c = 0) {
  a = Math.round(a); b = Math.round(b);
  if (op === R.OP.HIT) b = R.clamp(b, 0, 60000);
  if (op === R.OP.HEAL || op === R.OP.WARD) b = R.clamp(b, 1, 600);
  return [op, a, b, c];
}

export class LiveLink {
  constructor(room, game) {
    this.live = true; this.room = room; this.game = game; this.id = room.seatId;
    this.queue = []; this.ack = 0; this.cur = null; this.list = []; this.sendT = 0; this.ev = 0; this.last = null;
  }
  read(view) {
    const me = view.members.find((m) => m.seatId === this.id);
    const ack = me?.state?.n ?? 0;
    if (ack > this.ack) { this.queue.splice(0, ack - this.ack); this.ack = ack; }
    this.list = view.members.filter((m) => m.online && m.state && m.seatId !== this.id).map((m) => ({ ...unpackPose(m.seatId, m.state.p), who: m.playerId ?? m.seatId }));
    this.cur = R.decode(view.shared);
    return this.cur;
  }
  view() { return this.cur; }
  peers() { return this.list; }
  pose(s) { this.last = s; }
  cmd(op, a, b, c) {
    const cmd = packCmd(op, a, b, c);
    // Merge plain hits that have not been acknowledged into one entry still unsent.
    if (this.queue.length >= 40) return false;
    const tail = this.queue.length > this.sent ? this.queue[this.queue.length - 1] : null;
    if (tail && op === R.OP.HIT && tail[0] === op && tail[1] === cmd[1] && tail[3] === cmd[3]) tail[2] = Math.min(60000, tail[2] + cmd[2]);
    else this.queue.push(cmd);
    return true;
  }
  sent = 0;
  flush() {
    if (!this.last) return;
    const q = this.queue.slice(0, 6);
    if (this.room.send({ p: packPose(this.last, this.game.hero.name), n: this.ack + q.length, q: q.map((c) => c.slice()) })) this.sent = q.length;
  }
  tick(dt, game) {
    this.sendT -= dt;
    if (this.sendT <= 0) { this.sendT = T.sendSec; this.last = game.pose(); this.flush(); }
  }
  emote(i) { return this.room.emit?.({ n: ++this.ev, e: i }); }
}

export class Net {
  constructor(onChange = () => {}) { this.onChange = onChange; this.status = 'offline'; this.epoch = 0; this.fails = 0; this.want = false; }
  setClient(client) {
    this.client = client;
    client.onStatus((s) => { if (['retrying', 'offline', 'closed'].includes(s)) this.drop(); });
    if (this.want) this.join();
  }
  set(s) { if (s !== this.status) { this.status = s; this.onChange(s); } }
  start(game) { this.game = game; this.want = true; this.join(); }
  stop() {
    this.want = false; this.epoch++; clearTimeout(this.timer);
    if (this.link) { this.link.flush(); this.room?.leave({ flush: true }); }
    else this.room?.leave();
    this.room = null;
    this.drop(); this.set('offline');
  }
  // Fall back to a private realm, keeping companions.
  drop() {
    if (!this.link) return;
    const g = this.game, hadParty = !!g.party;
    // Remember human companions so a pause or a blip doesn't split the party.
    const mates = this.link.list.filter((o) => g.allies().some((a) => a.id === o.id)).map((o) => o.who);
    if (mates.length) g.mates = { who: mates, bots: g.allies().some((a) => a.bot) };
    this.link = null;
    const local = new LocalRealm((Math.random() * 1e9) | 0);
    g.attach(local);
    if (hadParty) { g.send(R.OP.MUSTER); }
    this.set(this.want ? 'connecting' : 'offline');
  }
  retry(code, wait = 0) {
    this.room = null; this.drop();
    if (FATAL.includes(code)) { this.want = false; this.set('offline'); return; }
    if (!this.want) return;
    this.set('offline');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.join(), Math.max(wait || 0, Math.min(T.retryMaxMs, T.retryMs * 2 ** this.fails++)) + Math.random() * 500);
  }
  async join() {
    if (!this.want || !this.client || this.room) return;
    if (this.joining) { this.again = true; return; }
    // Never swap worlds in the middle of a fight.
    if (this.game.inCombat && this.game.p.alive) { clearTimeout(this.timer); this.timer = setTimeout(() => this.join(), 2000); return; }
    const ep = ++this.epoch;
    this.joining = true; this.set('connecting');
    let pending = null;
    const onView = (view) => {
      if (ep !== this.epoch) return;
      if (!this.room) { pending = view; return; }
      this.apply(view);
    };
    try {
      const room = await this.client.joinLive(MODE, {
        onView,
        onEvent: (e, from) => { const o = this.game.others.get(from); if (o && ep === this.epoch) this.game.emit('bark', { e: o, text: EMOTES[e.e] }); },
        onClose: (reason) => { if (ep === this.epoch) { this.epoch++; this.retry(reason); } },
      });
      if (ep !== this.epoch || !this.want) { room.leave(); return; }
      this.room = room; this.fails = 0;
      this.apply(pending || room.view);
    } catch (err) {
      if (ep === this.epoch) this.retry(err?.code, err?.retryAfterMs);
    } finally {
      this.joining = false;
      // A restart while the handshake was in flight.
      if (this.again) { this.again = false; this.join(); }
    }
  }
  apply(view) {
    const g = this.game;
    if (!this.link) {
      const hadParty = !!g.party;
      this.link = new LiveLink(this.room, g);
      const me = view.members.find((m) => m.seatId === this.room.seatId);
      this.link.ack = me?.state?.n ?? 0;
      this.link.read(view);
      g.attach(this.link);
      const mates = g.mates; g.mates = null;
      const back = mates && this.link.list.find((o) => mates.who.includes(o.who));
      if (back && !g.party) { g.send(R.OP.JOIN, back.id); if (mates.bots) g.send(R.OP.MUSTER); }
      else if (hadParty && !g.party) g.send(R.OP.MUSTER);
      this.link.flush();
      this.set('online');
      return;
    }
    const before = this.link.ack, v = this.link.read(view);
    this.link.sent = Math.max(0, this.link.sent - (this.link.ack - before));
    g.adopt(v);
  }
}
