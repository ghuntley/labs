// Joins one Watch to the posts on its flanks. Computer-held posts speak
// through a local copy of the front reducer; live posts through the hub.
import * as FR from './front.js';
import { rng, clamp } from './rng.js';
import { POSTS } from './story.js';

const { K, F, STATUS } = FR;

export function statusOf(w) {
  if (w.over) return w.over.won ? STATUS.dawn : STATUS.over;
  if (w.out) return STATUS.out;
  if (w.gas.level > 0.1 || (w.gas.real && w.gas.phase === 'warn' && w.gas.gonged)) return STATUS.gas;
  if (w.raids.some(r => !r.done && !r.broken && r.seen)) return STATUS.pressed;
  return STATUS.holding;
}

// Outgoing signals, numbered so that a repeated packet applies once.
export class Outbox {
  constructor() { this.n = 0; this.q = []; }
  push(k, to = 0, a = 0) { this.n++; this.q.push([K[k], to, a]); if (this.q.length > F.maxBatch) this.q.shift(); }
  state(w, g = 0) {
    return { g, c: clamp(Math.floor(w.frac * 240), 0, 240), m: clamp(Math.round(w.morale), 0, 100), s: statusOf(w), n: this.n, q: this.q.map(e => e.slice()) };
  }
}

// A neighbouring post held by the computer.
class BotPost {
  constructor(id, side, r) {
    Object.assign(this, { id, side, r, out: new Outbox(), m: 60, s: 0, pressT: 0, nextRaid: r.range(50, 90), nextWord: r.range(45, 80), nextFlare: r.range(30, 60), nextNeed: r.range(70, 130), todo: [], gasT: 0, prev: null, fallen: false, helped: 0, shotT: 0 });
  }
  later(t, fn) { this.todo.push({ t, fn }); }
}

export class Link {
  constructor(watch, { bots = true, gen = 0 } = {}) {
    this.w = watch; this.gen = gen;
    this.r = rng(watch.seed ^ 0xabcdef);
    this.now = 1000;
    this.local = FR.initial(watch.seed);
    this.me = 1;
    this.out = new Outbox();       // to local front
    this.liveOut = new Outbox();   // to hub
    this.prev = null;
    this.seenLocal = 0;
    this.live = null;              // { world, seat, seen, names }
    this.bots = [];
    const names = this.r.shuffle(POSTS);
    this.names = names;
    if (bots) {
      // Seat order left → right: bot 2, me, bot 3.
      FR.presence(this.local, [{ seatId: 2, online: true }], this.now);
      FR.presence(this.local, [{ seatId: 2, online: true }, { seatId: 1, online: true }, { seatId: 3, online: true }], this.now);
      this.bots = [new BotPost(2, 'left', this.r), new BotPost(3, 'right', this.r)];
      this.bots.forEach((b, i) => b.name = names[i]);
    } else FR.presence(this.local, [{ seatId: 1, online: true }], this.now);
    this.sendT = 0;
    this.gasDone = new Set(); this.raidDone = new Set();
    this.map = { left: null, right: null };
    this.needT = 60;
    this.sync();
    this.flushLocal(); // the reducer ignores signals in a seat's first packet
  }

  // ----- live attachment -----
  attach(world, seat) { this.live = { world, seat, seen: world.n }; this.liveOut = new Outbox(); this.sync(); }
  detach() { this.live = null; this.sync(); }
  update(world) { if (this.live) { this.live.world = world; this.pump(world, this.live, 'live'); this.sync(); } }
  liveState() { return this.liveOut.state(this.w, this.gen); }

  nameFor(post) { return POSTS[(post.slot + (this.live.world.seed % POSTS.length)) % POSTS.length]; }

  sync() {
    let L = null, R = null;
    if (this.live) {
      const f = FR.flanks(this.live.world, this.live.seat);
      const conv = p => p && { id: 'L' + p.id, seat: p.id, src: 'live', name: this.nameFor(p), live: true, s: p.s, m: p.m, c: p.c };
      L = conv(f.left); R = conv(f.right);
    }
    const bot = side => { const b = this.bots.find(b => b.side === side); return b && { id: 'B' + b.id, seat: b.id, src: 'local', name: b.name, live: false, s: b.s, m: Math.round(b.m), c: Math.floor(this.w.frac * 240) }; };
    L ??= bot('left'); R ??= bot('right');
    // Never show two posts with one name.
    if (L && R && L.name === R.name) { const b = L.live ? R : L; b.name = POSTS.find(n => n !== L.name && n !== R.name); }
    for (const [side, n] of [['left', L], ['right', R]]) {
      this.map[side] = n;
      if (!n) { this.w.setNeighbour(side, null); continue; }
      this.w.setNeighbour(side, { id: n.id, name: n.name, live: n.live, here: n.s !== STATUS.over && n.s !== STATUS.dawn, pressed: n.s === STATUS.pressed, status: n.s, morale: n.m, minute: n.c, fallen: n.s === STATUS.over });
    }
  }
  sideOf(src, seat) { for (const s of ['left', 'right']) if (this.map[s]?.src === src && this.map[s].seat === seat) return s; return null; }

  send(k, side, a = 0) {
    if (side) {
      const n = this.map[side]; if (!n) return;
      (n.src === 'live' ? this.liveOut : this.out).push(k, n.seat, a);
    } else { this.out.push(k, 0, a); if (this.live) this.liveOut.push(k, 0, a); }
  }

  pump(world, ctx, src) {
    const me = src === 'live' ? ctx.seat : this.me;
    for (const e of world.log) {
      if (e.i <= ctx.seen) continue;
      ctx.seen = e.i;
      if (e.t !== me) continue;
      const side = this.sideOf(src, e.f);
      const k = F.kinds[e.k];
      if (!side || k === 'held') continue;
      if (k === 'dawn') { this.w.say('line:' + side, `${this.map[side].name} has seen first light. They’re relieved.`); this.w.addMorale(4, 'Dawn along the line'); continue; }
      this.w.receive(side, k, e.a);
      if ((k === 'giveRounds' || k === 'giveDressing' || k === 'cover') && src === 'live') this.send('thanks', side);
    }
    // Gas drifting down the line, and raids falling between two posts.
    const g = world.gas;
    if (g && !this.gasDone.has(src + g.id)) {
      const i = g.order.indexOf(me);
      const now = src === 'live' ? ctx.now?.() ?? g.at : this.now;
      if (i >= 0 && now >= g.at + i * g.step) {
        this.gasDone.add(src + g.id);
        if (now < g.at + i * g.step + 10000) {
          const warned = !!g.warned && g.warned !== me || (this.w.flags.gasWarned && this.w.t - this.w.flags.gasWarned < 40);
          if (this.w.frontGas(warned) && warned) this.w.note('Forewarned. You have a few more seconds before it arrives.');
        }
      }
    }
    const r = world.raid;
    if (r && !r.st && (r.a === me || r.b === me) && !this.raidDone.has(src + r.id)) {
      this.raidDone.add(src + r.id);
      const side = this.sideOf(src, r.a === me ? r.b : r.a);
      if (side && this.w.frontRaid(r.id + (src === 'live' ? 0 : 500000), side)) {
        this.w.jointSrc = src;
        this.w.say('line:' + side, `They’re coming in between us and ${this.map[side].name}! Hold them together!`, { pri: 2 });
      } else if (src === 'live') this.liveOut.push('held', 0, r.id); // spared this one: don't deny the neighbour their credit
    }
    if (r && r.st === 1 && (r.a === me || r.b === me) && !this.raidDone.has(src + 'won' + r.id)) {
      this.raidDone.add(src + 'won' + r.id);
      if (src === 'live' && !this.w.raids.some(x => x.joint === r.id)) return;
      this.w.addMorale(5, 'The gap between posts held');
      this.w.note('Both posts held. The line is whole.');
    }
  }

  step(dt) {
    this.now += dt * 1000;
    const w = this.w;
    // Drain the watch's outbox.
    let urgent = false;
    for (const e of w.line.outbox.splice(0)) {
      if (e.k === 'falseAlarm') continue;
      if (e.k === 'held') { if (e.joint >= 500000) this.out.push('held', 0, e.joint - 500000); else this.liveOut.push('held', 0, e.joint); urgent = true; continue; }
      if (K[e.k] === undefined) continue;
      this.send(e.k, e.side, 0); urgent = true;
    }
    // Let the neighbours know when this post is in want.
    this.needT -= dt;
    if (this.needT <= 0 && !w.over) {
      this.needT = 50;
      const side = ['left', 'right'].filter(s => w.line[s]?.here).sort((a, b) => (w.line[b].live ? 1 : 0) - (w.line[a].live ? 1 : 0))[0];
      if (side && w.officer.alive && w.officer.bleeding && w.p.dressings <= (w.line[side].live ? 1 : 0) && (w.p.dressings === 0 || w.ammo > 5)) this.send('need', side, 1);
      else if (side && w.ammo <= (w.line[side].live ? 5 : 3)) this.send('need', side, 0);
      else this.needT = 8;
    }
    for (const b of this.bots) this.stepBot(b, dt);
    // Gas reaches the posts downwind on the clock, whether or not news arrives.
    if (this.live?.world.gas && (this.liveT = (this.liveT ?? 0) - dt) <= 0) { this.liveT = 0.5; this.pump(this.live.world, this.live, 'live'); }
    this.sendT -= dt;
    if (urgent || this.sendT <= 0) { this.sendT = 0.25; this.flushLocal(); }
  }
  flushLocal() {
    const st = this.out.state(this.w, this.gen);
    FR.reduce(this.local, st, this.prev, { seatId: this.me, now: this.now });
    this.prev = st;
    for (const b of this.bots) {
      const s = { g: 0, c: st.c, m: clamp(Math.round(b.m), 0, 100), s: b.s, n: b.out.n, q: b.out.q.slice() };
      FR.reduce(this.local, s, b.prev, { seatId: b.id, now: this.now });
      b.prev = s;
      for (const e of this.local.log) if (e.i > (b.seen ?? 0)) { b.seen = e.i; if (e.t === b.id) this.botHear(b, F.kinds[e.k], e.a); }
    }
    // With live neighbours the hub's front leads; the local one stays quiet.
    if (this.live && (this.map.left?.live || this.map.right?.live)) { this.local.gasAt = this.now + 30000; this.local.raidAt = this.now + 30000; }
    FR.tick(this.local, this.now);
    const ctx = this.lctx ??= { seen: 0 };
    this.pump(this.local, ctx, 'local');
    this.sync();
  }

  botHear(b, k, a) {
    const reply = (sec, kind, arg = 0) => b.later(sec, () => b.out.push(kind, this.me, arg));
    switch (k) {
      case 'giveRounds': case 'giveDressing': b.m = Math.min(100, b.m + 15); b.helped++; reply(3, 'thanks'); break;
      case 'cover': if (b.pressT > 0) { b.pressT = Math.min(b.pressT, 4); b.m += 8; b.helped++; reply(5, 'thanks'); } break;
      case 'word': b.m = Math.min(100, b.m + 5); if (b.r.chance(0.7)) reply(2.5, 'word'); break;
      case 'seek': reply(b.r.range(5, 8), 'heard'); break;
      case 'heard': b.m += 4; reply(3, 'thanks'); break;
      case 'need': if (b.helped > 0 || b.r.chance(0.55)) { if ((b.gave ?? 0) < 1) { b.gave = (b.gave ?? 0) + 1; reply(b.r.range(6, 10), a === 1 ? 'giveDressing' : 'giveRounds'); } } break;
      case 'gaswarn': b.m += 5; b.warned = true; reply(6, 'thanks'); break;
    }
  }
  stepBot(b, dt) {
    if (b.fallen || this.w.over) return;
    const r = b.r, w = this.w;
    for (const t of b.todo) if ((t.t -= dt) <= 0) { t.done = true; t.fn(); }
    b.todo = b.todo.filter(t => !t.done);
    b.m -= dt * 0.09;
    const hidden = this.map[b.side]?.src !== 'local';
    // Shared events on the local front.
    const g = this.local.gas;
    if (g && b.gas !== g.id) {
      const i = g.order.indexOf(b.id);
      if (i >= 0 && this.now >= g.at + i * g.step) { b.gas = g.id; b.gasT = 30; if (i === 0 || r.chance(0.5)) b.out.push('gaswarn', 0, 0); if (!b.warned) b.m -= 6; }
    }
    const rd = this.local.raid;
    if (rd && !rd.st && (rd.a === b.id || rd.b === b.id) && b.raid !== rd.id) { b.raid = rd.id; b.pressT = 28; b.joint = rd.id; }
    if (b.gasT > 0) b.gasT -= dt;
    if (b.pressT > 0) {
      b.pressT -= dt; b.shotT -= dt; b.m -= dt * 0.25;
      if (b.shotT <= 0) { b.shotT = r.range(1.5, 4); b.out.push('shot', 0, 0); }
      if (b.pressT <= 0) { if (b.joint) { b.out.push('held', 0, b.joint); b.joint = 0; } b.m += 5; }
    } else if ((b.nextRaid -= dt) <= 0 && w.frac < 0.85) {
      b.nextRaid = r.range(70, 120); b.pressT = r.range(22, 32);
      b.out.push('flare', 0, 0);
    }
    if ((b.nextFlare -= dt) <= 0) { b.nextFlare = r.range(60, 100); if (w.frac < 0.85 && !w.out) b.out.push('flare', 0, 0); }
    if ((b.nextWord -= dt) <= 0) { b.nextWord = r.range(90, 140); if (w.morale < 45) b.out.push('word', this.me, 0); }
    if ((b.nextNeed -= dt) <= 0) { b.nextNeed = r.range(90, 140); if (!hidden && w.frac < 0.85) b.out.push('need', this.me, r.chance(0.3) ? 1 : 0); }
    // Neighbours lend fire when this post is hard pressed.
    const hard = w.raids.some(x => !x.done && !x.broken && x.seen && x.t > 25);
    b.coverCd = (b.coverCd ?? 20) - dt;
    if (hard && b.coverCd <= 0 && b.pressT <= 0) { b.coverCd = 60; if (r.chance(0.2 + b.helped * 0.25)) b.out.push('cover', this.me, 0); }
    b.s = b.gasT > 0 ? STATUS.gas : b.pressT > 0 ? STATUS.pressed : STATUS.holding;
    if (b.m < 12 && !b.helped) { b.fallen = true; b.s = STATUS.over; b.out.push('fell', 0, 0); }
    b.m = clamp(b.m, b.helped ? 20 : 0, 100);
  }
}
