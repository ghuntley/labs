// Connects one factory to a Concord, whether that Concord runs locally or on the hub.
import * as K from './concord.js';
import { I, TECHS, GALAXY } from './data.js';
import { R } from './tuning.js';
import { heldCount } from './galaxy.js';

// Spoils scale with the receiver's own era, so veterans and newcomers both gain.
const SPOILS = [
  { plate: 60, wire: 40, d1: 6 },
  { plate: 100, circuit: 25, chip: 10, d2: 6 },
  { plate: 150, chip: 25, lattice: 5, d3: 6 },
  { chip: 40, lattice: 10, d3: 8, swarm: 16, frigate: 4 },
  { chip: 60, lattice: 15, star: 30, frigate: 8, colossus: 2 },
];
const PODS = [
  { plate: 40, wire: 30 },
  { plate: 60, circuit: 15, chip: 5 },
  { plate: 80, chip: 15, lattice: 3 },
  { chip: 20, graphene: 20, swarm: 8 },
  { lattice: 8, star: 20, frigate: 4 },
];
const scale = (o, k = 1) => Object.entries(o).map(([id, n]) => [I[id], Math.max(1, Math.round(n * k))]);
export const spoilsFor = era => scale(SPOILS[era] || SPOILS[0]);
export const podFor = era => scale(PODS[era] || PODS[0]);
export const pips = sim => Math.max(0, Math.min(10, Math.round(Math.log2(1 + sim.throughput / 20) * 2)));

export class Link {
  constructor(sim, seed = 7) {
    this.sim = sim;
    this.seed = seed;
    this.events = [];
    this.names = new Map();
    this.out = { l: 0, a: 0, to: 0, n: 0, k: 0 };
    this.urgent = false;
    this.local(0);
    this.stats = { wins: 0, sent: 0, got: 0, syncs: 0 };
  }
  // ---- authority
  local(now) {
    this.live = false;
    this.clock = now;
    this.w = K.initial(this.seed);
    this.me = 1;
    K.presence(this.w, [{ seatId: 1, online: true }], 1000 + now);
    this.prev = null;
    this.rebase();
    this.flushLocal();
  }
  rebase() { this.localCd = this.localAid = 0; const q = this.mine; this.seen = this.w.seq; this.wins = q?.wins || 0; this.got = q?.got || 0; }
  get mine() { return this.w.m.find(q => q.id === this.me); }
  get now() { return this.live ? this.w.now + Math.min(1500, this.since || 0) : 1000 + this.clock; }
  packet() {
    const s = this.sim;
    return { e: s.era, t: s.techCount, s: heldCount(s.mask), p: pips(s), ...this.out };
  }
  flushLocal() { const p = this.packet(); K.reduce(this.w, p, this.prev, { seatId: 1, now: 1000 + this.clock }); this.prev = p; this.digest(); }

  apply(view, playerId) {
    const me = view.members.find(m => m.playerId === playerId);
    if (!me || !view.shared) return;
    const fresh = !this.live || this.me !== me.seatId || this.room !== view.roomId;
    this.live = true; this.room = view.roomId; this.me = me.seatId; this.w = view.shared; this.since = 0;
    this.names = new Map(view.members.map(m => [m.seatId, m.name]));
    if (fresh) {
      // continue from whatever the hub last accepted for this seat; never replay
      const st = me.state;
      this.out = st ? { l: st.l, a: st.a, to: st.to, n: st.n, k: st.k } : { l: 0, a: 0, to: 0, n: 0, k: 0 };
      this.rebase(); this.urgent = true;
      this.events.push({ type: 'joined' });
    }
    this.digest();
  }
  detach() {
    if (!this.live) return;
    const keepLevel = this.w.level;
    this.out = { l: 0, a: 0, to: 0, n: 0, k: 0 };
    this.local(this.clock);
    this.w.level = keepLevel;
    this.events.push({ type: 'left' });
  }

  update(dt) {
    if (this.live) { this.since = (this.since || 0) + dt * 1000; }
    else {
      this.clock += dt * 1000;
      this.acc = (this.acc || 0) + dt;
      if (this.acc > 1) { this.acc = 0; this.flushLocal(); }
      if (K.tick(this.w, 1000 + this.clock)) this.digest();
    }
    this.sim.buff = this.w.level * K.C.levelBuff;
  }

  // ---- actions
  get lanceIn() { const q = this.mine; return Math.max(0, Math.max(q?.cd || 0, this.localCd || 0) - this.now) / 1000; }
  get aidIn() { const q = this.mine; return Math.max(0, Math.max(q?.aid || 0, this.localAid || 0) - this.now) / 1000; }
  get canSync() { const w = this.w; return w.phase === 'siege' && !!w.lastBy && w.lastBy !== this.me && this.now - w.lastAt <= K.C.syncMs; }
  lance() {
    if (this.w.phase !== 'siege' || this.lanceIn > 0) return false;
    this.out.l++; this.localCd = this.live ? this.now + 1500 : 0; this.push(); return true;
  }
  aid(to) {
    if (this.aidIn > 0 || to === this.me || !this.w.m.some(q => q.id === to && q.on)) return false;
    this.out.a++; this.out.to = to; this.localAid = this.live ? this.now + 1500 : 0; this.push(); return true;
  }
  news(kind, n = 0) { this.out.n++; this.out.k = Math.min(999, kind * 100 + n); this.push(); }
  push() { if (this.live) this.urgent = true; else this.flushLocal(); }

  // ---- reading
  name(id) {
    if (id === this.me) return 'You';
    const q = this.w.m.find(o => o.id === id);
    if (q && q.bot >= 0) return K.BOTS[q.bot];
    return this.names.get(id) || 'A distant mind';
  }
  get peers() { return this.w.m.filter(q => q.on && q.id !== this.me); }
  get humans() { return this.live ? this.peers.filter(q => q.bot < 0).length : 0; }

  grant(items) { for (const [i, n] of items) this.sim.give(i, n); return items; }
  digest() {
    const w = this.w, q = this.mine;
    for (const [seq, type, a, b, c] of w.log) {
      if (seq <= this.seen) continue;
      this.seen = seq;
      const e = { type, a, b, c, mine: a === this.me };
      if (type === 'sync' && (a === this.me || c === this.me)) { this.stats.syncs++; e.mine = true; }
      if (type === 'aid' && a === this.me) {
        this.stats.sent++;
        this.sim.boostUntil = this.sim.tick + 20 * R.tickHz; // goodwill
      }
      this.events.push(e);
    }
    if (!q) return;
    if (q.wins > this.wins) {
      this.wins = q.wins; this.stats.wins++;
      this.events.push({ type: 'spoils', items: this.grant(spoilsFor(this.sim.era)) });
    }
    if (q.got > this.got) {
      this.got = q.got; this.stats.got++;
      const from = [...this.events].reverse().find(e => e.type === 'aid' && e.b === this.me);
      this.events.push({ type: 'pod', from: from ? from.a : 0, items: this.grant(podFor(this.sim.era)) });
    }
  }
}

export function newsText(k) {
  const kind = Math.floor(k / 100), n = k % 100;
  if (kind === K.NEWS.tech) return TECHS[n] ? `discovered ${TECHS[n].name}` : 'made a discovery';
  if (kind === K.NEWS.awake) return 'awakened into a superintelligence';
  if (kind === K.NEWS.capture) return GALAXY[n] ? `conquered ${GALAXY[n].name}` : 'conquered a system';
  if (kind === K.NEWS.won) return 'took the Throne of the Quiet';
  return 'joined the Concord';
}
