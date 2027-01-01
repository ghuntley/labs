// Wire format and the hub-hosted battle. Shared by browser and hub; no DOM.
import { Sim, OP, DEAD, ALIVE, DOWN } from './sim.js';
import { T } from './tuning.js';
import { CLASSES, WEAPONS, VEHICLES, FLEET, WID } from './data.js';
import { BX, BZ, getMap } from './map.js';
import { clamp, TAU } from './util.js';

export const MODE = 'conquest-v1';
export const SEATS = 8;
export const MAX_OPS = 8;
export const MAX_LIVE = 4;          // battles simulated at once across the hub
export const N_MEN = T.teamSize * 2, N_VEH = FLEET.length * 2;
const N_PIECES = () => getMap().pieces.length;

const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const D = new Uint8Array(128); for (let i = 0; i < 64; i++) D[A.charCodeAt(i)] = i;
const c1 = v => A[clamp(Math.round(v) || 0, 0, 63)];
const c2 = v => { v = clamp(Math.round(v) || 0, 0, 4095); return A[v >> 6] + A[v & 63]; };
const r1 = (s, i) => D[s.charCodeAt(i) & 127];
const r2 = (s, i) => (D[s.charCodeAt(i) & 127] << 6) | D[s.charCodeAt(i + 1) & 127];
// 12 bits across 400 m: about 10 cm
const qx = x => (x + 200) * 10.2, ux = q => q / 10.2 - 200;
export const qyaw = (a, n = 64) => ((Math.round(a / TAU * n) % n) + n) % n;
const uyaw = (q, n = 64) => q / n * TAU;
const q1 = v => Math.round(v * 10) / 10;

// ---------------------------------------------------------------- client -> hub
const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const X = v => int(v, -BX * 10 - 400, BX * 10 + 400), Y = v => int(v, -200, 1500), Z = v => int(v, -BZ * 10 - 400, BZ * 10 + 400);
const man = v => int(v, 0, N_MEN - 1), veh = v => int(v, 0, N_VEH - 1), wid = v => int(v, 0, WEAPONS.length - 1);
// Each op on the wire is [op, ...args]; positions travel in decimetres.
const SHAPES = {
  [OP.SPAWN]: [v => int(v, 0, CLASSES.length - 1), v => int(v, 0, 7 + N_VEH)],
  [OP.HIT]: [man, v => int(v, 0, 63), wid, v => int(v, 1, 400), v => int(v, 0, 3)],
  [OP.VHIT]: [veh, wid, v => int(v, 1, 400)],
  [OP.BLAST]: [wid, X, Y, Z],
  [OP.SMASH]: [v => int(v, 0, N_PIECES() - 1), wid],
  [OP.GADGET]: [X, Y, Z, v => int(v, 0, 255)],
  [OP.REVIVE]: [man, v => int(v, 0, 1)],
  [OP.ENTER]: [veh], [OP.EXIT]: [], [OP.GIVEUP]: [v => int(v, 0, 1)],
  [OP.ORDER]: [v => int(v, 0, 6)],
  [OP.BARRAGE]: [X, Z],
  [OP.BANDAGE]: [], [OP.REPAIR]: [veh], [OP.SPOT]: [man],
  [OP.SIDE]: [v => int(v, 0, 1)],
};
export function validOp(c) {
  if (!Array.isArray(c) || !int(c[0], 0, 15)) return false;
  const sh = SHAPES[c[0]];
  if (c.length !== sh.length + 1) return false;
  for (let i = 0; i < sh.length; i++) if (!sh[i](c[i + 1])) return false;
  return true;
}
const ci = (v, a, b) => clamp(Math.round(v) || 0, a, b);
const ex = v => ci(v * 10, -BX * 10 - 400, BX * 10 + 400), ey = v => ci(v * 10, -200, 1500), ez = v => ci(v * 10, -BZ * 10 - 400, BZ * 10 + 400);
export function encodeOp(op, a = 0, b = 0, c = 0, d = 0, e = 0) {
  switch (op) {
    case OP.SPAWN: case OP.REVIVE: return [op, a, b];
    case OP.HIT: return [op, a, b, c, ci(d, 1, 400), e & 3];
    case OP.VHIT: return [op, a, c, ci(d, 1, 400)];
    case OP.BLAST: return [op, c, ex(a), ey(b), ez(d)];
    case OP.SMASH: return [op, a, c];
    case OP.GADGET: return [op, ex(a), ey(b), ez(d), qyaw(e, 256)];
    case OP.EXIT: case OP.BANDAGE: return [op];
    case OP.BARRAGE: return [op, ex(a), ez(b)];
    default: return [op, a];
  }
}
export function runOp(sim, s, c) {
  const [op, a, b, k, d, e] = c;
  switch (op) {
    case OP.VHIT: return sim.cmd(s, op, a, 0, b, k);
    case OP.BLAST: return sim.cmd(s, op, b / 10, k / 10, a, d / 10);
    case OP.SMASH: return sim.cmd(s, op, a, 0, b);
    case OP.GADGET: return sim.cmd(s, op, a / 10, b / 10, 0, k / 10, uyaw(d, 256));
    case OP.BARRAGE: return sim.cmd(s, op, a / 10, b / 10);
    default: return sim.cmd(s, op, a, b, k, d, e);
  }
}

// pose: [life, x, y, z, yaw 0..1023, pitch -64..64, flags, act|actN<<4, turret yaw, speed*4, side pref]
export const PF = { guard: 1, crouch: 2, sprint: 4, alt: 8, veh: 16 };
const POSE = [[0, 63], [-2200, 2200], [-200, 1500], [-1700, 1700], [0, 1023], [-64, 64], [0, 31], [0, 63], [0, 1023], [-200, 200], [0, 3]];
export function encodePose(o) {
  return [o.life & 63, ci(o.x * 10, -2200, 2200), ey(o.y), ci(o.z * 10, -1700, 1700), qyaw(o.yaw, 1024), ci(o.pitch / 1.6 * 64, -64, 64), o.flags & 31, (o.act & 15) | ((o.actN & 3) << 4), qyaw(o.tyaw || 0, 1024), ci((o.speed || 0) * 4, -200, 200), o.side & 3];
}
const plain = (o, n) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === n;
export function validPacket(s, prev) {
  if (!plain(s, 4) || !Object.hasOwn(s, 'r') || !Object.hasOwn(s, 'p') || !Object.hasOwn(s, 'n') || !Object.hasOwn(s, 'q')) return false;
  if (!int(s.r, 0, 1e6) || !Array.isArray(s.p) || s.p.length !== POSE.length) return false;
  for (let i = 0; i < POSE.length; i++) if (!int(s.p[i], POSE[i][0], POSE[i][1])) return false;
  const last = prev?.n ?? 0;
  return Array.isArray(s.q) && s.q.length <= MAX_OPS && int(s.n, last, 1e9) && s.n >= s.q.length && s.q.every(validOp);
}
// Cosmetic only: a projectile someone loosed, so others can see it fly. [w, x,y,z dm, vx,vy,vz dm/s]
export function validEvent(e, prev) {
  return plain(e, 2) && Object.hasOwn(e, 'n') && Object.hasOwn(e, 'e') && int(e.n, (prev?.n ?? 0) + 1, 1e9) && Array.isArray(e.e) && e.e.length === 7 &&
    wid(e.e[0]) && X(e.e[1]) && Y(e.e[2]) && Z(e.e[3]) && int(e.e[4], -1500, 1500) && int(e.e[5], -1500, 1500) && int(e.e[6], -1500, 1500);
}
export const encodeShot = p => [p.w, ex(p.x), ey(p.y), ez(p.z), ci(p.vx * 10, -1500, 1500), ci(p.vy * 10, -1500, 1500), ci(p.vz * 10, -1500, 1500)];

// ---------------------------------------------------------------- hub -> client
const EV = ['kill', 'dead', 'hurt', 'score', 'boom', 'shot', 'revive', 'taken', 'neutral', 'gadget', 'barrage', 'order', 'enter', 'exit', 'wreck', 'vhurt', 'block', 'parry', 'guardbreak', 'supplied', 'wind', 'end', 'round', 'spawn'];
const FIELDS = {
  kill: 's by w f kx kz', dead: 's', hurt: 's by amt w f', score: 's key pts', boom: 'x y z w by', shot: 'by w x y z vx vy vz', revive: 's by', taken: 'p team', neutral: 'p team',
  gadget: 's c x y z', barrage: 's team x z', order: 's q o', enter: 's v', exit: 's v', wreck: 'v by x y z', vhurt: 'v by amt', block: 's by w', parry: 's by', guardbreak: 's by',
  supplied: 's', wind: 's to', end: 'w', round: 'r', spawn: 's',
};
for (const k in FIELDS) FIELDS[k] = FIELDS[k].split(' ');
const EVI = Object.fromEntries(EV.map((k, i) => [k, i]));
export function packEvent(e) { const i = EVI[e.type]; if (i === undefined) return null; return [e.n, i, ...FIELDS[e.type].map(f => q1(e[f] ?? 0))]; }
export function unpackEvent(a) { const type = EV[a[1]]; if (!type) return null; const e = { type, n: a[0] }; FIELDS[type].forEach((f, i) => { e[f] = a[i + 2]; }); return e; }

const MAN = 11;
export function encodeMen(sim) {
  let out = '';
  for (const s of sim.men) {
    const fl = (s.guard ? 1 : 0) | (s.alt ? 2 : 0) | (s.markT > 0 ? 4 : 0) | (s.sprint ? 8 : 0) | (s.crouch ? 16 : 0) | (s.shieldT > 0 ? 32 : 0);
    out += c2(qx(s.x)) + c2(qx(s.z)) + c1(qyaw(s.yaw)) + c1(s.st | (s.cls << 2) | ((s.actN & 1) << 5)) + c1(s.act | ((s.actN >> 1) << 4)) + c1(fl) + c1(Math.ceil(s.hp / s.maxHp * 63)) + c1(s.life) + c1(s.veh + 1);
  }
  return out;
}
export function decodeMan(str, i, o) {
  const k = i * MAN, b = r1(str, k + 5), c = r1(str, k + 6), fl = r1(str, k + 7);
  o.x = ux(r2(str, k)); o.z = ux(r2(str, k + 2)); o.yaw = uyaw(r1(str, k + 4));
  o.st = b & 3; o.cls = Math.min(CLASSES.length - 1, (b >> 2) & 7); o.act = c & 15; o.actN = (b >> 5) | ((c >> 4) << 1);
  o.guard = !!(fl & 1); o.alt = !!(fl & 2); o.markT = fl & 4 ? 1 : 0; o.sprint = !!(fl & 8); o.crouch = !!(fl & 16); o.shieldT = fl & 32 ? 1 : 0;
  o.maxHp = CLASSES[o.cls].hp; o.hp = r1(str, k + 8) / 63 * o.maxHp; o.life = r1(str, k + 9); o.veh = r1(str, k + 10) - 1;
  return o;
}
function encodeDead(dead) { let s = ''; for (let i = 0; i < dead.length; i += 6) { let v = 0; for (let b = 0; b < 6; b++) if (dead[i + b]) v |= 1 << b; s += A[v]; } return s; }
export function decodeDead(str, dead) { let ch = false; for (let i = 0; i < dead.length; i++) { const v = (r1(str, (i / 6) | 0) >> (i % 6)) & 1; if (dead[i] !== v) { dead[i] = v; ch = true; } } return ch; }

export function encodeWorld(sim, cache = {}) {
  if (cache.ver !== sim.world.version) { cache.ver = sim.world.version; cache.d = encodeDead(sim.world.dead); }
  // the scoreboard changes slowly; refresh it twice a second
  if (!cache.b || sim.clock - cache.bt > 1 || cache.round !== sim.round) { cache.bt = sim.clock; cache.round = sim.round; cache.b = sim.men.map(s => c2(s.k) + c1(s.d) + c2(s.score / 10)).join(''); }
  return {
    r: sim.round, t: Math.round(sim.t * 100) / 100, k: [Math.ceil(sim.tickets[0]), Math.ceil(sim.tickets[1]), sim.startTickets],
    o: sim.over ? [sim.winner, Math.round(sim.overT)] : 0,
    c: sim.points.map(p => [p.owner, Math.round(p.cap * 100), p.n[0], p.n[1]]),
    m: encodeMen(sim), b: cache.b, d: cache.d,
    v: sim.vehs.map(v => v.alive ? [q1(v.x), q1(v.y), q1(v.z), qyaw(v.yaw, 256), qyaw(v.tyaw, 256), Math.ceil(v.hp), v.driver, Math.round(v.speed), v.actN | (v.act2N << 2), Math.round(v.pitch * 100)] : [Math.ceil(v.respawnT)]),
    g: sim.gads.map(g => [g.id, g.k, q1(g.x), q1(g.y), q1(g.z), qyaw(g.yaw), g.team, Math.ceil(g.t)]),
    // per human: exact vitals
    h: sim.men.filter(s => s.seat).map(s => [s.seat, s.i, Math.ceil(s.hp), q1(s.y), (s.bleed ? 1 : 0) | (s.revBy >= 0 ? 2 : 0), Math.ceil(Math.max(0, s.st === DOWN ? s.downT : s.respawnT) * 10), s.score, s.k, s.d, s.a, s.rev, s.caps, s.best, s.killer, Math.round(s.pitch * 100), s.exitN || 0]),
    q: sim.squads.filter(q => q.men.some(s => s.seat)).map(q => [q.i, q.goal, q.order, Math.floor(q.renown), q.leader]),
  };
}
export function decodeBoard(str, i, o) { const k = i * 5; o.k = r2(str, k); o.d = r1(str, k + 2); o.score = r2(str, k + 3) * 10; }

// ---------------------------------------------------------------- hub side
const hosts = new WeakMap();
const running = new Set();
function load(now) { for (const h of running) if (now - h.seen > 15000 || h.closed) running.delete(h); return running.size; }

export function initial(seed, opts = {}) {
  const w = { on: 0, full: 0 };
  hosts.set(w, { seed, opts, sim: null, seats: new Map(), last: 0, acc: 0, pub: 0, seen: 0, ev: [], cache: {}, closed: false });
  return w;
}
export const hostOf = w => hosts.get(w);

function open(w, h, now) {
  if (h.sim) return true;
  if (load(now) >= (h.opts.maxLive ?? MAX_LIVE)) { w.full = 1; return false; }
  h.sim = new Sim({ seed: h.seed, live: true, tickets: h.opts.tickets ?? T.tickets, warmup: h.opts.warmup ?? 0 });
  h.last = h.seen = now; h.acc = 0; running.add(h); w.on = 1; w.full = 0;
  publish(w, h);
  return true;
}
function collect(h) {
  const sim = h.sim, hum = sim.men.filter(s => s.seat);
  const nearHuman = (x, z, r) => hum.some(s => s.st !== DEAD && Math.abs(s.x - x) < r && Math.abs(s.z - z) < r);
  for (const e of sim.events) {
    if (e.type === 'shot') {
      const W = WEAPONS[e.w];
      // thin out distant small arms; heavy shot always travels
      if (W.kind === 'shot' && (!nearHuman(e.x, e.z, 75) || (W.auto && (e.n & 1)))) continue;
      if (W.kind === 'lob' && !W.mounted && !nearHuman(e.x, e.z, 110)) continue;
    } else if (e.type === 'spawn' || e.type === 'dead') { if (!sim.men[e.s].seat && e.type === 'spawn') continue; }
    else if ((e.type === 'block' || e.type === 'guardbreak') && !sim.men[e.s].seat && !sim.men[e.by]?.seat) continue;
    else if (e.type === 'boom' && !WEAPONS[e.w].mounted && e.w !== WID.barrage && e.w !== WID.keg && !nearHuman(e.x, e.z, 130)) continue;
    const p = packEvent(e); if (p) h.ev.push([sim.clock, p]);
  }
  sim.events = [];
  let drop = 0; while (drop < h.ev.length && (sim.clock - h.ev[drop][0] > 0.7 || h.ev.length - drop > 90)) drop++;
  if (drop) h.ev.splice(0, drop);
}
function publish(w, h) { collect(h); Object.assign(w, encodeWorld(h.sim, h.cache)); w.e = h.ev.map(e => e[1]); w.n = h.sim.evN; }

export function presence(w, seats, now) {
  const h = hosts.get(w); h.seen = now;
  for (const id of [...h.seats.keys()]) if (!seats.some(s => s.seatId === id)) { h.seats.delete(id); h.sim?.removeHuman(id); }
  for (const s of seats) {
    let S = h.seats.get(s.seatId);
    if (!S) h.seats.set(s.seatId, S = { online: s.online, ack: 0, misc: 12, man: null });
    S.online = s.online;
    const m = h.sim?.bySeat(s.seatId);
    if (m) {
      m.online = s.online;
      // a dropped player's soldier steps off the field until they return
      if (!s.online && m.st !== DEAD) { if (m.veh >= 0) h.sim.leaveVehicle(m); m.st = DEAD; m.hp = 0; m.respawnT = 0; }
    }
  }
  if (!seats.length) { h.closed = true; running.delete(h); return; }
  if (!h.sim) open(w, h, now); else publish(w, h);
}

export function tick(w, now) {
  const h = hosts.get(w); h.seen = now;
  if (!h.sim) { if (now - h.pub > 3000) { h.pub = now; return open(w, h, now); } return false; }
  let any = false; for (const s of h.seats.values()) if (s.online) any = true;
  if (!any) { h.last = now; return false; }
  h.acc = Math.min(h.acc + Math.max(0, now - h.last) / 1000, 0.25); h.last = now;
  const dt = 1 / T.simHz; let n = 0;
  while (h.acc >= dt - 1e-6) { h.sim.step(dt); h.acc -= dt; n++; for (const s of h.seats.values()) s.misc = Math.min(12, s.misc + dt * 6); }
  if (n) collect(h);
  if (n && now - h.pub >= 90) { h.pub = now; publish(w, h); return true; }
  return false;
}

const FREE = new Set([OP.HIT, OP.VHIT, OP.SMASH]);
export function reduce(w, s, prev, { seatId, now }) {
  const h = hosts.get(w), S = h.seats.get(seatId);
  if (!S) return w;
  const fresh = clamp(s.n - S.ack, 0, s.q.length); S.ack = s.n;
  if (!h.sim) return w;
  const sim = h.sim, p = s.p;
  let m = sim.bySeat(seatId);
  if (!m) { m = sim.addHuman(seatId, '', p[10]); if (!m) return w; publish(w, h); }
  if (s.r !== sim.round) return w;
  // movement: only for the life the hub thinks is current
  if (p[0] === m.life && m.st !== DEAD) {
    const x = clamp(p[1] / 10, -BX, BX), y = p[2] / 10, z = clamp(p[3] / 10, -BZ, BZ), fl = p[6];
    const inVeh = !!(fl & PF.veh);
    if (inVeh === (m.veh >= 0)) {
      const jump = Math.hypot(x - m.x, z - m.z), el = Math.max(0.1, sim.clock - (S.at || 0));
      if (jump < 12 + el * 45 || S.at == null) {
        if (m.veh >= 0) {
          const v = sim.vehs[m.veh], V = VEHICLES[v.type];
          Object.assign(v, { x, y: V.air ? Math.min(y, V.ceiling + 15) : y, z, yaw: uyaw(p[4], 1024), tyaw: uyaw(p[8], 1024), speed: clamp(p[9] / 4, -10, V.speed * 1.5), pitch: V.air ? p[5] / 64 * 1.6 : 0 });
          m.x = x; m.y = v.y; m.z = z;
        } else {
          m.vx = clamp((x - m.x) / el, -20, 20); m.vz = clamp((z - m.z) / el, -20, 20);
          m.x = x; m.y = y; m.z = z;
        }
        m.yaw = uyaw(p[4], 1024); m.pitch = p[5] / 64 * 1.6;
        const guard = !!(fl & PF.guard) && m.st === ALIVE;
        if (guard && !m.guard) m.guardT = sim.t;
        m.guard = guard; m.crouch = !!(fl & PF.crouch); m.sprint = !!(fl & PF.sprint); m.alt = !!(fl & PF.alt);
        m.act = p[7] & 15; m.actN = p[7] >> 4;
      }
      S.at = sim.clock;
    }
  }
  if (fresh) {
    for (const c of s.q.slice(s.q.length - fresh)) {
      if (!FREE.has(c[0])) { if (S.misc < 1) continue; S.misc--; }
      if (c[0] === OP.SPAWN || c[0] === OP.EXIT || c[0] === OP.ENTER || c[0] === OP.SIDE) S.at = null;
      runOp(sim, m, c);
      if (c[0] === OP.SIDE) m = sim.bySeat(seatId) || m;
    }
    publish(w, h);
  }
  return w;
}
export function fault(w) {
  // Rebuild a battle that threw, keeping everyone's seat.
  const h = hosts.get(w); if (!h) return;
  const round = h.sim ? h.sim.round : 0;
  running.delete(h); h.sim = null; h.cache = {}; h.ev = [];
  for (const k of Object.keys(w)) delete w[k];
  w.on = 0; w.full = 0;
  h.faults = (h.faults || 0) + 1;
  if (h.faults > 3) { w.full = 1; h.closed = true; h.pub = Infinity; return; }
  if (open(w, h, h.seen)) { h.sim.round = round + 1; for (const s of h.seats.values()) s.at = null; publish(w, h); }
}
