// Live co-op: back-to-back services for two chefs. The hub runs `Shift`
// with authority. Browsers run the same class offline and follow hub
// snapshots through `Mirror` once connected.
import { T, clamp, hash } from './tuning.js';
import { Kitchen, OP, quantA } from './sim.js';
import { LEVELS } from './levels.js';
import { attach, detach, drive } from './ai.js';

export const LIVE = { mode: 'kitchen-v1', room: 'duo-v1', seats: 2, countdown: 3, results: 12, maxCmds: 5, snapMs: 100, maxEvents: 28, idleSec: 25, len: 150, emotes: 6, hats: 8 };

const KINDS = ['ing', 'plate', 'dirty', 'ware', 'ext'];
const R = Math.round, cs = v => Math.round(v * 100);
const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;

// Events relayed to clients: type -> fields.
const RELAY = {
  go: [], rush: [], end: ['score', 'stars'],
  take: ['c', 't', 'k'], put: ['c', 't', 'k'], bin: ['c', 't'], soak: ['c', 't'],
  plate: ['c', 't'], cook: ['c', 't'], pour: ['c', 't'], merge: ['c', 't'], stack: ['c', 't'],
  serve: ['c', 't', 'o', 'd', 'pts', 'tip', 'combo', 'ok', 'as'],
  order: ['o', 'd'], fail: ['o', 'd', 'lost'], returned: ['t'],
  work: ['c', 't', 'w'], chopped: ['c', 't', 'g'], washed: ['c', 't'],
  cooked: ['t', 'p'], warn: ['t'], fire: ['t'], spread: ['t'], doused: ['c', 't'],
  throw: ['c'], catch: ['c'], land: ['t'], lost: ['x', 'z'],
  honk: ['x', 'dir'], bonk: ['c'], fall: ['c'], respawn: ['c'], gustWarn: ['dir'], gust: ['dir'],
  emote: ['c', 'e'], join: ['c'], part: ['c'],
};
const RELAY_IDS = Object.keys(RELAY);
// Predicted by the acting client, so its echo is dropped.
const OWN = new Set(['take', 'put', 'bin', 'soak', 'plate', 'cook', 'pour', 'merge', 'stack', 'serve', 'work', 'throw', 'emote']);

function packItem(it) {
  if (!it) return 0;
  const k = KINDS.indexOf(it.k);
  switch (it.k) {
    case 'ing': return [it.id, k, it.g, it.c, cs(it.p), it.by];
    case 'plate': return [it.id, k, it.m, it.by];
    case 'dirty': return [it.id, k, it.n];
    case 'ware': return [it.id, k, it.w, it.g, it.n, Math.round(it.ck * 1000), it.bn, it.by];
    default: return [it.id, k];
  }
}
function unpackItem(K, a, old) {
  if (!a) return null;
  const k = KINDS[a[1]];
  const it = old.get(a[0]) ?? { id: a[0], k, by: 0 };
  it.k = k; it.air = 0;
  if (k === 'ing') { it.g = a[2]; it.c = a[3]; it.p = a[4] / 100; it.by = a[5]; }
  else if (k === 'plate') { it.m = a[2]; it.by = a[3]; }
  else if (k === 'dirty') it.n = a[2];
  else if (k === 'ware') { it.w = a[2]; it.g = a[3]; it.n = a[4]; it.ck = a[5] / 1000; it.bn = a[6]; it.by = a[7]; }
  K.items.set(it.id, it);
  return it;
}
const STATS = ['served', 'failed', 'tips', 'base', 'lost', 'fires', 'assists', 'burnt', 'catches'];
const CSTATS = ['served', 'chopped', 'washed', 'thrown', 'caught', 'doused'];

export function encode(K) {
  const tl = [];
  for (const t of K.solidList) if (t.item || t.fire > 0 || t.n || t.prog) tl.push([t.i, packItem(t.item), cs(t.fire), t.n, cs(t.k === 'belt' ? t.belt : t.prog)]);
  return {
    l: K.li, sd: K.seed, ln: K.len, t: R(K.t * 1000), s: K.score, cb: K.combo, bc: K.bestCombo, ov: K.over ? 1 : 0,
    st: STATS.map(s => K.stats[s]),
    o: K.orders.map(o => [o.id, o.d, Math.round(o.t * 10), Math.round(o.max)]),
    r: K.returns.length,
    tl,
    lo: K.loose.map(it => [packItem(it), cs(it.x), cs(it.z), cs(it.air > 0 ? it.air : 0), cs(it.air0 ?? 0), cs(it.vx ?? 0), cs(it.vz ?? 0), it.from ?? -1]),
    ch: K.chefs.map(c => [cs(c.x), cs(c.z), quantA(c.fx, c.fz), packItem(c.held), c.work, c.workTile,
      (c.dashT > 0 ? 1 : 0) | (c.spray ? 2 : 0) | (c.ctrl === 'ai' ? 4 : 0), cs(Math.max(0, c.stun)), cs(Math.max(0, c.fall)), c.warp, c.seat ?? 0, c.hat ?? 0,
      ...CSTATS.map(s => c.stats[s])]),
    car: K.cars.map(c => [c.id, cs(c.x), cs(c.z), c.dir, cs(c.warn), c.v]),
    g: [K.gust.dir, cs(K.gust.warn), cs(K.gust.on)],
  };
}

export function decode(K, w, keep) {
  const old = K.items;
  K.items = new Map();
  K.score = w.s; K.combo = w.cb; K.bestCombo = w.bc;
  STATS.forEach((s, i) => { K.stats[s] = w.st[i]; });
  const prevO = new Map(K.orders.map(o => [o.id, o]));
  K.orders = w.o.map(([id, d, t, max]) => Object.assign(prevO.get(id) ?? { id, d }, { t: t / 10, max }));
  K.returns = new Array(w.r).fill(3);
  for (const t of K.solidList) { t.item = null; t.fire = 0; t.n = 0; t.prog = 0; }
  for (const [i, it, fire, n, p] of w.tl) {
    const t = K.tiles[i];
    t.item = unpackItem(K, it, old); t.fire = fire / 100; t.n = n;
    if (t.k === 'belt') t.belt = p / 100; else t.prog = p / 100;
  }
  K.loose = w.lo.map(([a, x, z, air, air0, vx, vz, from]) => Object.assign(unpackItem(K, a, old), { x: x / 100, z: z / 100, air: air / 100, air0: air0 / 100, vx: vx / 100, vz: vz / 100, from }));
  w.ch.forEach((a, i) => {
    const c = K.chefs[i];
    c.held = unpackItem(K, a[3], old);
    c.work = a[4]; c.workTile = a[5];
    c.ctrl = a[6] & 4 ? 'ai' : 'human';
    c.seat = a[10]; c.hat = a[11];
    CSTATS.forEach((s, j) => { c.stats[s] = a[12 + j]; });
    const x = a[0] / 100, z = a[1] / 100, ang = a[2] / 1000;
    if (c === keep) {
      if (a[9] !== c.warp) { c.x = x; c.z = z; c.vx = c.vz = c.kx = c.kz = 0; c.dashT = 0; c.warp = a[9]; K.clearInput(c); }
      c.stun = a[7] / 100; c.fall = a[8] / 100;
      if (c.fall > 0) { c.x = x; c.z = z; }
    } else {
      c.tx = x; c.tz = z; c.ta = ang;
      if (a[9] !== c.warp || c.fresh || Math.hypot(x - c.x, z - c.z) > 3) { c.x = x; c.z = z; c.fx = Math.cos(ang); c.fz = Math.sin(ang); c.fresh = false; }
      c.warp = a[9];
      c.dashT = a[6] & 1 ? 0.12 : 0; c.spray = !!(a[6] & 2);
      c.stun = a[7] / 100; c.fall = a[8] / 100;
    }
  });
  K.cars = w.car.map(([id, x, z, dir, warn, v]) => ({ id, x: x / 100, z: z / 100, dir, warn: warn / 100, v }));
  [K.gust.dir, K.gust.warn, K.gust.on] = [w.g[0], w.g[1] / 100, w.g[2] / 100];
  K.nextId = 1e7;
}

// ------------------------------------------------------------ authority
export class Shift {
  constructor(seed, o = {}) {
    this.seed = seed >>> 0;
    this.local = !!o.local;
    this.priv = !!o.priv;
    this.len = o.len ?? LIVE.len;
    this.n = 0;
    this.level = clamp(o.level ?? 0, 0, LEVELS.length - 1);
    this.seats = new Map();
    this.evSeq = 0; this.log = []; this.wait = 0; this.total = 0; this.votes = new Set();
    this.chosen = false;
    this.open(o.countdown);
  }
  get present() { let n = 0; for (const s of this.seats.values()) if (!s.away) n++; return n; }
  open(countdown = LIVE.countdown) {
    this.n = (this.n + 1) % 100000;
    this.K = new Kitchen({ level: this.level, seed: hash(this.seed, this.n), countdown, len: this.len });
    this.wait = 0; this.closed = false; this.log = []; this.votes.clear(); this.chosen = false;
    for (const c of this.K.chefs) { c.seat = 0; c.hat = 0; attach(this.K, c, 1); }
    for (const [id, s] of this.seats) if (!s.away) this.seat(id, s);
  }
  seat(id, s) {
    const c = this.K.chefs[s.chef];
    detach(this.K, c);
    c.seat = id; c.hat = s.hat; c.remote = !this.local; c.warp = (c.warp + 1) & 255;
    s.heard = this.K.t;
    return c;
  }
  unseat(s) {
    const c = this.K.chefs[s.chef];
    c.seat = 0; c.remote = false; c.hat = 0;
    attach(this.K, c, 1);
  }
  join(id, pref = 0) {
    if (this.seats.has(id)) return;
    const used = new Set([...this.seats.values()].map(s => s.chef));
    let chef = pref & 1;
    if (used.has(chef)) chef = 1 - chef;
    if (used.has(chef)) return;
    const alone = this.present === 0;
    const s = { chef, ack: 0, away: false, hat: 0, fresh: true, heard: 0, emoteAt: -9, budget: 20, at: 0 };
    this.seats.set(id, s);
    // Arriving to an empty kitchen, or late in a stranger's service, starts fresh.
    if ((alone && (this.K.t > 0 || this.K.over)) || (!this.local && !this.priv && this.K.t > this.K.len * 0.6)) {
      if (this.K.over) this.level = (this.level + 1) % LEVELS.length;
      this.open();
    } else this.seat(id, s);
    if (!alone) this.K.emit('join', { c: chef });
    this.collect();
  }
  leave(id) {
    const s = this.seats.get(id);
    if (!s) return;
    this.seats.delete(id); this.votes.delete(id);
    if (!s.away) { this.unseat(s); this.K.emit('part', { c: s.chef }); this.collect(); }
  }
  away(id, on) {
    const s = this.seats.get(id);
    if (!s || s.away === on) return;
    s.away = on;
    if (on) { this.unseat(s); this.votes.delete(id); } else this.seat(id, s);
  }
  chefOf(id) { const s = this.seats.get(id); return s && !s.away ? this.K.chefs[s.chef] : null; }

  input(id, p) {
    const s = this.seats.get(id);
    if (!s || s.away) return;
    const K = this.K;
    s.hat = (p.p >> 1) & 7;
    if (s.fresh) {
      s.fresh = false;
      const want = p.p & 1, lv = p.p >> 4;
      if (this.seats.size === 1 || (this.priv && id === 1)) {
        if (want !== s.chef) {
          this.unseat(s);
          for (const [oid, o] of this.seats) if (oid !== id) { if (!o.away) this.unseat(o); o.chef = 1 - want; if (!o.away) this.seat(oid, o); }
          s.chef = want; this.seat(id, s);
        }
        if (K.t < 1 && lv !== this.level && lv < LEVELS.length) { this.level = lv; this.open(); }
      }
    }
    const cur = this.K, c = cur.chefs[s.chef];
    c.hat = s.hat;
    const first = p.n - p.q.length;
    const live = p.k === this.n;
    if (live && p.w === c.warp) {
      const x = clamp(p.x / 100, 0, cur.w), z = clamp(p.z / 100, 0, cur.h);
      const moved = Math.hypot(x - c.x, z - c.z);
      if (p.b & 4 || p.n > s.ack || (c.ctrl !== 'ai' && moved > 0.05)) s.heard = cur.t;
      if (c.ctrl === 'ai' && p.b & 4) { detach(cur, c); c.remote = true; }
      if (c.ctrl !== 'ai' && c.fall <= 0 && c.stun <= 0) {
        const t = cur.tileAt(x, z);
        if (t && !cur.solid(t) && t.k !== 'void') {
          c.vx = (x - c.x) * 10; c.vz = (z - c.z) * 10;
          c.x = x; c.z = z;
        }
        if (!c.work) { c.fx = Math.cos(p.f / 1000); c.fz = Math.sin(p.f / 1000); }
        if (p.b & 1) c.dashT = 0.15;
        c.spray = !!(p.b & 2) && c.held?.k === 'ext';
      }
    }
    // A modest budget keeps a flood of commands harmless.
    s.budget = Math.min(20, s.budget + (cur.t < s.at ? 20 : (cur.t - s.at) * 12)); s.at = cur.t;
    for (let i = 0; i < p.q.length; i++) {
      const serial = first + i + 1;
      if (serial <= s.ack) continue;
      s.ack = serial;
      if (!live || (s.budget < 1 && !cur.over)) continue;
      s.budget--;
      const [op, a, b] = p.q[i];
      s.heard = cur.t;
      if (op === OP.NEXT || op === OP.PICK) { if (cur.over) this.vote(id, op === OP.PICK ? a : -1); continue; }
      if (c.ctrl === 'ai') { detach(cur, c); c.remote = true; }
      if (op === OP.EMOTE) { if (cur.t - s.emoteAt > 1.2 || cur.t < s.emoteAt) { s.emoteAt = cur.t; cur.emit('emote', { c: c.i, e: a }); } continue; }
      cur.command(c, op, a, b);
    }
    if (!p.q.length && p.n > s.ack) s.ack = p.n;
    this.collect();
  }
  vote(id, level) {
    this.votes.add(id);
    if (level >= 0 && level < LEVELS.length && (this.priv || this.present === 1)) { this.pick = level; this.chosen = true; }
    if (this.votes.size >= this.present && this.wait > 0) this.wait = Math.min(this.wait, 0.01);
  }
  collect() {
    if (this.local) return;
    for (const e of this.K.events) {
      const f = RELAY[e.type];
      if (!f) continue;
      this.log.push([++this.evSeq, RELAY_IDS.indexOf(e.type), ...f.map(k => k === 'k' ? KINDS.indexOf(e.k) : (e.type === 'lost' ? cs(e[k]) : R(e[k] ?? 0)))]);
    }
    this.K.events.length = 0;
    if (this.log.length > LIVE.maxEvents) this.log.splice(0, this.log.length - LIVE.maxEvents);
  }
  step(dt) {
    const K = this.K;
    if (!K.over) {
      let left = this.local ? dt : Math.min(dt, 0.25);
      while (left > 1e-6 && !K.over) {
        const h = Math.min(left, 1 / 30); left -= h;
        for (const c of K.chefs) if (c.ai) drive(K, c, h);
        K.step(h);
      }
      if (!this.local) for (const s of this.seats.values()) {
        const c = K.chefs[s.chef];
        // An idle partner is minded by the sous-chef until they come back.
        if (!s.away && c.ctrl !== 'ai' && K.t - s.heard > LIVE.idleSec && this.present > 1) { c.remote = false; attach(K, c, 1); }
      }
      if (K.over) this.close();
    } else if (!this.closed) this.close();
    else {
      this.wait -= dt;
      if (this.wait <= 0) {
        this.level = this.chosen ? this.pick : (this.level + 1) % LEVELS.length;
        this.open();
      }
    }
    this.collect();
  }
  close() { this.closed = true; this.wait = this.priv ? 60 : LIVE.results; this.total = Math.min(T.maxScore, this.total + this.K.score); }
  snapshot() {
    const w = encode(this.K);
    w.n = this.n; w.nx = cs(Math.max(0, this.wait)); w.tot = this.total; w.ev = this.log;
    w.ak = [...this.seats].map(([id, s]) => [id, s.ack, this.votes.has(id) ? 1 : 0]);
    w.pk = this.chosen ? this.pick : -1;
    return w;
  }
}

// ------------------------------------------------------------ wire format
// k round, x z position (1/100 tile), f facing, b bits, w warp, p prefs, n last serial, q commands.
const ARGS = { 1: [255, 16384], 2: [999999, 16384], 3: [255, 16384], 4: [0, 0], 5: [6283, 200], 6: [LIVE.emotes - 1, 0], 7: [0, 0], 8: [LEVELS.length - 1, 0] };
const KEYS = ['k', 'x', 'z', 'f', 'b', 'w', 'p', 'n', 'q'];
export function validPacket(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== KEYS.length) return false;
  for (const k of KEYS) if (!Object.hasOwn(s, k)) return false;
  return int(s.k, 0, 100000) && int(s.x, 0, 3200) && int(s.z, 0, 3200) && int(s.f, 0, 6283) && int(s.b, 0, 7) && int(s.w, 0, 255) &&
    int(s.p, 0, 255) && int(s.n, prev ? prev.n : 0, 1e8) && Array.isArray(s.q) && s.q.length <= LIVE.maxCmds && s.q.length <= s.n &&
    s.q.every(c => Array.isArray(c) && c.length === 3 && int(c[0], 1, 8) && int(c[1], 0, ARGS[c[0]][0]) && int(c[2], 0, ARGS[c[0]][1]));
}
export const prefs = (chef, hat, level) => (chef & 1) | ((hat & 7) << 1) | ((level & 15) << 4);

// ------------------------------------------------------------ hub adapter
const hidden = new WeakMap();
export const hub = {
  initial(seed) { const w = { n: 0 }; hidden.set(w, { a: new Shift(seed), last: 0, sent: 0 }); return w; },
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
    if (now - h.sent < LIVE.snapMs - 5 || !h.a.present) return false;
    publish(w, h, now);
    return true;
  },
  reduce(w, s, prev, { seatId, now }) {
    const h = hidden.get(w);
    if (!h) return w;
    advance(h, now);
    const seat = h.a.seats.get(seatId), ack = seat?.ack;
    h.a.input(seatId, s);
    // Answer button presses in the very next snapshot.
    if (seat && seat.ack !== ack) publish(w, h, now);
    return w;
  },
};
function advance(h, now) {
  const dt = (now - h.last) / 1000;
  if (dt <= 0) return;
  h.last = now;
  if (!h.a.present) return;
  h.a.step(Math.min(dt, 0.25));
}
function publish(w, h, now) { Object.assign(w, h.a.snapshot()); w.at = now; h.sent = now; }

// Private rooms have no clock of their own: each guest's input is the heartbeat.
export const duo = {
  initial: ids => ({ ids, a: new Shift((Math.random() * 2 ** 32) >>> 0, { priv: true }), last: 0, sent: 0, view: null, done: false, heard: new Map() }),
  act(m, id, s, now) {
    const seat = m.ids.indexOf(id) + 1;
    if (!seat || m.done) return;
    if (!m.last) { m.last = now; for (let i = 0; i < m.ids.length; i++) { m.a.join(i + 1, i); m.heard.set(i + 1, now); } }
    m.heard.set(seat, now);
    m.a.away(seat, false);
    const dt = (now - m.last) / 1000;
    if (dt > 0) { m.last = now; m.a.step(Math.min(dt, 0.25)); }
    for (const [o, at] of m.heard) if (now - at > 4000) m.a.away(o, true);
    const st = m.a.seats.get(seat), ack = st?.ack;
    m.a.input(seat, s);
    if (now - m.sent >= 60 || !m.view || st?.ack !== ack) { m.view = m.a.snapshot(); m.view.at = now; m.sent = now; }
  },
  view: (m, id) => ({ me: m.ids.indexOf(id) + 1, ids: m.ids, w: m.view }),
  forfeit(m, id) { const seat = m.ids.indexOf(id) + 1; m.a.leave(seat); m.heard.delete(seat); m.done = true; },
  finished: m => m.done,
};

// ------------------------------------------------------------ client mirror
export class Mirror {
  constructor(me) { this.meId = me; this.K = null; this.n = -1; this.serial = 0; this.queue = []; this.evSeq = 0; this.wait = 0; this.total = 0; this.voted = false; this.pick = -1; this.active = 0; }
  get me() { return this.K?.chefs.find(c => c.seat === this.meId) ?? null; }

  apply(w, lag = 0) {
    let fresh = false;
    const t = w.t / 1000;
    if (w.n !== this.n || !this.K || w.sd !== this.K.seed) {
      fresh = true; this.n = w.n;
      this.K = new Kitchen({ level: w.l, seed: w.sd, len: w.ln, mirror: true, countdown: 0 });
      this.K.t = t + lag;
      for (const c of this.K.chefs) { c.remote = true; c.fresh = true; }
      this.queue = []; this.voted = false;
      this.evSeq = w.ev.length ? w.ev[w.ev.length - 1][0] : this.evSeq;
      if (w.ov) this.K.over = true;
    }
    const K = this.K;
    this.drain();
    const ak = w.ak.find(a => a[0] === this.meId);
    if (ak) { this.queue = this.queue.filter(q => q[0] > ak[1]); this.serial = Math.max(this.serial, ak[1]); this.voted = this.voted || !!ak[2]; }
    this.wait = w.nx / 100; this.total = w.tot; this.pick = w.pk;
    const idx = w.ch.findIndex(a => a[10] === this.meId);
    let me = null;
    K.chefs.forEach((c, i) => {
      const mine = i === idx;
      if (mine && (c.remote || fresh)) { c.remote = false; c.warp = -1; c.x = w.ch[i][0] / 100; c.z = w.ch[i][1] / 100; }
      if (!mine && !c.remote) { c.remote = true; c.fresh = true; }
      if (mine) me = c;
    });
    const minded = me && (w.ch[idx][6] & 4);
    this.minded = !!minded;
    const off = t + lag - K.t;
    if (Math.abs(off) > 1) { K.t = t + lag; this.off = 0; } else this.off = off;
    const wasWork = me?.work, wasTile = me?.workTile;
    decode(K, w, minded ? null : me);
    if (minded) { me.x = me.tx; me.z = me.tz; }
    if (me && !minded) {
      // Replay what the hub has not seen yet.
      K.mute = true;
      for (const [, op, a, b] of this.queue) if (op <= OP.THROW) K.command(me, op, a, b);
      K.mute = false;
      if (me.work && (!wasWork || wasTile !== me.workTile)) { me.workT = 0; me.beat = 0.1; }
    }
    for (const [seq, ti, ...f] of w.ev) {
      if (seq <= this.evSeq) continue;
      this.evSeq = seq;
      const type = RELAY_IDS[ti], e = { type };
      RELAY[type].forEach((k, i) => { e[k] = k === 'k' ? KINDS[f[i]] : type === 'lost' ? f[i] / 100 : f[i]; });
      if (type === 'end') { K.finish(); continue; }
      if (me && !minded && e.c === me.i && OWN.has(type)) continue;
      K.events.push(e);
    }
    if (w.ov && !K.over) K.finish();
    return fresh;
  }
  drain() {
    const K = this.K;
    if (!K) return;
    for (const [op, a, b] of K.out) this.push(op, a, b);
    K.out.length = 0;
  }
  push(op, a = 0, b = 0) {
    const lim = ARGS[op];
    this.queue.push([++this.serial, op, clamp(R(a), 0, lim[0]), clamp(R(b), 0, lim[1])]);
    if (this.queue.length > 40) this.queue.splice(0, this.queue.length - 40);
  }
  emote(e) { const me = this.me; if (!me) return; this.push(OP.EMOTE, e); this.K.emit('emote', { c: me.i, e }); }
  next(level = -1) { this.voted = true; if (level >= 0) this.push(OP.PICK, level); else this.push(OP.NEXT); }

  step(dt) {
    const K = this.K;
    if (!K) return;
    const k = 1 - Math.exp(-14 * dt);
    for (const c of K.chefs) if (c.remote && c.tx !== undefined) {
      const dx = (c.tx - c.x) * k, dz = (c.tz - c.z) * k;
      c.x += dx; c.z += dz;
      if (dt > 0) { c.vx += (dx / dt - c.vx) * 0.3; c.vz += (dz / dt - c.vz) * 0.3; }
      const now = Math.atan2(c.fz, c.fx);
      let da = c.ta - now; da = Math.atan2(Math.sin(da), Math.cos(da));
      c.fx = Math.cos(now + da * k); c.fz = Math.sin(now + da * k);
    }
    const me = this.me;
    if (me && (Math.hypot(me.ix, me.iz) > 0.1 || me.woke)) { this.active = 1; me.woke = false; }
    if (K.over) { this.wait = Math.max(0, this.wait - dt); return; }
    const corr = clamp(this.off ?? 0, -dt * 0.5, dt * 0.5);
    this.off = (this.off ?? 0) - corr;
    K.step(dt + corr);
    this.drain();
  }
  packet(p) {
    const me = this.me;
    this.drain();
    const q = this.queue.slice(0, LIVE.maxCmds);
    const b = me ? (me.dashT > 0 || me.dashed ? 1 : 0) | (me.spray ? 2 : 0) | (this.active ? 4 : 0) : 0;
    if (me) me.dashed = false;
    this.active = 0;
    return {
      k: Math.max(0, this.n), x: me ? clamp(cs(me.x), 0, 3200) : 0, z: me ? clamp(cs(me.z), 0, 3200) : 0,
      f: me ? quantA(me.fx, me.fz) : 0, b, w: me ? me.warp & 255 : 0, p: p & 255,
      n: q.length ? q[q.length - 1][0] : this.serial, q: q.map(c => [c[1], c[2], c[3]]),
    };
  }
  // Turn the mirrored kitchen into a local one, keeping everything in place.
  toLocal() {
    const s = new Shift(this.K.seed, { local: true, level: this.K.li, len: this.K.len });
    const w = encode(this.K), me = this.me;
    s.K.t = this.K.t;
    decode(s.K, w, null);
    s.K.nextId = Math.max(1, ...s.K.items.keys()) + 1;
    s.K.orderSeq = Math.max(0, ...s.K.orders.map(o => o.id));
    s.K.carSeq = Math.max(0, ...s.K.cars.map(c => c.id));
    s.K.returns = s.K.returns.map(() => 3);
    s.K.updateGates(0);
    for (const c of s.K.chefs) { c.seat = 0; c.remote = false; c.spray = false; c.dashT = 0; attach(s.K, c, 1); }
    const seat = { chef: me ? me.i : 0, ack: 0, away: false, hat: me?.hat ?? 0, fresh: false, heard: 0 };
    s.seats.set(1, seat); s.seat(1, seat);
    if (me) { const c = s.K.chefs[me.i]; c.x = me.x; c.z = me.z; c.fx = me.fx; c.fz = me.fz; }
    s.total = this.total;
    if (this.K.over) { s.K.over = true; s.closed = true; s.wait = Math.max(1, this.wait); }
    return s;
  }
}
