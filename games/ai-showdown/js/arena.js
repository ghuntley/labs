// The live co-op arena: back-to-back rounds for up to four players on Team
// Elon. The realtime hub runs `Arena` with authority; browsers run the same
// class offline and follow hub snapshots through `Mirror` when connected.
import { T, clamp } from './tuning.js';
import { VENUES, GPU, TOKEN, GOLD, RACK, ITEMS, REVIEW, ESSAY, hash } from './rules.js';
import { Match, OP, FLAG, MOOD } from './sim.js';

export const LIVE = { mode: 'crew-v1', seats: 4, fill: 2, countdown: 3.2, results: 8, maxCmds: 8, snapMs: 100, maxEvents: 24, length: 70, autoViral: 6 };

const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const R = Math.round, cs = s => Math.round(s * 100); // centiseconds

// Events worth relaying to every client: type -> fields.
const RELAY = {
  grab: ['id', 'k', 'x', 'y', 'beam'], rgrab: ['id', 'k', 'x', 'y'], bank: ['id', 'x', 'y', 'v', 'mul', 'tier', 'load', 'sync', 'beamed'],
  rbank: ['id', 'x', 'y', 'v', 'load', 'boss'], caught: ['id', 'x', 'y', 'k', 'lost'], dodge: ['id', 'x', 'y', 'k'],
  rescue: ['id', 'to', 'x', 'y'], snag: ['id', 'rid', 'x', 'y', 'tx', 'ty', 'n'], distract: ['id', 'rid', 'x', 'y', 'broke', 'boss'],
  dispel: ['id', 'x', 'y', 'k', 'r'], insight: ['x', 'y', 'n'], viral: ['id', 'x', 'y'], hypeFull: [], phase2: ['x', 'y'],
  goldSoon: ['x', 'y', 'id'], shower: ['x', 'y'], post: ['id', 'x', 'y', 'a'], helper: ['id', 'x', 'y'],
};
const RELAY_IDS = Object.keys(RELAY);
// Predicted locally, so the echo from the hub is dropped.
const OWN = new Set(['grab', 'bank', 'caught', 'dodge', 'rescue', 'snag', 'distract', 'dispel', 'post', 'viral']);

export function stackFor(load, haul) {
  // Rebuild a plausible stack from totals.
  const out = [];
  let l = load, extra = haul - load * 10;
  const bonus = ITEMS[GOLD].value - ITEMS[GOLD].load * 10;
  while (l >= 3 && extra >= bonus) { out.push(GOLD); l -= 3; extra -= bonus; }
  if (l >= 6 && load % 2) { out.push(RACK); l -= 3; }
  while (l-- > 0 && out.length < 30) out.push(GPU);
  return out;
}
function setCarry(b, load, haul) {
  if (b.load === load && b.haul === haul) return;
  b.load = load; b.haul = haul; b.stack = stackFor(load, haul);
}

export class Arena {
  constructor(seed, o = {}) {
    this.seed = seed >>> 0;
    this.n = o.n ?? -1;
    this.local = !!o.local;
    this.length = o.length ?? LIVE.length;
    this.seats = new Map(); // id -> { slot, ack, look, away }
    this.wins = 0;
    this.evSeq = 0;
    this.log = [];
    this.wait = 0;
    this.open(o.countdown);
  }
  open(countdown = LIVE.countdown) {
    this.n = (this.n + 1) % 100000;
    const v = this.n % VENUES.length;
    this.m = new Match({ seed: hash(this.seed, this.n), venue: v, coop: true, countdown, length: this.length, target: Math.round(VENUES[v].target * 0.95 / 10) * 10 });
    this.m.coopEdge = COOP_EDGE[v];
    this.wait = 0;
    this.log = [];
    for (const [id, s] of this.seats) this.seat(id, s);
    this.fill();
  }
  seat(id, s) {
    // Dropped players keep their seat but sit out until they return.
    if (s.away) return null;
    return this.m.addPlayer(id, { slot: s.slot, remote: !this.local, look: s.look });
  }
  join(id, look = 0) {
    if (this.seats.has(id)) return this.m.player(id);
    // Humans take the lowest slot; a bot sitting there moves over.
    const used = new Set([...this.seats.values()].map(s => s.slot));
    let slot = 0; while (used.has(slot)) slot++;
    if (slot >= LIVE.seats) return null;
    for (const b of this.m.players.filter(p => p.bot)) this.m.removePlayer(b.id);
    const alone = this.present === 0;
    const s = { slot, ack: 0, look, away: false };
    this.seats.set(id, s);
    // Arriving to an empty or abandoned arena starts a round from the top.
    if (alone && (this.m.t > 0 || this.m.over)) { if (!this.m.over) this.n--; this.open(); }
    else { this.seat(id, s); this.fill(); }
    return this.m.player(id);
  }
  get present() { let n = 0; for (const s of this.seats.values()) if (!s.away) n++; return n; }
  leave(id) {
    if (!this.seats.delete(id)) return;
    this.m.removePlayer(id);
    this.fill();
  }
  away(id, on) {
    const s = this.seats.get(id);
    if (!s || s.away === on) return;
    s.away = on;
    if (on) this.m.removePlayer(id);
    else {
      for (const b of this.m.players.filter(p => p.bot)) this.m.removePlayer(b.id);
      this.seat(id, s);
    }
    this.fill();
  }
  fill() {
    const humans = this.present, want = humans ? Math.max(0, LIVE.fill - humans) : 0;
    const bots = this.m.players.filter(p => p.bot);
    while (bots.length > want) this.m.removePlayer(bots.pop().id);
    for (let i = bots.length; i < want; i++) {
      const b = this.m.addPlayer(-(i + 1), { bot: true });
      const taken = this.m.players[0]?.look ?? 0;
      b.look = (taken + 1 + (b.slot % 3)) % 5;
      b.ai.skill = 0.5; b.ai.pace = 0.85;
    }
  }

  input(id, s) {
    const seat = this.seats.get(id), p = this.m.player(id);
    if (!seat || !p) return;
    seat.look = p.look = s.l;
    const first = s.n - s.q.length;
    if (s.k === this.n) {
      const now = this.m.t, dt = Math.max(0.05, now - (p.seenAt ?? now - 0.1));
      if (p.seenAt !== undefined) { p.vx = clamp((s.x - p.x) / dt, -1200, 1200); p.vy = clamp((s.y - p.y) / dt, -1200, 1200); }
      p.x = s.x; p.y = s.y; p.seenAt = now; p.flags = s.f;
      p.dashT = s.f & FLAG.DASH ? 0.12 : 0;
    }
    for (let i = 0; i < s.q.length; i++) {
      const serial = first + i + 1;
      if (serial <= seat.ack) continue;
      seat.ack = serial;
      if (s.k !== this.n) continue;
      const [op, a] = s.q[i];
      if (op === OP.NEXT) { if (this.m.over && this.present === 1 && this.wait > 0) this.wait = 0.001; continue; }
      if (op === OP.FIRE) {
        const before = p.lastPost;
        this.m.command(p, op, a);
        if (p.lastPost !== before) this.m.emit('post', { id: p.id, x: p.x, y: p.y, a: a / 1000 });
      } else this.m.command(p, op, a);
    }
    if (s.n > seat.ack && !s.q.length) seat.ack = s.n;
    this.collect();
  }
  collect() {
    if (this.local) return;
    for (const e of this.m.events) {
      const f = RELAY[e.type];
      if (!f) continue;
      if (e.type === 'rgrab' && e.k !== GOLD) continue;
      if (e.type === 'grab' && e.k === TOKEN) continue;
      this.log.push([++this.evSeq, RELAY_IDS.indexOf(e.type), ...f.map(k => {
        const v = e[k];
        return typeof v === 'boolean' ? +v : k === 'mul' || k === 'a' ? R((v ?? 0) * 100) : R(v ?? 0);
      })]);
    }
    this.m.events.length = 0;
    if (this.log.length > LIVE.maxEvents) this.log.splice(0, this.log.length - LIVE.maxEvents);
  }
  step(dt) {
    const m = this.m;
    for (const p of m.players) if (p.remote) {
      if (p.dashT > 0) p.dashT = Math.max(0, p.dashT - dt);
      if (m.t - (p.seenAt ?? 0) > 0.3) p.vx = p.vy = 0;
    }
    // Nobody should sit on a full team meter forever.
    if (m.hype >= T.hypeMax && !m.over && m.viralT <= 0) {
      if ((m.fullFor = (m.fullFor ?? 0) + dt) > LIVE.autoViral) { m.fullFor = 0; m.startViral(m.players[0]); }
    } else m.fullFor = 0;
    if (this.local) m.step(dt);
    else for (let left = Math.min(dt, 0.25); left > 1e-6; left -= 1 / 30) m.step(Math.min(left, 1 / 30));
    this.collect();
    if (m.over) {
      if (!this.wait) { this.wait = LIVE.results; if (m.winner === 0) this.wins = Math.min(9999, this.wins + 1); }
      this.wait -= dt;
      if (this.wait <= 0) this.open();
    }
  }

  snapshot() {
    const m = this.m;
    return {
      n: this.n, sd: m.seed, v: m.vi, t: R(m.t * 1000), ln: m.length, tg: m.target, s: m.score.map(R),
      hy: R(m.hype), vt: cs(m.viralT), w: m.over ? m.winner : -1, nx: cs(Math.max(0, this.wait)), p2: m.phase2 ? 1 : 0, wn: this.wins,
      lb: [m.lastBank.id ?? 0, cs(Math.max(-99, m.lastBank.t))],
      it: m.items.map(it => [it.id, it.k + (it.spill ? 8 : 0), R(it.x), R(it.y), cs(it.land), cs(it.lock - it.land), R(it.exp)]),
      rv: m.rivals.map(r => [R(r.x), R(r.y), r.load, r.haul, r.mood, cs(Math.min(99, r.moodT)), cs(Math.max(0, r.immuneT)), cs(Math.max(0, r.snagT)), cs(Math.max(0, r.buffT))]),
      hz: m.hazards.map(h => [h.id, h.k, R(h.x), R(h.y), R(h.a * 1000), R(h.len), R(h.t0 * 1000), R(h.warn * 1000), R(h.dur * 1000), R(h.r), R((h.track ?? 0) * 1000), h.who ?? -1]),
      pl: m.players.map(p => [p.id, p.slot, R(p.x), R(p.y), p.load, p.haul, p.banked, p.pts, cs(Math.max(0, p.stuckT)), p.look,
        (p.dashT > 0 ? 1 : 0) | ((p.stuckK ?? 0) << 2), this.seats.get(p.id)?.ack ?? 0, p.saved ?? 0, p.stats.syncs + p.stats.rescues]),
      ev: this.log,
    };
  }
}
export const COOP_EDGE = [1.4, 1.4, 1.3, 1.3, 1.1];

// ------------------------------------------------------------ wire format
// k round, x y position, f flags, l outfit, n serial of the last command, q commands [op, arg].
const ARG = { [OP.GRAB]: 1e7, [OP.BANK]: 0, [OP.CAUGHT]: 5, [OP.POST]: 8, [OP.DISPEL]: 1e7, [OP.SNAG]: 8, [OP.DODGE]: 5, [OP.VIRAL]: 0, [OP.RESCUE]: 3, [OP.FIRE]: 6284, [OP.NEXT]: 0 };
export function validPacket(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== 7) return false;
  for (const k of ['k', 'x', 'y', 'f', 'l', 'n', 'q']) if (!Object.hasOwn(s, k)) return false;
  return int(s.k, 0, 100000) && int(s.x, 0, T.arenaW) && int(s.y, 0, T.arenaH) && int(s.f, 0, 7) && int(s.l, 0, 7) &&
    int(s.n, prev ? prev.n : 0, 1e8) && Array.isArray(s.q) && s.q.length <= LIVE.maxCmds && s.q.length <= s.n &&
    s.q.every(c => Array.isArray(c) && c.length === 2 && int(c[0], 1, 11) && int(c[1], 0, ARG[c[0]]));
}

// ------------------------------------------------------------ hub adapter
// The simulation hides in a side table; only the snapshot is serialised.
const hidden = new WeakMap();
export const hub = {
  initial(seed) {
    const w = { n: 0 };
    hidden.set(w, { a: new Arena(seed), last: 0, sent: 0 });
    return w;
  },
  presence(w, seats, now) {
    const h = hidden.get(w);
    if (!h) return;
    for (const id of [...h.a.seats.keys()]) if (!seats.some(s => s.seatId === id)) h.a.leave(id);
    for (const s of seats) if (h.a.seats.has(s.seatId)) h.a.away(s.seatId, !s.online);
    for (const s of seats) if (!h.a.seats.has(s.seatId)) { h.a.join(s.seatId); h.a.away(s.seatId, !s.online); }
    if (!h.last) h.last = now;
    publish(w, h, now);
  },
  tick(w, now) {
    const h = hidden.get(w);
    if (!h) return false;
    advance(h, now);
    if (now - h.sent < LIVE.snapMs - 5) return false;
    publish(w, h, now);
    return true;
  },
  reduce(w, s, prev, { seatId, now }) {
    const h = hidden.get(w);
    if (!h) return w;
    advance(h, now);
    h.a.input(seatId, s);
    return w;
  },
};
function advance(h, now) {
  const dt = (now - h.last) / 1000;
  if (dt <= 0) return;
  h.last = now;
  // Nobody watching: let the clock idle instead of burning through rounds.
  if ([...h.a.seats.values()].every(s => s.away)) return;
  h.a.step(Math.min(dt, 0.25));
}
function publish(w, h, now) { Object.assign(w, h.a.snapshot()); w.at = now; h.sent = now; }

// ------------------------------------------------------------ client mirror
export class Mirror {
  constructor(me, nameOf = () => '') {
    this.meId = me; this.nameOf = nameOf;
    this.m = null; this.n = -1; this.serial = 0; this.queue = []; this.evSeq = 0; this.taken = new Map();
    this.wait = 0; this.wins = 0;
  }
  get me() { return this.m?.player(this.meId); }

  // Returns true when a new round began.
  apply(w, lag = 0) {
    if (!w || !w.pl) return false;
    let fresh = false;
    const t = w.t / 1000;
    if (w.n !== this.n || !this.m || w.sd !== this.m.seed) {
      fresh = true;
      this.n = w.n;
      this.m = new Match({ seed: w.sd, venue: w.v, coop: true, mirror: true, countdown: 0, length: w.ln });
      this.m.t = t + lag;
      this.m.surged = this.m.t >= this.m.surgeAt;
      this.queue = []; this.taken.clear(); this.gone = new Set(); this.ownViral = false;
      this.evSeq = w.ev.length ? w.ev[w.ev.length - 1][0] : this.evSeq;
      if (w.w >= 0) { this.m.over = true; this.m.winner = w.w; this.m.endT = 3; }
    }
    const m = this.m;
    this.offset = t + lag - m.t;
    if (Math.abs(this.offset) > 1) { m.t = t + lag; this.offset = 0; }
    m.target = w.tg; m.score = [...w.s]; m.phase2 = !!w.p2;
    m.lastBank = { id: w.lb[1] < -9000 ? null : w.lb[0], t: w.lb[1] / 100 };
    this.wait = w.nx / 100; this.wins = w.wn;

    // players
    let settled = true;
    const mine = w.pl.find(r => r[0] === this.meId);
    if (mine) { this.queue = this.queue.filter(c => c[0] > mine[11]); settled = !this.queue.length && !m.out.length; }
    const pendingViral = this.queue.some(c => c[1] === OP.VIRAL) || m.out.some(c => c[0] === OP.VIRAL);
    if (!pendingViral) {
      m.hype = w.hy;
      const vt = Math.max(0, w.vt / 100 - lag);
      if (Math.abs(vt - m.viralT) > 0.25 || (vt > 0) !== (m.viralT > 0) && Math.abs(vt - m.viralT) > 0.1) {
        if (m.viralT > 0 && vt === 0) m.emit('viralEnd');
        m.viralT = vt;
      } else if (vt === 0 && w.vt === 0 && settled) m.viralT = Math.min(m.viralT, 0.05);
    }
    m.players = m.players.filter(p => w.pl.some(r => r[0] === p.id));
    for (const [id, slot, x, y, load, haul, banked, pts, stuck, look, fl, , saved, helps] of w.pl) {
      let p = m.player(id);
      const self = id === this.meId;
      if (!p) {
        p = m.addPlayer(id, { slot, remote: !self, look, name: this.nameOf(id, slot) });
        p.x = x; p.y = y; p.saved = saved; p.helps = helps;
        if (self) { p.mercyT = fresh && t < 0 ? 0 : 1; setCarry(p, load, haul); }
      }
      p.slot = slot; p.banked = banked; p.pts = pts; p.helps = helps;
      if (self) {
        if (settled) setCarry(p, load, haul);
        if (saved > p.saved) {
          p.saved = saved;
          if (p.stuckT > 0) { p.stuckT = 0; p.mercyT = T.mercySec; }
        }
        continue;
      }
      p.look = look; p.tx = x; p.ty = y;
      if (fl & 1 && !(p.dashT > 0) && !p.wasDash) { p.dashT = 0.15; m.emit('boost', { id, x, y, dx: p.fx, dy: p.fy }); }
      p.wasDash = !!(fl & 1);
      setCarry(p, load, haul);
      if (!(p.freed > m.t)) p.stuckT = stuck / 100;
      p.stuckK = fl >> 2;
    }

    // items
    for (const [id, serial] of this.taken) if (!this.queue.some(c => c[0] === serial)) this.taken.delete(id);
    const old = new Map(m.items.map(it => [it.id, it]));
    const next = [];
    for (const [id, kk, x, y, land, lock, exp] of w.it) {
      if (this.taken.has(id) || m.out.some(c => c[0] === OP.GRAB && c[1] === id)) continue;
      let it = old.get(id);
      if (!it) it = { id, k: kk & 7, spill: !!(kk & 8), x, y, vx: 0, vy: 0, land: land / 100, lock: (land + lock) / 100, exp };
      it.tx = x; it.ty = y;
      next.push(it);
    }
    m.items = next;

    // rivals
    while (m.rivals.length < w.rv.length) { const r = m.addRival(m.rivals.length === 0); const d = w.rv[r.id]; r.x = d[0]; r.y = d[1]; }
    m.rivals.length = w.rv.length;
    w.rv.forEach(([x, y, load, haul, mood, moodT, imm, snag, buff], i) => {
      const r = m.rivals[i];
      r.tx = x; r.ty = y; r.buffT = buff / 100;
      const busy = r.held > m.t && !settled;
      if (!busy) { setCarry(r, load, haul); r.mood = mood; r.moodT = moodT / 100; r.immuneT = imm / 100; r.snagT = snag / 100; }
    });

    // hazards
    const hz = [];
    for (const [id, k, x, y, a, len, t0, warn, dur, r, track, who] of w.hz) {
      if (this.gone.has(id)) continue;
      let h = m.hazards.find(o => o.id === id);
      if (!h) {
        h = { id, k, x, y, a: a / 1000, len, t0: t0 / 1000, warn: warn / 1000, dur: dur / 1000, r, track: track / 1000, who };
        if (m.t > h.t0 + h.warn + h.dur) continue;
        // A late warning still gets a fair fuse on this screen.
        const late = m.t - h.t0;
        if (!fresh && late > 0.05 && (k === REVIEW || k === ESSAY)) h.t0 += Math.min(late, 0.3);
        if (!fresh && m.t - h.t0 < 0.6) m.emit('warn', { k, x, y, id, h });
      } else if (!(h.track && who === this.me?.slot)) { h.x = x; h.y = y; }
      hz.push(h);
    }
    m.hazards = hz;

    for (const [seq, ti, ...args] of w.ev) {
      if (seq <= this.evSeq) continue;
      this.evSeq = seq;
      const type = RELAY_IDS[ti];
      if (!type) continue;
      const e = {};
      RELAY[type].forEach((k, i) => { e[k] = k === 'mul' || k === 'a' ? args[i] / 100 : args[i]; });
      if (e.id === this.meId && OWN.has(type) && !(type === 'bank' && e.beamed && !this.ownViral)) continue;
      if (type === 'viral') { const own = this.ownViral; this.ownViral = false; if (e.id === this.meId && own) continue; const p = this.me; if (p) { p.stuckT = 0; p.charges = p.mods.charges; } }
      if (type === 'bank') { e.stack = stackFor(e.load, e.load * 10); e.sync = !!e.sync; e.beamed = !!e.beamed; }
      if (type === 'post') m.posts.push({ id: -seq, owner: e.id, x: e.x, y: e.y, vx: Math.cos(e.a) * T.postSpeed, vy: Math.sin(e.a) * T.postSpeed, left: T.postRange, line: seq % 64, local: false });
      m.emit(type, e);
    }
    if (w.w >= 0 && !m.over) {
      const pts = this.me?.pts;
      m.finish(w.w);
      if (this.me) this.me.pts = pts;
    }
    return fresh;
  }

  step(dt) {
    const m = this.m;
    if (!m) return;
    // Ease toward the hub clock.
    const off = this.offset ?? 0, corr = Math.abs(off) > 0.02 ? clamp(off * Math.min(1, dt * 5), -dt * 0.5, dt) : 0;
    this.offset = off - corr;
    const k = 1 - Math.exp(-12 * dt);
    const follow = b => {
      if (b.tx === undefined) return;
      const ox = b.x, oy = b.y;
      if (Math.hypot(b.tx - b.x, b.ty - b.y) > 400) { b.x = b.tx; b.y = b.ty; }
      else { b.x += (b.tx - b.x) * k; b.y += (b.ty - b.y) * k; }
      const s = 1 - Math.exp(-10 * dt);
      b.vx += ((b.x - ox) / dt - b.vx) * s; b.vy += ((b.y - oy) / dt - b.vy) * s;
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 30) { b.fx = b.vx / sp; b.fy = b.vy / sp; }
    };
    if (!m.over) {
      for (const r of m.rivals) follow(r);
      for (const p of m.players) if (p.remote) { follow(p); if (p.dashT > 0) p.dashT -= dt; if (p.stuckT > 0) p.stuckT = Math.max(0.001, p.stuckT - dt); }
      for (const it of m.items) if (it.tx !== undefined && !(m.t - (it.pulled ?? -9) < 0.3)) { it.x += (it.tx - it.x) * k; it.y += (it.ty - it.y) * k; }
    } else this.wait = Math.max(0, this.wait - dt);
    const before = m.hazards;
    m.step(m.over ? dt : dt + corr);
    if (before.length && m.hazards !== before) for (const h of before) if (!m.hazards.includes(h)) this.gone.add(h.id);
    this.drain(before);
  }
  drain(before = []) {
    const m = this.m;
    if (!m.out.length) return;
    for (const [op, a] of m.out) {
      const serial = ++this.serial;
      this.queue.push([serial, op, clamp(R(a), 0, ARG[op])]);
      if (op === OP.GRAB) this.taken.set(a, serial);
      if (op === OP.DISPEL) this.gone.add(a);
      if (op === OP.VIRAL) { this.ownViral = true; for (const h of before) this.gone.add(h.id); m.hazards = []; for (const r of m.rivals) { r.mood = MOOD.DISTRACT; r.moodT = 2; r.held = m.t + 1; } }
      if ((op === OP.POST || op === OP.SNAG) && m.rivals[a]) m.rivals[a].held = m.t + 1;
      if (op === OP.RESCUE) { const q = m.players.find(q => q.slot === a); if (q) q.freed = m.t + 0.8; }
    }
    m.out.length = 0;
    if (this.queue.length > 48) this.queue.splice(0, this.queue.length - 48);
  }
  next() { this.queue.push([++this.serial, OP.NEXT, 0]); }
  packet(look = 0) {
    const p = this.me;
    if (!p) return null;
    this.drain();
    const q = this.queue.slice(0, LIVE.maxCmds);
    const batch = q;
    return { k: this.n, x: clamp(R(p.x), 0, T.arenaW), y: clamp(R(p.y), 0, T.arenaH),
      f: (p.dashT > 0 || this.m.t - (p.boostAt ?? -9) < 0.15 ? FLAG.DASH : 0) | (p.stuckT > 0 ? FLAG.STUCK : 0),
      l: clamp(look | 0, 0, 7), n: batch.length ? batch[batch.length - 1][0] : this.serial, q: batch.map(c => [c[1], c[2]]) };
  }
}
