// Wire format and the hub-side expedition. Shared by browser and hub; no DOM.
import { Realm, encode, PROG_MAX, blankProg } from './realm.js';
import { W, H, world } from './world.js';
import { T } from './tuning.js';

export const MODE = 'tide-v1';
export const SEATS = 4;
export const OP = { HIT: 0, KEY: 1, FLIP: 2, PAD: 3, BURST: 4, PERFECT: 5, REVIVED: 6, LEDGER: 7 };
export const PST = ['move', 'dash', 'slash', 'shoot', 'hurt', 'heal', 'down', 'dead', 'fall'];
export const MAX_OPS = 6, MAX_HIT = 600; // tenths
export const ALONE_MS = 6000;
const LEDGER = ['keys', 'clr', 'bosses', 'sw', 'pads'];
export const packLedger = p => LEDGER.map(k => p[k] & PROG_MAX[k]);
export const unpackLedger = a => Object.fromEntries(LEDGER.map((k, i) => [k, a[i] & PROG_MAX[k]]));

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const arr = (a, n) => Array.isArray(a) && a.length === n;

export function validOp(c) {
  if (!Array.isArray(c) || !c.length) return false;
  switch (c[0]) {
    case OP.HIT: return c.length === 6 && int(c[1], 0, 99999) && int(c[2], 1, MAX_HIT) && int(c[3], 0, 255) && int(c[4], 0, 40) && int(c[5], 0, 7);
    case OP.KEY: return c.length === 2 && int(c[1], 0, world.keys.length - 1);
    case OP.FLIP: return c.length === 2 && int(c[1], 0, world.switches.length - 1);
    case OP.PAD: return c.length === 2 && int(c[1], 0, world.pads.length - 1);
    case OP.BURST: case OP.PERFECT: return c.length === 1;
    case OP.REVIVED: return c.length === 2 && int(c[1], 1, 1e9);
    case OP.LEDGER: return c.length === 6 && LEDGER.every((k, i) => int(c[i + 1], 0, PROG_MAX[k]));
    default: return false;
  }
}
// g: generation the ops belong to. p: [x*20, z*20, angle 0..255, state, hp, maxHp, act, actN, revive%]
export function validPacket(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== 4) return false;
  for (const k of ['g', 'p', 'n', 'q']) if (!Object.hasOwn(s, k)) return false;
  const p = s.p;
  if (!int(s.g, 0, 1e6) || !arr(p, 9)) return false;
  if (!int(p[0], 0, W * 20) || !int(p[1], 0, H * 20) || !int(p[2], 0, 255) || !int(p[3], 0, PST.length - 1) || !int(p[4], 0, 20) || !int(p[5], 1, 20) ||
      !int(p[6], 0, 7) || !int(p[7], 0, 255) || !int(p[8], 0, 100)) return false;
  const last = prev?.n ?? 0;
  if (!Array.isArray(s.q) || s.q.length > MAX_OPS || !int(s.n, last, 1e9) || s.n < s.q.length) return false;
  return s.q.every(validOp);
}
// cosmetic: [counter, kind, x, z, angle, extra]
export function validEvent(e, prev) {
  return e !== null && typeof e === 'object' && !Array.isArray(e) && Object.keys(e).length === 2 && int(e.n, (prev?.n ?? 0) + 1, 1e9) &&
    arr(e.e, 5) && int(e.e[0], 0, 5) && int(e.e[1], 0, W * 20) && int(e.e[2], 0, H * 20) && int(e.e[3], 0, 255) && int(e.e[4], 0, 63);
}

// ------------------------------------------------------------------ hub
const sims = new WeakMap();
export function initial(seed) {
  const w = { on: 0, gen: 0, own: 0, led: packLedger(blankProg()), crew: [] };
  sims.set(w, { seed, seats: new Map(), realm: null, last: 0, acc: 0, pub: 0, seeded: false });
  return w;
}
const online = sim => [...sim.seats].filter(([, s]) => s.online);

function crew(w, sim) { w.crew = [...sim.seats].map(([id, s]) => [id, s.look]); }

function activate(w, sim, now) {
  const r = new Realm({ seed: (sim.seed + w.gen * 7919) >>> 0, prog: unpackLedger(w.led), coop: true });
  sim.realm = r; sim.last = now; sim.acc = 0; sim.alone = 0;
  w.gen++; w.on = 1;
  for (const [id, s] of sim.seats) if (s.pos) enlist(sim, id, s);
  publish(w, sim);
}
function enlist(sim, id, s) {
  const p = sim.realm.players.get(id) || sim.realm.addPlayer(id, s.pos.x, s.pos.z);
  Object.assign(p, s.pos);
  if (!s.online) p.alive = false;
  return p;
}
function deactivate(w, sim) {
  w.led = packLedger(sim.realm.prog);
  sim.realm = null; w.on = 0; w.gen++;
  for (const k of ['t', 'g', 'c', 'n', 'f', 'a', 'e']) delete w[k];
  sim.alone = 0;
  const rest = online(sim);
  if (rest.length) w.own = rest[0][0]; else sim.seeded = false;
}
function publish(w, sim) {
  const r = sim.realm;
  r.events = r.events.filter(e => r.t - e.t < 2);
  Object.assign(w, encode(r));
  w.led = w.g;
}

export function presence(w, seats, now) {
  const sim = sims.get(w);
  for (const id of [...sim.seats.keys()]) if (!seats.some(s => s.seatId === id)) { sim.seats.delete(id); sim.realm?.removePlayer(id); }
  for (const s of seats) {
    let S = sim.seats.get(s.seatId);
    if (!S) {
      const used = new Set([...sim.seats.values()].map(o => o.look));
      let look = 0; while (used.has(look)) look++;
      sim.seats.set(s.seatId, S = { online: s.online, look, pos: null, ack: 0, misc: 8, perfectT: -9 });
      if (!w.own) w.own = s.seatId;
    }
    S.online = s.online;
    if (sim.realm && S.pos) enlist(sim, s.seatId, S);
  }
  const n = online(sim).length;
  if (!sim.realm && n >= 2 && sim.seeded) activate(w, sim, now);
  // a dropped link keeps its seat for a while; hold the shared fight open briefly for it
  else if (sim.realm && sim.seats.size <= 1) deactivate(w, sim);
  sim.alone = sim.realm && n <= 1 ? (sim.alone || now) : 0;
  if (!sim.realm && n >= 1 && !sim.seats.get(w.own)?.online) { w.own = online(sim)[0][0]; sim.seeded = false; }
  crew(w, sim);
}

export function tick(w, now) {
  const sim = sims.get(w);
  if (!sim.realm) return false;
  if (sim.alone && now - sim.alone > ALONE_MS) { sim.alone = 0; deactivate(w, sim); return true; }
  sim.acc += Math.min(250, Math.max(0, now - sim.last)) / 1000; sim.last = now;
  const dt = 1 / T.realmHz;
  let n = 0;
  while (sim.acc >= dt && n < 5) { sim.realm.step(dt); sim.acc -= dt; n++; for (const s of sim.seats.values()) s.misc = Math.min(8, s.misc + dt * 4); }
  if (n && now - sim.pub >= 95) { sim.pub = now; publish(w, sim); return true; }
  return false;
}

export function reduce(w, s, prev, { seatId, now }) {
  const sim = sims.get(w), S = sim.seats.get(seatId);
  if (!S) return w;
  const [x, z, , st, hp] = s.p, state = PST[st];
  S.pos = { x: x / 20, z: z / 20, alive: state !== 'down' && state !== 'dead', down: state === 'down', low: hp <= 1 };
  const fresh = Math.min(s.q.length, s.n - S.ack);
  S.ack = s.n;
  const ops = fresh > 0 ? s.q.slice(s.q.length - fresh) : [];
  if (!sim.realm) {
    for (const c of ops) if (c[0] === OP.LEDGER && seatId === w.own) {
      // the lone founder's word is the ledger; it only ever grows
      w.led = sim.seeded ? w.led.map((v, i) => v | c[i + 1]) : c.slice(1);
      sim.seeded = true;
    }
    if (sim.seeded && online(sim).length >= 2) activate(w, sim, now);
    return w;
  }
  const r = sim.realm, p = enlist(sim, seatId, S);
  if (s.g !== w.gen) return w;
  for (const c of ops) {
    if (c[0] === OP.HIT) { if (p.alive || state === 'down') r.damage(seatId, c[1], c[2] / 10, (c[3] / 256) * Math.PI * 2, c[4], c[5]); continue; }
    if (S.misc < 1) continue;
    S.misc--;
    switch (c[0]) {
      case OP.KEY: r.takeKey(seatId, c[1]); break;
      case OP.FLIP: r.flip(seatId, c[1]); break;
      case OP.PAD: r.touchPad(seatId, c[1]); break;
      case OP.BURST: r.burst(seatId); break;
      case OP.PERFECT: if (r.t - S.perfectT > 1) { S.perfectT = r.t; r.perfect(seatId); } break;
      case OP.REVIVED: { const h = r.players.get(c[1]); if (h && c[1] !== seatId && Math.hypot(h.x - p.x, h.z - p.z) < 8) r.emit('revived', { by: c[1], to: seatId, x: p.x, z: p.z }); break; }
    }
  }
  if (ops.length) publish(w, sim);
  return w;
}
