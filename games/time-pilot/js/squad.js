// Wire format and the hub-side squadron. Shared by the browser and the hub.
import { T, clamp } from './tuning.js';
import { World, PHASES, EV, BOSS_ID } from './world.js';

export const MODE = 'squadron-v1';
export const LIMIT = 9_999_999;
export const MAX_STAGE = 999;
export const FLAG = { alive: 1, fire: 2, roll: 4, over: 8, out: 16, mercy: 32 };
export const OP = { hit: 0, boss: 1, pop: 2, rescue: 3, down: 4, up: 5 };
export const MAX_AMT = 31;
export const MAX_OP = (MAX_AMT * 10000 + 9999) * 8 + 7;
export const packOp = (type, id = 0, amt = 1) => (clamp(amt, 1, MAX_AMT) * 10000 + id) * 8 + type;
export const unpackOp = c => ({ type: c % 8, id: Math.floor(c / 8) % 10000, amt: Math.floor(c / 80000) });

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const KEYS = ['g', 'x', 'y', 'a', 'f', 's', 'n', 'o'];

// g: squadron generation (0 = flying alone). s: progress while alone, score in a squadron.
// n: number of ops issued so far; o: the newest of them, resent until acknowledged.
export function validPacket(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s) || Object.keys(s).length !== KEYS.length) return false;
  for (const k of KEYS) if (!Object.hasOwn(s, k)) return false;
  if (!int(s.g, 0, 1e6) || !int(s.x, -LIMIT, LIMIT) || !int(s.y, -LIMIT, LIMIT) || !int(s.a, -3142, 3142) ||
      !int(s.f, 0, 63) || !int(s.s, 0, T.maxScore) || !Array.isArray(s.o) || s.o.length > T.maxOpsPerPacket) return false;
  const last = prev?.n ?? 0;
  if (!int(s.n, last, LIMIT) || s.n < s.o.length) return false;
  for (const c of s.o) {
    if (!int(c, 80000, MAX_OP) || c % 8 > OP.up) return false;
  }
  return true;
}
export const packProgress = (stage, frac) => Math.min(MAX_STAGE, stage) * 1000 + clamp(Math.round(frac * 200), 0, 200);

const R = Math.round;
const sims = new WeakMap(); // private simulation per public room object

export function initial(seed) {
  const w = { g: 0, on: 0, crew: [] };
  sims.set(w, { seed, seats: new Map(), world: null, last: 0, acc: 0, sent: 0, gen: 0 });
  return w;
}

function roster(w, sim) {
  w.crew = [...sim.seats].map(([id, s]) => {
    const p = sim.world?.pilots.get(id);
    return [id, s.coat, p ? p.score : 0, p ? p.saves : 0, p ? (p.alive ? 1 : p.out ? 2 : 0) : 1];
  });
}

function enlist(sim, id) {
  const w = sim.world, s = sim.seats.get(id);
  const ang = s.coat * 1.7;
  const p = w.addPilot(id, w.anchor.x + Math.cos(ang) * 90, w.anchor.y + Math.sin(ang) * 90);
  p.budget = 40; p.joined = false;
  return p;
}

function activate(w, sim, now) {
  // Follow whoever has flown furthest.
  let lead = 0;
  for (const s of sim.seats.values()) if (s.online && s.progress > lead) lead = s.progress;
  const stage = Math.min(MAX_STAGE, Math.floor(lead / 1000)), frac = Math.min(200, lead % 1000) / 200;
  const world = new World({ seed: (sim.seed + sim.gen * 7919) >>> 0, stage, coop: true });
  sim.world = world;
  for (const [id, s] of sim.seats) if (s.online) enlist(sim, id);
  world.kills = Math.min(world.quota - 1, Math.floor(frac * world.quota));
  if (frac >= 1) { world.kills = world.quota; world.setPhase('warning'); }
  sim.gen++;
  sim.last = now; sim.acc = 0; sim.sent = 0;
  w.g = sim.gen; w.on = 1;
  encode(w, sim);
}

function deactivate(w, sim) {
  sim.world = null;
  for (const k of Object.keys(w)) if (!['g', 'on', 'crew'].includes(k)) delete w[k];
  w.on = 0;
  for (const s of sim.seats.values()) s.progress = 0;
}

export function presence(w, seats, now) {
  const sim = sims.get(w);
  for (const id of [...sim.seats.keys()]) {
    if (!seats.some(s => s.seatId === id)) { sim.seats.delete(id); sim.world?.removePilot(id); }
  }
  for (const { seatId, online } of seats) {
    let s = sim.seats.get(seatId);
    if (!s) {
      let coat = 0;
      while ([...sim.seats.values()].some(o => o.coat === coat)) coat++;
      sim.seats.set(seatId, (s = { coat, online, progress: 0 }));
    }
    s.online = online;
    if (sim.world) {
      const p = sim.world.pilots.get(seatId);
      if (!online && p) { s.carry = { score: p.score, saves: p.saves, alive: p.alive, out: p.out, revived: p.revived }; sim.world.removePilot(seatId); }
      else if (online && !p) {
        const q = enlist(sim, seatId);
        if (s.carry) Object.assign(q, s.carry);
        s.carry = null;
      }
    }
  }
  const online = seats.filter(s => s.online).length;
  if (!sim.world && online >= 2) activate(w, sim, now);
  else if (sim.world && seats.length < 2) deactivate(w, sim);
  else if (sim.world) encode(w, sim);
  roster(w, sim);
}

function apply(world, p, code) {
  const { type, id, amt } = unpackOp(code);
  switch (type) {
    case OP.hit:
    case OP.boss: {
      const dmg = Math.min(amt, Math.floor(p.budget));
      if (dmg <= 0) return;
      p.budget -= dmg;
      if (type === OP.boss) world.hit(p.id, BOSS_ID, dmg);
      else if (id !== BOSS_ID) world.hit(p.id, id, dmg);
      return;
    }
    case OP.pop: if (p.budget >= 1 && world.popShot(p.id, id)) p.budget -= 1; return;
    case OP.rescue: {
      const c = world.chutes.find(c => c.id === id);
      if (c && p.alive && Math.hypot(c.x - p.x, c.y - p.y) < 400) world.rescue(p.id, id);
      return;
    }
    case OP.down: world.down(p.id, amt === 2); return;
    case OP.up: if (!p.alive) world.up(p.id); return;
  }
}

export function reduce(w, s, prev, { seatId, now }) {
  const sim = sims.get(w);
  const seat = sim.seats.get(seatId);
  if (!seat) return w;
  if (!sim.world) {
    if (s.g === 0) seat.progress = s.s;
    return w;
  }
  if (s.g !== w.g) return w;
  const world = sim.world, p = world.pilots.get(seatId);
  if (!p) return w;
  // Keep reported positions near the squadron.
  let x = s.x, y = s.y;
  const dx = x - world.anchor.x, dy = y - world.anchor.y, d = Math.hypot(dx, dy), max = T.tetherHardRadius + 250;
  if (d > max) { x = world.anchor.x + (dx / d) * max; y = world.anchor.y + (dy / d) * max; }
  const gap = p.at ? clamp((now - p.at) / 1000, 0.05, 0.5) : 0;
  if (gap && p.joined) {
    p.vx = clamp((x - p.x) / gap, -600, 600); p.vy = clamp((y - p.y) / gap, -600, 600);
  }
  p.x = x; p.y = y; p.a = s.a / 1000; p.at = now; p.joined = true;
  const fresh = Math.min(s.o.length, s.n - (prev?.n ?? 0));
  for (let i = s.o.length - fresh; i < s.o.length; i++) apply(world, p, s.o[i]);
  encode(w, sim);
  return w;
}

export function tick(w, now) {
  const sim = sims.get(w);
  const world = sim?.world;
  if (!world) return false;
  sim.acc += Math.min(250, Math.max(0, now - sim.last)) / 1000;
  sim.last = now;
  const dt = 1 / T.serverStepHz;
  let any = false;
  for (const p of world.pilots.values()) {
    any = true;
    if (p.at && now - p.at > 600) { p.vx = 0; p.vy = 0; }
  }
  if (!any) { sim.acc = 0; return false; }
  while (sim.acc >= dt) {
    sim.acc -= dt;
    for (const p of world.pilots.values()) p.budget = Math.min(60, p.budget + 45 * dt);
    world.step(dt);
  }
  if (now - sim.sent < 100) return false;
  sim.sent = now;
  encode(w, sim);
  return true;
}

function encode(w, sim) {
  const world = sim.world;
  const ax = R(world.anchor.x), ay = R(world.anchor.y);
  w.t = R(world.time * 1000);
  w.st = world.stage; w.ph = PHASES.indexOf(world.phase); w.pt = R(world.phaseT * 100);
  w.k = world.kills; w.q = world.quota; w.ax = ax; w.ay = ay;
  const e = [];
  for (const m of world.enemies) {
    const f = (m.wind > 0 ? 1 : 0) | (m.flee ? 2 : 0) | (m.face < 0 ? 4 : 0) | (m.squad ? 8 : 0);
    e.push(m.id, m.k, R(m.x) - ax, R(m.y) - ay, R(m.a * 100), m.hp, f);
  }
  w.e = e;
  const s = [];
  for (const m of world.shots) s.push(m.id, m.k, R(m.x) - ax, R(m.y) - ay, R(m.vx), R(m.vy));
  w.s = s;
  const c = [];
  for (const m of world.chutes) c.push(m.id, R(m.x) - ax, R(m.y) - ay, m.owner);
  w.c = c;
  const b = world.boss;
  w.b = b ? [R(b.x) - ax, R(b.y) - ay, b.face, b.hp, b.max, (b.wind > 0 ? 1 : 0) | (b.enraged ? 2 : 0), b.atk, R(b.vx), R(b.vy)] : 0;
  w.n = world.evSeq;
  w.v = world.events.slice(-24).map(v => [v.n, EV[v.type], R(v.x) - ax, R(v.y) - ay, v.by, v.v, v.k]);
  roster(w, sim);
}
