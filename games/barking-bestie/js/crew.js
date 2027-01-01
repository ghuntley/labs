// Client half of the Pack, plus the offline room filled with computer dogs.
import * as P from './pack.js';
import * as C from './content.js';
import { rank } from './save.js';
import { rng, hash } from './util.js';

const { K, OP, EV, NEWS } = P;
export const MODES = ['hunt', 'boss', 'fiend', 'tower', 'raid', 'rest'];

// look = breed (3 bits) | worn set + 1 (4 bits)
export function lookOf(g) { const e = g.s.eq[1] >= 0 ? g.s.eq[1] : g.s.eq[0]; const set = e >= 0 && e < 72 ? Math.floor(e / 6) + 1 : 0; return g.s.breed | (set << 3); }
export const unlook = l => ({ breed: l & 7, set: Math.min(C.SETS.length, (l >> 3) & 15) - 1 });
export function callsign(id) { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return C.PACK_NAMES[h % C.PACK_NAMES.length]; }

export function newsText(code) {
  const k = Math.floor(code / 1000), v = code % 1000;
  switch (k) {
    case NEWS.boss: return `beat boss ${v}`;
    case NEWS.pup: return `re-pupped for the ${v}${v % 100 > 10 && v % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][v % 10] ?? 'th'} time`;
    case NEWS.fiend: return `slew ${C.FIENDS[v]?.name ?? 'an Archfiend'}`;
    case NEWS.set: return `mastered the ${C.SETS[v]?.name ?? ''} set`;
    case NEWS.chal: return `finished the ${C.CHALLENGES[v]?.name ?? ''} challenge`;
  }
  return 'did something heroic';
}

export class Crew {
  constructor(g, { now, live = false }) {
    this.g = g; this.now = now; this.live = live; this.me = 0; this.seq = 0; this.ops = []; this.w = null; this.seen = -1;
    this.peers = new Map(); this.feed = []; this.dmg = 0; this.paid = 0; this.got = -1; this.urgent = false;
    this.cd = { howl: 0, gift: 0, emote: 0 }; this.raid = null; this.bubbles = new Map();
  }
  get row() { return this.w?.rows.find(r => r.id === this.me); }
  op(op, arg = 0) { if (this.ops.length > 12) this.ops.shift(); this.ops.push([++this.seq, op, arg]); this.urgent = true; }
  encode() {
    const g = this.g, z = g.a.mode === 'tower' ? 13 : g.a.mode === 'fiend' ? 14 : g.s.zone;
    return { l: lookOf(g), z, r: Math.min(K.maxRank, rank(g.s)), m: Math.max(0, MODES.indexOf(g.a.mode)), o: this.ops.slice(0, K.maxOps) };
  }
  peer(id, name, st) {
    let p = this.peers.get(id);
    if (!p) { p = { id, name, t: hash(id) * 10, atk: 0 }; this.peers.set(id, p); }
    Object.assign(p, unlook(st.l), { z: st.z, r: st.r, m: MODES[st.m] ?? 'hunt' });
    return p;
  }
  nameOf(id) { return id === this.me ? 'You' : this.peers.get(id)?.name ?? 'A packmate'; }
  say(text, kind = '') { this.feed.unshift({ text, kind, at: this.now() }); if (this.feed.length > 30) this.feed.pop(); }

  apply(w) {
    const g = this.g; this.w = w;
    const row = this.row;
    if (row) { this.ops = this.ops.filter(o => o[0] > row.ack); this.seq = Math.max(this.seq, row.ack); }
    if (this.seen < 0) { this.seen = w.seq; this.paid = w.last?.n ?? 0; } // baseline: never replay history
    for (const [n, k, by, a, b] of w.log) {
      if (n <= this.seen) continue; this.seen = n;
      const who = this.nameOf(by), mine = by === this.me;
      switch (k) {
        case EV.raid: this.say(`A rift tears open: ${C.RAIDS[a]}!`, 'raid'); g.emit('raidStart', { name: C.RAIDS[a] }); break;
        case EV.won: this.say(`${C.RAIDS[a]} has fallen!`, 'good'); break;
        case EV.lost: this.say(`${C.RAIDS[a]} slipped back through the rift.`, 'bad'); break;
        case EV.howl: this.bubbles.set(by, { text: 'Aroooo!', t: 2 }); if (!mine) g.emit('peerHowl', { who }); break;
        case EV.chorus: this.say('The pack howls as one! Chorus bonus active.', 'good'); g.emit('chorus'); break;
        case EV.gift: this.say(`${who} tossed a bone to ${b === this.me ? 'you' : this.nameOf(b)}.`, 'gift'); if (mine) { g.s.n.gifts++; g.giftT = Math.max(g.giftT || 0, 30); g.dirty = true; } if (b === this.me) this.from = who; break;
        case EV.emote: this.bubbles.set(by, { text: C.EMOTES[a], t: 2.5 }); break;
        case EV.news: this.say(`${who} ${newsText(a)}.`); if (!mine) g.emit('peerNews', { text: `${who} ${newsText(a)}` }); break;
        case EV.arrive: if (!mine && this.live) this.say(`${who} joined the pack.`); break;
      }
    }
    if (row) {
      if (this.got < 0) this.got = row.got;
      else if (row.got > this.got) { this.got = row.got; this.receive(); }
    }
    // raid mirror
    if (w.raid) {
      if (!this.raid || this.raid.n !== w.raid.n) {
        this.raid = { n: w.raid.n, k: w.raid.k, hp: w.raid.hp, max: w.raid.max, end: w.raid.end, over: false, hit: u => { this.dmg += u * 9; } };
        this.dmg = 0;
      }
      this.raid.hp = w.raid.hp; this.raid.max = w.raid.max;
    } else if (this.raid) { this.raid.over = true; this.raid = null; }
    if (w.last && w.last.n > this.paid) {
      this.paid = w.last.n;
      const mine = w.last.by.find(x => x[0] === this.me);
      if (mine) { if (g.a.mode === 'raid') { g.emit(w.last.won ? 'kill' : 'flee', { kind: 'raid', name: C.RAIDS[w.last.k] }); } g.raidReward(Math.min(1, mine[1] / 500), !!w.last.won); }
    }
    const chorus = !!w.chorus, pack = this.peers.size;
    if (g.ext.howl !== chorus || g.ext.pack !== pack) { g.ext.howl = chorus; g.ext.pack = pack; g.dirty = true; }
  }
  receive() {
    const g = this.g; g.giftT = 60; g.dirty = true; g.s.chew += 5; g.a.hype = Math.min(100, g.a.hype + 20);
    g.emit('gift', { who: this.from ?? 'A packmate' }); this.from = null;
  }
  // actions
  left(k) { return Math.max(0, this.cd[k] - this.now()); }
  howl() { if (this.left('howl')) return false; this.cd.howl = this.now() + K.howlCdMs + 200; this.op(OP.howl); this.g.emit('howl'); return true; }
  gift(id) { if (this.left('gift') || !this.peers.has(id)) return false; this.cd.gift = this.now() + K.giftCdMs + 200; this.op(OP.gift, id); return true; }
  emote(i) { if (this.left('emote')) return false; this.cd.emote = this.now() + K.emoteCdMs + 200; this.op(OP.emote, i); return true; }
  news(kind, v) { this.op(OP.news, NEWS[kind] * 1000 + Math.max(0, Math.min(999, v))); }
  canCall() { return !!this.w && !this.w.raid && (!this.w.called || this.now() - this.w.called > K.callCdMs); }
  call() { if (!this.canCall()) return false; this.op(OP.call); this.wantJoin = true; return true; }
  joinRaid() { if (!this.raid) return false; this.g.joinRaid(this.raid); this.op(OP.join, 1); this.inRaid = true; return true; }
  onGame(e) {
    if (e.type === 'bossDown' && e.first && e.n % 5 === 0) this.news('boss', e.n);
    else if (e.type === 'rebirth') this.news('pup', e.n);
    else if (e.type === 'fiendDown' && e.first) this.news('fiend', e.i);
    else if (e.type === 'mastered') this.news('set', e.z);
    else if (e.type === 'chalDone') this.news('chal', Math.max(0, C.CHALLENGES.findIndex(c => c.name === e.name)));
  }
  step(dt) {
    for (const [id, b] of this.bubbles) { b.t -= dt; if (b.t <= 0) this.bubbles.delete(id); }
    if (this.wantJoin && this.raid) { this.wantJoin = false; this.joinRaid(); }
    if (this.inRaid && this.g.a.mode !== 'raid') { this.inRaid = false; if (this.raid) this.op(OP.join, 0); }
    this.hitT = (this.hitT || 0) - dt;
    if (this.raid && this.dmg >= 1 && this.hitT <= 0) { const d = Math.min(K.hitCap, Math.floor(this.dmg)); this.dmg -= d; this.hitT = 0.5; if (this.ops.filter(o => o[1] === OP.hit).length < 3) this.op(OP.hit, d); }
  }
  detach() { const g = this.g; if (this.raid) this.raid.over = true; if (g.a.mode === 'raid') g.leave(); g.ext.howl = false; g.ext.pack = 0; g.dirty = true; }
}

// Offline room: the same reducer, driven locally, with computer packmates.
export class LocalPack {
  constructor(g, seed = 1, n = 3) {
    this.clock = 1e6; this.r = rng(seed * 977 + 13);
    this.ref = P.initial(seed);
    this.crew = new Crew(g, { now: () => this.clock }); this.crew.me = 1;
    const names = C.PACK_NAMES.slice().sort(() => this.r() - 0.5);
    this.bots = Array.from({ length: n }, (_, i) => ({ id: i + 2, name: names[i], breed: (g.s.breed + 1 + i * 2 + Math.floor(this.r() * 2)) % 8, seq: 0, t: 2 + this.r() * 6, off: Math.floor(this.r() * 7) - 3, skill: 0.6 + this.r() * 0.5, joinAt: 0 }));
    P.presence(this.ref, [1, ...this.bots.map(b => b.id)].map(seatId => ({ seatId, online: true })), this.clock);
    this.sync(); this.t = 0;
  }
  botState(b, o = []) {
    const best = Math.max(1, Math.min(200, this.crew.g.s.best + b.off)); let z = 0; C.ZONES.forEach((Z, i) => { if (best >= Z.boss) z = i; });
    const inRaid = this.ref.raid && this.clock > b.joinAt;
    const set = Math.max(0, z - (b.id % 3));
    return { l: b.breed | ((best > 3 ? set + 1 : 0) << 3), z, r: best, m: inRaid ? 4 : 0, o };
  }
  botOp(b, op, arg = 0) { P.reduce(this.ref, this.botState(b, [[++b.seq, op, arg]]), null, { seatId: b.id, now: this.clock }); }
  sync() {
    P.reduce(this.ref, this.crew.encode(), null, { seatId: 1, now: this.clock });
    this.muster();
    for (const b of this.bots) { const st = this.botState(b); if (!this.ref.rows.some(r => r.id === b.id)) P.reduce(this.ref, st, null, { seatId: b.id, now: this.clock }); this.crew.peer(b.id, b.name, st).bot = true; }
    this.crew.apply(this.ref);
  }
  step(dt) {
    this.clock += dt * 1000; this.crew.step(dt);
    P.tick(this.ref, this.clock);
    this.muster();
    this.t -= dt;
    for (const b of this.bots) {
      b.t -= dt;
      if (this.ref.raid && this.clock > b.joinAt) {
        b.h = (b.h || 0) - dt;
        // Packmates hold back until you arrive, so the raid is yours to join.
        if (b.h <= 0) { b.h = 1; const helping = this.crew.inRaid; if (helping || this.ref.raid.hp > this.ref.raid.max * 0.6) this.botOp(b, OP.hit, Math.round((helping ? 9 : 3) * b.skill)); }
      }
      if (b.t <= 0) {
        b.t = 8 + this.r() * 16; const x = this.r();
        if (x < 0.4) this.botOp(b, OP.howl);
        else if (x < 0.55) this.botOp(b, OP.gift, this.r() < 0.6 ? 1 : this.bots[Math.floor(this.r() * this.bots.length)].id);
        else if (x < 0.8) this.botOp(b, OP.emote, Math.floor(this.r() * K.emotes));
        else this.botOp(b, OP.news, this.r() < 0.6 ? 1000 + Math.max(5, Math.round((this.crew.g.s.best + b.off) / 5) * 5) : 2000 + 1 + this.crew.g.s.n.rebirths);
      }
    }
    if (this.crew.urgent || this.t <= 0) { this.crew.urgent = false; this.t = 0.25; this.sync(); }
  }
  muster() {
    const n = this.ref.raid?.n; if (!n || n === this.seenRaid) return;
    this.seenRaid = n; for (const b of this.bots) b.joinAt = this.clock + (this.eager ? 0 : 1000 + this.r() * 4000);
  }
}
