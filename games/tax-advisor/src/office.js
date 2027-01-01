// Bridges one local run and the shared firm. Offline, the same referee runs
// here with computer colleagues; online, commands go to the hub.
import * as firm from './firm.js';
import { F } from './tuning.js';
import { MATES } from './cast.js';
import { rng, draw, receive, reward } from './sim.js';

const { CMD, LOG } = firm;

export class Office {
  constructor(seed = 7, mates = 1) {
    this.r = rng(seed ^ 0x5bd1e995);
    this.events = [];
    this.link = null; // { send(packet) } while seated in a live room
    this.local(seed, mates);
  }

  local(seed = 7, mates = 1) {
    this.link = null; this.clock = null;
    this.now = 1000;
    this.me = 1;
    this.w = firm.initial(seed);
    this.bots = [];
    const seats = [{ seatId: 1, online: true }];
    for (let i = 0; i < mates; i++) {
      const s = i + 2;
      seats.push({ seatId: s, online: true });
      this.bots.push({ s, name: MATES[(seed + i) % MATES.length], t: 3 + this.r() * 3, passT: 28 + this.r() * 15, job: null });
    }
    firm.presence(this.w, seats, this.now);
    this.seen = this.w.seq;
    this.names = new Map(this.bots.map(b => [b.s, b.name]));
    this.taken = new Set();
  }

  get live() { return !!this.link; }

  attach(link, view, me, names) {
    this.link = link;
    this.me = me;
    this.n = 0; this.q = []; this.acked = 0; this.sentKey = '';
    this.taken = new Set();
    this.seen = view.seq; // baseline: never replay history
    this.w = view; this.names = names;
    if (this.g) this.dropPasses();
  }
  detach() {
    if (!this.link) return;
    this.local(Math.floor(this.r() * 1e9));
    if (this.g) this.dropPasses();
  }
  dropPasses() {
    this.g.inbox = [];
    for (const c of this.g.cards) if (c.from) c.from = { ...c.from, id: -1 };
  }

  sync(view, names, acked) {
    this.w = view; this.names = names;
    if (acked !== undefined) this.acked = Math.max(this.acked, acked);
    this.read();
  }

  name(s) { return s === this.me ? 'You' : this.names.get(s) ?? 'A colleague'; }
  mates() { return this.w.players.filter(p => p.on && p.s !== this.me).map(p => ({ ...p, name: this.name(p.s), bot: !this.link })); }
  self() { return this.w.players.find(p => p.s === this.me); }

  bind(g) { this.g = g; this.taken = new Set(); }

  cmd(type, a, b = 0) {
    if (this.link) {
      // Unacknowledged commands ride along until the hub confirms them.
      const pending = this.n - this.acked;
      if (pending >= F.queueSize) return;
      this.q.push([type, a, b]);
      if (this.q.length > F.queueSize) this.q.shift();
      this.n++;
      this.flush(true);
    } else {
      firm.apply(this.w, this.me, [type, a, b], this.now);
      this.read();
    }
  }

  packet() {
    const g = this.g;
    const a = g && (g.phase === 'play' || g.phase === 'intro') ? 1 : 0;
    return { n: this.n, q: this.q.slice(), t: g ? Math.min(8, g.hearts) : 5, d: g ? g.shift : 0, a };
  }
  flush(force) {
    if (!this.link) return;
    const p = this.packet();
    const key = `${p.n}|${p.t}|${p.d}|${p.a}`;
    if (!force && key === this.sentKey) return;
    if (this.link.send(p)) this.sentKey = key;
  }
  get pending() { return !!this.link && this.n > this.acked; }

  // Translate simulation events into referee commands.
  observe(e) {
    const verdict = (card, approve) => {
      if (card.lesson) return;
      if (card.from) { if (card.from.id > 0) this.cmd(CMD.RESOLVE, card.from.id, approve ? 1 : 0); }
      else this.cmd(CMD.VERDICT, card.claim, approve ? 1 : 0);
    };
    if (e.type === 'right' || e.type === 'fumble') verdict(e.card, e.approve);
    else if (e.type === 'wrong' && e.card) verdict(e.card, e.approve ?? true);
    else if (e.type === 'pass') this.cmd(CMD.PASS, e.card.claim);
    else if (e.type === 'reviewed' && !e.review.timeout) {
      for (const l of e.review.lines) this.cmd(CMD.VERDICT, l.claim, l.struck ? 0 : 1);
    }
  }

  read() {
    const g = this.g;
    for (const [seq, k, s, o, v] of this.w.log) {
      if (seq <= this.seen) continue;
      this.seen = seq;
      const e = { k, s, o, v, mine: s === this.me, toMe: o === this.me, who: this.name(s), whom: this.name(o), pts: 0 };
      if (g) {
        const on = g.phase === 'play';
        if (k === LOG.ASSIST && (e.mine || e.toMe)) e.pts = reward(g, 'assist');
        if (k === LOG.COVER && e.toMe) reward(g, 'cover');
        if (k === LOG.BROKE && on) e.pts = reward(g, 'surge');
        if (k === LOG.WON && (on || g.phase === 'outro')) e.pts = reward(g, 'wave');
      }
      this.events.push(e);
    }
    if (!g) return;
    for (const x of this.w.passes) {
      if (x.to === this.me && !this.taken.has(x.id)) {
        this.taken.add(x.id);
        receive(g, { id: x.id, claim: x.c, name: this.name(x.from) });
      }
    }
    if (g.inbox.length) g.inbox = g.inbox.filter(p => this.w.passes.some(x => x.id === p.id));
  }

  update(dt) {
    const g = this.g;
    if (g) g.canPass = this.mates().some(m => m.a);
    if (this.link) { this.flush(false); return; }
    // The offline firm only runs while you are at your desk.
    if (!g || g.phase !== 'play' || g.fix || g.cards.some(c => c.lesson) || g.lessons.length) return;
    this.now += dt * 1000;
    const me = this.self();
    me.t = g.hearts; me.d = g.shift;
    for (const b of this.bots) this.bot(b, dt);
    firm.tick(this.w, this.now);
    this.read();
  }

  bot(b, dt) {
    const job = this.w.passes.find(x => x.to === b.s);
    if (job && b.job !== job.id) { b.job = job.id; b.t = Math.min(b.t, 2.5 + this.r() * 1.5); }
    b.t -= dt; b.passT -= dt;
    if (b.passT <= 0) {
      b.passT = 40 + this.r() * 20;
      if (!this.g.boss && this.g.shift > 0) firm.apply(this.w, b.s, [CMD.PASS, draw(this.g, { kind: 'post' }), 0], this.now);
    }
    if (b.t > 0) return;
    b.t = (this.w.surgeEnd ? 3.6 : 5) + this.r() * 3;
    const ok = this.r() < (job ? 0.92 : 0.85);
    const claim = job ? job.c : Math.floor(this.r() * firm.CLAIM_COUNT);
    const say = firm.truthOf(claim) === ok ? 1 : 0;
    firm.apply(this.w, b.s, job ? [CMD.RESOLVE, job.id, say] : [CMD.VERDICT, claim, say], this.now);
  }
}
