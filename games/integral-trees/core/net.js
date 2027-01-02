// Wire contract for live skirmish and the hub-side room.
import { T, W, WID, CID, CLASSES } from './tuning.js';
import { createMatch, toShip, CALLS, NAMES } from './skirmish.js';
import { ARENAS } from './arenas.js';
import { qnorm, dist, fwd, norm, sub, len, mix3, qslerp, qlook } from './math.js';

export const MODE = 'standard-v1';
export const OP = { HIT: 1, SELF: 2, USE: 3, CLASS: 4, CALL: 5, TEAM: 6 };
export const LIM = 9000; // decimetres
export const MAXHIT = 200;
const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const ci = (v, a, b) => Math.max(a, Math.min(b, Math.round(v) || 0));
const KEYS = ['p', 'f', 'c', 'g', 'l', 'n', 'q'];

export function validCmd(c) {
  if (!Array.isArray(c) || c.length !== 3) return false;
  switch (c[0]) {
    case OP.HIT: return int(c[1], 1, 60) && int(c[2], 1, MAXHIT);
    case OP.SELF: return c[1] === 0 && int(c[2], 1, MAXHIT);
    case OP.USE: return c[1] === 0 && c[2] === 0;
    case OP.CLASS: return int(c[1], 0, CID.length - 1) && c[2] === 0;
    case OP.CALL: return int(c[1], 0, CALLS.length - 1) && c[2] === 0;
    case OP.TEAM: return int(c[1], 0, 1) && c[2] === 0;
  }
  return false;
}
// p: position (dm), velocity (dm/s), orientation quaternion xyzw (x100). f: flags. c: [class, arena].
// g: match serial, l: life. n/q: numbered commands.
export function validState(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s)) return false;
  if (Object.keys(s).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(s, k))) return false;
  const { p, c, q } = s;
  if (!Array.isArray(p) || p.length !== 10 || !Array.isArray(c) || c.length !== 2 || !Array.isArray(q) || q.length > T.maxCmds) return false;
  for (let i = 0; i < 3; i++) if (!int(p[i], -LIM, LIM) || !int(p[i + 3], -2000, 2000)) return false;
  for (let i = 6; i < 10; i++) if (!int(p[i], -100, 100)) return false;
  const last = prev ? prev.n : 0;
  return int(s.f, 0, 255) && int(c[0], 0, 2) && int(c[1], 0, ARENAS.length - 1) && int(s.g, 0, 1e9) && int(s.l, 0, 1e6) &&
    int(s.n, Math.max(last, q.length), last + q.length) && q.every(validCmd);
}
export const F = { JET: 1, FIRE: 2, LINE: 4 };
export function packPose(b) {
  return [...b.p.map(v => ci(v * 10, -LIM, LIM)), ...b.v.map(v => ci(v * 10, -2000, 2000)), ...b.q.map(v => ci(v * 100, -100, 100))];
}
export const packFlags = b => (b.jetting ? F.JET : 0) | (b.firing > 0 || b.shotT > 0 ? F.FIRE : 0) | (b.line ? F.LINE : 0) | ((b.wi & 3) << 3);
export function readPose(p) {
  const q = [p[6] / 100, p[7] / 100, p[8] / 100, p[9] / 100];
  return { p: [p[0] / 10, p[1] / 10, p[2] / 10], v: [p[3] / 10, p[4] / 10, p[5] / 10], q: Math.hypot(...q) < 0.5 ? [0, 0, 0, 1] : qnorm(q) };
}

// ---------------------------------------------------------------- snapshot
const EV = ['kill', 'flag', 'down', 'up', 'call', 'board', 'over'];
const FA = ['take', 'drop', 'return', 'cap'];
function packEv(e, n) {
  const k = EV.indexOf(e.k);
  switch (e.k) {
    case 'kill': return [n, k, e.id, e.by, Math.max(0, WID.indexOf(e.how) + 1)];
    case 'flag': return [n, k, e.id, e.team, FA.indexOf(e.a)];
    case 'down': return [n, k, e.id, e.team, e.by];
    case 'up': return [n, k, e.id, e.team, 0];
    case 'call': return [n, k, e.id, e.team, CALLS.indexOf(e.c)];
    case 'board': return [n, k, e.id, e.team, e.off ? 1 : 0];
    case 'over': return [n, k, 0, e.winner, 0];
  }
}
function readEv(e) {
  const [, k, a, b, c] = e, kind = EV[k];
  switch (kind) {
    case 'kill': return { k: kind, id: a, by: b, how: WID[c - 1] || 'melee' };
    case 'flag': return { k: kind, id: a, team: b, a: FA[c] };
    case 'down': return { k: kind, id: a, team: b, by: c, what: a % 4 === 0 ? 'gen' : 'turret' };
    case 'up': return { k: kind, id: a, team: b };
    case 'call': return { k: kind, id: a, team: b, c: CALLS[c] };
    case 'board': return { k: kind, id: a, team: b, off: !!c };
    default: return { k: 'over', winner: b };
  }
}

export function snapshot(m, h) {
  return {
    g: h.gen * 1000 + (m.serial % 1000), a: m.arenaI, t: Math.ceil(m.clock), o: m.phase === 'over' ? m.winner + 2 : 0, s: m.score,
    f: m.flags.map(f => [f.state, f.by, ...f.p.map(v => Math.round(v))]),
    x: m.structs.map(s => (s.alive ? Math.ceil(s.hp) : 0)),
    y: m.structs.map(s => (s.struct === 'turret' && s.alive && s.brain.target ? s.brain.target : 0)),
    v: m.ships.map(s => (s.ready ? 1 : 0)),
    // id, seat, team|class|flags, hp, life, kills, deaths, score, target, respawn, then pose for bots
    b: m.players.map(b => {
      const row = [b.id, b.seat, b.team | (CID.indexOf(b.cls) << 1) | (b.alive ? 8 : 0) | (b.ship ? 16 : 0) | (b.shield > 0 ? 32 : 0) | (packFlags(b) << 6),
        Math.ceil(b.hp), b.life, b.kills, b.deaths, b.score, b.brain.target || 0, b.alive ? 0 : Math.ceil(b.respawnT || 0), b.ri ?? -1];
      if (b.alive) row.push(...(b.human ? b.p.map(v => Math.round(v * 10)) : packPose(b)));
      return row;
    }),
    e: h.events,
  };
}

// ---------------------------------------------------------------- hub
const hidden = new WeakMap();
export const MAX_AWAKE = 4;
const live = new Set();

export function initial(seed) {
  const w = { on: 0, m: null };
  hidden.set(w, { seed: seed >>> 0, seats: [], m: null, gen: 0, last: 0, acc: 0, pub: 0, events: [], en: 0, want: new Map(), seen: 0 });
  return w;
}
function sleep(w, h) { if (h.m) { live.delete(h); h.m = null; } w.on = 0; w.m = null; }
function seat(h, s) {
  let b = h.m.players.find(p => p.human && p.seat === s.seatId);
  if (!b) { const c = h.want.get(s.seatId); b = h.m.join({ seat: s.seatId, cls: CID[c?.[0] ?? 1], name: 'Rider' }); }
  if (!s.online && !b.away) { b.away = true; if (b.alive) { h.m.release(b); h.m.unboard(b, false); b.alive = false; b.respawnT = 1; } }
  if (s.online) b.away = false;
}
function wake(w, h, now) {
  for (const o of live) if (now - o.seen > 60000) { live.delete(o); o.m = null; o.w.on = 0; o.w.m = null; }
  if (live.size >= MAX_AWAKE) return false;
  const lead = h.seats.map(s => h.want.get(s.seatId)).find(Boolean);
  h.gen++; h.m = createMatch({ seed: (h.seed + h.gen * 7919) >>> 0, arena: lead?.[1] ?? 0 });
  h.w = w; h.seen = now; live.add(h);
  h.events = []; h.last = now; h.acc = 0;
  for (const s of h.seats) seat(h, s);
  w.on = 1; publish(w, h); return true;
}
function publish(w, h) {
  for (const e of h.m.sim.events) if (EV.includes(e.k)) { h.events.push(packEv(e, ++h.en)); if (h.events.length > 10) h.events.shift(); }
  h.m.sim.events = [];
  w.m = snapshot(h.m, h);
}
export function presence(w, seats, now) {
  const h = hidden.get(w); if (!h) return;
  h.seats = seats; h.seen = now;
  for (const k of [...h.want.keys()]) if (!seats.some(s => s.seatId === k)) h.want.delete(k);
  const online = seats.filter(s => s.online).length;
  if (!h.m) { if (online >= 2) wake(w, h, now); return; }
  if (online < 2) { sleep(w, h); return; }
  for (const b of [...h.m.players]) if (b.human && !seats.some(s => s.seatId === b.seat)) h.m.leave(b.seat);
  for (const s of seats) seat(h, s);
  publish(w, h);
}
export function tick(w, now) {
  const h = hidden.get(w); if (!h) return false;
  h.seen = now;
  if (!h.m) return h.seats.filter(s => s.online).length >= 2 && now - (h.try || 0) > 5000 ? ((h.try = now), wake(w, h, now)) : false;
  const dt = 1 / T.hubStepHz;
  h.acc = Math.min(0.25, h.acc + Math.max(0, now - h.last) / 1000); h.last = now;
  while (h.acc >= dt) { h.m.sim.step(dt); h.acc -= dt; }
  if (now - h.pub < 1000 / T.hubPublishHz - 5) return false;
  h.pub = now; publish(w, h); return true;
}
export function reduce(w, s, prev, { seatId, now = 0 }) {
  const h = hidden.get(w); if (!h) return w;
  h.want.set(seatId, s.c);
  const m = h.m; if (!m) return w;
  let b = m.players.find(p => p.human && p.seat === seatId); if (!b) return w;
  if (s.g !== h.gen * 1000 + (m.serial % 1000)) return w;
  if (b.alive && s.l === b.life) {
    if (b.netLife !== b.life) { b.netLife = b.life; b.netT = now; }
    const P = readPose(s.p);
    const gap = Math.max(0.1, Math.min(2, (now - (b.netT || now)) / 1000));
    if (dist(P.p, b.p) <= T.maxSpeedSlack * gap + 30) {
      if (dist(P.p, m.w.center) < m.w.radius + 150) { b.p = P.p; b.v = P.v; }
    } else { b.life++; } // impossible jump: the client snaps back to where the hub has it
    b.q = P.q; b.netT = now; b.extrap = 0;
    b.jetting = !!(s.f & F.JET); b.wi = Math.min(b.kit.length - 1, (s.f >> 3) & 3);
    if (s.f & F.FIRE) { b.shotT = 0.3; b.shield = 0; } else b.shotT = 0;
  }
  const last = prev ? prev.n : 0;
  for (const c of s.q.slice(Math.max(0, last - s.n + s.q.length))) {
    switch (c[0]) {
      case OP.HIT: if (c[1] !== b.id) m.claim(b, c[1], c[2]); break;
      case OP.SELF: m.claim(b, b.id, c[2]); break;
      case OP.USE: m.board(b); break;
      case OP.CLASS: m.setClass(b, CID[c[1]]); break;
      case OP.CALL: if (m.sim.t - (b.callT ?? -9) > 1.5) { b.callT = m.sim.t; m.order(b, c[1]); } break;
      case OP.TEAM: if (c[1] !== b.team && m.count(c[1], true) <= m.count(b.team, true) - 1) { const cls = b.want; m.drop(b); b = m.join({ seat: seatId, cls, team: c[1], name: 'Rider' }); b.life = 500 + ((now / 100) | 0) % 400; m.fill(); } break;
    }
  }
  return w;
}
export const _awake = () => live.size;
export const _reset = () => live.clear();

// ---------------------------------------------------------------- client mirror

/** A local copy of a hub match. The local player flies and shoots here; the hub decides outcomes. */
export class Mirror {
  constructor(snap, seatId, send, names = {}) {
    this.send = send; this.seat = seatId; this.names = names; this.mirror = true;
    this.serial = snap.g; this.arenaI = snap.a; this.limit = T.captureLimit;
    const proto = createMatch({ arena: snap.a, size: 0 });
    this.sim = proto.sim; this.sim.rules = this; this.sim.mirror = true; this.sim.events = [];
    this.w = proto.w; this.structs = proto.structs; this.flags = proto.flags; this.ships = proto.ships;
    this.players = []; this.lastEv = snap.e.length ? snap.e[snap.e.length - 1][0] : 0; this.buf = new Map(); this.clockT = 0;
    this.adopt(snap, true);
  }
  gen(t) { return this.structs[t * 3]; }
  powered(t) { return this.gen(t).alive; }
  report(o, dmg) { const d = Math.round(dmg); if (d > 0 && this.phase === 'play') this.send([OP.HIT, o.id, Math.min(MAXHIT, d)]); }
  selfHit(dmg) { const d = Math.round(dmg); if (d > 0) this.send([OP.SELF, 0, Math.min(MAXHIT, d)]); }
  killed() {}
  order(b, k) { this.send([OP.CALL, k, 0]); }
  setClass(b, cls) { b.want = cls; this.send([OP.CLASS, CID.indexOf(cls), 0]); }
  setTeam(t) { this.send([OP.TEAM, t, 0]); }

  adopt(s, first) {
    this.clock = s.t; this.phase = s.o ? 'over' : 'play'; this.winner = s.o ? s.o - 2 : -1; this.score = s.s;
    s.x.forEach((hp, i) => { const o = this.structs[i]; o.hp = hp; o.alive = hp > 0; o.brain.target = s.y[i]; });
    this.structs.forEach(o => { o.off = o.struct === 'turret' && !this.powered(o.team); });
    s.v.forEach((r, i) => { this.ships[i].ready = !!r; });
    const seen = new Set();
    for (const r of s.b) {
      const [id, seat, bits, hp, life, kills, deaths, score, target, resp, ri] = r;
      seen.add(id);
      const team = bits & 1, cls = CID[(bits >> 1) & 3] || 'medium', alive = !!(bits & 8), ship = !!(bits & 16), fl = bits >> 6;
      let b = this.sim.get(id);
      if (b && (b.seat !== seat || b.team !== team)) { this.sim.bodies = this.sim.bodies.filter(x => x !== b); this.players = this.players.filter(x => x !== b); this.buf.delete(id); b = null; }
      const mine = seat === this.seat;
      if (!b) {
        const B = this.w.bases[team];
        b = this.sim.spawn({ id, cls, team, p: B.spawns[id % 8], face: [0, 0, 0], human: !!seat, remote: !mine, name: seat ? (mine ? 'You' : this.names[seat] || 'Rider') : NAMES[team][Math.max(0, ri) % 8], x: { keep: true, seat, life: -1, want: cls, local: mine } });
        this.players.push(b); if (mine) this.sim.me = b;
      }
      if (seat && !mine && this.names[seat]) b.name = this.names[seat];
      const fresh = b.life !== life;
      if (fresh || b.cls !== cls || !!b.ship !== ship) {
        const d = CLASSES[cls];
        Object.assign(b, { def: d, cls, kind: cls, max: d.hp, en: d.energy, maxEn: d.energy, r: d.r, mass: d.mass, speed: d.speed, kit: d.kit.slice(), wi: 0, ammo: d.kit.map(k => W[k].ammo), cd: 0, ship: false, noLine: false, line: null });
        if (ship) toShip(b);
      }
      if (fresh) {
        b.life = life; this.buf.delete(id);
        if (mine && alive && r.length > 11) this.place(b, { p: r.slice(11, 14).map(v => v / 10), v: [0, 0, 0], q: qlook(this.w.bases[team].f) });
        else if (mine) b.life = -1;
      }
      if (!mine && b.alive && hp < b.hp && !fresh) b.flash = T.flashS;
      if (mine && b.alive && !fresh && hp < b.hp - 0.5) this.sim.ev('hurt', { id, by: 0, dmg: b.hp - hp, how: 'net' });
      Object.assign(b, { hp, alive, kills, deaths, score, respawnT: resp });
      b.shield = bits & 32 ? 0.5 : 0; b.brain.target = target;
      if (!mine) { b.jetting = !!(fl & F.JET); b.wi = Math.min(b.kit.length - 1, (fl >> 3) & 3); b.netFire = !!(fl & F.FIRE); }
      if (!seat && r.length > 11) this.push(b, readPose(r.slice(11)));
    }
    for (const b of [...this.players]) if (!seen.has(b.id)) { this.sim.bodies = this.sim.bodies.filter(x => x !== b); this.players = this.players.filter(x => x !== b); }
    for (const b of this.players) b.carryFlag = false;
    s.f.forEach((f, i) => { const F_ = this.flags[i]; F_.state = f[0]; F_.by = f[1]; F_.p = [f[2], f[3], f[4]]; const c = f[1] && this.sim.get(f[1]); if (c) c.carryFlag = true; });
    for (const e of s.e) {
      if (e[0] <= this.lastEv) continue;
      this.lastEv = e[0]; if (first) continue;
      const ev = readEv(e);
      if (ev.k === 'kill') { const o = this.sim.get(ev.id); if (o) Object.assign(ev, { p: [...o.p], v: [...o.v], kind: o.kind, team: o.team, r: o.r }); else continue; }
      this.sim.ev(ev.k, ev);
    }
  }
  place(b, P) { b.p = [...P.p]; b.pp = [...P.p]; b.v = [...P.v]; b.q = [...P.q]; b.pq = [...P.q]; this.sim.ev('spawn', { id: b.id }); }
  push(b, P) {
    let buf = this.buf.get(b.id);
    if (!buf) { buf = []; this.buf.set(b.id, buf); b.p = [...P.p]; b.pp = [...P.p]; b.q = [...P.q]; b.pq = [...P.q]; }
    buf.push({ t: this.clockT, ...P }); if (buf.length > 6) buf.shift();
  }
  peer(seat, s) {
    const b = this.players.find(p => p.seat === seat);
    if (!b || b === this.sim.me || s.l !== b.life) return;
    b.jetting = !!(s.f & F.JET); b.netFire = !!(s.f & F.FIRE); b.wi = Math.min(b.kit.length - 1, (s.f >> 3) & 3);
    this.push(b, readPose(s.p));
  }
  step(sim, dt) {
    this.clockT += dt; this.clock = Math.max(0, this.clock - dt);
    const at = this.clockT - T.interpDelayMs / 1000;
    for (const b of this.players) {
      if (b === sim.me) {
        if (b.in.use) { b.in.use = false; this.send([OP.USE, 0, 0]); }
        if (b.alive && !b.ship && this.powered(b.team) && dist(b.p, this.w.bases[b.team].station) < T.stationM) { b.en = b.maxEn; b.kit.forEach((k, i) => { b.ammo[i] = W[k].ammo; }); }
        continue;
      }
      const buf = this.buf.get(b.id); if (!buf || !b.alive) continue;
      let i = buf.length - 1; while (i > 0 && buf[i - 1].t > at) i--;
      const B = buf[i], A = buf[Math.max(0, i - 1)];
      if (at >= B.t) { const k = Math.min(0.25, at - B.t); b.p = [B.p[0] + B.v[0] * k, B.p[1] + B.v[1] * k, B.p[2] + B.v[2] * k]; b.q = [...B.q]; }
      else { const u = B.t > A.t ? Math.max(0, Math.min(1, (at - A.t) / (B.t - A.t))) : 1; b.p = mix3(A.p, B.p, u); b.q = qslerp(A.q, B.q, u); }
      b.v = [...B.v]; b.pp = [...b.p]; b.pq = [...b.q];
      this.ghostFire(b, dt);
    }
    for (const s of this.structs) if (s.alive && !s.off && s.brain.target) {
      const t = sim.get(s.brain.target);
      if (t?.alive) { const d = sub(t.p, s.p); if (len(d) > 1) { s.q = qlook(d); s.pq = s.q; s.netFire = true; this.ghostFire(s, dt); } }
    }
    for (const f of this.flags) if (f.state === 1) { const c = sim.get(f.by); if (c) f.p = [...c.p]; }
  }
  ghostFire(b, dt) {
    b.cd -= dt;
    if (!b.netFire || b.cd > 0 || this.phase !== 'play') return;
    const wk = b.kit[b.wi], w = W[wk]; if (!w) return;
    const t = b.brain.target && this.sim.get(b.brain.target);
    const d = t ? norm(sub(this.sim.lead(b.p, b.v, t, w.speed), b.p)) : fwd(b.q);
    this.sim.shoot(b, wk, d, { ghost: true, spread: t ? 0.03 : 0 });
    b.cd = w.cd * (t && !w.auto ? 1.05 : 1);
  }
}
