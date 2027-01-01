// Wire contract between pilots and the hub, and the hub-side room logic.
import { T } from './tuning.js';
import { R, OP, createBattle, addPilot, removePilot, startStage, step, command, pack } from './battle.js';

export const MODE = 'squadron-v1';
export const FLAG = { FIRE: 1, BOOST: 2, EVADE: 4, DOWN: 8, HURT: 16, BRAKE: 32 };
export const LIM = 8000;

const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const KEYS = ['p', 'f', 't', 'c', 'g', 'n', 'q'];

export function validCmd(c) {
  if (!Array.isArray(c) || c.length !== 3) return false;
  if (c[0] === OP.HIT) return int(c[1], 1, R.maxId) && int(c[2], 1, R.maxHit);
  if (c[0] === OP.DOWN) return c[1] === 0 && c[2] === 0;
  return false;
}
// p: x y z (m), yaw pitch roll (centirad), speed. f flags, t target id,
// c: [stage, phase, progress] of the sender's own battle, g: battle serial, n/q: commands.
export function validState(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s)) return false;
  if (Object.keys(s).length !== KEYS.length || !KEYS.every(k => Object.hasOwn(s, k))) return false;
  const { p, c, q } = s;
  if (!Array.isArray(p) || p.length !== 7 || !Array.isArray(c) || c.length !== 3 || !Array.isArray(q) || q.length > R.maxCmds) return false;
  const last = prev ? prev.n : 0;
  return int(p[0], -LIM, LIM) && int(p[1], -LIM, LIM) && int(p[2], -LIM, LIM) && int(p[3], -700, 700) && int(p[4], -700, 700) && int(p[5], -700, 700) && int(p[6], 0, 600) &&
    int(s.f, 0, 63) && int(s.t, 0, R.maxId) && int(c[0], 0, R.maxStage) && int(c[1], 0, 2) && int(c[2], 0, 60) && int(s.g, 0, 1e9) &&
    int(s.n, Math.max(last, q.length), last + q.length) && q.every(validCmd);
}
export const validEvent = (e, prev) => e !== null && typeof e === 'object' && !Array.isArray(e) && Object.keys(e).length === 2 &&
  int(e.n, (prev?.n ?? 0) + 1, 1e9) && int(e.m, 0, R.maxId);

// ---------------------------------------------------------------- hub room
// The room sleeps while one pilot flies alone; that pilot simulates locally.
// A second pilot wakes a shared battle that continues the senior pilot's progress.
const hidden = new WeakMap();

export function initial(seed) {
  const w = { on: 0, b: null };
  hidden.set(w, { seed, seats: [], claims: new Map(), battle: null, last: 0, acc: 0, pub: 0, gen: 0 });
  return w;
}

function publish(w, h) { w.b = pack(h.battle); w.b.g = h.gen * 1000 + (h.battle.serial % 1000); }

export function presence(w, seats, now) {
  const h = hidden.get(w); if (!h) return;
  h.seats = seats;
  for (const k of [...h.claims.keys()]) if (!seats.some(s => s.seatId === k)) h.claims.delete(k);
  const online = seats.filter(s => s.online);
  if (!h.battle && online.length >= 2) {
    h.wakeAt ||= now + 1500;
    wake(w, h, now);
  } else if (!h.battle) h.wakeAt = 0;
  else if (h.battle && online.length < 2) {
    // hand control back; remember where the battle stood
    const b = h.battle;
    for (const s of seats) h.claims.set(s.seatId, [b.n, b.st >= 3 ? 0 : b.ph, b.st >= 3 ? 0 : Math.min(60, b.prog)]);
    h.battle = null; w.on = 0; w.b = null; return;
  }
  if (h.battle) {
    for (const p of [...h.battle.pilots]) if (!seats.some(s => s.seatId === p.seat)) removePilot(h.battle, p.seat);
    for (const s of seats) { const p = addPilot(h.battle, s.seatId); p.on = s.online; if (!s.online) p.alive = false; }
    publish(w, h);
  }
}

// Start once the longest-seated pilot has said where they are.
function wake(w, h, now) {
  const online = h.seats.filter(s => s.online);
  if (h.battle || online.length < 2) return false;
  let lead = h.claims.get(online[0].seatId);
  if (!lead && now < h.wakeAt) return false;
  lead ||= online.map(s => h.claims.get(s.seatId)).find(Boolean) || [0, 0, 0];
  h.battle = createBattle((h.seed + ++h.gen * 7919) >>> 0, lead[0]);
  for (const s of h.seats) addPilot(h.battle, s.seatId).on = s.online;
  startStage(h.battle, lead[0], lead[1], lead[2]);
  h.last = now; h.acc = 0; h.wakeAt = 0; w.on = 1; publish(w, h);
  return true;
}

export function tick(w, now) {
  const h = hidden.get(w); if (!h) return false;
  if (!h.battle) return h.wakeAt ? wake(w, h, now) : false;
  const dt = 1 / T.hubStepHz;
  h.acc = Math.min(0.5, h.acc + Math.max(0, now - h.last) / 1000); h.last = now;
  while (h.acc >= dt) { step(h.battle, dt); h.acc -= dt; }
  if (now - h.pub < 1000 / T.hubPublishHz - 5) return false;
  h.pub = now; publish(w, h); return true;
}

export function forward(yaw, pitch, out = [0, 0, 0]) {
  const c = Math.cos(pitch); out[0] = -Math.sin(yaw) * c; out[1] = Math.sin(pitch); out[2] = -Math.cos(yaw) * c; return out;
}

export function reduce(w, s, prev, { seatId, now = 0 }) {
  const h = hidden.get(w); if (!h) return w;
  if (!h.battle) { h.claims.set(seatId, s.c); if (h.wakeAt) wake(w, h, now); return w; }
  const b = h.battle, p = b.pilots.find(q => q.seat === seatId); if (!p) return w;
  const f = forward(s.p[3] / 100, s.p[4] / 100);
  p.x = s.p[0]; p.y = s.p[1]; p.z = s.p[2]; p.vx = f[0] * s.p[6]; p.vy = f[1] * s.p[6]; p.vz = f[2] * s.p[6];
  p.alive = !(s.f & FLAG.DOWN); p.hurt = !!(s.f & FLAG.HURT);
  const last = prev ? prev.n : 0;
  if (s.g === h.gen * 1000 + (b.serial % 1000)) for (const c of s.q.slice(Math.max(0, last - s.n + s.q.length))) command(b, seatId, c);
  return w;
}
