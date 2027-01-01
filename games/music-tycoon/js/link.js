// Connects one career to a scene, whether that scene runs locally or on the hub.
import { S } from './tuning.js';
import * as Sc from './scene.js';
import { eraOf } from './sim.js';
import { GENRES, ACT_NAMES } from './data.js';

export const MODE = 'scene-v1';
export const FESTS = ['Mudstock', 'Glastonberry', 'Splendour in the Weeds', 'Fuzzfield', 'Big Day In', 'Summersault', 'Neon Picnic', 'Haystack Sound'];
export const ACTIVITY = ['Hanging out', 'Writing', 'Recording', 'Producing', 'Mastering', 'Gigging', 'On tour', 'Resting'];

export const packSong = x => [x.g, x.t, x.seed, x.score, x.n, eraOf(x.at), x.mix, x.fx, x.g2 + 1];
export const unpackSong = a => ({ g: a[0], t: a[1], seed: a[2], score: a[3], n: a[4], era: a[5], mix: a[6], fx: a[7], g2: a[8] - 1 });

export function activityOf(g) {
  const j = g.s.job;
  if (!j) return 0;
  if (j.kind === 'rec') return 1 + Math.min(3, j.stage);
  return { gig: 5, tour: 6, rest: 7 }[j.kind] ?? 0;
}

export class Link {
  constructor(game, { seed = 7, open = true } = {}) {
    this.game = game;
    this.open = open;
    this.events = [];
    this.localSeed = seed;
    this.clock = 1e6;
    this.goLocal();
  }
  reset(me) {
    this.me = me; this.n = 0; this.cmd = [0]; this.queue = []; this.inflight = false; this.seen = -1; this.prev = null; this.sentAt = 0;
    this.hypeCool = 0; this.featCool = 0; this.based = false; this.pendingHype = new Set();
  }
  goLocal() {
    this.live = false;
    this.world = Sc.initial(this.localSeed++);
    this.reset(1);
    Sc.presence(this.world, [{ seatId: 1, online: true }], this.clock);
    this.pushLocal();
    this.seen = this.world.seq;
    this.reenter();
  }
  get now() { return this.live ? this.world.now + (this.since ?? 0) : this.clock; }
  reenter() {
    const last = this.game.s.songs[this.game.s.songs.length - 1];
    if (last && this.game.s.tick - last.at < 12) this.queue.push([Sc.CMD.enter, ...packSong(last), 0]);
  }
  state() {
    const g = this.game, s = g.s;
    return { a: s.act, l: s.crew[0].look, e: g.era, t: s.tier, w: activityOf(g), g: s.job?.kind === 'rec' ? s.job.g + 1 : 0, o: this.open ? 1 : 0, n: this.n, c: this.cmd };
  }
  // Next packet to send. Commands go one at a time and wait for the hub's ack.
  packet() {
    if (!this.inflight && this.queue.length && this.based) {
      this.cmd = this.queue.shift(); this.n++; this.inflight = true;
    }
    this.based = true;
    return this.state();
  }
  pushLocal() {
    const st = this.packet();
    Sc.reduce(this.world, st, this.prev, { seatId: 1, now: this.clock });
    this.prev = st;
    this.absorb();
  }

  attach(view, playerId) {
    const mine = view.members.find(m => m.playerId === playerId);
    if (!mine || !view.shared) return;
    if (!this.live || this.me !== mine.seatId || this.room !== view.roomId) {
      const carry = this.queue.filter(c => c[0] === Sc.CMD.release);
      this.live = true; this.room = view.roomId;
      this.reset(mine.seatId);
      this.seen = view.shared.seq;
      if (carry.length) this.queue.push(...carry); else this.reenter();
      this.events.push({ type: 'joined' });
    }
    this.names = Object.fromEntries(view.members.map(m => [m.seatId, m.name]));
    this.world = view.shared; this.since = 0;
    this.absorb();
  }
  detach() {
    if (!this.live) return;
    const carry = this.queue.filter(c => c[0] === Sc.CMD.release);
    this.goLocal();
    if (carry.length) this.queue = carry;
    this.events.push({ type: 'left' });
  }
  absorb() {
    const w = this.world, me = Sc.find(w, this.me);
    if (me && this.inflight && me.ack >= this.n) this.inflight = false;
    this.game.sceneTrend = w.trend.g;
    if (this.seen < 0) this.seen = w.seq;
    for (const p of w.pay) if (p.n > this.seen && p.to === this.me && !this.game.over) {
      const got = this.game.sceneReward(Sc.PAY_NAMES[p.k], p.v);
      this.events.push({ type: 'pay', kind: Sc.PAY_NAMES[p.k], from: p.from, ...got });
    }
    for (const f of w.feed) if (f.n > this.seen) this.events.push({ type: 'feed', f });
    this.seen = Math.max(this.seen, w.seq);
  }
  update(dt) {
    this.hypeCool = Math.max(0, this.hypeCool - dt * 1000);
    this.featCool = Math.max(0, this.featCool - dt * 1000);
    if (this.live) { this.since = (this.since ?? 0) + dt * 1000; return; }
    this.clock += dt * 1000;
    this.acc = (this.acc ?? 0) + dt;
    if (this.queue.length) this.pushLocal();
    if (this.acc >= 0.5) { this.acc = 0; Sc.tick(this.world, this.clock); this.pushLocal(); }
  }

  // ---- views
  get self() { return Sc.find(this.world, this.me); }
  get others() { return this.world.acts.filter(a => a.id !== this.me && a.on && a.a >= 0); }
  get humans() { return this.live ? this.others.filter(a => !a.bot).length : 0; }
  get chart() { return this.world.chart; }
  get fest() { return this.world.fest; }

  // ---- actions
  canFeature(id) { const a = Sc.find(this.world, id); return !!a && a.id !== this.me && a.on && !!a.o && this.featCool <= 0; }
  release(song, feat) {
    let id = 0;
    if (feat) {
      const a = this.others.find(o => o.id === feat.id && o.a === feat.name) ?? this.others.find(o => o.a === feat.name) ?? (this.live ? this.others.find(o => o.id === feat.id) : null);
      if (a && this.canFeature(a.id)) { id = a.id; this.featCool = S.featureGapMs; }
    }
    this.queue = this.queue.filter(c => c[0] === Sc.CMD.hype);
    this.queue.push([Sc.CMD.release, ...packSong(song), id]);
  }
  canHype(e) { return e.by !== this.me && !e.hy.includes(this.me) && e.hy.length < S.hypeMaxPerEntry && !this.pendingHype.has(e.n); }
  hype(n) {
    const e = this.chart.find(x => x.n === n);
    if (!e || !this.canHype(e)) return { ok: false, why: 'Already hyped.' };
    if (this.hypeCool > 0) return { ok: false, why: 'Catch your breath first.' };
    this.hypeCool = S.hypeGapMs + 300;
    if (this.pendingHype.size > 40) this.pendingHype.clear();
    this.pendingHype.add(n);
    this.queue.push([Sc.CMD.hype, n]);
    this.game.sceneReward('hype');
    return { ok: true };
  }
}

export function feedText(f, me) {
  const A = f.a === me ? 'You' : ACT_NAMES[f.an] ?? 'Someone', B = f.b === me ? 'you' : ACT_NAMES[f.bn] ?? 'someone';
  switch (f.k) {
    case Sc.FEED.join: return f.a === me ? '' : `${A} joined the scene`;
    case Sc.FEED.release: return `${A} dropped a new track`;
    case Sc.FEED.hype: return `${A} hyped ${f.b === me ? 'your' : B + '’s'} track`;
    case Sc.FEED.feature: return `${A} dropped a track featuring ${B}`;
    case Sc.FEED.fest: return `${FESTS[f.v]} festival is taking acts`;
    case Sc.FEED.festWon: return `${FESTS[f.v]} sold out!`;
    case Sc.FEED.festLost: return `${FESTS[f.v]} was rained off`;
    case Sc.FEED.crown: return `${A} ruled the scene chart`;
    case Sc.FEED.trend: return `${GENRES[f.v].name} is trending`;
  }
  return '';
}
