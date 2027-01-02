// Trainspotting: two live worlds.
// crew-v1: each player follows their own story. The hub keeps the crew's shared kitty,
// rate-limits help and now and then calls a round that the crew chips in to together.
// fives-v1: a drop-in five-a-side match refereed here with the same rules as offline play.
import * as R from '../../games/trainspotting/js/play/fives-rules.js';
import { MODE, LIVE, NET, validCrew, validFives, decodeFives, validEvent } from '../../games/trainspotting/js/play/wire.js';

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const exact = (o, k) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === k.length && k.every(x => Object.hasOwn(o, x));
const bump = (v, n = 1) => Math.min(NET.max, v + n);
const guard = (fn, fallback) => (w, ...rest) => { try { return fn(w, ...rest); } catch { return fallback(w); } };

// ------------------------------------------------------------ crew
function credit(w, n, now) {
  if (w.until > now) return;
  w.kitty = Math.min(NET.goal, w.kitty + n);
  if (w.kitty >= NET.goal) { w.boosts = bump(w.boosts); w.until = now + NET.boostMs; }
}
function settle(w, now, won) {
  w.shout = { n: w.shout.n, live: false, end: 0, need: 0, by: [], won };
  if (won) { w.rounds = bump(w.rounds); credit(w, 8, now); }
  w.next = now + NET.shoutEveryMs;
}
const crew = {
  initial: () => ({ seats: [], kitty: 0, boosts: 0, until: 0, aids: 0, aidBy: 0, cleared: 0, rounds: 0, next: 0, shout: { n: 0, live: false, end: 0, need: 0, by: [], won: false } }),
  presence: guard((w, seats, now) => {
    w.seats = w.seats.filter(p => seats.some(s => s.seatId === p.seatId));
    for (const { seatId, online } of seats) {
      const p = w.seats.find(q => q.seatId === seatId);
      if (p) p.on = online; else if (w.seats.length < NET.crew) w.seats.push({ seatId, on: online, aid: 0, deed: 0, clear: 0 });
    }
    if (!w.next) w.next = now + NET.shoutEveryMs / 2;
  }, () => undefined),
  tick: guard((w, now) => {
    let changed = false;
    if (w.until && now >= w.until) { w.until = 0; w.kitty = 0; changed = true; }
    if (w.shout.live && now >= w.shout.end) { settle(w, now, w.shout.by.length >= w.shout.need); changed = true; }
    else if (!w.shout.live && w.next && now >= w.next) {
      const n = w.seats.filter(p => p.on).length;
      if (n >= 2) { w.shout = { n: bump(w.shout.n), live: true, end: now + NET.shoutMs, need: Math.ceil(n / 2), by: [], won: false }; changed = true; }
      else w.next = now + NET.shoutEveryMs / 3;
    }
    return changed;
  }, () => false),
  reduce: guard((w, s, prev, { seatId, now }) => {
    const me = w.seats.find(p => p.seatId === seatId);
    if (!me) return w;
    if (prev) { // the first sample from a seat is only a baseline
      if (s.d > prev.d && now >= me.deed) { me.deed = now + 1500; credit(w, Math.min(2, s.d - prev.d), now); }
      if (s.f > prev.f && now >= me.clear) { me.clear = now + 10000; w.cleared = bump(w.cleared); credit(w, 4, now); }
      if (s.k > prev.k && now >= me.aid) { me.aid = now + NET.aidMs - 1000; w.aids = bump(w.aids); w.aidBy = seatId; credit(w, 2, now); }
    }
    if (w.shout.live && s.o === w.shout.n && !w.shout.by.includes(seatId) && w.shout.by.length < NET.crew) {
      w.shout.by.push(seatId);
      if (w.shout.by.length >= w.shout.need) settle(w, now, true);
    }
    return w;
  }, w => w),
};

// ------------------------------------------------------------ fives
const STEP = 50, MAX_CATCHUP = 5, sims = new WeakMap();
const fresh = seed => R.createMatch({ seed, seconds: NET.matchSec, endless: true, live: true });
function publish(out, sim) {
  Object.assign(out, R.snapshot(sim.m));
  // keep the last result so a late snapshot still carries it
  out.r = sim.result; return out;
}
function seatAll(sim) {
  const m = sim.m;
  for (const p of m.players) if (p.human && !sim.on.has(p.human)) { sim.kept.set(p.human, { team: p.team, goals: p.goals, steals: p.steals, passes: p.passes, round: m.round }); R.leave(m, p.human); }
  for (const id of sim.on) if (!R.slotOf(m, id)) {
    const k = sim.kept.get(id); sim.kept.delete(id);
    if ((k ? R.join(m, id, k.team) : -1) < 0) R.join(m, id);
    const p = R.slotOf(m, id); if (p && k && k.round === m.round) Object.assign(p, { goals: k.goals, steals: k.steals, passes: k.passes });
  }
}
const safe = (fn, fallback) => (out, ...args) => {
  const sim = sims.get(out);
  try { return fn(out, sim, ...args); } catch { sim.m = fresh(sim.seed); seatAll(sim); publish(out, sim); return fallback(out); }
};
const fives = {
  initial(seed) { const out = {}, sim = { seed, m: fresh(seed), last: 0, on: new Set(), kept: new Map(), result: null }; sims.set(out, sim); return publish(out, sim); },
  presence: safe((out, sim, seats) => {
    sim.on = new Set(seats.filter(s => s.online).map(s => s.seatId));
    seatAll(sim);
    for (const id of [...sim.kept.keys()]) if (!seats.some(s => s.seatId === id)) sim.kept.delete(id);
    publish(out, sim);
  }, () => undefined),
  tick: safe((out, sim, now) => {
    if (!sim.last) sim.last = now;
    const n = Math.min(MAX_CATCHUP, Math.floor((now - sim.last) / STEP));
    if (n <= 0) return false;
    sim.last = n === MAX_CATCHUP ? now : sim.last + n * STEP;
    for (let i = 0; i < n * 2; i++) for (const e of R.step(sim.m, STEP / 2000)) if (e.k === 'over') {
      const m = sim.m; sim.result = { n: m.round, s: m.score.slice(), p: m.players.filter(p => p.human).map(p => [p.human, p.team, R.points(m, p.human)]) };
    }
    publish(out, sim); return true;
  }, () => true),
  reduce: safe((out, sim, s, prev, { seatId }) => {
    const c = decodeFives(s, prev), p = R.slotOf(sim.m, seatId);
    if (p && c.warp !== p.warp) { c.kick = c.pass = c.tackle = false; }
    R.input(sim.m, seatId, c);
    return out;
  }, out => out),
};

const SAVE = { ch: 63, sc: 255, done: 2 ** 30 - 1, total: 10_000_000, best: 20000, live: 20000, started: 1 };
export const validSave = d => exact(d, Object.keys(SAVE)) && Object.entries(SAVE).every(([k, m]) => int(d[k], 0, m));

export function trainspotting() {
  const board = ({ score, stats }) => int(score, 0, 20000) && exact(stats, []);
  return {
    liveModes: { [MODE]: { max: NET.crew, validate: validCrew, validateEvent: validEvent, shared: crew }, [LIVE]: { max: NET.fives, validate: validFives, shared: fives } },
    boards: { [MODE]: board, [LIVE]: board },
    slots: { auto: { 1: validSave } },
  };
}
