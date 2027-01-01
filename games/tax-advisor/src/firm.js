// The shared firm: one referee for the live hub and for offline colleagues.
// Clients send verdicts; the referee checks them against the answer key.
import { F } from './tuning.js';
import { KEY } from './key.js';

export const CMD = { VERDICT: 0, PASS: 1, RESOLVE: 2 };
// Log kinds, read by clients to animate what happened.
export const LOG = { HIT: 0, MISS: 1, PASS: 2, ASSIST: 3, FUMBLE: 4, COVER: 5, SURGE: 6, BROKE: 7, LANDED: 8, WON: 9, WAVE: 10, FIZZLE: 11 };
export const VILLAINS = 4;
export const CLAIM_COUNT = KEY.length;
export const truthOf = id => KEY.charCodeAt(id) === 49;

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;

export function validPacket(s, prev) {
  if (s === null || typeof s !== 'object' || Array.isArray(s)) return false;
  const keys = Object.keys(s);
  if (keys.length !== 5 || !['n', 'q', 't', 'd', 'a'].every(k => Object.hasOwn(s, k))) return false;
  if (!Array.isArray(s.q) || s.q.length > F.queueSize) return false;
  const ack = prev?.n ?? 0;
  if (!int(s.n, Math.max(ack, s.q.length), Math.min(9_999_999, ack + s.q.length))) return false;
  if (!int(s.t, 0, 8) || !int(s.d, 0, 9) || !int(s.a, 0, 1)) return false;
  return s.q.every(c => Array.isArray(c) && c.length === 3 && int(c[0], 0, 2) && int(c[2], 0, 1) &&
    int(c[1], 0, c[0] === CMD.RESOLVE ? 9_999_999 : CLAIM_COUNT - 1));
}

const here = w => w.players.filter(p => p.on);
const active = w => w.players.filter(p => p.on && p.a);
const hpFor = (w, seats) => Math.min(F.maxWaveHp, F.waveHp + F.waveHpPerSeat * (Math.max(1, seats) - 1) + F.waveGrowth * Math.min(w.wave, 10));

function log(w, k, s = 0, o = 0, v = 0) {
  w.log.push([++w.seq, k, s, o, v]);
  if (w.log.length > F.logSize) w.log.shift();
}

export function initial(seed = 1) {
  const w = { seed: seed >>> 0, wave: 0, villain: (seed >>> 0) % VILLAINS, hp: 0, max: 0, seats: 1,
    rest: 0, surgeAt: 0, surgeEnd: 0, need: 0, got: 0, won: 0, seq: 0, pid: 0, players: [], passes: [], log: [] };
  w.hp = w.max = hpFor(w, 1);
  return w;
}

function startWave(w, now) {
  w.wave++;
  w.villain = (w.seed + w.wave) % VILLAINS;
  w.seats = Math.max(1, here(w).length);
  w.hp = w.max = hpFor(w, w.seats);
  w.rest = 0;
  w.surgeAt = now + F.firstSurgeMs;
  w.surgeEnd = w.need = w.got = 0;
  log(w, LOG.WAVE, 0, 0, w.wave);
}

export function presence(w, seats, now) {
  if (!w.surgeAt && !w.rest && !w.surgeEnd) w.surgeAt = now + F.firstSurgeMs;
  w.players = w.players.filter(p => seats.some(s => s.seatId === p.s));
  for (const { seatId, online } of seats) {
    let p = w.players.find(q => q.s === seatId);
    if (!p) {
      let c = 0;
      while (w.players.some(q => q.c === c)) c++;
      p = { s: seatId, c, on: 1, a: 1, t: 5, d: 0, hits: 0, run: 0, tok: F.verdictBurst, at: now, passAt: 0 };
      w.players.push(p);
    }
    p.on = online ? 1 : 0;
  }
  // Grow the wave when the firm grows mid-fight.
  const n = here(w).length;
  if (!w.rest && n > w.seats) {
    const max = hpFor(w, n);
    w.hp += max - w.max;
    w.max = max;
    w.seats = n;
  }
  w.passes = w.passes.filter(x => {
    const ok = w.players.some(p => p.s === x.to);
    if (!ok) log(w, LOG.FIZZLE, x.from, x.to, x.id);
    return ok;
  });
}

function damage(w, n, now, seat) {
  if (w.rest) return;
  w.hp = Math.max(0, w.hp - n);
  if (w.hp === 0) {
    w.won++;
    w.rest = now + F.restMs;
    w.surgeAt = w.surgeEnd = w.need = w.got = 0;
    log(w, LOG.WON, seat, 0, w.wave);
  }
}

function judge(w, p, ok, now) {
  if (!ok) {
    p.run = 0;
    log(w, LOG.MISS, p.s);
    return;
  }
  p.hits = Math.min(99_999, p.hits + 1);
  p.run = Math.min(999, p.run + 1);
  log(w, LOG.HIT, p.s, 0, p.run);
  if (p.run % F.coverEvery === 0) {
    const mates = active(w).filter(q => q !== p).sort((x, y) => x.t - y.t || x.s - y.s);
    if (mates.length) log(w, LOG.COVER, p.s, mates[0].s);
  }
  if (w.surgeEnd && ++w.got >= w.need) {
    w.surgeEnd = w.need = w.got = 0;
    w.surgeAt = now + F.surgeEveryMs;
    log(w, LOG.BROKE, p.s);
    damage(w, F.surgeBreakDmg, now, p.s);
  }
  damage(w, 1, now, p.s);
}

function spend(p, now) {
  const refill = Math.floor((now - p.at) / F.verdictRefillMs);
  if (refill > 0) {
    p.tok = Math.min(F.verdictBurst, p.tok + refill);
    p.at = p.tok === F.verdictBurst ? now : p.at + refill * F.verdictRefillMs;
  }
  if (p.tok <= 0) return false;
  p.tok--;
  return true;
}

export function apply(w, seat, [type, a, b], now) {
  const p = w.players.find(q => q.s === seat);
  if (!p) return;
  if (type === CMD.VERDICT) {
    if (spend(p, now)) judge(w, p, truthOf(a) === (b === 1), now);
  } else if (type === CMD.PASS) {
    if (now < p.passAt || w.passes.length >= F.maxPasses) return;
    const load = q => w.passes.filter(x => x.to === q.s).length;
    const mates = active(w).filter(q => q !== p).sort((x, y) => load(x) - load(y) || y.t - x.t || x.s - y.s);
    if (!mates.length) return;
    p.passAt = now + F.passGapMs;
    const x = { id: ++w.pid, from: p.s, to: mates[0].s, c: a, end: now + F.passTtlMs };
    w.passes.push(x);
    log(w, LOG.PASS, p.s, x.to, x.id);
  } else if (type === CMD.RESOLVE) {
    const i = w.passes.findIndex(x => x.id === a && x.to === seat);
    if (i < 0) return;
    const [x] = w.passes.splice(i, 1);
    const ok = truthOf(x.c) === (b === 1);
    log(w, ok ? LOG.ASSIST : LOG.FUMBLE, seat, x.from, x.id);
    judge(w, p, ok, now);
  }
}

export function reduce(w, s, prev, { seatId, now }) {
  const p = w.players.find(q => q.s === seatId);
  if (p) { p.t = s.t; p.d = s.d; p.a = s.a; }
  const fresh = s.n - (prev?.n ?? 0);
  for (const c of s.q.slice(s.q.length - fresh)) apply(w, seatId, c, now);
  return w;
}

export function tick(w, now) {
  let dirty = false;
  if (w.passes.some(x => now >= x.end)) {
    for (const x of w.passes) if (now >= x.end) log(w, LOG.FIZZLE, x.from, x.to, x.id);
    w.passes = w.passes.filter(x => now < x.end);
    dirty = true;
  }
  if (w.rest) {
    if (now >= w.rest) { startWave(w, now); dirty = true; }
    return dirty;
  }
  if (w.surgeEnd) {
    if (now >= w.surgeEnd) {
      w.surgeEnd = w.need = w.got = 0;
      w.surgeAt = now + F.surgeEveryMs;
      w.hp = Math.min(w.max, w.hp + F.surgeHeal);
      log(w, LOG.LANDED);
      dirty = true;
    }
  } else if (w.surgeAt && now >= w.surgeAt) {
    const n = active(w).length;
    if (!n) { w.surgeAt = now + 5000; return dirty; }
    w.surgeAt = 0;
    w.surgeEnd = now + F.surgeMs;
    w.need = F.surgeNeedBase + F.surgeNeedPerSeat * n;
    w.got = 0;
    log(w, LOG.SURGE, 0, 0, w.need);
    dirty = true;
  }
  return dirty;
}
