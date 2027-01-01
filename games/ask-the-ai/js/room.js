// The live press conference referee. The same code runs on the realtime hub
// and, with stand-in reporters, in an offline browser.
//
// Each reporter fights their own stream of dodges locally and reports the
// outcome. The referee owns composure, the clock, scores, follow-ups, the
// shared scrum, red tape and the shared Grill.
import { rng, hash } from './rules.js';

export const LIVE = {
  mode: 'press-v1', seats: 4, fill: 3, maxCmds: 6, snapMs: 150,
  countSec: 3, roundSec: 100, podiumSec: 12,
  hpBase: 130, hpPerHuman: 250, hpPerBot: 90,
  maxHit: 40, hitGapSec: 0.3, burst: 4, dpsCap: 9, dpsBank: 45,
  followSec: 3.5, followMul: 1.5, followPts: 150,
  scrumFirstSec: 16, scrumEverySec: 24, scrumSec: 9, scrumTellSec: 1.2, scrumBase: 3, scrumPer: 3,
  scrumDmg: 0.08, scrumHeal: 0.06, scrumAirSec: 6, scrumPts: 80, scrumWinPts: 250, scrumGapSec: 0.28,
  tapeFirstSec: 27, tapeEverySec: 19, tapeSec: 4.5, tapeSelfSec: 2.2, rescuePts: 200,
  heatPer: 120, heatBase: 50, heatPerDmg: 1, frenzySec: 8,
  faultHeal: 1.5, healCap: 4,
  ptsPerDmg: 12, winPts: 500, pinPts: 300, maxScore: 200000,
  botGapSec: 3.4, botSkill: 0.8,
};
export const OP = { HIT: 1, FAULT: 2, HEAL: 3, SCRUM: 4, RESCUE: 5, NEXT: 6 };
// HIT arg = kind (0..3) + 4 * quality (0..2) + 12 * round(damage*2)
export const packHit = (k, q, d) => (k & 3) + 4 * Math.max(0, Math.min(2, q)) + 12 * Math.max(0, Math.min(LIVE.maxHit * 2, Math.round(d * 2)));
const ARG = [0, 12 * LIVE.maxHit * 2 + 11, 1, 20, 3, 1e9, 0];
export const EV = { HIT: 1, FOLLOW: 2, FAULT: 3, SCRUM: 4, SEG: 5, SCRUMWIN: 6, SCRUMFAIL: 7, TAPE: 8, FREE: 9, FRENZY: 10, END: 11, WHIFF: 12 };

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
export function validPacket(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== 4) return false;
  for (const k of ['k', 'l', 'n', 'q']) if (!Object.hasOwn(s, k)) return false;
  return int(s.k, 0, 1e6) && int(s.l, 0, 7) && int(s.n, prev ? prev.n : 0, 1e8) &&
    Array.isArray(s.q) && s.q.length <= LIVE.maxCmds && s.q.length <= s.n &&
    s.q.every(c => Array.isArray(c) && c.length === 2 && int(c[0], 1, 6) && int(c[1], c[0] === OP.RESCUE ? -LIVE.seats : 0, ARG[c[0]]));
}

export class Room {
  constructor(seed, o = {}) {
    this.seed = seed >>> 0;
    this.r = rng(this.seed);
    this.n = -1;
    this.first = o.first ?? (this.seed % 5);
    this.len = o.length ?? LIVE.roundSec;
    this.scale = o.scale ?? 1;
    this.fill = o.fill ?? LIVE.fill;
    this.seats = new Map();
    this.evs = []; this.evN = 0;
    this.clock = 0;
    this.start();
  }
  get humans() { let n = 0; for (const s of this.seats.values()) if (!s.bot && !s.away) n++; return n; }
  get active() { return [...this.seats.values()].filter(s => !s.away); }

  seat(id, bot = false) {
    const used = new Set([...this.seats.values()].map(s => s.slot));
    let slot = 0; while (used.has(slot)) slot++;
    const s = { id, bot, slot: slot % 4, away: false, look: bot ? (1 + (-id)) % 6 : 0, ack: 0, late: false };
    this.resetSeat(s);
    this.seats.set(id, s);
    return s;
  }
  resetSeat(s) {
    Object.assign(s, { pts: 0, dmg: 0, hits: 0, helps: 0, streak: 0, tape: 0, tapeAt: 0, bank: LIVE.dpsBank, tokens: LIVE.burst,
      segAt: -9, ai: 1.5 + this.r() * 2, late: this.phase === 'live' && this.t > 10 || this.phase === 'done' });
  }
  join(id) {
    if (this.seats.has(id)) return this.seats.get(id);
    // Make room by sending a stand-in home.
    const bots = [...this.seats.values()].filter(s => s.bot);
    if (this.seats.size >= LIVE.seats && bots.length) this.remove(bots.at(-1).id);
    const s = this.seat(id);
    this.balance();
    this.resize();
    return s;
  }
  leave(id) { this.remove(id); this.balance(); this.resize(); }
  remove(id) {
    this.seats.delete(id);
    if (this.open?.by === id) this.open = null;
  }
  away(id, on) { const s = this.seats.get(id); if (s) { s.away = on; if (on) s.tape = 0; } }
  balance() {
    const people = [...this.seats.values()].filter(s => !s.bot).length;
    const want = people ? Math.max(0, Math.min(this.fill, LIVE.seats) - people) : 0;
    let bots = [...this.seats.values()].filter(s => s.bot);
    while (bots.length > want) this.remove(bots.pop().id);
    for (let i = 1; bots.length < want; i++) if (!this.seats.has(-i)) bots.push(this.seat(-i, true));
  }
  sizeFor() {
    let hp = LIVE.hpBase;
    for (const s of this.seats.values()) hp += s.bot ? LIVE.hpPerBot : LIVE.hpPerHuman;
    return Math.round(hp * this.scale);
  }
  heatFor() { let h = LIVE.heatBase; for (const s of this.seats.values()) h += s.bot ? LIVE.heatPer * 0.35 : LIVE.heatPer; return h; }
  resize() {
    if (this.phase === 'done') return;
    const max = this.sizeFor();
    if (max !== this.max) { this.hp = Math.max(1, this.hp * max / this.max); this.max = max; }
  }

  start() {
    this.n++;
    this.set = (this.first + this.n) % 5;
    this.rs = hash(this.seed, this.n + 1);
    this.phase = 'count'; this.t = -LIVE.countSec; this.left = this.len; this.wait = 0;
    this.max = this.sizeFor(); this.hp = this.max;
    this.heat = 0; this.frenzy = 0; this.open = null; this.scrum = null;
    this.scrumAt = LIVE.scrumFirstSec; this.tapeAt = LIVE.tapeFirstSec;
    this.won = false; this.pinner = 0; this.scrums = 0;
    for (const s of this.seats.values()) this.resetSeat(s);
  }
  ev(type, a = 0, b = 0, c = 0) {
    this.evs.push([++this.evN, type, a, b, c]);
    if (this.evs.length > 14) this.evs.shift();
  }

  // ------------------------------------------------------------ commands
  input(id, p) {
    const s = this.seats.get(id);
    if (!s) return;
    s.look = p.l;
    const fresh = Math.min(p.q.length, p.n - s.ack);
    s.ack = Math.max(s.ack, p.n);
    if (p.k !== this.n) return;
    for (let i = p.q.length - fresh; i < p.q.length; i++) this.cmd(s, p.q[i][0], p.q[i][1]);
  }
  cmd(s, op, arg) {
    if (op === OP.NEXT) { if (this.phase === 'done' && this.humans <= 1) this.wait = Math.min(this.wait, 0.01); return; }
    if (this.phase !== 'live') return;
    switch (op) {
      case OP.HIT: {
        if (s.tape > 0 || this.scrum || s.tokens < 1) return;
        s.tokens -= 1;
        const k = arg % 4, q = Math.floor(arg / 4) % 3;
        let d = Math.min(LIVE.maxHit, Math.floor(arg / 12) / 2, s.bank);
        s.bank -= d;
        this.hit(s, k, q, d);
        return;
      }
      case OP.FAULT:
        if (s.tokens < 1) return;
        s.tokens -= 1;
        if (!arg) s.streak = 0;
        this.hp = Math.min(this.max, this.hp + LIVE.faultHeal);
        this.ev(EV.FAULT, s.id);
        return;
      case OP.HEAL:
        if (s.tokens < 1) return;
        s.tokens -= 1; s.streak = 0;
        this.hp = Math.min(this.max, this.hp + Math.min(LIVE.healCap, arg));
        return;
      case OP.SCRUM: this.seg(s, arg); return;
      case OP.RESCUE: this.rescue(s, arg); return;
    }
  }

  award(s, pts) { s.pts = Math.min(LIVE.maxScore, s.pts + Math.round(pts)); }
  hurt(s, d) {
    d = Math.max(0, Math.min(this.hp, d));
    this.hp -= d; s.dmg += d;
    if (this.hp <= 0.01 && this.phase === 'live') { this.hp = 0; this.end(true, s.id); }
  }
  hit(s, k, q, d) {
    s.hits++; s.streak++;
    let follow = 0;
    if (this.open && this.open.by !== s.id && this.seats.has(this.open.by)) {
      follow = this.open.by;
      const o = this.seats.get(follow);
      d *= LIVE.followMul;
      this.award(s, LIVE.followPts); this.award(o, LIVE.followPts / 2);
      s.helps++; o.helps++;
      this.open = null;
      this.ev(EV.FOLLOW, s.id, follow, k);
    } else if (q === 2 && !this.open) {
      this.open = { by: s.id, t: LIVE.followSec };
    }
    const mul = (1 + Math.min(s.streak, 20) * 0.05) * (this.frenzy > 0 ? 1.5 : 1);
    this.award(s, d * LIVE.ptsPerDmg * mul + (q === 2 ? 40 : 0));
    this.ev(EV.HIT, s.id, k, q);
    if (this.frenzy <= 0) this.heat += d * LIVE.heatPerDmg;
    this.hurt(s, d);
  }

  // ------------------------------------------------------------ scrum
  startScrum() {
    const act = this.active;
    const people = act.filter(s => !s.bot).length, bots = act.length - people;
    const n = Math.min(16, Math.round(LIVE.scrumBase + LIVE.scrumPer * people + bots));
    const segs = [];
    for (let i = 0; i < n; i++) segs.push(Math.floor(this.r() * 4));
    this.scrum = { segs, by: segs.map(() => 0), t: -LIVE.scrumTellSec, len: LIVE.scrumSec, v: this.scrums++ };
    this.open = null;
    for (const s of this.seats.values()) s.tape = 0;
    this.ev(EV.SCRUM, n, this.scrum.v);
  }
  seg(s, k) {
    const c = this.scrum;
    if (!c || c.t < -0.2 || this.clock - s.segAt < LIVE.scrumGapSec) return;
    s.segAt = this.clock;
    const i = c.segs.findIndex((x, j) => x === k && !c.by[j]);
    if (i < 0) { this.ev(EV.WHIFF, s.id, k); return; }
    c.by[i] = s.id;
    this.award(s, LIVE.scrumPts);
    this.ev(EV.SEG, s.id, k, i);
    if (c.by.every(Boolean)) {
      this.scrum = null;
      const helpers = [...new Set(c.by)].map(id => this.seats.get(id)).filter(Boolean);
      for (const h of helpers) { this.award(h, LIVE.scrumWinPts); h.helps++; }
      this.left = Math.min(this.len, this.left + LIVE.scrumAirSec);
      this.heat += this.heatFor() * 0.25;
      this.ev(EV.SCRUMWIN, s.id, helpers.length);
      this.scrumAt = this.t + LIVE.scrumEverySec;
      this.tapeAt = Math.max(this.tapeAt, this.t + 5);
      const d = this.max * LIVE.scrumDmg;
      for (const h of helpers) h.dmg += Math.min(this.hp, d) / helpers.length;
      this.hp = Math.max(0, this.hp - d);
      if (this.hp <= 0.01) { this.hp = 0; this.end(true, s.id); }
    }
  }

  // ------------------------------------------------------------ red tape
  throwTape() {
    const act = this.active.filter(s => s.tape <= 0);
    if (this.active.length < 2 || !act.length) return;
    // Prefer a person, so there is someone to rescue and be rescued.
    const people = act.filter(s => !s.bot);
    const pool = people.length && (this.r() < 0.6 || people.length === act.length) ? people : act;
    const s = pool[Math.floor(this.r() * pool.length)];
    s.tape = LIVE.tapeSec; s.tapeAt = this.clock;
    this.ev(EV.TAPE, s.id);
  }
  rescue(s, id) {
    const o = this.seats.get(id);
    if (!o || o.tape <= 0) return;
    if (o === s) {
      if (this.clock - s.tapeAt < LIVE.tapeSelfSec - 0.3) return;
      s.tape = 0; this.ev(EV.FREE, s.id, s.id);
      return;
    }
    if (s.tape > 0) return;
    o.tape = 0;
    this.award(s, LIVE.rescuePts); s.helps++;
    this.heat += 10;
    this.ev(EV.FREE, s.id, o.id);
  }

  end(won, by = 0) {
    this.phase = 'done'; this.won = won; this.pinner = by; this.wait = LIVE.podiumSec;
    this.scrum = null; this.open = null; this.frenzy = 0;
    for (const s of this.seats.values()) {
      s.tape = 0;
      if (won && s.hits > 0) this.award(s, LIVE.winPts + (s.id === by ? LIVE.pinPts : 0));
    }
    this.ev(EV.END, won ? 1 : 0, by);
  }

  // ------------------------------------------------------------ stand-ins
  drive(s, dt) {
    s.ai -= dt;
    if (s.ai > 0) return;
    if (s.tape > 0) { s.ai = 0.5; if (this.clock - s.tapeAt > LIVE.tapeSelfSec + 1) this.rescue(s, s.id); return; }
    if (this.scrum) {
      s.ai = 1.3 + this.r() * 1.0;
      const i = this.scrum.segs.findIndex((x, j) => !this.scrum.by[j]);
      if (i >= 0 && this.scrum.t > 0.8) this.seg(s, this.scrum.segs[i]);
      return;
    }
    const stuck = this.active.find(o => o.tape > 0 && o !== s);
    if (stuck && this.clock - stuck.tapeAt > 1.6) { this.rescue(s, stuck.id); s.ai = 1.5; return; }
    s.ai = (this.frenzy > 0 ? 1.3 : LIVE.botGapSec) * (0.75 + this.r() * 0.5);
    if (this.r() < LIVE.botSkill || this.frenzy > 0) {
      const q = this.r() < 0.35 ? 2 : 1;
      this.hit(s, Math.floor(this.r() * 4), q, this.frenzy > 0 ? 4 : q === 2 ? 7 : 5);
    } else { s.streak = 0; this.ev(EV.FAULT, s.id); }
  }

  step(dt) {
    this.clock += dt;
    if (this.phase === 'done') { this.wait -= dt; if (this.wait <= 0) this.start(); return; }
    this.t += dt;
    if (this.phase === 'count') { if (this.t >= 0) { this.phase = 'live'; this.t = 0; } return; }
    this.left -= dt;
    if (this.left <= 0) { this.left = 0; this.end(false); return; }
    if (this.open && (this.open.t -= dt) <= 0) this.open = null;
    for (const s of this.seats.values()) {
      s.tokens = Math.min(LIVE.burst, s.tokens + dt / LIVE.hitGapSec);
      s.bank = Math.min(LIVE.dpsBank, s.bank + dt * LIVE.dpsCap * (this.frenzy > 0 ? 1.6 : 1));
      if (s.tape > 0) { s.tape -= dt; if (s.tape <= 0) { s.tape = 0; this.ev(EV.FREE, 0, s.id); } }
    }
    if (this.frenzy > 0) {
      this.frenzy -= dt;
      if (this.frenzy <= 0) { this.frenzy = 0; this.heat = 0; this.scrumAt = Math.max(this.scrumAt, this.t + 4); this.tapeAt = Math.max(this.tapeAt, this.t + 4); }
    } else if (this.scrum) {
      this.scrum.t += dt;
      if (this.scrum.t >= this.scrum.len) {
        this.scrum = null;
        this.hp = Math.min(this.max, this.hp + this.max * LIVE.scrumHeal);
        this.scrumAt = this.t + LIVE.scrumEverySec;
        this.tapeAt = Math.max(this.tapeAt, this.t + 5);
        this.ev(EV.SCRUMFAIL);
      }
    } else if (this.heat >= this.heatFor()) {
      this.frenzy = LIVE.frenzySec; this.heat = this.heatFor(); this.open = null;
      for (const s of this.seats.values()) s.tape = 0;
      this.ev(EV.FRENZY);
    } else if (this.t >= this.scrumAt && this.left > 12) this.startScrum();
    else if (this.t >= this.tapeAt) { this.tapeAt = this.t + LIVE.tapeEverySec; this.throwTape(); }
    for (const s of this.seats.values()) if (s.bot && this.phase === 'live') this.drive(s, dt);
  }

  snapshot() {
    const c = this.scrum, r1 = v => Math.round(v * 10);
    return {
      n: this.n, set: this.set, sd: this.rs, ph: this.phase === 'count' ? 0 : this.phase === 'live' ? 1 : 2,
      t: Math.round(this.t * 1000), left: r1(this.left), len: this.len, w: r1(this.wait),
      hp: r1(this.hp), max: this.max, heat: Math.round(100 * Math.min(1, this.heat / this.heatFor())), fz: r1(this.frenzy),
      op: this.open ? [this.open.by, r1(this.open.t)] : 0,
      sc: c ? { s: c.segs.join(''), by: c.by, t: r1(c.t), len: c.len, v: c.v } : 0,
      won: this.won ? 1 : 0, pin: this.pinner,
      pl: [...this.seats.values()].map(s => [s.id, s.slot, s.pts, Math.round(s.dmg), s.hits, s.helps, s.streak, r1(s.tape), s.look, s.ack, (s.away ? 1 : 0) | (s.late ? 2 : 0)]),
      ev: this.evs,
    };
  }
}

// ------------------------------------------------------------ hub adapter
// The referee hides in a side table; only its snapshot is serialised.
const hidden = new WeakMap();
function advance(h, now) {
  const dt = (now - h.last) / 1000;
  if (dt <= 0) return;
  h.last = now;
  if (!h.room.humans) return; // nobody watching
  h.room.step(Math.min(dt, 0.25));
}
function publish(w, h, now) { Object.assign(w, h.room.snapshot()); w.ev = [...w.ev]; w.at = now; h.sent = now; }
export const hub = {
  initial(seed) { const w = { n: 0 }; hidden.set(w, { room: new Room(seed), last: 0, sent: 0 }); return w; },
  presence(w, seats, now) {
    const h = hidden.get(w); if (!h) return;
    for (const s of [...h.room.seats.values()]) if (!s.bot && !seats.some(x => x.seatId === s.id)) h.room.leave(s.id);
    for (const x of seats) { h.room.join(x.seatId); h.room.away(x.seatId, !x.online); }
    if (!h.last) h.last = now;
    publish(w, h, now);
  },
  tick(w, now) {
    const h = hidden.get(w); if (!h) return false;
    advance(h, now);
    if (now - h.sent < LIVE.snapMs - 5) return false;
    publish(w, h, now);
    return true;
  },
  reduce(w, s, prev, { seatId, now }) {
    const h = hidden.get(w); if (!h) return w;
    advance(h, now);
    h.room.input(seatId, s);
    const sent = h.sent; publish(w, h, now); h.sent = sent;
    return w;
  },
};
