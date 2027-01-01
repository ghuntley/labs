// The hub side of a live colony. Runs the same Colony the browser runs alone.
import { T, clamp } from './tuning.js';
import { Colony, FLAG, applyOp, encode } from './colony.js';
import { HALF } from './layout.js';

const sims = new WeakMap(); // private simulation behind each public room object
const BUDGET_MAX = 600, BUDGET_PER_SEC = 60;

export function initial(seed) {
  const w = { g: 0, on: 0 };
  sims.set(w, { seed: seed >>> 0, seats: new Map(), colony: null, last: 0, acc: 0, sent: 0, gen: 0 });
  return w;
}

function enlist(sim, id) {
  const s = sim.seats.get(id), m = sim.colony.add(id, { coat: s.coat });
  m.budget = 300;
  if (s.keep) { m.score = s.keep.score; m.banked = s.keep.banked; s.keep = null; }
  return m;
}

function activate(w, sim, now) {
  // Gather wherever the furthest roach has reached.
  let lead = 0;
  for (const s of sim.seats.values()) if (s.online && s.progress > lead) lead = s.progress;
  const stage = clamp(Math.floor(lead / 1000), 0, 3), frac = (lead % 1000) / 1000;
  sim.gen = (sim.gen % 900000) + 1;
  const c = (sim.colony = new Colony({ seed: (sim.seed + sim.gen * 7919) >>> 0, stage, live: true }));
  for (const [id, s] of sim.seats) { s.keep = null; if (s.online) enlist(sim, id); }
  c.enter(stage);
  c.stock = Math.min(c.goal - 1, Math.floor(frac * c.goal));
  c.cleared = stage;
  sim.last = now; sim.acc = 0; sim.sent = 0;
  w.g = sim.gen; w.on = 1;
  encode(c, w);
}

function deactivate(w, sim) {
  sim.colony = null;
  for (const k of Object.keys(w)) if (k !== 'g' && k !== 'on') delete w[k];
  w.on = 0;
  for (const s of sim.seats.values()) { s.progress = 0; s.keep = null; }
}

export function presence(w, seats, now) {
  const sim = sims.get(w);
  for (const id of [...sim.seats.keys()]) if (!seats.some(s => s.seatId === id)) { sim.seats.delete(id); sim.colony?.remove(id); }
  for (const { seatId, online } of seats) {
    let s = sim.seats.get(seatId);
    if (!s) {
      let coat = 0;
      while ([...sim.seats.values()].some(o => o.coat === coat)) coat++;
      sim.seats.set(seatId, (s = { coat: coat % 6, online, progress: 0, keep: null }));
    }
    s.online = online;
    if (sim.colony) {
      const m = sim.colony.members.get(seatId);
      if (!online && m) { s.keep = { score: m.score, banked: m.banked }; sim.colony.remove(seatId); }
      else if (online && !m) enlist(sim, seatId);
    }
  }
  const online = seats.filter(s => s.online).length;
  if (!sim.colony && online >= 2) activate(w, sim, now);
  else if (sim.colony && seats.length < 2) deactivate(w, sim);
  else if (sim.colony) encode(sim.colony, w);
}

export function reduce(w, s, prev, { seatId }) {
  const sim = sims.get(w), seat = sim?.seats.get(seatId);
  if (!seat) return w;
  const c = sim.colony;
  if (!c) { if (s.g === 0) seat.progress = s.s; return w; }
  // Stale packets from another colony or habitat are acknowledged and ignored.
  if (s.g !== w.g * 8 + c.stage) return w;
  const m = c.members.get(seatId);
  if (!m) return w;
  const f = s.f;
  c.pose(seatId, clamp(s.x / 10, -HALF, HALF), clamp(s.y / 10, 0, 80), clamp(s.z / 10, -HALF, HALF), s.a / 1000,
    { down: f & FLAG.down, out: f & FLAG.out, strong: f & FLAG.strong, royal: f & FLAG.royal });
  const fresh = Math.min(s.o.length, s.n - (prev?.n ?? 0));
  for (let i = s.o.length - fresh; i < s.o.length; i++) applyOp(c, seatId, s.o[i]);
  m.score = Math.min(T.maxScore, m.score);
  encode(c, w);
  return w;
}

export function tick(w, now) {
  const sim = sims.get(w), c = sim?.colony;
  if (!c) return false;
  sim.acc += clamp(now - sim.last, 0, 250) / 1000;
  sim.last = now;
  if (!c.members.size) { sim.acc = 0; return false; }
  const dt = 1 / T.serverStepHz;
  while (sim.acc >= dt) {
    sim.acc -= dt;
    for (const m of c.members.values()) m.budget = Math.min(BUDGET_MAX, m.budget + BUDGET_PER_SEC * dt);
    c.step(dt);
  }
  for (const m of c.members.values()) if (m.score > T.maxScore) m.score = T.maxScore;
  if (now - sim.sent < 100) return false;
  sim.sent = now;
  encode(c, w);
  return true;
}
