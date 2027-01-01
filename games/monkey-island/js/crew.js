// Fellow pirates in the cove, whether they arrive over the wire or are local rogues.
import * as Cove from './cove.js';
import { CMD } from './cove.js';
import { T } from './tuning.js';
import { ROOMS, GEO, clampFloor } from './world.js';
import { walker, walkTo, halt, stepWalker } from './motion.js';
import { INSULTS } from './insults.js';

export const NAMES = ['Calico Jo', 'Barnacle Bart', 'Salty Meg', 'One-Boot Nell', 'Dashing Dan', 'Rum Rita', 'Peg-Leg Pete', 'Mildew Molly'];
export const EMOTES = ['Ahoy, matey!', 'Arrr!', 'Fancy a duel?', 'Nice hat!', 'Shiver me timbers!', 'I\'m completely lost.', 'Yo ho ho!', 'Fair winds!'];
export const POSES = ['idle', 'walk', 'talk', 'cheer', 'guard', 'think', 'reach', 'laugh'];
const BOT_NAMES = ['Bosun Bramble', 'Winnie Whiskers', 'Soggy Sam'];
const BOT_CHAT = ['Have you tried using the thing on the other thing?', 'I\'ve been carrying this bucket for weeks.', 'Lovely night for a haunting.', 'Does anyone else hear boss music?', 'I challenged a crab once. It won.'];

// Common face for both backends.
class Crew {
  constructor() { this.world = null; this.me = 0; this.peers = new Map(); this.queue = []; this.handlers = {}; this.seenFeed = null; }
  on(h) { Object.assign(this.handlers, h); return this; }
  name(id) { if (id === this.me) return 'You'; const p = this.world?.players.find(q => q.id === id) || this.peers.get(id); return p ? this.nameOf(p) : 'A departed pirate'; }
  nameOf(p) { return NAMES[p.look % 8]; }
  get others() { return this.world ? this.world.players.filter(p => p.id !== this.me && p.online) : []; }
  get mine() { return this.world?.players.find(p => p.id === this.me); }
  send(cmd, x = 0, y = 0, z = 0) { this.queue.push([CMD[cmd], x, y, z]); if (this.queue.length > 8) this.queue.shift(); this.flush(); }
  ingest(world) {
    this.world = world;
    const top = world.feed.at(-1)?.n ?? 0;
    if (this.seenFeed === null) this.seenFeed = top; // never replay old news
    for (const f of world.feed) if (f.n > this.seenFeed) { this.seenFeed = f.n; this.handlers.news?.(f, this); }
    this.handlers.change?.(this);
  }
  peer(id, look, pose) {
    let p = this.peers.get(id);
    const room = ROOMS[pose.r];
    if (!p) { p = Object.assign(walker(pose.x, pose.y), { id: 'peer' + id, seat: id, peer: true, look, alpha: 0, seed: id, pose: 'idle', k: 0, mood: '', sayT: 0, room }); this.peers.set(id, p); }
    p.look = look; p.name = this.nameOf(p); p.net = pose;
    if (p.room !== room) { p.room = room; p.x = pose.x; p.y = pose.y; halt(p); p.alpha = 0; }
    return p;
  }
  speak(id, words, sec = T.emoteSec) { const p = this.peers.get(id); if (p) { p.words = words; p.sayT = sec; } }
  update(dt) {
    for (const p of this.peers.values()) {
      p.alpha = Math.min(1, p.alpha + dt * 2.5);
      if (p.sayT > 0) p.sayT -= dt;
      if (p.dueling || p.bot) { stepWalker(p, p.room, dt); continue; }
      // Each seat keeps a little elbow room so two pirates on one spot don't merge.
      const [nx, ny] = clampFloor(p.room, p.net.x + ((p.look % 4) - 1.5) * 34, p.net.y - 14 - (p.look % 2) * 10), n = { ...p.net, x: nx, y: ny }, far = Math.hypot(n.x - p.x, n.y - p.y);
      if (far > T.peerSnapDist) { p.x = n.x; p.y = n.y; halt(p); }
      else if (far > 3) { if (Math.hypot(n.x - p.tx, n.y - p.ty) > 2 || !p.moving) walkTo(p, n.x, n.y, far > T.peerRunDist); }
      stepWalker(p, p.room, dt);
      if (!p.moving) { p.dir = n.d ? 1 : -1; const want = POSES[n.a] || 'idle'; p.pose = want === 'walk' || want === 'talk' ? 'idle' : want; p.talk = want === 'talk'; }
      else { p.pose = 'idle'; p.talk = false; }
    }
  }
}

// ---------- over the wire ----------
export class LiveCrew extends Crew {
  constructor(client) { super(); this.client = client; this.live = true; this.n = 0; this.inflight = null; this.ev = 0; this.sentAt = 0; this.lastSent = ''; this.want = false; this.tries = 0; this.pose = null; }
  now() { return this.client.now(); }
  start() { this.want = true; this.join(); }
  stop() { this.want = false; this.ticket = (this.ticket || 0) + 1; clearTimeout(this.retry); const r = this.room; this.room = null; r?.leave(); this.reset(); }
  reset() { this.world = null; this.me = 0; this.peers.clear(); this.queue = []; this.inflight = null; this.n = 0; this.last = null; this.seenFeed = null; this.lastSent = ''; this.stale = false; this.handlers.change?.(this); }
  async join() {
    if (!this.want || this.room || this.joining || this.dead) return;
    clearTimeout(this.retry); this.joining = true;
    const ticket = (this.ticket = (this.ticket || 0) + 1);
    const again = (why, ms = 0) => {
      if (ticket !== this.ticket) return;
      this.room = null; this.reset();
      if (['replaced', 'policy', 'player_changed', 'closed', 'forbidden', 'not_found'].includes(why)) { this.dead = true; return; }
      if (this.want && why !== 'left') this.retry = setTimeout(() => this.join(), Math.max(ms, Math.min(T.maxRetryMs, T.retryMs * 2 ** this.tries++)));
    };
    try {
      this.unsub ||= this.client.onStatus(s => { if ((s === 'retrying' || s === 'offline') && this.room) { this.stale = true; this.peers.clear(); this.handlers.change?.(this); } });
      const room = await this.client.joinLive('cove-v1', {
        onView: v => { if (ticket === this.ticket) this.view(v); },
        onEvent: (e, from) => { if (ticket === this.ticket && Cove.validEmote(e)) { this.speak(from, EMOTES[e.e]); this.handlers.emote?.(from, e.e, this); } },
        onClose: why => again(why),
      });
      if (ticket !== this.ticket || !this.want) { room.leave(); return; }
      this.room = room; this.tries = 0; this.n = this.mine?.ack || 0; this.ev = 0; this.lastSent = '';
      this.flush();
    } catch (e) { again(e.code, e.retryAfterMs); }
    finally { this.joining = false; if (this.want && !this.room && ticket !== this.ticket) this.join(); }
  }
  view(v) {
    const me = v.members.find(m => m.playerId === this.client.playerId);
    if (!me || !v.shared) return;
    if (this.stale) { this.stale = false; this.seenFeed = null; this.lastSent = ''; }
    this.me = me.seatId;
    const here = new Set();
    for (const m of v.members) {
      if (m.seatId === this.me || !m.online || !m.state || !Cove.validPose(m.state)) continue;
      const pl = v.shared.players.find(p => p.id === m.seatId); if (!pl) continue;
      here.add(m.seatId); this.peer(m.seatId, pl.look, m.state);
    }
    for (const id of this.peers.keys()) if (!here.has(id)) this.peers.delete(id);
    this.ingest(v.shared);
    const ack = this.mine?.ack ?? 0;
    if (this.inflight && ack >= this.inflight.n) { this.inflight = null; this.flush(); }
  }
  get online() { return !!this.room && !this.stale && !!this.world; }
  get resuming() { return !!this.room && !!this.stale; }
  send(...a) { if (this.online) super.send(...a); }
  flush(force) {
    if (!this.room || !this.pose || this.stale) return;
    if (!this.inflight && this.queue.length) this.inflight = { n: ++this.n, c: this.queue.shift() };
    if (this.inflight) this.last = this.inflight.c;
    const msg = { ...this.pose, n: this.n, c: this.n && this.last ? this.last : [0, 0, 0, 0] };
    if (!Cove.validPose(msg)) return;
    const key = JSON.stringify(msg);
    if (key === this.lastSent && !force) return;
    if (this.room.send(msg)) { this.lastSent = key; this.sentAt = performance.now(); }
  }
  report(pose) {
    this.pose = pose;
    const now = performance.now();
    if (now - this.sentAt < 1000 / T.liveSendHz) return;
    this.flush(!!this.inflight && now - this.sentAt > T.ackResendMs * 2);
  }
  emote(e) { if (this.online && this.room.emit({ n: ++this.ev, e })) return true; return false; }
}

// ---------- local rogues, refereed by the same rules ----------
export class BotCrew extends Crew {
  constructor(rand = Math.random, clock = () => performance.now()) {
    super(); this.rand = rand; this.clock = clock; this.live = false; this.online = true;
    const w = Cove.initial(Math.floor(rand() * 2 ** 31));
    this.me = 1;
    Cove.presence(w, [1, 2, 3, 4].map(seatId => ({ seatId, online: true })), this.now());
    w.players.forEach((p, i) => { p.look = i ? i + 4 : 0; });
    ['point', 'tavern', 'shop'].forEach((room, i) => {
      const id = i + 2, [x, y] = this.spotIn(room);
      const p = this.peer(id, i + 5, { r: ROOMS.indexOf(room), x, y, d: 1, a: 0, p: 4 + i * 3, g: -1, k: 0 });
      Object.assign(p, { bot: true, wait: 1 + i * 2, skill: [0.45, 0.6, 0.75][i], chat: 15 + rand() * 30 });
      p.name = BOT_NAMES[i];
    });
    this.world = w; this.seenFeed = 0; this.bottleT = 25; this.pose = { r: 0, g: -1, k: 0 };
  }
  now() { return this.clock(); }
  nameOf(p) { const i = (p.seat ?? p.id) - 2; return BOT_NAMES[i] || 'You'; }
  // Rogues keep to the back of the quay and out of everyone's way.
  spotIn(room) {
    const f = GEO[room].floor, xs = f.map(p => p[0]), y0 = GEO[room].depth[0];
    const taken = Object.values(GEO[room].cast).map(c => c[0]);
    if (this.pose && ROOMS[this.pose.r] === room) taken.push(this.pose.x);
    let best, score = -1;
    for (let i = 0; i < 8; i++) {
      const p = clampFloor(room, Math.min(...xs) + 120 + this.rand() * (Math.max(...xs) - Math.min(...xs) - 240), y0 + 10 + this.rand() * 50);
      const d = Math.min(400, ...taken.map(x => Math.abs(x - p[0])));
      if (d > score) { score = d; best = p; }
    }
    return best;
  }
  start() {} stop() {}
  report(pose) { this.pose = pose; }
  cmd(id, c, x = 0, y = 0, z = 0, pose = this.pose) { Cove.command(this.world, id, [CMD[c], x, y, z], this.now(), pose); this.ingest(this.world); }
  flush() { while (this.queue.length) { const c = this.queue.shift(); Cove.command(this.world, this.me, c, this.now(), this.pose); } this.ingest(this.world); }
  emote(e) {
    const near = [...this.peers.values()].filter(p => ROOMS[this.pose.r] === p.room);
    const p = near[0];
    if (p) this.later = { t: 1.1, fn: () => { if (e === 2) this.cmd(p.seat, 'invite', this.me); else this.speak(p.seat, ['Ahoy yourself!', 'ARRRR!', '', 'Why, thank you!', 'Every last one of them!', 'Aren\'t we all?', 'And a bottle of... lemonade.', 'Fair winds, friend!'][e]); } };
    return true;
  }
  update(dt) {
    super.update(dt);
    const now = this.now(), w = this.world;
    if (this.later && (this.later.t -= dt) <= 0) { const f = this.later.fn; this.later = null; f(); }
    if (Cove.tick(w, now)) this.ingest(w);
    for (const inv of [...w.invites]) if (inv.to !== this.me) { inv.botAt ??= now + 900; if (now > inv.botAt) this.cmd(inv.to, 'accept', inv.from); }
    for (const d of w.duels) {
      if (d.phase !== 'attack' && d.phase !== 'answer') continue;
      const who = d.p[d.phase === 'attack' ? d.att : 1 - d.att], bot = this.peers.get(who);
      if (!bot) continue;
      if (bot.turn !== d.id + ':' + d.turn) { bot.turn = d.id + ':' + d.turn; bot.actAt = now + (d.phase === 'attack' ? 1300 : 2200) + this.rand() * 2600; }
      if (now < bot.actAt) continue;
      let pickI;
      if (d.phase === 'attack') pickI = d.opts.find(i => INSULTS[i].sore === d.sore[1 - d.att] && this.rand() < 0.7) ?? d.opts[0];
      else { const wrong = d.opts.filter(i => i !== d.jab); pickI = this.rand() < bot.skill ? d.jab : wrong[Math.floor(this.rand() * wrong.length)]; }
      this.cmd(who, 'pick', d.id, d.turn, pickI);
    }
    // a rogue now and then posts a hint for whatever Ned is stuck on, or thanks him for one
    for (const b of w.bottles) if (b.from === this.me && !b.by.length) { b.botAt ??= now + 5000; if (now > b.botAt) this.cmd(2 + (b.id % 3), 'thank', b.id); }
    if ((this.bottleT -= dt) <= 0) {
      this.bottleT = 70;
      const g = this.pose.g;
      if (g >= 0 && !w.bottles.some(b => b.step === g)) this.cmd(2 + Math.floor(this.rand() * 3), 'bottle', g, 0, 0, { k: 1 << g });
    }
    for (const p of this.peers.values()) {
      if (p.dueling) continue;
      if ((p.chat -= dt) <= 0) { p.chat = 25 + this.rand() * 30; if (ROOMS[this.pose.r] === p.room && this.pose.a < 2) this.speak(p.seat, BOT_CHAT[Math.floor(this.rand() * BOT_CHAT.length)]); }
      if (p.moving || (p.wait -= dt) > 0) continue;
      p.wait = 3 + this.rand() * 6;
      if (p.leaving) { p.room = p.leaving; p.leaving = null; [p.x, p.y] = GEO[p.room].start; halt(p); p.alpha = 0; p.net.r = ROOMS.indexOf(p.room); continue; }
      const roll = this.rand();
      if (roll < 0.3) {
        const here = ROOMS[this.pose.r], opts = ['docks', 'tavern', 'shop', 'point', 'temple'].filter(r => r !== p.room);
        const crowd = [...this.peers.values()].filter(q => q.room === here).length;
        p.leaving = !crowd && opts.includes(here) && this.rand() < 0.6 ? here : opts[Math.floor(this.rand() * opts.length)];
        walkTo(p, ...GEO[p.room].start); p.wait = 0.2;
      } else if (roll < 0.4) { p.pose = ['think', 'laugh', 'cheer'][Math.floor(this.rand() * 3)]; p.wait = 1.6; continue; }
      else walkTo(p, ...this.spotIn(p.room));
      p.pose = 'idle';
    }
  }
}
