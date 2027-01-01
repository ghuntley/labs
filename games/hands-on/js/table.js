// The shared table as one player experiences it: who sits where, the glow
// meter, the golden star and moments shared with the other seats. No rendering.
import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { T } from './tuning.js';
import { SEATS, SEAT_ANGLES, SEAT_R } from './layout.js';
import { Bot } from './bot.js';
import { Encoder, Puppet, LocalTable, starToSeat } from './wire.js';
import { rng } from './motion.js';

export const COMPANIONS = ['Mara', 'Theo', 'Ines', 'Sol'];
const SOCIAL = { wave: 'Waved back', sip: 'Cheers!', cheer: 'Thumbs up all round', catch: 'In sync' };
const FEATS = { ring: 2, spark: 1, catch: 1, sip: 1 };

/** Seat-space point -> world, and back, for local seat index i. */
export function toWorld(i, p, out = new THREE.Vector3()) {
  const a = SEAT_ANGLES[i], c = Math.cos(a), s = Math.sin(a);
  return out.set(s * SEAT_R + p.x * c + p.z * s, p.y, c * SEAT_R - p.x * s + p.z * c);
}
export function toSeat(i, p, out = new THREE.Vector3()) {
  const a = SEAT_ANGLES[i], c = Math.cos(a), s = Math.sin(a), x = p.x - s * SEAT_R, z = p.z - c * SEAT_R;
  return out.set(x * c - z * s, p.y, x * s + z * c);
}
const _w = new THREE.Vector3();

export class Table {
  /**
   * me: the local Actor. others: Actors for seats 1..n-1.
   * emit(type, data) reports table events to the game.
   */
  constructor(me, others, { seed = 1, emit = () => {}, companions = true } = {}) {
    this.me = me; this.emit = emit; this.rand = rng(seed * 31 + 7);
    this.enc = new Encoder();
    this.local = new LocalTable(this.rand);
    this.shared = null; this.seatId = 0; this.chair = 0; this.now = () => Date.now();
    this.companions = companions;
    this.time = 0; this.mine = {}; this.theirs = {}; this.cool = {};
    this.starAt = new THREE.Vector3(); this.seenStar = 0; this.seenRounds = 0; this.claimed = 0;
    this.seats = others.map((actor, i) => ({ i: i + 1, actor, kind: 'empty', name: '', seatId: 0, bot: null, puppet: null, score: 0, goals: 0, reply: null, target: new THREE.Vector3() }));
    this.fill();
  }
  get live() { return !!this.shared; }
  get peers() { return this.seats.filter(s => s.kind === 'peer').length; }
  get glow() { return (this.shared || this.local).glow / T.glowGoal; }
  get glowing() { return this.shared ? this.shared.until > this.now() : this.local.left > 0; }
  get star() { return (this.shared || this.local).star; }

  // ------------------------------------------------------------ seating
  reset(seat) {
    const a = seat.actor;
    a.resetAll();
    seat.bot = seat.puppet = seat.reply = null; seat.kind = 'empty'; seat.name = ''; seat.seatId = 0; seat.score = seat.goals = 0;
  }
  fill() {
    this.seats.forEach((s, k) => {
      if (s.kind === 'peer') return;
      if (this.companions && s.kind !== 'bot') {
        this.reset(s); s.kind = 'bot'; s.name = COMPANIONS[k % COMPANIONS.length];
        const plan = Bot.defaultPlan(this.rand);
        // open with something lively so the table looks inhabited
        const lead = k === 0 ? 'pad' : 'mug';
        plan.sort((x, y) => (y.obj === lead) - (x.obj === lead));
        s.bot = new Bot(s.actor, { plan, rand: this.rand, delay: 0.8 + k * 1.7, pace: 0.7, gap: [1.5, 4.5] });
        this.emit('seat', s);
      } else if (!this.companions && s.kind !== 'empty') { this.reset(s); this.emit('seat', s); }
    });
  }
  setCompanions(on) { this.companions = on; this.fill(); }

  // ------------------------------------------------------------ network
  view(view, seatId) {
    const sh = view.shared; if (!sh) return;
    const first = !this.shared || this.seatId !== seatId;
    if (first) { this.clearPeers(); this.seenRounds = sh.rounds; this.seenStar = sh.star.live ? 0 : sh.star.n; this.claimed = 0; }
    this.shared = sh; this.seatId = seatId;
    const chairOf = id => sh.chairs.find(c => c.seatId === id)?.chair ?? 0;
    this.chair = chairOf(seatId);
    const here = new Set();
    for (const m of view.members) {
      if (!m.online || m.seatId === seatId || !m.state) continue;
      here.add(m.seatId);
      let s = this.seats.find(q => q.seatId === m.seatId);
      if (!s) {
        const want = ((chairOf(m.seatId) - this.chair + SEATS) % SEATS) || 1;
        s = this.seats[want - 1];
        if (!s || s.kind === 'peer') s = this.seats.find(q => q.kind !== 'peer');
        if (!s) continue;
        this.reset(s); s.kind = 'peer'; s.seatId = m.seatId; s.name = String(m.name || 'Guest'); s.puppet = new Puppet(s.actor);
        s.puppet.receive(m.state);
        this.emit('seat', s); this.emit('join', s);
      } else s.puppet.receive(m.state);
      s.score = m.state.s; s.goals = m.state.g;
    }
    let left = false;
    for (const s of this.seats) if (s.kind === 'peer' && !here.has(s.seatId)) { this.emit('leave', s); this.reset(s); this.emit('seat', s); left = true; }
    if (left) this.fill();
    this.watch();
  }
  clearPeers() {
    if (!this.shared) return;
    this.shared = null; this.seatId = 0; this.chair = 0;
    for (const s of this.seats) if (s.kind === 'peer') { this.reset(s); this.emit('seat', s); }
    this.seenRounds = this.local.rounds; this.seenStar = this.local.star.n; this.local.star.live = false;
    this.fill();
  }

  watch() {
    const src = this.shared || this.local, st = src.star;
    if (src.rounds > this.seenRounds) { this.seenRounds = src.rounds; this.emit('glow', {}); }
    if (st.live && st.n !== this.seenStar) { this.seenStar = st.n; starToSeat(st, this.chair, this.starAt); this.emit('starUp', {}); }
    if (!st.live && st.n === this.seenStar && this.claimed !== st.n && st.by) {
      this.claimed = st.n;
      const mine = this.shared ? st.by === this.seatId : st.by === -1;
      const who = mine ? null : this.seats.find(s => (this.shared ? s.seatId === st.by : s.i === st.by));
      this.emit('star', { mine, who });
    }
  }

  // ------------------------------------------------------------ events
  credit(n) { if (n <= 0) return; if (this.shared) this.enc.credit(n); else { this.local.credit(n); this.watch(); } }

  together(kind, seat) {
    if ((this.cool[kind] ?? -99) > this.time) return;
    this.cool[kind] = this.time + (kind === 'catch' ? 12 : 6);
    this.emit('together', { kind, label: SOCIAL[kind], seat });
  }
  onMine(e) {
    this.enc.onEvent(e, this.me);
    if (!SOCIAL[e.type]) return;
    this.mine[e.type] = this.time;
    const th = this.theirs[e.type];
    if (th && this.time - th.t < (e.type === 'catch' ? 0.6 : T.togetherWindowSec) && th.seat.kind !== 'empty') { this.together(e.type, th.seat); delete this.theirs[e.type]; delete this.mine[e.type]; return; }
    // companions sometimes answer
    if (e.type !== 'catch') for (const s of this.seats) {
      if (s.kind !== 'bot' || s.reply) continue;
      const a = s.actor;
      if (e.type === 'sip' ? a.holding === 'mug' && a.ready && a.coffee > 0 : !a.task && this.rand() < 0.75) { s.reply = { kind: e.type, t: 0.5 + this.rand() * 0.8 }; break; }
    }
  }
  onTheirs(seat, e) {
    if (seat.bot) { seat.bot.onEvent(e); if (!this.shared && FEATS[e.type] && this.rand() < 0.5) this.local.credit(1); }
    if (!SOCIAL[e.type]) return;
    const t = this.mine[e.type];
    if (t !== undefined && this.time - t < (e.type === 'catch' ? 0.6 : T.togetherWindowSec)) { this.together(e.type, seat); delete this.mine[e.type]; return; }
    this.theirs[e.type] = { t: this.time, seat };
    if (e.type !== 'catch' && (seat.kind === 'peer' || e.type === 'wave')) this.emit('invite', { kind: e.type, seat });
  }

  // ------------------------------------------------------------ step
  update(dt) {
    this.time += dt;
    if (!this.shared) { this.local.update(dt); this.watch(); }
    const st = this.star, boost = this.glowing ? 1 : 0;
    this.me.drone.boost = boost;
    if (st.live) {
      starToSeat(st, this.chair, this.starAt);
      const d = this.me.drone;
      if (d.state === 'flying' && d.pos.distanceTo(this.starAt) < T.starReachM) {
        if (this.shared) this.enc.w = st.n; else { this.local.claim(-1); this.watch(); }
      }
    }
    for (const s of this.seats) {
      if (s.kind === 'empty') continue;
      const a = s.actor;
      if (s.puppet) s.puppet.update(dt);
      else {
        a.drone.boost = boost;
        if (s.reply && (s.reply.t -= dt) <= 0) {
          const k = s.reply.kind; s.reply = null;
          if (k === 'sip') { if (a.holding === 'mug' && a.ready) a.primary(); } else if (!a.task) a.use(k);
        }
        // companions go for the star only after giving the player a head start
        s.bot.target = null;
        if (!this.shared && st.live && a.drone.state === 'flying' && this.local.next < 30 - T.starHeadStartSec) {
          toSeat(s.i, toWorld(0, this.starAt, _w), s.target);
          s.bot.target = s.target;
          if (a.drone.pos.distanceTo(s.target) < T.starReachM * 0.8) { this.local.claim(s.i); this.watch(); }
        }
        s.bot.update(dt);
        a.update(dt);
      }
      for (const e of a.events) { this.onTheirs(s, e); this.emit('peer', { seat: s, e }); }
      a.events.length = 0;
    }
  }
}
