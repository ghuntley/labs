// Glue between one career and the shared office, plus the computer coworkers
// who fill the office when nobody else is online.
import * as F from './office.js';
import { O, OP, EV, INC_SPOTS } from './office.js';
import { DEPTS, EMOTES } from './content.js';
import { LIFT_X, SPOT, W } from './building.js';
import { makeRng, hash } from './rng.js';

export const INCIDENTS = [
  { name: 'Printer on fire', verb: 'Fight the printer fire', done: 'The printer has been avenged.', icon: 'fire' },
  { name: 'Sev-1 outage', verb: 'Swarm the outage', done: 'Service restored. It was DNS.', icon: 'bolt' },
  { name: 'Surprise auditors', verb: 'Stall the auditors', done: 'The auditors left holding tote bags.', icon: 'shield' },
  { name: 'Reply-all storm', verb: 'Calm the reply-all storm', done: 'Inbox zero-ish restored.', icon: 'mail' },
];
const ADJ = ['Agile', 'Synergistic', 'Proactive', 'Aligned', 'Scalable', 'Holistic', 'Caffeinated', 'Disruptive', 'Cross-functional', 'Pivotal', 'Bandwidth', 'Lean'];
const NOUN = ['Narwhal', 'Wombat', 'Falcon', 'Otter', 'Badger', 'Heron', 'Yak', 'Gecko', 'Moose', 'Puffin', 'Lemur', 'Bison'];
export const callsign = id => { const h = hash(String(id)); return `${ADJ[h % 12]} ${NOUN[(h >>> 8) % 12]}`; };
const BOT_NAMES = ['Dana (Sydney)', 'Kip (Austin)', 'Marta (Berlin)', 'Sol (Toronto)', 'Ines (Remote)'];

// anim codes on the wire
export const animOf = w => (w.travel ? 4 : w.mode === 'work' ? 2 : w.mode === 'meet' ? 3 : w.mode === 'busy' ? 5 : w.dashT > 0 ? 6 : Math.abs(w.vx) > 30 ? 1 : 0) + (w.s.p.face < 0 ? 8 : 0);

export class Crew {
  constructor(world, { now, local = false }) {
    this.w = world; this.now = now; this.local = local;
    this.ref = null; this.me = 0; this.seq = 0; this.ops = []; this.seen = -1; this.peers = new Map();
    this.urgent = false; this.helped = 0; this.cool = { coffee: 0, kudos: 0 }; this.earned = { day: -1, n: 0 };
    world.ext = this; world.peers = [];
  }
  detach() { if (this.w.ext === this) { this.w.ext = null; this.w.peers = []; } }
  get row() { return this.ref?.rows.find(r => r.id === this.me); }
  rowOf(id) { return this.ref?.rows.find(r => r.id === id); }
  get asking() { return this.pendingAsk ?? this.row?.ask ?? -1; }
  nameOf(id) { return id === this.me ? 'You' : this.peers.get(id)?.name ?? 'A coworker'; }
  op(op, arg = 0) { this.ops.push([++this.seq, op, arg]); if (this.ops.length > O.maxOps) this.ops.shift(); this.urgent = true; }
  encode() {
    const s = this.w.s, c = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
    return { x: c(s.p.x, 0, O.width), f: c(s.p.f, 0, 6), a: animOf(this.w), d: s.dept, r: c(s.rank, 0, 5), l: c(s.look, 0, 63), s: c(s.score, 0, O.maxScore), o: this.ops.slice(-O.maxOps) };
  }

  // ---- hooks used by the simulation ----
  canAsk() { return !!this.ref && this.peers.size > 0; }
  // Backchannel goodwill: one request a day, and one more for each coworker you unblock.
  get credit() { const s = this.w.s; if (s.bc?.day !== s.day) s.bc = { day: s.day, n: Math.max(1, Math.min(3, s.bc?.n ?? 1)) }; return s.bc.n; }
  ask(d) { if (this.credit < 1) return; this.w.s.bc.n--; this.pendingAsk = d; this.op(OP.ask, d); this.w.ev('asked', { dept: d }); this.w.note(`Asked the shared office for ${DEPTS[d].name} data. Carry on while they dig.`, 'live'); }
  gotData(d, how) { if (how !== 'peer' && this.asking === d && !this.w.openNeeds().some(q => q.n.sure && this.w.s.topics[q.n.topic].home === d)) { this.w.s.bc = { day: this.w.s.day, n: Math.min(3, this.credit + 1) }; this.pendingAsk = -1; this.op(OP.unask, 0); } }
  shipped(n) { this.op(OP.ship, Math.min(3, n)); }
  promoted(r) { this.op(OP.promo, Math.min(5, r)); }
  emote(i) { this.op(OP.emote, i); this.w.speakSelf(EMOTES[i]); }
  get incident() {
    const i = this.ref?.inc; if (!i) return null;
    const [f, x] = INC_SPOTS[i.spot];
    return { ...INCIDENTS[i.k], ...i, f, x, left: Math.max(0, (i.end - this.now()) / 1000) };
  }
  help() { const i = this.ref?.inc; if (!i) return; this.helped = i.n; this.op(OP.help, i.n); this.w.ev('helpInc', { x: INC_SPOTS[i.spot][1], f: INC_SPOTS[i.spot][0] }); }
  canGive(id) { const me = this.row && { ...this.row, x: this.w.s.p.x, f: this.w.s.p.f, d: this.w.s.dept }; const p = this.peers.get(id); const o = this.rowOf(id); return !!(p && o && F.canGive(me, { ...o, x: p.x, f: p.f })); }
  give(id) { if (this.canGive(id)) { this.op(OP.give, id); return true; } const p = this.peers.get(id); if (p) this.w.pursue({ f: p.f, x: p.x, kind: 'peer', id }); return false; }
  kudos(id) { if (this.now() < this.cool.kudos) return this.w.ev('refuse', { why: 'Pace your kudos. HR tracks enthusiasm.' }); this.cool.kudos = this.now() + O.kudosCdMs; this.op(OP.kudos, id); }
  coffee(id) {
    if (this.w.s.p.coffees < 1) return this.w.ev('refuse', { why: 'You have no coffee to give.' });
    if (this.now() < this.cool.coffee) return this.w.ev('refuse', { why: 'Let that one cool first.' });
    this.cool.coffee = this.now() + O.coffeeCdMs; this.w.s.p.coffees--; this.op(OP.coffee, id);
  }
  talk(id) {
    const p = this.peers.get(id), r = this.rowOf(id); if (!p || !r) return;
    const D = DEPTS[r.d];
    this.w.say({ kind: 'peer', title: p.name, sub: `${D.titles[r.r]} · ${p.bot ? 'satellite office' : 'live coworker'}`, peer: id,
      body: r.ask >= 0 ? `“I’m blocked on ${DEPTS[r.ask].name} data. Any chance you know someone?”` : `“${['Another day, another dashboard.', 'Is your calendar also 50% meetings about meetings?', 'Love the lanyard.', 'Have you tried turning the company off and on again?'][(id + this.w.s.day) % 4]}”`,
      options: [
        r.ask >= 0 && { label: `Unblock them with ${DEPTS[r.ask].name} data`, hot: true, hint: '+Impact, +1 backchannel request, fills the shared goal', fn: () => this.give(id) },
        { label: 'Hand them a coffee', hint: `They get energy · you carry ${this.w.s.p.coffees}`, off: this.w.s.p.coffees < 1 ? 'No coffee on you' : '', fn: () => this.coffee(id) },
        { label: 'Give kudos', hint: 'They gain Visibility', off: this.now() < this.cool.kudos ? 'Kudos recharging' : '', fn: () => this.kudos(id) },
        { label: 'Say something corporate', hint: 'Everyone nearby hears it', fn: () => this.emote(this.w.r.int(0, EMOTES.length - 1)) },
        { label: 'Nod and move on', back: true },
      ] });
  }
  // Shared-office rewards are capped per day so a busy room can't skip the ladder.
  pay(kind, v, why) {
    const e = this.earned; if (e.day !== this.w.s.day) { e.day = this.w.s.day; e.n = 0; }
    const room = Math.max(0, 45 - e.n), g = Math.min(v, room); e.n += g;
    if (g > 0) this.w.gain(kind, g, why); else this.w.addScore(v * 5);
  }

  // ---- incoming ----
  peer(id, name, st, bot = false) {
    let p = this.peers.get(id);
    if (!p) { p = { id, name, x: st.x, f: st.f, tx: st.x, bot, ask: -1 }; this.peers.set(id, p); }
    if (st.f !== p.f) { p.x = st.x; p.f = st.f; }
    Object.assign(p, { tx: st.x, a: st.a & 7, face: st.a & 8 ? -1 : 1, dept: st.d, rank: st.r, look: st.l, score: st.s });
    return p;
  }
  apply(ref) {
    this.ref = ref;
    const me = this.row;
    if (me) { this.ops = this.ops.filter(o => o[0] > me.ack); if (!this.ops.some(o => o[1] === OP.ask || o[1] === OP.unask)) this.pendingAsk = undefined; }
    for (const p of this.peers.values()) { const r = this.rowOf(p.id); p.ask = r ? r.ask : -1; p.kudos = r?.k ?? 0; }
    if (ref.party > this.now()) this.w.buff = Math.max(this.w.buff, (ref.party - this.now()) / 1000);
    if (this.seen < 0) { this.seen = ref.seq; return; } // baseline: never replay history
    for (const e of ref.log) if (e[0] > this.seen) { this.seen = e[0]; this.on(e); }
  }
  on([, k, by, a, b]) {
    const w = this.w, mine = by === this.me, toMe = a === this.me, p = this.peers.get(by);
    if (w.s.phase === 'over') return;
    const say = (text) => p && w.ev('speak', { peer: by, text, x: p.x, f: p.f });
    switch (k) {
      case EV.ask: if (!mine && p) { say(`Anyone got ${DEPTS[a].name} data?`); w.ev('peerAsk', { name: p.name, dept: a, id: by, own: a === w.s.dept }); } break;
      case EV.give:
        if (toMe) { const q = w.openNeeds().find(q => q.n.sure && w.s.topics[q.n.topic].home === b) ?? w.openNeeds().find(q => w.s.topics[q.n.topic].home === b); if (q) { w.learn(q.n, 'peer'); w.takeData(q.t, q.n, 'peer'); } w.note(`${this.nameOf(by)} got you into the ${DEPTS[b].silo}!`, 'live'); w.ev('unblocked', { name: this.nameOf(by) }); }
        if (mine) { this.pay('impact', 10, 'Cross-team assist'); this.w.s.bc = { day: w.s.day, n: Math.min(3, this.credit + 1) }; w.s.stats.assists = (w.s.stats.assists ?? 0) + 1; w.ev('assist'); const o = this.peers.get(a); if (o) w.ev('speak', { peer: a, text: 'You’re my hero!', x: o.x, f: o.f }); }
        break;
      case EV.coffee: if (toMe) { w.gain('energy', 35, `Coffee from ${this.nameOf(by)}`); w.ev('drink'); } if (mine) { this.pay('vis', 3, 'Good teammate'); w.ev('gift', {}); } break;
      case EV.kudos: if (toMe) { this.pay('vis', 5, `Kudos from ${this.nameOf(by)}`); w.ev('kudos'); } if (mine) w.ev('assist'); break;
      case EV.ship: if (!mine && p) say('Shipped it!'); break;
      case EV.promo: if (!mine && p) { w.note(`${p.name} was promoted to ${DEPTS[p.dept].titles[a]}.`, 'live'); say('I got promoted!'); } break;
      case EV.emote: if (!mine) say(EMOTES[a]); break;
      case EV.party: w.buff = O.partyMs / 1000; this.pay('impact', 10, 'Shared goal hit'); w.note('The shared office smashed its goal. Pizza party! Work speed +50%.', 'live', true); w.ev('party'); break;
      case EV.inc: w.ev('incident', { ...INCIDENTS[a], f: INC_SPOTS[b][0] }); break;
      case EV.incDone: if (this.helped) { this.pay('impact', 12, 'Incident crushed'); this.pay('vis', 6, null); } w.ev('incDone', { text: INCIDENTS[a].done, mine: !!this.helped }); this.helped = 0; break;
      case EV.incFail: this.helped = 0; break;
    }
  }
  step(dt) {
    for (const p of this.peers.values()) { const d = p.tx - p.x; if (Math.abs(d) > 600) p.x = p.tx; else p.x += d * (1 - Math.exp(-12 * dt)); p.moving = Math.abs(d) > 4 || p.a === 1; }
    this.w.peers = [...this.peers.values()];
  }
}

// Offline office: the same referee, driven by a few simulated coworkers.
export class LocalOffice {
  constructor(world, seed = 7, n = 3) {
    this.clock = 1000; this.r = makeRng(seed); this.ref = F.initial(seed);
    this.crew = new Crew(world, { now: () => this.clock, local: true }); this.crew.me = 1;
    this.bots = [];
    const others = this.r.shuffle([0, 1, 2, 3, 4].filter(d => d !== world.s.dept));
    for (let i = 0; i < n; i++) { const d = others[i % 4]; this.bots.push({ id: i + 2, name: BOT_NAMES[(seed + i) % BOT_NAMES.length], d, r: this.r.int(1, 3), l: this.r.int(0, 63), x: this.r.range(300, 1600), f: DEPTS[d].floor, tx: 800, tf: DEPTS[d].floor, wait: this.r.range(1, 4), s: Math.round(world.s.score * this.r.range(0.7, 1.2) + this.r.int(0, 300)), seq: 0, ops: [], a: 0, think: this.r.range(8, 20), lift: 0 }); }
    F.presence(this.ref, [1, ...this.bots.map(b => b.id)].map(seatId => ({ seatId, online: true })), this.clock);
    this.sync(); this.acc = 0;
  }
  bop(b, op, arg = 0) { b.ops = [[++b.seq, op, arg]]; this.send(b); }
  send(b) { F.reduce(this.ref, { x: Math.round(b.x), f: b.f, a: b.a, d: b.d, r: b.r, l: b.l, s: Math.round(b.s), o: b.ops }, null, { seatId: b.id, now: this.clock }); }
  sync() {
    F.reduce(this.ref, this.crew.encode(), null, { seatId: 1, now: this.clock });
    for (const b of this.bots) { this.send(b); this.crew.peer(b.id, b.name, { x: b.x, f: b.f, a: b.a, d: b.d, r: b.r, l: b.l, s: Math.round(b.s) }, true); }
    this.crew.apply(this.ref);
  }
  step(dt) {
    this.clock += dt * 1000; this.acc += dt;
    const w = this.crew.w, me = this.crew.row, inc = this.ref.inc;
    for (const b of this.bots) {
      b.think -= dt; b.s += dt * (14 + b.id * 3) * (b.s < w.s.score ? 1.8 : 0.7);
      const row = this.crew.rowOf(b.id);
      if (me && me.ask >= 0 && !b.job) {
        // the owner answers remotely after a beat; otherwise one bot walks over
        if (b.d === me.ask) b.job = { k: 'give', t: this.r.range(10, 16) };
        else if (!this.bots.some(o => o.d === me.ask || o.job?.k === 'give')) b.job = { k: 'give', t: 14, walk: true };
      }
      if (inc && !b.job && b.id % 2 === inc.n % 2 && this.clock > inc.end - O.incLifeMs + 12000) b.job = { k: 'inc', t: 0 };
      if (b.job?.k === 'give') {
        if (!me || me.ask < 0) b.job = null;
        else { b.job.t -= dt; if (b.job.walk) { b.tf = w.s.p.f; b.tx = w.s.p.x + 60; b.wait = 0; } if (b.job.t <= 0 && F.canGive({ ...row, x: b.x, f: b.f }, me)) { this.send(b); this.bop(b, OP.give, 1); b.job = null; b.wait = 2; } }
      } else if (b.job?.k === 'inc') {
        if (!inc) b.job = null;
        else { const [f, x] = INC_SPOTS[inc.spot]; b.tf = f; b.tx = x + (b.id % 2 ? 50 : -50); b.wait = 0; if (b.f === f && Math.abs(b.x - x) < 120 && (b.job.t -= dt) <= 0) { b.job.t = 3.2; this.bop(b, OP.help, inc.n); } }
      } else if (b.think <= 0) {
        b.think = this.r.range(24, 44);
        const roll = this.r.f();
        if (roll < 0.4 && row && row.ask < 0 && !this.ref.rows.some(q => q.ask >= 0 && q.id !== 1)) this.bop(b, OP.ask, this.r.chance(0.5) ? w.s.dept : (b.d + 1 + this.r.int(0, 3)) % 5);
        else if (roll < 0.55) this.bop(b, OP.ship, 1);
        else if (roll < 0.8 && me && b.f === me.f && Math.abs(b.x - me.x) < 300) this.bop(b, OP.coffee, 1);
        else if (roll < 0.86) this.bop(b, OP.kudos, 1);
        else if (roll < 0.9 && b.r < 4) { b.r++; this.bop(b, OP.promo, b.r); }
        else this.bop(b, OP.emote, this.r.int(0, EMOTES.length - 1));
      }
      // wander
      let moving = false;
      if (b.lift > 0) { b.lift -= dt; if (b.lift <= 0) { b.f = b.tf; b.x = LIFT_X; } }
      else if (b.wait > 0) { b.wait -= dt; if (b.wait <= 0 && !b.job) { b.tf = this.r.chance(0.5) ? DEPTS[b.d].floor : this.r.chance(0.4) ? Math.min(5, w.s.p.f) : this.r.int(0, 5); b.tx = this.r.range(250, SPOT.silo - 80); } }
      else {
        const gx = b.tf !== b.f ? LIFT_X : Math.min(W - 60, b.tx), d = gx - b.x;
        if (Math.abs(d) < 6) { if (b.tf !== b.f) b.lift = 1.2; else if (!b.job) { b.wait = this.r.range(3, 9); b.idle = this.r.chance(0.5) ? 2 : 0; } }
        else { b.x += Math.sign(d) * Math.min(Math.abs(d), 260 * dt); b.left = d < 0; moving = true; }
      }
      b.a = (moving ? 1 : b.job?.k === 'inc' ? 5 : b.idle ?? 0) + (b.left ? 8 : 0);
    }
    if (this.acc > 0.1 || this.crew.urgent) { this.acc = 0; this.crew.urgent = false; F.tick(this.ref, this.clock); this.sync(); }
    this.crew.step(dt);
  }
}
